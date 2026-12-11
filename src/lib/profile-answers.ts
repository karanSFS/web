export type ProfileFacts = {
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  headline: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  website_url: string | null;
  portfolio_url: string | null;
  work_authorization: string | null;
};

export type ProfileAnswer = { label: string; answer: string };

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9+@.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fullName(profile: ProfileFacts) {
  return (profile.full_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ')).trim();
}

function firstName(profile: ProfileFacts) {
  if (profile.first_name?.trim()) return profile.first_name.trim();
  return fullName(profile).split(/\s+/)[0] ?? '';
}

function lastName(profile: ProfileFacts) {
  if (profile.last_name?.trim()) return profile.last_name.trim();
  const parts = fullName(profile).split(/\s+/).filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join(' ') : '';
}

function namedEntity(question: string) {
  return /\b(company|school|university|college|project|file|organization|organisation|employer|username|user name|team|product)\b/.test(
    question,
  );
}

/** Returns a saved profile value when the application field is asking for that fact. */
export function profileAnswerFor(question: string, profile: ProfileFacts, accountEmail?: string | null): ProfileAnswer | null {
  const q = normalize(question);
  if (!q) return null;

  const email = (profile.email || accountEmail || '').trim();
  if (email && (/\b(e mail|email|email address)\b/.test(q) || q === 'email')) {
    return { label: 'Email', answer: email };
  }

  if (/\b(first name|given name|forename)\b/.test(q) || q === 'first' || /\bfirst name\b/.test(q)) {
    const answer = firstName(profile);
    return answer ? { label: 'First name', answer } : null;
  }

  if (/\b(last name|surname|family name)\b/.test(q)) {
    const answer = lastName(profile);
    return answer ? { label: 'Last name', answer } : null;
  }

  const asksName =
    q === 'name' ||
    /\b(full name|your name|legal name|candidate name|applicant name|first and last name)\b/.test(q) ||
    (/\bname\b/.test(q) && q.split(' ').length <= 4 && !namedEntity(q));
  if (asksName && !namedEntity(q) && !/\b(first name|last name)\b/.test(q)) {
    const answer = fullName(profile);
    return answer ? { label: 'Full name', answer } : null;
  }

  if (profile.phone?.trim() && /\b(phone|mobile|telephone|cell)\b/.test(q)) {
    return { label: 'Phone', answer: profile.phone.trim() };
  }
  if (profile.linkedin_url?.trim() && /\blinkedin\b/.test(q)) {
    return { label: 'LinkedIn', answer: profile.linkedin_url.trim() };
  }
  if (profile.github_url?.trim() && /\bgithub\b/.test(q)) {
    return { label: 'GitHub', answer: profile.github_url.trim() };
  }
  if (/\b(portfolio|personal website|website)\b/.test(q)) {
    const answer = (profile.portfolio_url || profile.website_url || '').trim();
    return answer ? { label: 'Website', answer } : null;
  }
  if (profile.location?.trim() && /\b(location|city|current location|where are you based|address)\b/.test(q) && !/\bemail\b/.test(q)) {
    return { label: 'Location', answer: profile.location.trim() };
  }
  if (profile.headline?.trim() && /\b(headline|professional headline|current title)\b/.test(q)) {
    return { label: 'Headline', answer: profile.headline.trim() };
  }
  if (profile.work_authorization?.trim() && /\b(work authorization|work authorisation|authorized to work|authorised to work)\b/.test(q)) {
    return { label: 'Work authorization', answer: profile.work_authorization.trim() };
  }
  return null;
}
