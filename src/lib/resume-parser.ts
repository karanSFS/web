import type { ResumeExtraction, ResumeSection } from '@/lib/database.types';

export type PositionedText = { str: string; x: number; y: number; width: number; height: number };

const SECTION_NAMES = [
  'summary',
  'professional summary',
  'profile',
  'about',
  'about me',
  'objective',
  'career objective',
  'experience',
  'work experience',
  'professional experience',
  'employment',
  'employment history',
  'work history',
  'education',
  'academics',
  'academic background',
  'projects',
  'personal projects',
  'key projects',
  'skills',
  'technical skills',
  'core skills',
  'key skills',
  'core competencies',
  'tools',
  'certifications',
  'certificates',
  'licenses',
  'achievements',
  'awards',
  'honors',
  'honours',
  'publications',
  'languages',
  'interests',
  'volunteering',
  'volunteer experience',
  'leadership',
  'activities',
];

export function linesFromItems(pages: PositionedText[][]): string[] {
  const lines: string[] = [];
  for (const items of pages) {
    const rows: Array<{ y: number; parts: PositionedText[] }> = [];
    for (const item of items) {
      if (!item.str.trim()) continue;
      const tolerance = Math.max(2, item.height * 0.4);
      const row = rows.find((r) => Math.abs(r.y - item.y) <= tolerance);
      if (row) row.parts.push(item);
      else rows.push({ y: item.y, parts: [item] });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      row.parts.sort((a, b) => a.x - b.x);
      let line = '';
      let lastEnd: number | null = null;
      for (const part of row.parts) {
        const gap = lastEnd === null ? 0 : part.x - lastEnd;
        if (line && gap > 1 && !line.endsWith(' ') && !part.str.startsWith(' ')) line += ' ';
        line += part.str;
        lastEnd = part.x + part.width;
      }
      const clean = line.replace(/\s+/g, ' ').trim();
      if (clean) lines.push(clean);
    }
  }
  return lines;
}

function normalizeHeading(line: string): string {
  return line
    .toLowerCase()
    .replace(/[:|•·\-–—_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isHeading(line: string): boolean {
  const normalized = normalizeHeading(line);
  if (!normalized || normalized.length > 40) return false;
  if (SECTION_NAMES.includes(normalized)) return true;
  const words = normalized.split(' ');
  const letters = line.replace(/[^A-Za-z]/g, '');
  return (
    words.length <= 3 &&
    letters.length >= 4 &&
    letters === letters.toUpperCase() &&
    SECTION_NAMES.some((name) => normalized.includes(name))
  );
}

function titleCase(text: string): string {
  return normalizeHeading(text).replace(/\b\w/g, (c) => c.toUpperCase());
}

function withProtocol(url: string): string {
  const trimmed = url.replace(/[).,;]+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function splitSkills(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const rawLine of text.split('\n')) {
    const line = rawLine.includes(':') ? rawLine.slice(rawLine.indexOf(':') + 1) : rawLine;
    for (const piece of line.split(/[,|•·;\u2022]|\s\/\s/)) {
      const skill = piece.replace(/^[\s\-–*]+|[\s.]+$/g, '').trim();
      if (skill.length < 2 || skill.length > 40 || skill.split(' ').length > 4) continue;
      const key = skill.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(skill);
      if (out.length >= 60) return out;
    }
  }
  return out;
}

export function parseResume(lines: string[], pages: number): ResumeExtraction {
  const text = lines.join('\n');
  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(text)?.[0] ?? null;

  let phone: string | null = null;
  for (const match of text.matchAll(/(\+?\d[\d\s().-]{7,18}\d)/g)) {
    const digits = match[1].replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 15 && !/^(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}$/.test(match[1].trim())) {
      phone = match[1].trim();
      break;
    }
  }

  const urls = Array.from(
    text.matchAll(/((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s,]*)?)/gi),
  )
    .map((m) => m[1])
    .filter((u) => !u.includes('@') && !(email && email.toLowerCase().endsWith(u.toLowerCase())));
  const linkedin = urls.find((u) => /linkedin\.com\//i.test(u));
  const github = urls.find((u) => /github\.com\//i.test(u));
  const website = urls.find(
    (u) => !/linkedin\.com|github\.com/i.test(u) && (/^(https?:\/\/|www\.)/i.test(u) || /\.(dev|io|me|app|com|in|net|org)(\/|$)/i.test(u)),
  );

  const sections: ResumeSection[] = [];
  let current: ResumeSection | null = null;
  for (const line of lines) {
    if (isHeading(line)) {
      current = { heading: titleCase(line), text: '' };
      sections.push(current);
    } else if (current) {
      current.text = current.text ? `${current.text}\n${line}` : line;
    }
  }
  const nonEmpty = sections.filter((s) => s.text.trim());
  const skillSection = nonEmpty.filter((s) => /skill|competenc|tools/i.test(s.heading));
  const skills = splitSkills(skillSection.map((s) => s.text).join('\n'));

  return {
    email,
    phone,
    links: {
      linkedin: linkedin ? withProtocol(linkedin) : null,
      github: github ? withProtocol(github) : null,
      website: website ? withProtocol(website) : null,
    },
    skills,
    sections: nonEmpty,
    pages,
    characters: text.length,
  };
}
