import type { ResumeExtraction, ResumeProject } from '@/lib/database.types';

const MAX_PAGES = 6;

export type LinkSuggestion = {
  key: string;
  label: string;
  value: string;
  reason?: string;
};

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
    // LinkedIn is noisy / often blocked — never scrape as resume facts.
    if (host.includes('linkedin.com')) return null;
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
  const slug = name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  if (slug.length >= 3 && text.toLowerCase().includes(slug)) return true;
  const words = (project.summary ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 4)
    .slice(0, 6);
  return words.some((word) => text.toLowerCase().includes(word));
}

function excerpt(text: string, min = 40, max = 400): string | null {
  const sentence = text.split(/(?<=[.!?])\s+/).find((part) => part.length >= min && part.length <= max);
  const value = (sentence ?? text).slice(0, max).trim();
  return value.length >= min ? value : null;
}

function techHints(text: string): string[] {
  const known = [
    'React',
    'Next.js',
    'TypeScript',
    'JavaScript',
    'Node.js',
    'Supabase',
    'PostgreSQL',
    'Firebase',
    'Redux',
    'Tailwind',
    'Electron',
    'Vue',
    'Angular',
    'Python',
    'GraphQL',
    'Docker',
  ];
  const found: string[] = [];
  for (const item of known) {
    if (new RegExp(`\\b${item.replace('.', '\\.')}\\b`, 'i').test(text)) found.push(item);
  }
  return found.slice(0, 12);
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

function applyPageToProject(project: ResumeProject, page: string, url: string): { project: ResumeProject; changed: boolean } {
  const next = { ...project };
  let changed = false;
  const blurb = excerpt(page);
  if ((!next.summary || next.summary.trim().length < 40) && blurb) {
    next.summary = blurb;
    changed = true;
  }
  if (!next.features?.trim() && blurb) {
    next.features = blurb;
    changed = true;
  }
  if ((!next.technologies || next.technologies.length === 0) && techHints(page).length) {
    next.technologies = techHints(page);
    changed = true;
  }
  if (changed) {
    next.source = `Linked page (not on resume): ${url}`;
    next.needs_details = true;
    next.confidence = Math.min(next.confidence ?? 0.7, 0.55);
  }
  return { project: next, changed };
}

type ScrapeTarget =
  | { kind: 'project'; index: number; url: string; label: string }
  | { kind: 'portfolio'; url: string; label: string };

/**
 * Enrich thin project cards from live project links, GitHub repos, and portfolio/website pages.
 * Scraped content fills empty fields only and is marked for review — never treated as CV facts.
 */
export async function enrichProjectsFromPages(
  extracted: ResumeExtraction,
): Promise<{ extracted: ResumeExtraction; suggestions: LinkSuggestion[] }> {
  if (!firecrawlConfigured() || process.env.DRAFTLY_FIRECRAWL_MOCK === '1') {
    return { extracted, suggestions: [] };
  }

  const projects = [...(extracted.projects ?? [])];
  const warnings = [...(extracted.warnings ?? [])];
  const suggestions: LinkSuggestion[] = [];
  const seen = new Set<string>();
  const targets: ScrapeTarget[] = [];

  for (const [index, project] of projects.entries()) {
    for (const [label, raw] of [
      ['live link', project.url],
      ['GitHub repo', project.github_url],
    ] as const) {
      const url = publicHttpUrl(raw);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      targets.push({ kind: 'project', index, url, label });
    }
  }

  for (const [label, raw] of [
    ['portfolio', extracted.portfolio_url],
    ['website', extracted.links.website],
  ] as const) {
    const url = publicHttpUrl(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    targets.push({ kind: 'portfolio', url, label });
  }

  let enriched = 0;
  for (const target of targets.slice(0, MAX_PAGES)) {
    try {
      const page = await scrapeMarkdown(target.url);
      if (!page || page.length < 40) continue;

      if (target.kind === 'project') {
        const current = projects[target.index];
        if (!current) continue;
        // Repo/live pages are trusted enough without name match; portfolio pages require a mention.
        if (!mentionsProject(page, current) && !/github\.com\//i.test(target.url)) continue;
        const applied = applyPageToProject(current, page, target.url);
        if (applied.changed) {
          projects[target.index] = applied.project;
          enriched += 1;
          suggestions.push({
            key: `project:${current.name}:summary`,
            label: `${current.name} details`,
            value: applied.project.summary ?? '',
            reason: `Suggested from ${target.label} — confirm before using in applications.`,
          });
        }
        continue;
      }

      // Portfolio / personal site: fill empty project gaps when the page mentions the project.
      for (const [index, project] of projects.entries()) {
        if (!mentionsProject(page, project)) continue;
        const applied = applyPageToProject(project, page, target.url);
        if (applied.changed) {
          projects[index] = applied.project;
          enriched += 1;
        }
      }

      if ((!extracted.summary || extracted.summary.trim().length < 60) && excerpt(page, 60, 500)) {
        suggestions.push({
          key: 'summary',
          label: 'Professional summary',
          value: excerpt(page, 60, 500)!,
          reason: `Optional wording from your ${target.label} — not copied as a resume fact until you confirm.`,
        });
      }
    } catch {
      // Keep document reading results when a linked page cannot be read.
    }
  }

  if (enriched > 0) {
    const note =
      'Some project details were filled from linked live/project pages (not the resume text). Review those before confirming.';
    if (!warnings.some((w) => w.includes('linked live/project pages') || w.includes('project websites'))) {
      warnings.push(note);
    }
  }

  return {
    extracted: { ...extracted, projects, warnings: warnings.slice(0, 20) },
    suggestions: suggestions.filter((item) => item.value.trim()).slice(0, 20),
  };
}
