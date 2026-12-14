import type {
  ResumeEducation,
  ResumeExperience,
  ResumeExtraction,
  ResumeProject,
  ResumeSection,
} from '@/lib/database.types';
import { sanitizeExtraction } from './resume-confidence';

export type PositionedText = { str: string; x: number; y: number; width: number; height: number };

export type ParsedDate = {
  date: string | null;
  label: string | null;
  precision: 'day' | 'month' | 'year' | null;
};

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
  'professional projects',
  'academic projects',
  'key projects',
  'selected projects',
  'relevant projects',
  'client projects',
  'project experience',
  'portfolio',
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
  'contact',
  'contact and profiles',
  'contact profiles',
];

function joinRow(parts: PositionedText[]): string {
  parts.sort((a, b) => a.x - b.x);
  let line = '';
  let lastEnd: number | null = null;
  for (const part of parts) {
    const gap = lastEnd === null ? 0 : part.x - lastEnd;
    if (line && gap > 1 && !line.endsWith(' ') && !part.str.startsWith(' ')) line += ' ';
    line += part.str;
    lastEnd = part.x + part.width;
  }
  return line.replace(/\s+/g, ' ').trim();
}

function linesForColumn(items: PositionedText[]): string[] {
  const rows: Array<{ y: number; parts: PositionedText[] }> = [];
  for (const item of items) {
    if (!item.str.trim()) continue;
    const tolerance = Math.max(2, item.height * 0.4);
    const row = rows.find((r) => Math.abs(r.y - item.y) <= tolerance);
    if (row) row.parts.push(item);
    else rows.push({ y: item.y, parts: [item] });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((row) => joinRow(row.parts)).filter(Boolean);
}

function columnSplit(items: PositionedText[]): number | null {
  const usable = items.filter((item) => item.str.trim());
  if (usable.length < 16) return null;
  const leftEdge = Math.min(...usable.map((item) => item.x));
  const rightEdge = Math.max(...usable.map((item) => item.x + item.width));
  const width = rightEdge - leftEdge;
  if (width < 180) return null;

  const starts = usable.map((item) => item.x).sort((a, b) => a - b);
  const minGap = Math.max(28, width * 0.05);
  const candidates: Array<{ gap: number; split: number }> = [];
  for (let i = 1; i < starts.length; i += 1) {
    const gap = starts[i] - starts[i - 1];
    const mid = (starts[i] + starts[i - 1]) / 2;
    if (gap >= minGap && mid > leftEdge + width * 0.22 && mid < leftEdge + width * 0.78) {
      candidates.push({ gap, split: mid });
    }
  }
  if (!candidates.length) return null;

  const rowCount = (column: PositionedText[]) => new Set(column.map((item) => Math.round(item.y / 3))).size;
  const datePattern =
    /^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}(?:\s*[-–—]\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(?:(?:19|20)\d{2}|present|current))?$/i;
  let best: { split: number; score: number } | null = null;
  for (const candidate of candidates) {
    const split = candidate.split;
    const left = usable.filter((item) => item.x + item.width / 2 < split && item.x + item.width < split + 12);
    const right = usable.filter((item) => item.x + item.width / 2 >= split);
    if (left.length < usable.length * 0.16 || right.length < usable.length * 0.16) continue;
    if (rowCount(left) < 5 || rowCount(right) < 5) continue;
    const dateLike = right.filter((item) => datePattern.test(item.str.trim())).length;
    const dateShare = right.length ? dateLike / right.length : 0;
    if (right.length < left.length * 0.45 && dateShare > 0.55) continue;
    const balance = Math.min(left.length, right.length) / usable.length;
    const score = balance - dateShare * 0.45 + Math.min(candidate.gap, 80) / 500;
    if (!best || score > best.score) best = { split, score };
  }
  return best?.split ?? null;
}

export function linesFromItems(pages: PositionedText[][]): string[] {
  const lines: string[] = [];
  for (const items of pages) {
    const usable = items.filter((item) => item.str.trim());
    const split = columnSplit(usable);
    if (split == null) {
      lines.push(...linesForColumn(usable));
      continue;
    }
    const spanning = usable.filter((item) => item.x < split - 4 && item.x + item.width > split + 8);
    const spanningSet = new Set(spanning);
    const left = usable.filter((item) => !spanningSet.has(item) && item.x + item.width / 2 < split);
    const right = usable.filter((item) => !spanningSet.has(item) && item.x + item.width / 2 >= split);
    const contentTop = Math.max(...[...left, ...right].map((item) => item.y), 0);
    const header = spanning.filter((item) => item.y >= contentTop - 8);
    const rest = spanning.filter((item) => item.y < contentTop - 8);
    lines.push(...linesForColumn(header));
    lines.push(...linesForColumn(left));
    lines.push(...linesForColumn(right));
    lines.push(...linesForColumn(rest));
  }
  return lines;
}

