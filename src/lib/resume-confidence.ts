import type { ResumeExtraction } from '@/lib/database.types';

export type FieldConfidence = 'high' | 'medium' | 'low';

const NAME_BLOCK_RE =
  /\b(university|college|school|institute|academy|polytechnic|campus|faculty|department|courses?|curriculum|bachelor|master|diploma|phd|b\.?tech|m\.?tech|b\.?sc|m\.?sc|gpa|cgpa|networks?|operating systems?|computer science|information technology|main courses?|location|email|phone|skills?|summary|objective|experience|education|projects?)\b/i;
const HEADLINE_BLOCK_RE =
  /\b(main courses?|coursework|relevant courses?|education|skills?|technologies|projects?|experience|summary|objective|contact|portfolio)\b/i;
const LOCATION_PROSE_RE =
  /\b(and|the|with|for|from|into|using|code|styles?|technology|technologies|software|systems?|applications?|responsible|developed|built|worked)\b/i;
const JOB_WORD_RE =
  /\b(developer|engineer|intern|manager|designer|analyst|consultant|architect|specialist|lead|director|officer|contributor|founder|researcher)\b/i;

function norm(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** True when the candidate value is literally supported by resume text (grounding). */
export function groundedInSource(source: string, value: string | null | undefined, minChars = 3): boolean {
  if (!value?.trim()) return false;
  const hay = norm(source);
  const candidates = [
    value.trim(),
    // Resumes often omit https:// — still treat the bare host/path as grounded.
    value.replace(/^https?:\/\//i, '').replace(/^www\./i, '').trim(),
  ].filter(Boolean);
  const compactHay = compact(source);

  for (const candidate of candidates) {
    const needle = norm(candidate).slice(0, 120);
    if (needle.length < minChars) continue;
    if (hay.includes(needle)) return true;
    const compactNeedle = compact(candidate).slice(0, 80);
    if (compactNeedle.length >= 6 && compactHay.includes(compactNeedle)) return true;
    const words = needle.split(' ').filter((w) => w.length > 2);
    if (words.length >= 2 && words.every((w) => hay.includes(w))) return true;
  }
  return false;
}

function emailLocalTokens(email?: string | null): string[] {
  const local = email?.split('@')[0]?.toLowerCase() ?? '';
  if (!local) return [];
  return local
    .split(/[._+\-0-9]+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
}

export function nameMatchesEmail(name: string, email?: string | null): boolean {
  const tokens = emailLocalTokens(email);
  if (!tokens.length) return false;
  const compactName = compact(name);
  const parts = name.toLowerCase().split(/\s+/).filter(Boolean);
  return tokens.some(
    (token) => compactName.includes(token) || parts.some((part) => part.startsWith(token) || token.startsWith(part)),
  );
}

export function scoreFullName(value: string | null | undefined, source: string, email?: string | null): FieldConfidence | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed || NAME_BLOCK_RE.test(trimmed)) return null;
  const words = trimmed.split(/\s+/);
  if (words.length < 2 || words.length > 4) return null;
  if (!/^[\p{L} .'-]+$/u.test(trimmed)) return null;
  if (!groundedInSource(source, trimmed)) return null;
  if (nameMatchesEmail(trimmed, email)) return 'high';
  const head = source.split('\n').slice(0, 18).join('\n');
  if (groundedInSource(head, trimmed)) return 'high';
  return 'medium';
}

export function scoreHeadline(value: string | null | undefined, source: string): FieldConfidence | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed || trimmed.length > 120) return null;
  if (HEADLINE_BLOCK_RE.test(trimmed) && !JOB_WORD_RE.test(trimmed)) return null;
  if (NAME_BLOCK_RE.test(trimmed) && !JOB_WORD_RE.test(trimmed)) return null;
  if (!JOB_WORD_RE.test(trimmed) && !trimmed.includes('·')) return null;
  if (!groundedInSource(source, trimmed)) return null;
  return JOB_WORD_RE.test(trimmed) ? 'high' : 'medium';
}

export function scoreLocation(value: string | null | undefined, source: string): FieldConfidence | null {
  const trimmed = value?.replace(/^(?:location|address)\s*[:\-]?\s*/i, '').trim() ?? '';
  if (!trimmed || trimmed.length > 60) return null;
  // Sentence fragments / resume prose must never become a location (even if grounded).
  if (/[.!?]/.test(trimmed.replace(/\bSt\.?\b/gi, 'St')) || LOCATION_PROSE_RE.test(trimmed)) return null;
  if (/\b(them|upon|who|sellers?|buyers?|users?|follow|publishing|updates?|which|that|have|been|will|receive|newsfeed|platform|application)\b/i.test(trimmed)) {
    return null;
  }
  if (NAME_BLOCK_RE.test(trimmed) || HEADLINE_BLOCK_RE.test(trimmed)) return null;
  // "Engineer, Contoso" looks like City, State — reject role/company pairs.
  if (JOB_WORD_RE.test(trimmed)) return null;
  const cityState = /^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(trimmed);
  if (cityState) {
    const [left, right] = trimmed.split(',').map((part) => part.trim());
    if ((left?.split(/\s+/).length ?? 9) > 3 || (right?.split(/\s+/).length ?? 9) > 3) return null;
  } else if (trimmed.split(/\s+/).length > 4) {
    return null;
  }
  if (!groundedInSource(source, trimmed)) return null;
  return cityState ? 'high' : 'medium';
}

export function scoreSummary(value: string | null | undefined, source: string): FieldConfidence | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed || trimmed.length < 40) return null;
  if (/@|linkedin\.com|github\.com/i.test(trimmed)) return null;
  const snippet = trimmed.slice(0, 60);
  if (!groundedInSource(source, snippet, 12)) return null;
  return trimmed.length >= 80 ? 'high' : 'medium';
}

