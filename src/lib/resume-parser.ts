import type {
  ResumeEducation,
  ResumeExperience,
  ResumeExtraction,
  ResumeProject,
  ResumeSection,
} from '@/lib/database.types';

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

  const extracted: ResumeExtraction = {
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
  return { ...extracted, ...structureResume(extracted, lines) };
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const POINT = `(?:${MONTH}\\s+)?(?:19|20)\\d{2}|(?:0?[1-9]|1[0-2])[\\/.-](?:19|20)\\d{2}`;
const RANGE_RE = new RegExp(`(${POINT})\\s*(?:[-–—]|to)\\s*(${POINT}|present|current|now)`, 'i');
const DEGREE_RE =
  /\b(b\.?\s?tech|b\.?\s?e\.?|b\.?\s?sc|b\.?\s?a\.?|bachelor(?:'s)?|m\.?\s?tech|m\.?\s?sc|m\.?\s?a\.?|master(?:'s)?|mba|ph\.?d|doctorate|diploma|associate|high school|intermediate|senior secondary|secondary)\b/i;
const SCHOOL_RE = /\b(university|college|institute|school|academy|polytechnic|iit|nit|iiit)\b/i;
const EMPLOYMENT_RE = /\b(full[-\s]?time|part[-\s]?time|internship|intern|contract|freelance|self[-\s]?employed)\b/i;
const BULLET_RE = /^[\s]*[•●▪◦‣·\-*–]\s+/;

function monthNumber(token: string): number {
  return MONTHS[token.toLowerCase().replace(/\.$/, '')] ?? 1;
}

function parsePoint(raw: string): string | null {
  const t = raw.trim().toLowerCase().replace(/\.$/, '');
  const slash = t.match(/^(0?[1-9]|1[0-2])[\/.-]((?:19|20)\d{2})$/);
  if (slash) return `${slash[2]}-${slash[1].padStart(2, '0')}-01`;
  const yearOnly = t.match(/^((?:19|20)\d{2})$/);
  if (yearOnly) return `${yearOnly[1]}-01-01`;
  const my = t.match(new RegExp(`^(${MONTH})\\s+((?:19|20)\\d{2})$`, 'i'));
  if (my) return `${my[2]}-${String(monthNumber(my[1])).padStart(2, '0')}-01`;
  return null;
}

function datesFrom(line: string): { start_date: string | null; end_date: string | null; is_current: boolean } | null {
  const match = line.match(RANGE_RE);
  if (!match) return null;
  const current = /^(present|current|now)$/i.test(match[2]);
  return {
    start_date: parsePoint(match[1]),
    end_date: current ? null : parsePoint(match[2]),
    is_current: current,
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
    .map((part) => part.replace(RANGE_RE, '').replace(EMPLOYMENT_RE, '').trim())
    .filter((part) => part && !datesFrom(part));
}

function metaFrom(line: string): { location: string | null; employment_type: string | null } {
  const parts = line.split(/\s*[|·]\s*/).map((part) => part.trim());
  let location: string | null = null;
  let employment_type: string | null = null;
  for (const part of parts) {
    const type = part.match(EMPLOYMENT_RE)?.[0];
    if (type) employment_type = type.replace(/\s+/g, '-');
    else if (part && !RANGE_RE.test(part) && part.length < 60 && !/,/.test(part) === false || (part.length < 40 && !/\d{4}/.test(part) && !RANGE_RE.test(part))) {
      if (!RANGE_RE.test(part) && !EMPLOYMENT_RE.test(part) && part.length > 1 && part.length < 60) location = part;
    }
  }
  return { location, employment_type };
}

function parseExperiences(text: string): ResumeExperience[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const dateIndexes = lines.map((line, index) => (RANGE_RE.test(line) ? index : -1)).filter((index) => index >= 0);
  const out: ResumeExperience[] = [];

  dateIndexes.forEach((dateIndex, order) => {
    const prevDate = order === 0 ? -1 : dateIndexes[order - 1];
    const nextDate = dateIndexes[order + 1] ?? lines.length;
    const header: string[] = [];
    for (let i = dateIndex; i >= Math.max(prevDate + 1, dateIndex - 3); i -= 1) {
      const line = lines[i];
      if (i !== dateIndex && (isBullet(line) || RANGE_RE.test(line))) break;
      const withoutDate = line.replace(RANGE_RE, '').replace(/^[\s,|·\-–—]+|[\s,|·\-–—]+$/g, '').trim();
      if (withoutDate) header.unshift(withoutDate);
      if (i !== dateIndex && header.length >= 3) break;
    }
    const parts = header.flatMap(splitHeader);
    const title = clip(parts[0], 160);
    const company = clip(parts[1] ?? parts[0], 160);
    if (!title || !company || parts.length < 2 && !header.join(' ').includes(',')) {
      if (!title) return;
    }
    if (!title || !company) return;
    if (parts.length < 2) return;

    const dates = datesFrom(lines[dateIndex])!;
    const meta = metaFrom(lines[dateIndex]);
    const body = lines.slice(dateIndex + 1, nextDate).filter((line, index, all) => {
      const upcoming = dateIndexes[order + 1];
      if (upcoming == null) return true;
      const headerStart = Math.max(dateIndex + 1, upcoming - 3);
      return dateIndex + 1 + index < headerStart || isBullet(line) || index < all.length;
    });
    const contentEnd = nextDate === lines.length ? lines.length : Math.max(dateIndex + 1, nextDate - 3);
    const content = lines.slice(dateIndex + 1, contentEnd);
    const highlights = content.filter(isBullet).map(cleanBullet).filter(Boolean);
    const description = content.filter((line) => !isBullet(line)).join(' ');
    void body;
    out.push({
      title: title.slice(0, 160),
      company: company.slice(0, 160),
      location: clip(meta.location ?? (parts[2] && parts[2].length < 60 ? parts[2] : null), 120),
      employment_type: clip(meta.employment_type, 40),
      start_date: dates.start_date,
      end_date: dates.end_date,
      is_current: dates.is_current,
      description: clip(description, 4000),
      highlights: highlights.length ? highlights.join('\n').slice(0, 4000) : null,
    });
  });

  return out.slice(0, 20);
}

function parseEducation(text: string): ResumeEducation[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const out: ResumeEducation[] = [];
  const used = new Set<number>();

  const push = (chunk: string[], dates: { start_date: string | null; end_date: string | null } | null) => {
    const joined = chunk.join(', ');
    const degreeLine = chunk.find((line) => DEGREE_RE.test(line)) ?? chunk[0];
    const schoolLine =
      chunk.find((line) => SCHOOL_RE.test(line)) ??
      chunk.find((line) => line !== degreeLine && !DEGREE_RE.test(line) && !RANGE_RE.test(line)) ??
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
        .trim() || null;
    const gpa = joined.match(/(?:cgpa|gpa|percentage|score)\s*[:\-]?\s*([0-9]+(?:\.[0-9]+)?\s*%?)/i)?.[1] ?? null;
    out.push({
      school,
      degree: clip(degreeMatch?.[0] ?? degreeLine, 120),
      field_of_study: clip(field && field.length < 80 ? field : null, 120),
      location: null,
      start_date: dates?.start_date ?? null,
      end_date: dates?.end_date ?? null,
      gpa: clip(gpa, 20),
      highlights: clip(chunk.filter(isBullet).map(cleanBullet).join('\n'), 2000),
    });
  };

  lines.forEach((line, index) => {
    if (used.has(index)) return;
    if (!DEGREE_RE.test(line) && !SCHOOL_RE.test(line)) return;
    const chunk = [line];
    used.add(index);
    for (let j = index + 1; j < Math.min(lines.length, index + 4); j += 1) {
      if (DEGREE_RE.test(lines[j]) && j !== index + 1 && DEGREE_RE.test(line)) break;
      if (DEGREE_RE.test(lines[j]) && !DEGREE_RE.test(line) && j > index + 1) break;
      chunk.push(lines[j]);
      used.add(j);
      if (RANGE_RE.test(lines[j]) && chunk.length > 1) break;
    }
    const dateLine = chunk.find((item) => RANGE_RE.test(item));
    const dates = dateLine ? datesFrom(dateLine) : null;
    push(chunk, dates);
  });

  return out.slice(0, 12);
}

function parseProjects(text: string): ResumeProject[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const blocks: string[][] = [];
  for (const line of lines) {
    if (!isBullet(line) && line.length < 90 && !/^https?:/i.test(line)) blocks.push([line]);
    else if (blocks.length) blocks[blocks.length - 1].push(line);
  }
  return blocks
    .map((block) => {
      const head = block[0];
      const [namePart, techPart] = head.split(/\s*[|–—]\s*/);
      const name = clip(namePart.replace(/:$/, ''), 160);
      const body = block.slice(1).map((line) => cleanBullet(line) || line).join(' ');
      const techSource = `${techPart ?? ''} ${body.match(/technolog(?:y|ies)\s*[:\-]\s*([^.]+)/i)?.[1] ?? ''}`;
      const technologies = techSource
        .split(/[,/|]/)
        .map((item) => item.trim())
        .filter((item) => item.length > 1 && item.length < 32)
        .slice(0, 12);
      const url = block.join(' ').match(/https?:\/\/[^\s)]+/)?.[0] ?? null;
      return {
        name: name ?? '',
        role: null,
        summary: clip(body || head, 2000),
        technologies,
        url,
      };
    })
    .filter((project) => project.name.length > 1)
    .slice(0, 20);
}

function headerInfo(lines: string[]) {
  const header: string[] = [];
  for (const line of lines) {
    if (isHeading(line)) break;
    header.push(line);
  }
  const contactish = (line: string) =>
    /@|https?:|www\.|linkedin|github|\d{7,}/i.test(line) || line.length > 80;
  const nameLine = header.find((line) => {
    const words = line.split(/\s+/);
    return words.length >= 2 && words.length <= 5 && /^[\p{L} .'-]+$/u.test(line) && !contactish(line);
  });
  const nameIndex = nameLine ? header.indexOf(nameLine) : -1;
  const headline = header
    .slice(nameIndex + 1)
    .find((line) => !contactish(line) && line.length <= 80 && !line.includes(','));
  const location = header.find(
    (line) => /^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(line) && !contactish(line) && line.length < 60,
  );
  return {
    fullName: clip(nameLine, 120),
    headline: clip(headline, 160),
    location: clip(location, 120),
  };
}

export function structureResume(data: ResumeExtraction, lines?: string[]): {
  fullName: string | null;
  headline: string | null;
  location: string | null;
  summary: string | null;
  experiences: ResumeExperience[];
  education: ResumeEducation[];
  projects: ResumeProject[];
} {
  const header = lines ? headerInfo(lines) : { fullName: data.fullName ?? null, headline: data.headline ?? null, location: data.location ?? null };
  const experiences = parseExperiences(sectionText(data, /experience|employment|work history/i));
  const currentLocation = experiences.find((item) => item.is_current)?.location ?? experiences[0]?.location ?? null;
  return {
    fullName: header.fullName ?? data.fullName ?? null,
    headline: header.headline ?? data.headline ?? experiences[0]?.title ?? null,
    location: header.location ?? data.location ?? currentLocation,
    summary: clip(sectionText(data, /summary|profile|about|objective/i), 2000),
    experiences,
    education: parseEducation(sectionText(data, /education|academic/i)),
    projects: parseProjects(sectionText(data, /project/i)),
  };
}
