import type { ResumeExtraction, ResumeProject } from '@/lib/database.types';

const MAX_PAGES = 4;

export function firecrawlConfigured(): boolean {
  return Boolean(process.env.FIRECRAWL_API_KEY?.trim());
}

export function publicHttpUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host === '127.0.0.1' || host === '::1') return null;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function cleanPageText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/[#>*_`]/g, ' ')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, ' ')
    .replace(/\+?\d[\d\s().-]{7,18}\d/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function mentionsProject(text: string, project: ResumeProject): boolean {
  const name = project.name.trim().toLowerCase();
  if (name.length >= 3 && text.toLowerCase().includes(name)) return true;
  const words = (project.summary ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 4)
    .slice(0, 6);
  return words.some((word) => text.toLowerCase().includes(word));
}

function excerpt(text: string): string | null {
  const sentence = text.split(/(?<=[.!?])\s+/).find((part) => part.length >= 40 && part.length <= 400);
  const value = (sentence ?? text).slice(0, 400).trim();
  return value.length >= 40 ? value : null;
}

async function scrapeMarkdown(url: string): Promise<string | null> {
  const key = process.env.FIRECRAWL_API_KEY?.trim();
  if (!key) return null;
  const response = await fetch('https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url, formats: ['markdown'], onlyMainContent: true }),
    signal: AbortSignal.timeout(18000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { success?: boolean; data?: { markdown?: string } };
  const markdown = body.data?.markdown?.trim();
  return markdown ? cleanPageText(markdown) : null;
}

export async function enrichProjectsFromPages(extracted: ResumeExtraction): Promise<ResumeExtraction> {
  if (!firecrawlConfigured() || process.env.DRAFTLY_FIRECRAWL_MOCK === '1') return extracted;
  const projects = [...(extracted.projects ?? [])];
  const warnings = [...(extracted.warnings ?? [])];
  const targets = projects
    .map((project, index) => ({ project, index, url: publicHttpUrl(project.url) }))
    .filter((item): item is { project: ResumeProject; index: number; url: string } => Boolean(item.url))
    .slice(0, MAX_PAGES);

  let enriched = 0;
  for (const target of targets) {
    try {
      const page = await scrapeMarkdown(target.url);
      if (!page || !mentionsProject(page, target.project)) continue;
      const current = projects[target.index];
      if (!current) continue;
      const next = { ...current };
      let changed = false;
      if ((!next.summary || next.summary.trim().length < 40) && excerpt(page)) {
        next.summary = excerpt(page);
        changed = true;
      }
      if (!next.features?.trim()) {
        const feature = excerpt(page);
        if (feature) {
          next.features = feature;
          changed = true;
        }
      }
      if (changed) {
        next.source = `Project website (not on resume): ${target.url}`;
        next.needs_details = true;
        next.confidence = Math.min(next.confidence ?? 0.7, 0.55);
        enriched += 1;
      }
      projects[target.index] = next;
    } catch {
      // Keep the document reading results when a project page cannot be read.
    }
  }

  if (enriched > 0) {
    const note =
      'Some project details were filled from linked project websites (not the resume text). Review those before confirming.';
    if (!warnings.some((w) => w.includes('project websites'))) warnings.push(note);
  }

  return { ...extracted, projects, warnings: warnings.slice(0, 20) };
}
