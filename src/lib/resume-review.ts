import type {
  Database,
  EducationEntry,
  Profile,
  Project,
  ResumeExtraction,
  WorkExperience,
} from '@/lib/database.types';
import { generatedName } from '@/lib/profile-quality';
import { personalFieldStatus } from '@/lib/resume-confidence';
import { separateProjectIdentity } from '@/lib/resume-parser';
import type { FieldProvenance, HybridExtractResult } from '@/lib/ai/resume-hybrid';
import { projectMessage, resumeReviewSchema, type ResumeReview, type ReviewField } from '@/lib/resume-schema';
import type { SupabaseClient } from '@supabase/supabase-js';

type Client = SupabaseClient<Database>;

const norm = (value: string | null | undefined) => (value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const blank = (value: string | null | undefined) => !value || !value.trim();
const clip = (value: string | null | undefined, max: number) => {
  const text = value?.trim() || null;
  if (!text) return null;
  return text.length > max ? text.slice(0, max) : text;
};

const REVIEW_PRIORITY: Record<string, number> = {
  needs_review: 0,
  missing_details: 1,
  extracted: 2,
  confirmed: 3,
};

function field(
  key: string,
  label: string,
  value: string | null | undefined,
  current: string | null | undefined,
  sourceLines?: string[],
  email?: string | null,
  provenance?: FieldProvenance | null,
): ReviewField {
  const next = clip(value, 2000);
  const existing = clip(current, 2000);
  let match: ReviewField['match'] = 'new';
  if (next && existing && norm(next) === norm(existing)) match = 'duplicate';
  else if (next && existing && norm(next) !== norm(existing)) match = 'conflict';
  else if (next && existing) match = 'changed';
  const confidenceStatus = personalFieldStatus(key, next, sourceLines, email);
  // If confidence says missing, blank the value so the UI never shows a weak guess.
  const safeValue = confidenceStatus === 'missing_details' && key !== 'email' && key !== 'phone' ? null : next;

  let validation: ReviewField['validation'] =
    provenance?.validation ??
    (match === 'conflict'
      ? 'needs_review'
      : !safeValue
        ? 'missing'
        : confidenceStatus === 'needs_review'
          ? 'needs_review'
          : 'verified');

  if (match === 'conflict') validation = 'needs_review';
  if (!safeValue) validation = 'missing';

  const status: ReviewField['status'] =
    match === 'conflict' || validation === 'needs_review'
      ? 'needs_review'
      : !safeValue || validation === 'missing'
        ? 'missing_details'
        : 'extracted';

  return {
    key,
    label,
    value: safeValue,
    include: Boolean(safeValue) && match !== 'conflict',
    applyChanges: false,
    status,
    match,
    current: existing,
    source: clip(provenance?.sourceText ?? safeValue, 400),
    sourceText: clip(provenance?.sourceText ?? safeValue, 800),
    page: provenance?.page ?? null,
    method: provenance?.method,
    validation,
    confidence: provenance?.confidence ?? (status === 'extracted' ? 0.9 : status === 'needs_review' ? 0.55 : 0),
  };
}

export type BuildReviewOptions = {
  kind?: 'pdf' | 'docx' | 'doc' | 'image';
  hybrid?: Pick<HybridExtractResult, 'provenance' | 'stages' | 'metrics'> | null;
  suggestions?: Array<{ key: string; label: string; value: string; reason?: string }>;
};

export function buildReview(
  extracted: ResumeExtraction,
  profile: Profile | null,
  experiences: WorkExperience[],
  education: EducationEntry[],
  projects: Project[],
  kindOrOptions: 'pdf' | 'docx' | 'doc' | 'image' | BuildReviewOptions = 'pdf',
): ResumeReview {
  const options: BuildReviewOptions =
    typeof kindOrOptions === 'string' ? { kind: kindOrOptions } : kindOrOptions;
  const kind = options.kind ?? 'pdf';
  const provenanceByKey = new Map((options.hybrid?.provenance ?? []).map((item) => [item.key, item]));
  const sourceLines = extracted.source_lines;
  const personal: ReviewField[] = [
    field('full_name', 'Full name', extracted.fullName, profile?.full_name, sourceLines, extracted.email, provenanceByKey.get('full_name')),
    field('email', 'Email', extracted.email, profile?.email, sourceLines, extracted.email, provenanceByKey.get('email')),
    field('phone', 'Phone', extracted.phone, profile?.phone, sourceLines, extracted.email, provenanceByKey.get('phone')),
    field('location', 'Location', extracted.location, profile?.location, sourceLines, extracted.email, provenanceByKey.get('location')),
    field('headline', 'Professional title', extracted.headline, profile?.headline, sourceLines, extracted.email, provenanceByKey.get('headline')),
    field(
      'summary',
      'Professional summary',
      extracted.summary
        ?.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, ' ')
        .replace(/\+?\d[\d\s().-]{7,18}\d/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || null,
      profile?.summary,
      sourceLines,
      extracted.email,
      provenanceByKey.get('summary'),
    ),
    field('linkedin_url', 'LinkedIn', extracted.links.linkedin, profile?.linkedin_url, sourceLines, extracted.email, provenanceByKey.get('linkedin_url')),
    field('github_url', 'GitHub', extracted.links.github, profile?.github_url, sourceLines, extracted.email, provenanceByKey.get('github_url')),
    field('website_url', 'Website', extracted.links.website, profile?.website_url, sourceLines, extracted.email, provenanceByKey.get('website_url')),
    field('portfolio_url', 'Portfolio', extracted.portfolio_url, profile?.portfolio_url, sourceLines, extracted.email, provenanceByKey.get('portfolio_url')),
  ].sort((a, b) => (REVIEW_PRIORITY[a.status] ?? 9) - (REVIEW_PRIORITY[b.status] ?? 9));

  const reviewExperiences = (extracted.experiences ?? []).map((item, index) => {
    const match = experiences.find((row) => norm(row.company) === norm(item.company) && norm(row.title) === norm(item.title));
    const changed = Boolean(
      match &&
        ((item.description && match.description && norm(item.description) !== norm(match.description)) ||
          (item.highlights && match.highlights && norm(item.highlights) !== norm(match.highlights))),
    );
    const conflict = Boolean(match && changed && match.confirmed);
    return {
      id: `exp-${index}`,
      include: !conflict,
      applyChanges: false,
      company: item.company.slice(0, 160),
      title: item.title.slice(0, 160),
      location: clip(item.location, 300),
      employment_type: clip(item.employment_type, 300),
      start_date: clip(item.start_date, 300),
      end_date: clip(item.end_date, 300),
      start_label: clip(item.start_label, 300),
      end_label: clip(item.end_label, 300),
      is_current: item.is_current,
      description: clip(item.description, 4000),
      highlights: clip(item.highlights, 4000),
      status: !item.start_date && !item.start_label ? 'missing_details' : conflict ? 'needs_review' : 'extracted',
      match: !match ? 'new' : conflict ? 'conflict' : changed ? 'changed' : 'duplicate',
      existingId: match?.id ?? null,
      current: match ? `${match.title} at ${match.company}` : null,
      source: clip([item.title, item.company, item.start_label].filter(Boolean).join(' '), 800),
    } as const;
  });

  const reviewEducation = (extracted.education ?? []).map((item, index) => {
    const match = education.find(
      (row) => norm(row.school) === norm(item.school) && (!item.degree || !row.degree || norm(row.degree) === norm(item.degree)),
    );
    const conflict = Boolean(match?.confirmed && item.gpa && match.gpa && norm(item.gpa) !== norm(match.gpa));
    return {
      id: `edu-${index}`,
      include: !conflict,
      applyChanges: false,
      school: item.school.slice(0, 200),
      degree: clip(item.degree, 300),
      field_of_study: clip(item.field_of_study, 300),
      location: clip(item.location, 300),
      start_date: clip(item.start_date, 300),
      end_date: clip(item.end_date, 300),
      start_label: clip(item.start_label, 300),
      end_label: clip(item.end_label, 300),
      gpa: clip(item.gpa, 32),
      highlights: clip(item.highlights, 4000),
      status: item.gpa || item.degree ? (conflict ? 'needs_review' : 'extracted') : 'missing_details',
      match: !match ? 'new' : conflict ? 'conflict' : 'duplicate',
      existingId: match?.id ?? null,
      current: match ? [match.degree, match.school].filter(Boolean).join(', ') : null,
      source: clip([item.degree, item.school].filter(Boolean).join(', '), 800),
    } as const;
  });

  const reviewProjects = (extracted.projects ?? [])
    .filter((item) => item.name?.trim())
    .map((item, index) => {
      const separated = separateProjectIdentity(item.name, item.url);
      const match = projects.find((row) => norm(row.name) === norm(separated.name) || norm(row.name) === norm(item.name));
      const conflict = Boolean(match?.confirmed && item.summary && match.summary && norm(item.summary) !== norm(match.summary));
      const needs = Boolean(item.needs_details || !item.summary || !item.contributions);
      return {
        id: `project-${index}`,
        include: !conflict,
        applyChanges: false,
        name: (separated.name || item.name).slice(0, 160),
        role: clip(item.role, 300),
        summary: clip(item.summary, 4000),
        technologies: (item.technologies ?? []).map((tech) => tech.slice(0, 40)).filter(Boolean).slice(0, 20),
        url: clip(separated.url ?? item.url, 300),
        github_url: clip(item.github_url, 300),
        features: clip(item.features, 4000),
        responsibilities: clip(item.responsibilities, 4000),
        contributions: clip(item.contributions, 4000),
        challenges: clip(item.challenges, 4000),
        solutions: clip(item.solutions, 4000),
        achievements: clip(item.achievements, 4000),
        outcomes: clip(item.outcomes, 4000),
        confidence: item.confidence ?? 0.6,
        needs_details: needs,
        status: needs ? (item.confidence && item.confidence < 0.6 ? 'needs_review' : 'missing_details') : conflict ? 'needs_review' : 'extracted',
        match: !match ? 'new' : conflict ? 'conflict' : 'duplicate',
        existingId: match?.id ?? null,
        current: match?.summary ?? match?.name ?? null,
        source: clip(item.source ?? item.name, 800),
      } as const;
    });

  const outcome = extracted.project_outcome ?? (reviewProjects.length ? (reviewProjects.some((item) => item.needs_details) ? 'partial' : 'found') : 'none');

  const hybrid = options.hybrid;
  const review: ResumeReview = {
    personal,
    experiences: reviewExperiences.filter((item) => item.company.trim() && item.title.trim()).slice(0, 20),
    education: reviewEducation.filter((item) => item.school.trim()).slice(0, 12),
    projects: reviewProjects.slice(0, 24),
    skills: (extracted.skills ?? []).map((skill) => skill.slice(0, 48)).filter(Boolean).slice(0, 60),
    certifications: (extracted.certifications ?? []).map((item) => item.slice(0, 160)).filter(Boolean).slice(0, 20),
    languages: (extracted.languages ?? []).map((item) => item.slice(0, 80)).filter(Boolean).slice(0, 20),
    awards: (extracted.awards ?? []).map((item) => item.slice(0, 160)).filter(Boolean).slice(0, 20),
    includeSkills: true,
    projectOutcome: outcome,
    projectMessage: projectMessage(outcome, reviewProjects.length),
    warnings: (extracted.warnings ?? []).map((warning) => warning.slice(0, 300)).slice(0, 20),
    sourceLines: (extracted.source_lines ?? []).map((line) => line.slice(0, 500)).slice(0, 400),
    kind,
    confirmed: false,
    suggestions: (options.suggestions ?? [])
      .map((item) => ({
        key: item.key.slice(0, 40),
        label: item.label.slice(0, 80),
        value: item.value.slice(0, 2000),
        reason: item.reason?.slice(0, 300),
      }))
      .slice(0, 20),
    provenance: hybrid?.provenance?.map((item) => ({
      key: item.key,
      value: clip(item.value, 2000),
      sourceText: clip(item.sourceText, 800),
      page: item.page,
      method: item.method,
      validation: item.validation,
      confidence: item.confidence,
    })),
    analysis: hybrid
      ? {
          stages: hybrid.stages.slice(0, 20),
          geminiUsed: hybrid.metrics.geminiUsed,
          openaiExtractUsed: hybrid.metrics.openaiExtractUsed,
          openaiVerifyUsed: hybrid.metrics.openaiVerifyUsed,
          conflictsResolved: hybrid.metrics.conflictsResolved,
          fieldsVerified: hybrid.metrics.fieldsVerified,
          fieldsNeedsReview: hybrid.metrics.fieldsNeedsReview,
          fieldsMissing: hybrid.metrics.fieldsMissing,
        }
      : undefined,
  };
  return resumeReviewSchema.parse(review);
}

function importKey(kind: string, ...parts: Array<string | null | undefined>) {
  return `${kind}:${parts.map((part) => norm(part)).join(':')}`.slice(0, 180);
}

function mergeList(existing: unknown, additions: string[]): string[] {
  const current = Array.isArray(existing) ? existing.map((item) => String(item)) : [];
  const seen = new Set(current.map((item) => item.toLowerCase()));
  for (const item of additions) {
    if (!seen.has(item.toLowerCase())) {
      current.push(item);
      seen.add(item.toLowerCase());
    }
  }
  return current.slice(0, 30);
}

export async function confirmReview(
  supabase: Client,
  userId: string,
  resumeId: string,
  review: ResumeReview,
): Promise<{ projects: number; experiences: number; education: number; profile: string[] }> {
  const result = { projects: 0, experiences: 0, education: 0, profile: [] as string[] };
  const { data: profile } = await supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle();
  if (profile) {
    const patch: Database['public']['Tables']['profiles']['Update'] = {};
    for (const item of review.personal) {
      if (!item.include || !item.value) continue;
      const key = item.key as keyof typeof patch;
      const current = profile[item.key as keyof Profile];
      const empty = current == null || current === '' || (Array.isArray(current) && current.length === 0);
      if (!empty && item.match === 'conflict' && !item.applyChanges) continue;
      if (!empty && item.match !== 'new' && !item.applyChanges && norm(String(current)) !== norm(item.value)) continue;
      if (!empty && !item.applyChanges && item.match === 'duplicate') continue;
      if (empty || item.applyChanges || item.match === 'new') {
        (patch as Record<string, string>)[item.key] = item.value;
        result.profile.push(item.label);
      }
      void key;
    }
    const nameSource = typeof patch.full_name === 'string' ? patch.full_name : profile.full_name;
    if (nameSource?.trim()) {
      const parts = nameSource.trim().split(/\s+/);
      if (generatedName(profile.first_name, profile.email)) patch.first_name = parts[0] ?? null;
      if ((blank(profile.last_name) || generatedName(profile.last_name, profile.email)) && parts.length > 1) {
        patch.last_name = parts.slice(1).join(' ');
      }
    }
    if (review.includeSkills && review.skills.length) {
      const have = new Set((profile.skills ?? []).map((skill) => skill.toLowerCase()));
      const additions = review.skills.filter((skill) => !have.has(skill.toLowerCase()));
      if (additions.length) patch.skills = [...(profile.skills ?? []), ...additions].slice(0, 60);
    }
    if (review.certifications.length) patch.certifications = mergeList(profile.certifications, review.certifications);
    if (review.languages.length) patch.languages = mergeList(profile.languages, review.languages);
    if (review.awards.length) patch.awards = mergeList(profile.awards, review.awards);
    if (Object.keys(patch).length) {
      const { error } = await supabase.from('profiles').update(patch).eq('user_id', userId);
      if (error) throw new Error(error.message);
    }
  }

  const [{ data: experiences }, { data: education }, { data: projects }] = await Promise.all([
    supabase.from('work_experiences').select('*').eq('user_id', userId),
    supabase.from('education_entries').select('*').eq('user_id', userId),
    supabase.from('projects').select('*').eq('user_id', userId),
  ]);

  for (const item of review.experiences) {
    if (!item.include || !item.company.trim() || !item.title.trim()) continue;
    const key = importKey('experience', item.company, item.title);
    const match =
      (experiences ?? []).find((row) => row.import_key === key) ??
      (experiences ?? []).find((row) => norm(row.company) === norm(item.company) && norm(row.title) === norm(item.title));
    if (match) {
      const patch: Database['public']['Tables']['work_experiences']['Update'] = {};
      const fill = (fieldName: 'location' | 'employment_type' | 'description' | 'highlights', value: string | null | undefined) => {
        if (blank(match[fieldName]) && value) patch[fieldName] = value;
        else if (item.applyChanges && value && match[fieldName] !== value) patch[fieldName] = value;
      };
      fill('location', item.location);
      fill('employment_type', item.employment_type);
      fill('description', item.description);
      fill('highlights', item.highlights);
      if (!match.start_date && item.start_date) patch.start_date = item.start_date;
      if (!match.end_date && item.end_date && !match.is_current) patch.end_date = item.end_date;
      if (!match.start_label && item.start_label) patch.start_label = item.start_label;
      if (!match.end_label && item.end_label) patch.end_label = item.end_label;
      if (Object.keys(patch).length) {
        const { error } = await supabase.from('work_experiences').update(patch).eq('id', match.id).eq('user_id', userId);
        if (error) throw new Error(error.message);
      }
      continue;
    }
    const { error } = await supabase.from('work_experiences').insert({
      user_id: userId,
      company: item.company.trim(),
      title: item.title.trim(),
      location: item.location || null,
      employment_type: item.employment_type || null,
      start_date: item.start_date || null,
      end_date: item.end_date || null,
      start_label: item.start_label || null,
      end_label: item.end_label || null,
      is_current: item.is_current,
      description: item.description || null,
      highlights: item.highlights || null,
      source: 'resume',
      confirmed: true,
      source_resume_id: resumeId,
      import_key: key,
    });
    if (error) throw new Error(error.message);
    result.experiences += 1;
  }

  for (const item of review.education) {
    if (!item.include || !item.school.trim()) continue;
    const key = importKey('education', item.school, item.degree);
    const match =
      (education ?? []).find((row) => row.import_key === key) ??
      (education ?? []).find(
        (row) => norm(row.school) === norm(item.school) && (!item.degree || !row.degree || norm(row.degree) === norm(item.degree)),
      );
    if (match) {
      const patch: Database['public']['Tables']['education_entries']['Update'] = {};
      if (blank(match.degree) && item.degree) patch.degree = item.degree;
      if (blank(match.field_of_study) && item.field_of_study) patch.field_of_study = item.field_of_study;
      if (blank(match.gpa) && item.gpa) patch.gpa = item.gpa;
      if (item.applyChanges && item.gpa) patch.gpa = item.gpa;
      if (!match.start_date && item.start_date) patch.start_date = item.start_date;
      if (!match.end_date && item.end_date) patch.end_date = item.end_date;
      if (!match.start_label && item.start_label) patch.start_label = item.start_label;
      if (!match.end_label && item.end_label) patch.end_label = item.end_label;
      if (blank(match.highlights) && item.highlights) patch.highlights = item.highlights;
      if (Object.keys(patch).length) {
        const { error } = await supabase.from('education_entries').update(patch).eq('id', match.id).eq('user_id', userId);
        if (error) throw new Error(error.message);
      }
      continue;
    }
    const { error } = await supabase.from('education_entries').insert({
      user_id: userId,
      school: item.school.trim(),
      degree: item.degree || null,
      field_of_study: item.field_of_study || null,
      location: item.location || null,
      start_date: item.start_date || null,
      end_date: item.end_date || null,
      start_label: item.start_label || null,
      end_label: item.end_label || null,
      gpa: item.gpa || null,
      highlights: item.highlights || null,
      source: 'resume',
      confirmed: true,
      source_resume_id: resumeId,
      import_key: key,
    });
    if (error) throw new Error(error.message);
    result.education += 1;
  }

  for (const item of review.projects) {
    if (!item.include || !item.name.trim()) continue;
    const key = importKey('project', item.name);
    const match =
      (projects ?? []).find((row) => row.import_key === key) ??
      (projects ?? []).find((row) => norm(row.name) === norm(item.name));
    const needs = !item.contributions?.trim() || !item.challenges?.trim() || !item.solutions?.trim();
    if (match) {
      const patch: Database['public']['Tables']['projects']['Update'] = {};
      if (item.applyChanges && item.name.trim() && match.name !== item.name.trim()) patch.name = item.name.trim();
      if (blank(match.summary) && item.summary) patch.summary = item.summary;
      if (blank(match.role) && item.role) patch.role = item.role;
      if ((!match.technologies || match.technologies.length === 0) && item.technologies.length) patch.technologies = item.technologies;
      if (blank(match.url) && item.url) patch.url = item.url;
      if (blank(match.github_url) && item.github_url) patch.github_url = item.github_url;
      if (blank(match.features) && item.features) patch.features = item.features;
      if (blank(match.contributions) && item.contributions) patch.contributions = item.contributions;
      if (blank(match.challenges) && item.challenges) patch.challenges = item.challenges;
      if (blank(match.solutions) && item.solutions) patch.solutions = item.solutions;
      if (blank(match.achievements) && item.achievements) patch.achievements = item.achievements;
      if (blank(match.outcomes) && item.outcomes) patch.outcomes = item.outcomes;
      if (item.applyChanges && item.summary) patch.summary = item.summary;
      if (Object.keys(patch).length) {
        patch.needs_details = needs;
        const { error } = await supabase.from('projects').update(patch).eq('id', match.id).eq('user_id', userId);
        if (error) throw new Error(error.message);
      }
      continue;
    }
    const { error } = await supabase.from('projects').insert({
      user_id: userId,
      name: item.name.trim(),
      role: item.role || null,
      summary: item.summary || null,
      technologies: item.technologies ?? [],
      url: item.url || null,
      github_url: item.github_url || null,
      features: item.features || null,
      contributions: item.contributions || item.responsibilities || null,
      challenges: item.challenges || null,
      solutions: item.solutions || null,
      achievements: item.achievements || null,
      outcomes: item.outcomes || null,
      approved_for_ai: false,
      source: 'resume',
      confirmed: true,
      needs_details: needs,
      source_resume_id: resumeId,
      import_key: key,
    });
    if (error) throw new Error(error.message);
    result.projects += 1;
  }

  return result;
}

export async function loadReviewContext(supabase: Client, userId: string) {
  const [{ data: profile }, { data: experiences }, { data: education }, { data: projects }] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('work_experiences').select('*').eq('user_id', userId),
    supabase.from('education_entries').select('*').eq('user_id', userId),
    supabase.from('projects').select('*').eq('user_id', userId),
  ]);
  return {
    profile: profile ?? null,
    experiences: experiences ?? [],
    education: education ?? [],
    projects: projects ?? [],
  };
}