export function scoreUrl(value: string | null | undefined, source: string, kind: 'linkedin' | 'github' | 'website'): FieldConfidence | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return null;
  const bare = trimmed.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  if (kind === 'github') {
    const path = bare.replace(/^www\./i, '').replace(/^github\.com\//i, '');
    const segments = path.split('/').filter(Boolean);
    if (segments.length !== 1) return null;
  }
  if (kind === 'linkedin' && !/linkedin\.com\/(?:in|pub)\//i.test(bare) && !groundedInSource(source, bare.split('/').pop() ?? '')) {
    return null;
  }
  if (!groundedInSource(source, bare) && !groundedInSource(source, bare.replace(/^www\./, ''))) {
    // Allow constructed linkedin.com/in/{handle} when handle appears as in/handle
    if (kind === 'linkedin') {
      const handle = bare.match(/linkedin\.com\/(?:in|pub)\/([^/?#]+)/i)?.[1];
      if (handle && (groundedInSource(source, `in/${handle}`) || groundedInSource(source, handle))) return 'high';
    }
    return null;
  }
  return 'high';
}

/**
 * Drop personal fields that are not confidently grounded.
 * Prefer blank over wrong — better UX than hallucinated review values.
 */
export function sanitizeExtraction(extracted: ResumeExtraction, lines?: string[]): ResumeExtraction {
  const source = (lines ?? extracted.source_lines ?? []).join('\n') || extracted.sections.map((s) => `${s.heading}\n${s.text}`).join('\n');
  const warnings = [...(extracted.warnings ?? [])];
  let dropped = 0;

  const keep = <T,>(value: T | null | undefined, confidence: FieldConfidence | null): T | null => {
    if (value == null || value === '') return null;
    if (!confidence || confidence === 'low') {
      dropped += 1;
      return null;
    }
    return value;
  };

  const fullName = keep(extracted.fullName ?? null, scoreFullName(extracted.fullName, source, extracted.email));
  const headline = keep(extracted.headline ?? null, scoreHeadline(extracted.headline, source));
  // Do not promote current_title into headline unless it scores.
  const currentTitle = keep(extracted.current_title ?? null, scoreHeadline(extracted.current_title, source));
  const location = keep(extracted.location ?? null, scoreLocation(extracted.location, source));
  const summary = keep(extracted.summary ?? null, scoreSummary(extracted.summary, source));

  const linkedin = keep(extracted.links.linkedin, scoreUrl(extracted.links.linkedin, source, 'linkedin'));
  const github = keep(extracted.links.github, scoreUrl(extracted.links.github, source, 'github'));
  const website = keep(extracted.links.website, scoreUrl(extracted.links.website, source, 'website'));
  const portfolio = keep(extracted.portfolio_url ?? null, scoreUrl(extracted.portfolio_url, source, 'website'));

  if (dropped > 0) {
    const note =
      'Some personal details were left blank because they were not clear enough on the document. Fill them in during review instead of guessing.';
    if (!warnings.some((w) => w.includes('left blank'))) warnings.push(note);
  }

  return {
    ...extracted,
    fullName,
    headline: headline ?? currentTitle,
    location,
    summary,
    portfolio_url: portfolio,
    links: { linkedin, github, website },
    warnings: warnings.slice(0, 20),
  };
}

export function personalFieldStatus(
  key: string,
  value: string | null | undefined,
  sourceLines: string[] | undefined,
  email?: string | null,
): 'extracted' | 'needs_review' | 'missing_details' {
  if (!value?.trim()) return 'missing_details';
  const source = (sourceLines ?? []).join('\n');
  let confidence: FieldConfidence | null = 'medium';
  if (key === 'full_name') confidence = scoreFullName(value, source, email);
  else if (key === 'headline') confidence = scoreHeadline(value, source);
  else if (key === 'location') confidence = scoreLocation(value, source);
  else if (key === 'summary') confidence = scoreSummary(value, source);
  else if (key === 'linkedin_url') confidence = scoreUrl(value, source, 'linkedin');
  else if (key === 'github_url') confidence = scoreUrl(value, source, 'github');
  else if (key === 'website_url' || key === 'portfolio_url') confidence = scoreUrl(value, source, 'website');
  else if (key === 'email' || key === 'phone') confidence = groundedInSource(source, value) ? 'high' : 'medium';
  if (!confidence) return 'missing_details';
  if (confidence === 'medium') return 'needs_review';
  return 'extracted';
}
