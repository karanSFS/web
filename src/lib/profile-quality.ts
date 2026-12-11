const HEADING_VALUE =
  /^(location|address|phone|mobile|email|e-mail|linkedin|github|contact|contact profiles|summary|profile|headline|skills|experience|education|projects?|languages)$/i;

export function emailLocalPart(email?: string | null): string {
  return email?.split('@')[0]?.trim().toLowerCase() ?? '';
}

export function looksLikeHeadingValue(value?: string | null): boolean {
  return HEADING_VALUE.test(value?.trim() ?? '');
}

export function generatedName(value?: string | null, email?: string | null): boolean {
  const text = value?.trim() ?? '';
  if (!text) return true;
  const local = emailLocalPart(email);
  return Boolean(local && text.toLowerCase() === local) || looksLikeHeadingValue(text) || text.includes('@');
}

export function meaningfulName(value?: string | null, email?: string | null): boolean {
  const text = value?.trim() ?? '';
  if (text.length < 2 || generatedName(text, email)) return false;
  return /\p{L}/u.test(text);
}

export function meaningfulHeadline(value?: string | null): boolean {
  const text = value?.trim() ?? '';
  return text.length >= 2 && !looksLikeHeadingValue(text) && !text.includes('@');
}

export function meaningfulLocation(value?: string | null): boolean {
  const text = value?.trim() ?? '';
  return text.length >= 2 && !looksLikeHeadingValue(text) && !text.includes('@') && !/^\d+$/.test(text);
}

export function meaningfulSummary(value?: string | null): boolean {
  const text = value?.trim() ?? '';
  if (text.length < 24 || looksLikeHeadingValue(text)) return false;
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) return false;
  if (/linkedin\.com|github\.com/i.test(text)) return false;
  if (/\+?\d[\d\s().-]{8,}\d/.test(text)) return false;
  return true;
}

export function displayFirstName(
  profile: { first_name?: string | null; full_name?: string | null; email?: string | null } | null,
  email?: string | null,
): string {
  const accountEmail = email ?? profile?.email ?? null;
  if (meaningfulName(profile?.first_name, accountEmail)) return profile!.first_name!.trim();
  const fromFull = profile?.full_name?.trim().split(/\s+/)[0];
  if (meaningfulName(fromFull, accountEmail)) return fromFull!;
  return 'there';
}