function normalizeHeading(line: string): string {
  return line
    .toLowerCase()
    .replace(/[:|•·\-–—_&/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isProjectHeading(line: string): boolean {
  const normalized = normalizeHeading(line);
  if (!normalized || normalized.length > 64) return false;
  const words = normalized.split(' ');
  if (words.length > 8) return false;
  if (
    /^(?:personal|professional|academic|selected|relevant|client|key)\s+projects?$/.test(normalized) ||
    /^(?:projects?|project experience|portfolio|client projects)$/.test(normalized)
  ) {
    return true;
  }
  if (!/\bprojects?\b/.test(normalized)) return false;
  const letters = line.replace(/[^A-Za-z]/g, '');
  return letters.length >= 4 && (letters === letters.toUpperCase() || words.length <= 4);
}

function isHeading(line: string): boolean {
  const trimmed = line.trim();
  if (isProjectHeading(trimmed)) return true;
  const normalized = normalizeHeading(trimmed);
  if (!normalized || normalized.length > 48) return false;
  if (SECTION_NAMES.includes(normalized)) return true;
  const words = normalized.split(' ');
  const letters = trimmed.replace(/[^A-Za-z]/g, '');
  if (
    words.length <= 6 &&
    letters.length >= 4 &&
    letters === letters.toUpperCase() &&
    SECTION_NAMES.some((name) => normalized === name || normalized.startsWith(`${name} `))
  ) {
    return true;
  }
  return (
    words.length <= 3 &&
    letters.length >= 4 &&
    letters === letters.toUpperCase() &&
    SECTION_NAMES.some((name) => normalized === name || normalized.startsWith(`${name} `))
  );
}

function titleCase(text: string): string {
  return normalizeHeading(text).replace(/\b\w/g, (c) => c.toUpperCase());
}

function withProtocol(url: string): string {
  const trimmed = url.replace(/[).,;]+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

const SKILL_CATEGORIES = new Set([
  'core languages',
  'frontend ui',
  'frontend and ui',
  'state apis',
  'state and apis',
  'backend',
  'data auth',
  'data and auth',
  'backend data auth',
  'backend data and auth',
  'integrations tools',
  'integrations and tools',
  'core competencies',
  'technical skills',
  'core skills',
  'key skills',
  'skills',
  'tools',
  'languages',
  'stack',
  'projects',
  'project',
]);

const SKILL_PHRASES = [
  'State Management (Redux / Context)',
  'Role-Based Access Control (RBAC)',
  'End-to-End Full-Stack SaaS Architecture',
  'SaaS Dashboards & Data Visualization',
  'REST API Integration & Caching',
  'Frontend Performance Optimization',
  'Reusable Component Architecture',
  'Responsive Web Design / UI',
  'Supabase (Auth / RLS)',
  'JavaScript (ES6+)',
  'Next.js (App Router)',
  'Firebase Cloud Messaging',
  'Next.js Server APIs',
  'Styled Components',
  'Server Components',
  'Client Components',
  'Google Calendar API',
  'Google Gemini AI',
  'Firebase (FCM)',
  'Redux Toolkit',
  'Redux Persist',
  'Server Actions',
  'Route Handlers',
  'Framer Motion',
  'OpenRouter AI',
  'Tailwind CSS',
  'Context API',
  'React Hooks',
  'Data Fetching',
  'Claude Code',
  'Git / GitHub',
  'JWT / 2FA',
  'Ant Design',
  'RTK Query',
  'REST APIs',
  'OAuth 2.0',
  'Neon DB',
  'Next.js',
  'React.js',
  'Node.js',
].sort((a, b) => b.length - a.length);

function isSkillCategory(value: string): boolean {
  const normalized = normalizeHeading(value);
  if (!normalized) return false;
  if (SKILL_CATEGORIES.has(normalized)) return true;
  if (isHeading(value) || isProjectHeading(value)) return true;
  return (
    /^(core|frontend|backend|state|integrations)\b/.test(normalized) &&
    /&|,|\band\b/.test(value) &&
    !/[()]/.test(value) &&
    normalized.split(' ').length <= 5
  );
}

function pushSkill(out: string[], seen: Set<string>, raw: string) {
  const skill = raw.replace(/^[\s\-–*•]+|[\s.]+$/g, '').replace(/\s+/g, ' ').trim();
  if (skill.length < 2 || skill.length > 48) return;
  if (isSkillCategory(skill) || /^(stack|projects?)$/i.test(skill)) return;
  if (/[-–—]$/.test(skill) || /^(independent|personal|academic)\s+project\b/i.test(skill)) return;
  if (/@|https?:\/\//i.test(skill) || /^(sunfocus solutions|production saas|production platform)\b/i.test(skill)) return;
  const key = skill.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  out.push(skill);
}

function splitSkillPiece(piece: string, out: string[], seen: Set<string>) {
  let rest = piece.replace(/\s+/g, ' ').trim();
  if (!rest || isSkillCategory(rest)) return;
  const found: string[] = [];
  for (const phrase of SKILL_PHRASES) {
    const pattern = new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig');
    rest = rest.replace(pattern, (match) => {
      found.push(match);
      return '\u0000';
    });
  }
  for (const item of found) pushSkill(out, seen, item);
  rest = rest.replace(/\u0000/g, ' ').replace(/\s+/g, ' ').trim();
  if (!rest) return;
  const words = rest.split(' ');
  const descriptive = /\b(architecture|design|optimization|integration|management|development|control|visualization|caching|performance|components?|responsive|reusable|access|dashboards?)\b/i.test(rest);
  const keepTogether =
    words.length >= 2 &&
    words.length <= 7 &&
    !found.length &&
    (/[&()]/.test(rest) || descriptive || words.some((word) => word.includes('-')));
  if (keepTogether && words.length > 1 && !found.length) {
    pushSkill(out, seen, rest);
    return;
  }
  const tokens: string[] = [];
  for (const word of rest.split(' ')) {
    if (!word) continue;
    if ((word.startsWith('(') || word === '&' || word === '/') && tokens.length) {
      tokens[tokens.length - 1] = `${tokens[tokens.length - 1]} ${word}`;
      continue;
    }
    if (tokens.length && /[&/]$/.test(tokens[tokens.length - 1])) {
      tokens[tokens.length - 1] = `${tokens[tokens.length - 1]} ${word}`;
      continue;
    }
    tokens.push(word);
  }
  if (tokens.length === 1) {
    pushSkill(out, seen, tokens[0]);
    return;
  }
  for (const token of tokens) {
    if (token.startsWith('(') && tokens.length === 1) pushSkill(out, seen, token);
    else pushSkill(out, seen, token.replace(/^\(|\)$/g, '').trim() || token);
  }
}

export function splitSkills(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const rawLine of text.split('\n')) {
    const source = rawLine.includes(':') && !/\([^)]*:/.test(rawLine) ? rawLine.slice(rawLine.indexOf(':') + 1) : rawLine;
    const line = source.replace(/\s+/g, ' ').trim();
    if (!line || isSkillCategory(line)) continue;
    const pieces = /[,|•·;\u2022]/.test(line) ? line.split(/[,|•·;\u2022]/) : [line];
    for (const piece of pieces) {
      splitSkillPiece(piece, out, seen);
      if (out.length >= 60) return out;
    }
  }
  return out;
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const POINT = `(?:${MONTH}\\s+)?(?:19|20)\\d{2}|(?:0?[1-9]|1[0-2])[\\/.-](?:19|20)\\d{2}|(?:0?[1-9]|[12]\\d|3[01])\\s+${MONTH}\\s+(?:19|20)\\d{2}`;
const RANGE_RE = new RegExp(`(${POINT})\\s*(?:[-–—]|to)\\s*(${POINT}|present|current|now)`, 'i');
const YEAR_RANGE_RE = /\b((?:19|20)\d{2})\s*(?:[-–—]|to)\s*((?:19|20)\d{2}|present|current|now)\b/i;
const DEGREE_RE =
  /\b(b\.?\s?tech|b\.?\s?e\.?|b\.?\s?sc|b\.?\s?a\.?|bachelor(?:'s)?|m\.?\s?tech|m\.?\s?sc|m\.?\s?a\.?|master(?:'s)?|mba|ph\.?d|doctorate|diploma|associate|high school|intermediate|senior secondary|secondary|class\s*(?:x|xii|10|12))\b/i;
const SCHOOL_RE = /\b(university|college|institute|school|academy|polytechnic|iit|nit|iiit)\b/i;
const EMPLOYMENT_RE = /\b(full[-\s]?time|part[-\s]?time|internship|intern|contract|freelance|self[-\s]?employed)\b/i;
const BULLET_RE = /^[\s]*[•●▪◦‣·\-*–]\s+/;
const JOB_WORD_RE = /\b(developer|engineer|intern|manager|designer|analyst|consultant|architect|specialist|lead|director|officer)\b/i;

function monthNumber(token: string): number {
  return MONTHS[token.toLowerCase().replace(/\.$/, '')] ?? 0;
}

export function parsePoint(raw: string): ParsedDate {
  const label = raw.trim().replace(/\s+/g, ' ');
  const t = label.toLowerCase().replace(/\.$/, '');
  const dayMonth = t.match(new RegExp(`^(0?[1-9]|[12]\\d|3[01])\\s+(${MONTH})\\s+((?:19|20)\\d{2})$`, 'i'));
  if (dayMonth) {
    const month = monthNumber(dayMonth[2]);
    return {
      date: `${dayMonth[3]}-${String(month).padStart(2, '0')}-${dayMonth[1].padStart(2, '0')}`,
      label,
      precision: 'day',
    };
  }
  const slash = t.match(/^(0?[1-9]|1[0-2])[\/.-]((?:19|20)\d{2})$/);
  if (slash) {
    return { date: `${slash[2]}-${slash[1].padStart(2, '0')}-01`, label, precision: 'month' };
  }
  const yearOnly = t.match(/^((?:19|20)\d{2})$/);
  if (yearOnly) return { date: null, label: yearOnly[1], precision: 'year' };
  const my = t.match(new RegExp(`^(${MONTH})\\s+((?:19|20)\\d{2})$`, 'i'));
  if (my) {
    const month = monthNumber(my[1]);
    return {
      date: month ? `${my[2]}-${String(month).padStart(2, '0')}-01` : null,
      label,
      precision: 'month',
    };
  }
  return { date: null, label: label || null, precision: null };
}

function datesFrom(line: string): {
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  start_label: string | null;
  end_label: string | null;
} | null {
  const match = line.match(RANGE_RE) ?? line.match(YEAR_RANGE_RE);
  if (!match) return null;
  const current = /^(present|current|now)$/i.test(match[2]);
  const start = parsePoint(match[1]);
  const end = current ? { date: null, label: 'Present', precision: null } : parsePoint(match[2]);
  return {
    start_date: start.date,
    end_date: end.date,
    is_current: current,
    start_label: start.label,
    end_label: end.label,
  };
}

function clip(value: string | null | undefined, max: number): string | null {
  const text = value?.replace(/\s+/g, ' ').trim() ?? '';
  return text ? text.slice(0, max) : null;
}

function sectionText(data: ResumeExtraction, pattern: RegExp): string {
  return data.sections
    .filter((section) => pattern.test(section.heading))
    .map((section) => section.text)
    .join('\n');
}

function isBullet(line: string) {
  return BULLET_RE.test(line);
}

function cleanBullet(line: string) {
  return line.replace(BULLET_RE, '').trim();
}

function splitHeader(line: string): string[] {
  return line
    .split(/\s*(?:,|\||·|•| at | @ )\s*/i)
    .map((part) => part.replace(RANGE_RE, '').replace(YEAR_RANGE_RE, '').replace(EMPLOYMENT_RE, '').trim())
    .filter((part) => part && !datesFrom(part));
}

function metaFrom(line: string): { location: string | null; employment_type: string | null } {
  const parts = line.split(/\s*[|·]\s*/).map((part) => part.trim());
  let location: string | null = null;
  let employment_type: string | null = null;
  for (const part of parts) {
    const type = part.match(EMPLOYMENT_RE)?.[0];
    if (type) employment_type = type.replace(/\s+/g, '-');
    else if (part && !RANGE_RE.test(part) && !YEAR_RANGE_RE.test(part) && part.length > 1 && part.length < 60) {
      location = part.replace(RANGE_RE, '').trim() || location;
    }
  }
  const place = line.match(/[·|]\s*([A-Za-z][A-Za-z .'-]+,\s*[A-Za-z][A-Za-z .'-]+)\s*$/);
  if (place) location = place[1];
  return { location: clip(location, 120), employment_type: clip(employment_type, 40) };
}

function experienceFromHeader(
  header: string[],
  dateLine: string | null,
  content: string[],
): ResumeExperience | null {
  const parts = header.flatMap(splitHeader);
  let title = clip(parts[0], 160);
  let company = clip(parts[1] ?? null, 160);
  const joined = header.join(' ').replace(/\s+/g, ' ').trim();
  const dashed = joined.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dashed && (JOB_WORD_RE.test(dashed[2]) || /\bintern\b/i.test(dashed[2]))) {
    company = clip(dashed[1].replace(RANGE_RE, '').replace(YEAR_RANGE_RE, '').trim(), 160);
    title = clip(
      dashed[2]
        .replace(RANGE_RE, '')
        .replace(YEAR_RANGE_RE, '')
        .replace(/\s*[·|].*$/, '')
        .trim(),
      160,
    );
  } else if ((!company || parts.length < 2) && dashed) {
    const left = dashed[1].trim();
    const right = dashed[2].replace(RANGE_RE, '').replace(YEAR_RANGE_RE, '').replace(/[·|].*$/, '').trim();
    if (JOB_WORD_RE.test(right) || JOB_WORD_RE.test(left)) {
      if (JOB_WORD_RE.test(right)) {
        company = clip(left, 160);
        title = clip(right, 160);
      } else {
        title = clip(left, 160);
        company = clip(right, 160);
      }
    }
  }
  if (!title || !company) return null;
  if (DEGREE_RE.test(title) || DEGREE_RE.test(company)) return null;
  if (/\b(?:Pvt\.?|Inc\.?|LLC|Limited)\b/i.test(company)) {
    const tokens = company.split(/\s+/);
    const idx = tokens.findIndex((token) => /^(Pvt\.?|Inc\.?|LLC|Limited)$/i.test(token));
    if (idx >= 2) {
      const end = /^Ltd\.?$/i.test(tokens[idx + 1] ?? '') ? idx + 2 : idx + 1;
      company = tokens.slice(Math.max(0, idx - 2), end).join(' ');
    }
  }
  const dates = dateLine ? datesFrom(dateLine) : null;
  const meta = metaFrom(dateLine ?? header.join(' '));
  const highlights = content.filter(isBullet).map(cleanBullet).filter(Boolean);
  const description = content.filter((line) => !isBullet(line) && !/^stack:/i.test(line)).join(' ');
  const employment = (dateLine ?? joined).match(EMPLOYMENT_RE)?.[0] ?? meta.employment_type;
  return {
    title: title.slice(0, 160),
    company: company.slice(0, 160),
    location: clip(
      meta.location && meta.location !== header.join(' ') && !meta.location.includes(company ?? '')
        ? meta.location
        : parts[2] && parts[2].length < 60 && !parts[2].includes(company ?? '')
          ? parts[2]
          : null,
      120,
    ),
    employment_type: clip(employment, 40),
    start_date: dates?.start_date ?? null,
    end_date: dates?.end_date ?? null,
    is_current: dates?.is_current ?? false,
    description: clip(description, 4000),
    highlights: highlights.length ? highlights.join('\n').slice(0, 4000) : null,
    start_label: dates?.start_label ?? null,
    end_label: dates?.end_label ?? null,
  };
}

function parseExperiences(text: string): ResumeExperience[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const dateIndexes = lines
    .map((line, index) => (RANGE_RE.test(line) || YEAR_RANGE_RE.test(line) ? index : -1))
    .filter((index) => index >= 0);
  const out: ResumeExperience[] = [];
  const used = new Set<number>();

  dateIndexes.forEach((dateIndex, order) => {
    const prevDate = order === 0 ? -1 : dateIndexes[order - 1];
    const nextDate = dateIndexes[order + 1] ?? lines.length;
    const header: string[] = [];
    for (let i = dateIndex; i >= Math.max(prevDate + 1, dateIndex - 3); i -= 1) {
      const line = lines[i];
      if (i !== dateIndex && (isBullet(line) || RANGE_RE.test(line) || YEAR_RANGE_RE.test(line))) break;
      const withoutDate = line.replace(RANGE_RE, '').replace(YEAR_RANGE_RE, '').replace(/^[\s,|·\-–—]+|[\s,|·\-–—]+$/g, '').trim();
      if (i !== dateIndex && !JOB_WORD_RE.test(line) && !line.includes(',') && !/\s[-–—]\s/.test(line) && !/\sat\s/i.test(line)) break;
      if (withoutDate) header.unshift(withoutDate);
      used.add(i);
      if (i !== dateIndex && header.length >= 3) break;
    }
    let contentEnd = nextDate;
    if (nextDate < lines.length && nextDate - 1 > dateIndex) {
      const before = lines[nextDate - 1];
      const headerLike =
        before.length < 120 &&
        !/[.!?]$/.test(before) &&
        (before.includes(',') || /\s[-–—]\s/.test(before) || JOB_WORD_RE.test(before) || /\sat\s/i.test(before));
      if (headerLike) contentEnd = nextDate - 1;
    }
    const content = lines.slice(dateIndex + 1, contentEnd);
    content.forEach((_, index) => used.add(dateIndex + 1 + index));
    const record = experienceFromHeader(header, lines[dateIndex], content);
    if (record) out.push(record);
  });

  for (let index = 0; index < lines.length; index += 1) {
    if (used.has(index) || isBullet(lines[index]) || RANGE_RE.test(lines[index])) continue;
    const line = lines[index];
    if (line.length > 120) continue;
    const looksLikeRole = line.includes(',') || /\s[-–—]\s/.test(line) || /\sat\s/i.test(line);
    if (!looksLikeRole || (!JOB_WORD_RE.test(line) && !line.includes(','))) continue;
    const following: string[] = [];
    for (let j = index + 1; j < lines.length && following.length < 6; j += 1) {
      if (!isBullet(lines[j]) && (lines[j].includes(',') || /\s[-–—]\s/.test(lines[j])) && JOB_WORD_RE.test(lines[j])) break;
      if (RANGE_RE.test(lines[j]) || YEAR_RANGE_RE.test(lines[j])) break;
      following.push(lines[j]);
    }
    const record = experienceFromHeader([line], null, following);
    if (record && !out.some((item) => item.company === record.company && item.title === record.title)) out.push(record);
  }

  return out.slice(0, 20);
}

function scoreFrom(text: string): string | null {
  const match = text.match(
    /(?:cgpa|gpa|percentage|score|marks)\s*[:\-]?\s*([0-9]+(?:\.[0-9]+)?\s*(?:%|\/\s*[0-9]+(?:\.[0-9]+)?)?)/i,
  );
  if (match) return clip(match[1].replace(/\s+/g, ''), 32);
  const percent = text.match(/\b([0-9]+(?:\.[0-9]+)?\s*%)/);
  return percent ? clip(percent[1].replace(/\s+/g, ''), 32) : null;
}

function parseEducation(text: string): ResumeEducation[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const out: ResumeEducation[] = [];
  const used = new Set<number>();

  const push = (chunk: string[]) => {
    const joined = chunk.join(', ');
    const degreeLine = chunk.find((line) => DEGREE_RE.test(line)) ?? chunk[0];
    const schoolLine =
      chunk.find((line) => SCHOOL_RE.test(line)) ??
      chunk.find((line) => line !== degreeLine && !DEGREE_RE.test(line) && !RANGE_RE.test(line) && !YEAR_RANGE_RE.test(line)) ??
      null;
    if (!schoolLine && !SCHOOL_RE.test(joined)) return;
    const school = clip(
      (schoolLine ?? joined).split(/\s*(?:,|\||·)\s*/).find((part) => SCHOOL_RE.test(part)) ?? schoolLine ?? '',
      200,
    );
    if (!school) return;
    const degreeMatch = (degreeLine ?? '').match(DEGREE_RE);
    const field =
      (degreeLine ?? '')
        .replace(DEGREE_RE, '')
        .replace(/\b(in|of)\b/gi, ' ')
        .split(/\s*(?:,|\||·)\s*/)[0]
        ?.replace(RANGE_RE, '')
        .replace(YEAR_RANGE_RE, '')
        .trim() || null;
    const dateLine = chunk.find((item) => RANGE_RE.test(item) || YEAR_RANGE_RE.test(item));
    const dates = dateLine ? datesFrom(dateLine) : null;
    const yearSpan = !dates ? joined.match(/\b((?:19|20)\d{2})\s*[-–—]\s*((?:19|20)\d{2}|present)\b/i) : null;
    out.push({
      school,
      degree: clip(degreeMatch?.[0] ?? (DEGREE_RE.test(degreeLine ?? '') ? degreeLine : null), 120),
      field_of_study: clip(field && field.length < 80 ? field : null, 120),
      location: null,
      start_date: dates?.start_date ?? null,
      end_date: dates?.end_date ?? null,
      gpa: scoreFrom(joined),
      highlights: clip(chunk.filter(isBullet).map(cleanBullet).join('\n'), 2000),
      start_label: dates?.start_label ?? yearSpan?.[1] ?? null,
      end_label: dates?.end_label ?? yearSpan?.[2] ?? null,
    });
  };

  lines.forEach((line, index) => {
    if (used.has(index)) return;
    if (!DEGREE_RE.test(line) && !SCHOOL_RE.test(line)) return;
    const chunk = [line];
    used.add(index);
    for (let j = index + 1; j < Math.min(lines.length, index + 5); j += 1) {
      if (DEGREE_RE.test(lines[j]) && j !== index + 1 && DEGREE_RE.test(line)) break;
      if (DEGREE_RE.test(lines[j]) && !DEGREE_RE.test(line) && j > index + 1) break;
      if (SCHOOL_RE.test(lines[j]) && SCHOOL_RE.test(line) && j > index + 1) break;
      chunk.push(lines[j]);
      used.add(j);
      if ((RANGE_RE.test(lines[j]) || YEAR_RANGE_RE.test(lines[j]) || scoreFrom(lines[j])) && chunk.length > 1) break;
    }
    push(chunk);
  });

  return out.slice(0, 12);
}

const PROJECT_FIELD_LABEL_RE =
  /^(goal|stack|technologies|tech stack|tools|role|description|summary|features|highlights|outcome|result|responsibilities?|challenges?|solutions?)$/i;

function looksLikeProjectName(line: string): boolean {
  const text = cleanBullet(line).replace(/:$/, '').trim();
  if (text.length < 2 || text.length > 70) return false;
  if (isHeading(text) || isProjectHeading(text)) return false;
  if (PROJECT_FIELD_LABEL_RE.test(text)) return false;
  if (/^(stack|technologies|tech|tools|goal)\s*:/i.test(text)) return false;
  if (/^(frameworks?\s*\/\s*libraries|languages|concepts|owner)$/i.test(text)) return false;
  if (RANGE_RE.test(text) || YEAR_RANGE_RE.test(text)) return false;
  if (/@|https?:\/\//i.test(text) && text.split(' ').length > 3) return false;
  if (/^\/?in\//i.test(text) || /\bpractices\b/i.test(text)) return false;
  const words = text.split(/\s+/);
  if (words.length > 8) return false;
  if (/[.!?]$/.test(text) && words.length > 4) return false;
  return /^[A-Za-z0-9]/.test(text);
}

/** Strip open-source resume noise: "falcon Owner 2000+ stars" → falcon */
function normalizeProjectTitleLine(line: string): { name: string; role: string | null } {
  let text = cleanBullet(line).trim();
  text = text
    .replace(/\b\d[\d,.]*\+?\s*(?:stars?|commits?)\b/gi, ' ')
    .replace(/\b\d[\d,.]*[kKmM]?\+?\s*downloads?(?:\/month)?\b/gi, ' ')
    .replace(/\bdownloads?\/month\b/gi, ' ');
  let role: string | null = null;
  const roleMatch = text.match(
    /\b((?:owner|maintainer|contributor|creator)(?:\s*,\s*lead(?:\s+developer)?)?|lead(?:\s+developer)?)\b/i,
  );
  if (roleMatch) {
    role = roleMatch[1]!.replace(/\s+/g, ' ').trim();
    // Keep only text before the role — anything after is usually layout noise, not a company allowlist.
    text = text.slice(0, roleMatch.index).trim();
  }
  return { name: text.replace(/\s+/g, ' ').trim(), role };
}

function technologiesFrom(text: string): string[] {
  const stack = text.match(/(?:stack|technologies|tech stack|tools)\s*[:\-]\s*([^\n]+)/i)?.[1] ?? '';
  const using = text.match(/\b(?:using|built with|with)\s+([A-Za-z0-9.+#][A-Za-z0-9.+# /\-]{1,80})/i)?.[1] ?? '';
  const source = stack || using;
  if (!source) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const piece of source.split(/,|\/|\band\b|\|/i)) {
    const item = piece
      .replace(/\bstack\s*:?\s*$/i, '')
      .replace(/[.;:]+$/g, '')
      .trim();
    if (item.length < 2 || item.length > 40 || item.split(' ').length > 4) continue;
    if (/^(stack|technologies|tools)$/i.test(item)) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.slice(0, 16);
}

function looksLikeDomainName(value: string): boolean {
  const text = value.trim().replace(/^https?:\/\//i, '');
  if (!/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?$/i.test(text)) return false;
  if (/[A-Z]/.test(text.replace(/^www\./, '')) && !/^www\./i.test(text)) return false;
  return true;
}

export function separateProjectIdentity(name: string, existingUrl?: string | null): { name: string; url: string | null } {
  const original = name.trim();
  let url = existingUrl?.trim() || null;
  const fromName = urlFrom(original);
  if (!url && fromName) url = fromName;
  let next = original
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\b(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?\b/gi, (match) =>
      /\.(js|ts|css|jsx|tsx|json)$/i.test(match) || /[A-Z]/.test(match) ? match : ' ',
    )
    .replace(/\b(?:independent project|personal project|academic project)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-–—:\s]+|[-–—:\s]+$/g, '')
    .trim();
  if (!next && looksLikeDomainName(original)) next = original.replace(/^https?:\/\//i, '').split('/')[0] ?? original;
  return { name: (next || original).slice(0, 160), url };
}

function domainOnlyLine(line: string): string | null {
  const text = cleanBullet(line).trim();
  if (/^(?:https?:\/\/)?(?:www\.)?github\.com\//i.test(text)) return withProtocol(text);
  if (!looksLikeDomainName(text)) return null;
  return urlFrom(text) ?? (looksLikeDomainName(text) ? withProtocol(text) : null);
}

function urlFrom(text: string): string | null {
  const full = text.match(/https?:\/\/[^\s)]+/i)?.[0];
  if (full && !/github\.com/i.test(full)) return withProtocol(full);
  const domain = text.match(/\b((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s,]*)?)\b/i)?.[0];
  if (
    domain &&
    !/linkedin\.com|github\.com|gmail\.com|example\.com/i.test(domain) &&
    !/\.(js|ts|css|jsx|tsx|json)$/i.test(domain)
  ) {
    return withProtocol(domain);
  }
  return null;
}

function isGithubOnlyLine(line: string): boolean {
  const text = cleanBullet(line).trim();
  return /^(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_.\-]+(?:\/[A-Za-z0-9_.\-]+)?\/?$/i.test(text);
}

function githubFrom(text: string): string | null {
  const match = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s)]+/i)?.[0];
  return match ? withProtocol(match) : null;
}

function labeledValue(text: string, labels: string[]): string | null {
  const pattern = new RegExp(`(?:${labels.join('|')})\\s*[:\\-]\\s*([^\\n]+)`, 'i');
  return clip(text.match(pattern)?.[1] ?? null, 2000);
}

function descriptionFrom(name: string, body: string): string | null {
  const labeled =
    labeledValue(body, ['goal', 'description', 'summary', 'about']) ??
    labeledValue(`${name}\n${body}`, ['goal', 'description', 'summary', 'about']);
  if (labeled) return clip(labeled, 2000);
  let text = body.replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:\\-–—]?\\s*`, 'i'), '').trim();
  text = text
    .replace(/^(?:goal|description|summary)\s*[:\-]\s*/gim, ' ')
    .replace(/(?:stack|technologies|tech stack)\s*[:\-]\s*[^\n]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const using = text.match(/^(.*?)\s+using\s+.+$/i);
  if (using?.[1] && technologiesFrom(text).length) text = using[1].trim();
  return clip(text, 2000);
}

function projectFromBlock(name: string, lines: string[], confidenceBase: number, pendingUrl?: string | null): ResumeProject | null {
  const normalized = normalizeProjectTitleLine(name);
  const separated = separateProjectIdentity(normalized.name);
  const cleanName = clip(
    separated.name.replace(/:$/, '').replace(/\s+(?:independent project|personal project|academic project)$/i, ''),
    160,
  );
  if (!cleanName || cleanName.length < 2 || looksLikeDomainName(cleanName)) return null;
  if (PROJECT_FIELD_LABEL_RE.test(cleanName)) return null;
  if (/^(frameworks?\s*\/\s*libraries|languages|concepts|react|node|electron|owner)$/i.test(cleanName)) return null;
  if (/^\/?in\//i.test(cleanName) || /\bpractices\b/i.test(cleanName) || /^and\b/i.test(cleanName)) return null;
  const body = lines.map((line) => cleanBullet(line) || line).join('\n');
  const joined = `${cleanName}\n${body}`;
  const technologies = technologiesFrom(joined);
  const summary = descriptionFrom(cleanName, body || name)
    ?.replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(?:https?:\/\/)?(?:www\.)?github\.com\/\S+/gi, ' ')
    .replace(/\b(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || null;
  const github = githubFrom(joined) ?? (pendingUrl && /github\.com/i.test(pendingUrl) ? pendingUrl : null);
  const url =
    urlFrom(body) ??
    separated.url ??
    (pendingUrl && !/github\.com/i.test(pendingUrl) ? pendingUrl : null) ??
    (urlFrom(cleanName) && /\s/.test(cleanName) ? urlFrom(cleanName) : null);
  const partial = !summary || technologies.length === 0;
  const confidence = Math.min(0.96, confidenceBase + (summary ? 0.12 : 0) + (technologies.length ? 0.1 : 0) + (url || github ? 0.06 : 0));
  return {
    name: cleanName,
    role: normalized.role ?? labeledValue(joined, ['role', 'my role']),
    summary,
    technologies,
    url,
    github_url: github,
    features: labeledValue(joined, ['features']),
    responsibilities: labeledValue(joined, ['responsibilities']),
    contributions: labeledValue(joined, ['contributions', 'contribution']),
    challenges: labeledValue(joined, ['challenges', 'challenge']),
    solutions: labeledValue(joined, ['solutions', 'solution', 'approach']),
    achievements: labeledValue(joined, ['achievements', 'achievement']),
    outcomes: labeledValue(joined, ['outcomes', 'outcome', 'results', 'result']),
    confidence,
    needs_details: partial || !labeledValue(joined, ['challenges', 'challenge']),
    source: clip(joined, 500),
  };
}

function isProjectStart(line: string, next: string | undefined, inSection: boolean): { name: string; rest: string } | null {
  const text = cleanBullet(line);
  // "Goal: …" / "Stack: …" are field labels, never project titles.
  if (/^(goal|stack|technologies|tech stack|tools|role|description|summary)\s*:/i.test(text)) return null;
  if (isGithubOnlyLine(text) || looksLikeDomainName(text)) return null;
  const dashed = text.match(/^([A-Za-z0-9][A-Za-z0-9.&+'’/ ]{0,48}?)\s*[-–—:]\s+(.+)$/);
  if (dashed && looksLikeProjectName(dashed[1]) && !RANGE_RE.test(text) && !YEAR_RANGE_RE.test(text)) {
    const name = dashed[1].trim();
    if (PROJECT_FIELD_LABEL_RE.test(name)) return null;
    if (/\bstack$/i.test(name) || /\b(skills?|tools|languages)\b/i.test(name) || name.includes(',')) return null;
    if (/^(sunfocus solutions production|independent project|personal project|production saas|production platform)/i.test(name)) return null;
    if (JOB_WORD_RE.test(dashed[2]) && (RANGE_RE.test(text) || YEAR_RANGE_RE.test(text))) return null;
    if (JOB_WORD_RE.test(name)) return null;
    if (!inSection && !/\bproject\b/i.test(text) && !urlFrom(text) && !/^(stack:)/i.test(next ?? '')) {
      const followedByStack = Boolean(next && /^(stack|technologies|goal)\s*:/i.test(next));
      if (!followedByStack && !/\b(platform|saas|app|application|website|dashboard|system)\b/i.test(dashed[2])) return null;
    }
    return { name, rest: dashed[2].trim() };
  }
  if (!inSection) return null;
  if (/^(independent|personal|academic)\s+project\b/i.test(text)) return null;
  const normalized = normalizeProjectTitleLine(text);
  if (!looksLikeProjectName(normalized.name)) return null;
  const words = normalized.name.split(/\s+/).filter(Boolean);
  if (words.length > 4 || normalized.name.includes(',')) return null;
  if (/^(i am|state &|core |frontend|backend)/i.test(normalized.name)) return null;
  if (/\b(production saas|production platform|independent project|personal project)\b/i.test(normalized.name)) return null;
  const following = next ?? '';
  const nextNormalized = normalizeProjectTitleLine(following).name;
  const nextIsName =
    Boolean(following) &&
    !/^(goal|stack|technologies)\s*:/i.test(following) &&
    looksLikeProjectName(nextNormalized) &&
    nextNormalized.split(/\s+/).length <= 4 &&
    !following.includes(',');
  const bodyLike =
    !following ||
    nextIsName ||
    following.length > 42 ||
    /^(stack|technologies|goal)\s*:/i.test(following) ||
    isGithubOnlyLine(following) ||
    isBullet(following) ||
    Boolean(urlFrom(text)) ||
    Boolean(githubFrom(text));
  if (!bodyLike) return null;
  if (RANGE_RE.test(following) || YEAR_RANGE_RE.test(following)) return null;
  // Keep original title text so projectFromBlock can recover role (Owner, etc.).
  return { name: text.replace(/:$/, ''), rest: '' };
}

export function parseProjects(text: string, inSection = true): ResumeProject[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const projects: ResumeProject[] = [];
  let current: { name: string; lines: string[]; pendingUrl?: string | null } | null = null;
  let pendingUrl: string | null = null;

  const flush = () => {
    if (!current) return;
    const project = projectFromBlock(current.name, current.lines, inSection ? 0.62 : 0.5, current.pendingUrl);
    if (project) projects.push(project);
    current = null;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (isGithubOnlyLine(line) || domainOnlyLine(line)) {
      const link = githubFrom(line) ?? domainOnlyLine(line);
      if (link) {
        if (current) current.lines.push(line);
        else pendingUrl = link;
        continue;
      }
    }
    if (/^(independent|personal|academic)\s+project\b/i.test(cleanBullet(line))) {
      pendingUrl = urlFrom(line) ?? githubFrom(line) ?? pendingUrl;
      continue;
    }
    // Field-label lines belong to the current project body, never start a new one.
    if (/^(goal|stack|technologies|tech stack|tools)\s*:/i.test(cleanBullet(line))) {
      if (current) current.lines.push(line);
      continue;
    }
    if (isHeading(line) && !isProjectHeading(line)) {
      flush();
      if (inSection) break;
      continue;
    }
    const start = isProjectStart(line, lines[index + 1], inSection);
    if (start) {
      flush();
      const lineUrl = urlFrom(line) ?? githubFrom(line);
      current = { name: start.name, lines: start.rest ? [start.rest] : [], pendingUrl: lineUrl ?? pendingUrl };
      pendingUrl = null;
      continue;
    }
    if (current) current.lines.push(line);
  }
  flush();

  const seen = new Set<string>();
  return projects.filter((project) => {
    const key = project.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 24);
}

function projectSections(lines: string[]): string[] {
  const chunks: string[] = [];
  let collecting = false;
  let current: string[] = [];
  for (const line of lines) {
    if (isProjectHeading(line) || (isHeading(line) && /\bprojects?\b/i.test(line))) {
      if (current.length) chunks.push(current.join('\n'));
      collecting = true;
      current = [];
      continue;
    }
    if (collecting && isHeading(line) && !isProjectHeading(line)) {
      chunks.push(current.join('\n'));
      current = [];
      collecting = false;
      continue;
    }
    if (collecting) current.push(line);
  }
  if (current.length) chunks.push(current.join('\n'));
  return chunks;
}

function projectsFromExperience(text: string): ResumeProject[] {
  const found: ResumeProject[] = [];
  for (const line of text.split('\n')) {
    const labeled = line.match(/\bprojects?\s*[:\-]\s*(.+)$/i);
    if (!labeled) continue;
    const [rawName, ...rest] = labeled[1].split(/\s+[-–—]\s+/);
    const project = projectFromBlock(rawName.trim(), rest.length ? [rest.join(' - ')] : [labeled[1]], 0.48);
    if (project) found.push(project);
  }
  return found;
}

export function extractProjects(lines: string[], sections: ResumeSection[]): ResumeProject[] {
  const collected: ResumeProject[] = [];
  for (const chunk of projectSections(lines)) collected.push(...parseProjects(chunk, true));
  for (const section of sections.filter((item) => /project|portfolio/i.test(item.heading))) {
    collected.push(...parseProjects(section.text, true));
  }
  collected.push(...parseProjects(lines.join('\n'), false));
  const experience = sections.filter((section) => /experience|employment|work history/i.test(section.heading)).map((section) => section.text).join('\n');
  collected.push(...projectsFromExperience(experience || lines.join('\n')));

  const seen = new Set<string>();
  return collected.filter((project) => {
    const key = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function listFromSection(text: string): string[] {
  return text
    .split(/\n|,|•|·|;/)
    .map((item) => cleanBullet(item).replace(/^[\s\-–*]+|[\s.]+$/g, '').trim())
    .filter((item) => item.length > 1 && item.length < 120)
    .slice(0, 20);
}

function languageList(text: string): string[] {
  return listFromSection(text).filter((item) => {
    if (RANGE_RE.test(item) || YEAR_RANGE_RE.test(item) || /\bpresent\b/i.test(item)) return false;
    if (/\((native|bilingual|professional|fluent|working|conversational|basic|intermediate|advanced)[^)]*\)/i.test(item)) return true;
    return /^(english|hindi|punjabi|spanish|french|german|chinese|japanese|arabic|portuguese|bengali|tamil|telugu|marathi|urdu|gujarati|kannada|malayalam)\b/i.test(
      item,
    );
  });
}

function isContactLabel(value: string): boolean {
  return /^(location|address|phone|mobile|email|e-mail|linkedin|github|contact|contact profiles|contact and profiles|website|portfolio)$/i.test(
    value.trim(),
  );
}

function titleCaseName(value: string): string {
  if (value === value.toUpperCase() && /[A-Z]/.test(value)) {
    return value.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (part) => part.toUpperCase());
  }
  return value;
}

const NAME_BLOCK_RE =
  /\b(university|college|school|institute|academy|polytechnic|campus|faculty|department|courses?|curriculum|bachelor|master|diploma|phd|b\.?tech|m\.?tech|b\.?sc|m\.?sc|gpa|cgpa)\b/i;
const HEADLINE_BLOCK_RE =
  /\b(main courses?|coursework|relevant courses?|education|skills?|technologies|projects?|experience|summary|objective|contact|portfolio)\b/i;
const LOCATION_PROSE_RE =
  /\b(and|the|with|for|from|into|using|code|styles?|technology|technologies|software|systems?|applications?|responsible|developed|built|worked)\b/i;

function emailLocalTokens(email?: string | null): string[] {
  const local = email?.split('@')[0]?.toLowerCase() ?? '';
  if (!local) return [];
  return local
    .split(/[._+\-0-9]+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
}

function nameMatchesEmail(name: string, email?: string | null): boolean {
  const tokens = emailLocalTokens(email);
  if (!tokens.length) return false;
  const compact = name.toLowerCase().replace(/[^a-z]/g, '');
  const parts = name.toLowerCase().split(/\s+/).filter(Boolean);
  return tokens.some((token) => compact.includes(token) || parts.some((part) => part.startsWith(token) || token.startsWith(part)));
}

function usableName(value: string | null | undefined, email?: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed || trimmed.includes('@') || isContactLabel(trimmed) || isHeading(trimmed)) return null;
  const local = email?.split('@')[0]?.toLowerCase();
  if (local && trimmed.toLowerCase() === local) return null;
  if (/^i am\b/i.test(trimmed)) return null;
  if (NAME_BLOCK_RE.test(trimmed)) return null;
  if (/\b(portfolio|contact|skills|profile|resume|curriculum|experience|education|projects?)\b/i.test(trimmed)) return null;
  if (JOB_WORD_RE.test(trimmed)) return null;
  const words = trimmed.split(/\s+/);
  if (words.length < 2 || words.length > 4) return null;
  if (/\b(api|css|html|react|components?|toolkit|javascript|typescript)\b/i.test(trimmed)) return null;
  if (!/^[\p{L} .'-]+$/u.test(trimmed)) return null;
  return titleCaseName(trimmed);
}

function usableHeadline(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed || isContactLabel(trimmed) || isHeading(trimmed) || trimmed.includes('@')) return null;
  if (HEADLINE_BLOCK_RE.test(trimmed) && !JOB_WORD_RE.test(trimmed)) return null;
  if (NAME_BLOCK_RE.test(trimmed) && !JOB_WORD_RE.test(trimmed)) return null;
  // Reject table rows / date-bearing experience lines masquerading as titles.
  if (/[|]/.test(trimmed) || RANGE_RE.test(trimmed) || YEAR_RANGE_RE.test(trimmed)) return null;
  if (trimmed.length > 160) return null;
  return trimmed;
}

function usableLocation(value: string | null | undefined): string | null {
  const trimmed = value?.replace(/^(?:location|address)\s*[:\-]?\s*/i, '').trim() ?? '';
  if (!trimmed || isContactLabel(trimmed) || isHeading(trimmed) || trimmed.includes('@') || /\d{6,}/.test(trimmed)) return null;
  if (trimmed.length > 60) return null;
  if (/[.!?]/.test(trimmed.replace(/\bSt\.?\b/gi, 'St'))) return null;
  if (LOCATION_PROSE_RE.test(trimmed)) return null;
  if (/\b(them|upon|who|sellers?|buyers?|users?|follow|publishing|updates?|which|that|have|been|will|receive|newsfeed|platform|application)\b/i.test(trimmed)) {
    return null;
  }
  if (NAME_BLOCK_RE.test(trimmed) || HEADLINE_BLOCK_RE.test(trimmed)) return null;
  if (JOB_WORD_RE.test(trimmed)) return null;
  const cityState = /^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(trimmed);
  if (cityState) {
    const [left, right] = trimmed.split(',').map((part) => part.trim());
    if ((left?.split(/\s+/).length ?? 9) > 3 || (right?.split(/\s+/).length ?? 9) > 3) return null;
  } else if (trimmed.includes(',') || trimmed.split(/\s+/).length > 4) {
    return null;
  }
  return trimmed;
}

export function cleanSummary(text: string | null | undefined): string | null {
  if (!text) return null;
  const cleaned = text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, ' ')
    .replace(/\+?\d[\d\s().-]{7,18}\d/g, ' ')
    .replace(/(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com)\/\S+/gi, ' ')
    .replace(/\b(?:location|phone|email|linkedin|github|contact(?:\s+profiles)?)\b\s*[:\-]?\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || isContactLabel(cleaned) || isHeading(cleaned)) return null;
  if (/@|linkedin\.com|github\.com/i.test(cleaned)) return null;
  return cleaned.slice(0, 2000);
}

/** Expand early pipe-separated header rows into searchable fragments without dropping later lines. */
function withPipeFragments(lines: string[]): Array<{ line: string; index: number }> {
  const out: Array<{ line: string; index: number }> = [];
  for (const [index, line] of lines.entries()) {
    out.push({ line, index });
    if (index < 8 && line.includes('|')) {
      for (const part of line.split('|').map((piece) => piece.trim()).filter(Boolean)) {
        out.push({ line: part, index });
      }
    }
  }
  return out;
}

function headerInfo(lines: string[], email?: string | null) {
  const contactish = (line: string) =>
    /@|https?:|www\.|linkedin|github|\bin\/[a-z0-9_-]+|\d{7,}/i.test(line) || line.length > 120 || isContactLabel(line);
  const emailIndex = email ? lines.findIndex((line) => line.toLowerCase().includes(email.toLowerCase())) : -1;
  const firstHeading = lines.findIndex((line) => isHeading(line));
  const searchLines = withPipeFragments(lines);
  let blocked = false;
  const named = searchLines
    .map(({ line, index }) => {
      if (isHeading(line)) {
        blocked = /skill|competenc|tools|education|experience|project|summary|objective|award|certif/i.test(line);
      }
      if (blocked) return { line: line.trim(), index, name: null as string | null };
      return { line: line.trim(), index, name: usableName(line, email) };
    })
    .filter((item): item is { line: string; index: number; name: string } => Boolean(item.name));
  named.sort((a, b) => {
    const score = (item: { line: string; index: number; name: string }) => {
      let value = 0;
      if (item.index < 12) value += 6;
      else if (item.index < 25) value += 2;
      if (firstHeading < 0 || item.index < firstHeading) value += 8;
      if (emailIndex >= 0) value += Math.max(0, 10 - Math.abs(item.index - emailIndex));
      if (nameMatchesEmail(item.name, email)) value += 12;
      if (item.line === item.line.toUpperCase()) value += 1;
      // Prefer typical person names (2–3 words) over long institutional phrases.
      value += Math.max(0, 4 - Math.abs(item.line.split(/\s+/).length - 2));
      return value;
    };
    return score(b) - score(a);
  });
  const chosen = named[0] ?? null;
  const nameIndex = chosen?.index ?? -1;
  const nearbyBase = nameIndex >= 0 ? lines.slice(nameIndex, nameIndex + 6) : lines.slice(0, 6);
  const nearby = withPipeFragments(nearbyBase).map((item) => item.line);
  const headline =
    nearby.find((line) => usableHeadline(line) && !contactish(line) && (JOB_WORD_RE.test(line) || line.includes('·'))) ??
    lines.find((line) => usableHeadline(line) && !contactish(line) && JOB_WORD_RE.test(line) && line.length <= 120 && !line.includes(',')) ??
    null;
  const labeled = lines.find((line) => /^(?:location|address)\s*[:\-]/i.test(line));
  const labeledIndex = lines.findIndex((line) => /^location$/i.test(line.trim()));
  const cityStateLine = searchLines
    .map((item) => item.line)
    .find(
      (line) =>
        /^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(line.trim()) &&
        !contactish(line) &&
        line.length < 60 &&
        usableLocation(line),
    );
  const location =
    usableLocation(cityStateLine ?? null) ??
    usableLocation(labeled ?? null) ??
    (labeledIndex >= 0 ? usableLocation(lines[labeledIndex + 1]) : null);
  return {
    fullName: clip(chosen?.name ?? null, 120),
    headline: clip(usableHeadline(headline), 160),
    location: clip(location, 120),
  };
}

function monthIndex(label: string | null | undefined, fallback: string | null | undefined, end: boolean): number | null {
  if (label && /present|current|now/i.test(label)) {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth();
  }
  const source = label || fallback;
  if (!source) return null;
  const parsed = parsePoint(source);
  const year = Number((parsed.label ?? source).match(/(?:19|20)\d{2}/)?.[0]);
  if (!year) return null;
  if (parsed.precision === 'year') return year * 12 + (end ? 11 : 0);
  if (parsed.date) {
    const month = Number(parsed.date.slice(5, 7));
    return year * 12 + (month - 1);
  }
  const monthName = (parsed.label ?? source).match(new RegExp(MONTH, 'i'))?.[0];
  if (monthName) return year * 12 + (monthNumber(monthName) - 1);
  return year * 12 + (end ? 11 : 0);
}

export function totalExperienceMonths(experiences: ResumeExperience[]): number | null {
  const ranges = experiences
    .map((item) => {
      const start = monthIndex(item.start_label, item.start_date, false);
      const end = item.is_current ? monthIndex('Present', null, true) : monthIndex(item.end_label, item.end_date, true);
      if (start == null || end == null || end < start) return null;
      return { start, end };
    })
    .filter((item): item is { start: number; end: number } => Boolean(item))
    .sort((a, b) => a.start - b.start);
  if (!ranges.length) return null;
  const merged: Array<{ start: number; end: number }> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end + 1) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  return merged.reduce((sum, range) => sum + (range.end - range.start + 1), 0);
}

function safe<T>(label: string, run: () => T, fallback: T, warnings: string[]): T {
  try {
    return run();
  } catch {
    warnings.push(`${label} could not be fully read. Other sections were kept.`);
    return fallback;
  }
}

export function parseResume(lines: string[], pages: number): ResumeExtraction {
  const warnings: string[] = [];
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
    .map((m) => m[1].replace(/[).,;]+$/, ''))
    .filter((u) => !u.includes('@') && !(email && email.toLowerCase().endsWith(u.toLowerCase())));

  const linkedinFromUrl = urls.find((u) => /linkedin\.com\/(?:in|pub)\//i.test(u)) ?? null;
  const linkedinHandle = text.match(/\bin\/([a-z0-9_-]{2,40})\b/i)?.[1] ?? null;
  const linkedin =
    linkedinFromUrl ??
    (linkedinHandle && !/^(api|www|app|share|feed)$/i.test(linkedinHandle) ? `linkedin.com/in/${linkedinHandle}` : null);

  const githubCandidates = urls.filter((u) => /github\.com\//i.test(u));
  const githubProfile = githubCandidates.find((u) => {
    const path = u.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/^github\.com\//i, '');
    const segments = path.split('/').filter(Boolean);
    return segments.length === 1 && !/^(features|topics|collections|marketplace|orgs|settings|login|signup)$/i.test(segments[0]);
  });
  const github = githubProfile ?? githubCandidates.find((u) => !/github\.com\/[^/]+\/[^/]+/i.test(u)) ?? null;

  const sections: ResumeSection[] = [];
  let current: ResumeSection | null = null;
  const preamble: string[] = [];
  for (const line of lines) {
    if (isHeading(line)) {
      current = { heading: titleCase(line), text: '' };
      sections.push(current);
    } else if (current) {
      current.text = current.text ? `${current.text}\n${line}` : line;
    } else {
      preamble.push(line);
    }
  }
  if (preamble.length) sections.unshift({ heading: 'Header', text: preamble.join('\n') });
  const nonEmpty = sections.filter((s) => s.text.trim() || /project/i.test(s.heading));
  const skillSection = nonEmpty.filter((s) => /skill|competenc|tools/i.test(s.heading));
  const skills = safe('Skills', () => splitSkills(skillSection.map((s) => s.text).join('\n')), [], warnings);

  const contactText = `${preamble.join('\n')}\n${sectionText({ sections: nonEmpty } as ResumeExtraction, /contact|profile|header/i)}`;
  const websiteCandidate = urls.find(
    (u) =>
      !/linkedin\.com|github\.com/i.test(u) &&
      (/^(https?:\/\/|www\.)/i.test(u) || /\.(dev|io|me|app|com|in|net|org)(\/|$)/i.test(u)) &&
      contactText.toLowerCase().includes(u.toLowerCase().replace(/^https?:\/\//, '')),
  );
  const portfolio = urls.find((u) => /portfolio/i.test(u)) ?? null;
  const otherLinks = urls
    .filter((u) => u !== linkedin && u !== github && u !== websiteCandidate && u !== portfolio)
    .filter((u) => contactText.toLowerCase().includes(u.toLowerCase().replace(/^https?:\/\//, '')))
    .slice(0, 8)
    .map(withProtocol);

  const extracted: ResumeExtraction = {
    email,
    phone,
    links: {
      linkedin: linkedin ? withProtocol(linkedin) : null,
      github: github ? withProtocol(github) : null,
      website: websiteCandidate ? withProtocol(websiteCandidate) : null,
    },
    skills,
    sections: nonEmpty,
    pages,
    characters: text.length,
  };

  const structured = structureResume(extracted, lines, warnings);
  const projectOutcome =
    structured.projects.length === 0
      ? 'none'
      : structured.projects.some((project) => project.needs_details)
        ? 'partial'
        : 'found';

  const combined: ResumeExtraction = {
    ...extracted,
    ...structured,
    certifications: safe('Certifications', () => listFromSection(sectionText(extracted, /certif|licen/i)), [], warnings),
    languages: safe('Languages', () => languageList(sectionText(extracted, /language/i)), [], warnings),
    awards: safe('Awards', () => listFromSection(sectionText(extracted, /award|honor|honour|achievement/i)), [], warnings),
    portfolio_url: portfolio ? withProtocol(portfolio) : null,
    other_links: otherLinks,
    total_experience_months: totalExperienceMonths(structured.experiences),
    project_outcome: projectOutcome,
    warnings,
    source_lines: lines.slice(0, 400),
  };
  // Prefer blank over wrong for personal fields shown in review.
  return sanitizeExtraction(combined, lines);
}

export function structureResume(data: ResumeExtraction, lines?: string[], warnings: string[] = []): {
  fullName: string | null;
  headline: string | null;
  location: string | null;
  summary: string | null;
  experiences: ResumeExperience[];
  education: ResumeEducation[];
  projects: ResumeProject[];
  current_company: string | null;
  current_title: string | null;
} {
  const header = lines ? headerInfo(lines, data.email) : { fullName: data.fullName ?? null, headline: data.headline ?? null, location: data.location ?? null };
  const experiences = safe(
    'Experience',
    () => {
      const fromSection = parseExperiences(sectionText(data, /experience|employment|work history/i));
      const source = lines ?? data.source_lines ?? [];
      const fromAll = parseExperiences(source.join('\n')).filter(
        (item) => (item.start_label || item.start_date) && (JOB_WORD_RE.test(item.title) || JOB_WORD_RE.test(item.company)),
      );
      const merged = [...fromSection];
      for (const item of fromAll) {
        if (!merged.some((row) => row.title === item.title && row.company.endsWith(item.company.slice(-12)))) merged.push(item);
      }
      return merged.length ? merged : fromSection;
    },
    data.experiences ?? [],
    warnings,
  );
  const education = safe(
    'Education',
    () => {
      const fromSection = parseEducation(sectionText(data, /education|academic/i));
      if (fromSection.length) return fromSection;
      return parseEducation(data.sections.map((section) => section.text).join('\n'));
    },
    data.education ?? [],
    warnings,
  );
  const projects = safe(
    'Projects',
    () => {
      const sourceLines = lines ?? data.source_lines ?? data.sections.flatMap((section) => [section.heading, ...section.text.split('\n')]);
      const found = extractProjects(sourceLines, data.sections);
      if (found.length) return found;
      return parseProjects(sectionText(data, /project|portfolio/i), true);
    },
    data.projects ?? [],
    warnings,
  );
  const current = experiences.find((item) => item.is_current) ?? experiences[0] ?? null;
  const sectionSummary = data.sections
    .filter((section) => /summary|about|objective/i.test(section.heading) && !/contact|profile/i.test(section.heading))
    .map((section) => section.text)
    .join('\n');
  const profileSummary = data.sections
    .filter((section) => /^profile$/i.test(section.heading.trim()) || /^about me$/i.test(section.heading.trim()))
    .map((section) => section.text)
    .join('\n');
  // Only take summary from explicit summary/about sections — not inferred prose near a guessed headline.
  const summary = cleanSummary(sectionSummary || profileSummary || data.summary || null);
  const roleTitle =
    usableHeadline(current?.title) && JOB_WORD_RE.test(current?.title ?? '') ? usableHeadline(current?.title) : null;
  return {
    fullName: usableName(header.fullName, data.email) ?? usableName(data.fullName, data.email),
    // Prefer header headline; only fall back to a clear job-title from experience (never education crumbs).
    headline: usableHeadline(header.headline) ?? usableHeadline(data.headline) ?? roleTitle,
    // Never borrow experience meta as personal location — that caused prose fragments in review.
    location: usableLocation(header.location) ?? usableLocation(data.location),
    summary,
    experiences,
    education,
    projects: projects
      .map((project) => {
        const separated = separateProjectIdentity(project.name, project.url);
        return { ...project, name: separated.name, url: separated.url };
      })
      .filter((project) => project.name.trim() && !looksLikeDomainName(project.name)),
    current_company: current?.company ?? null,
    current_title: current?.title ?? null,
  };
}
