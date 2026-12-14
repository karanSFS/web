import type {
  ResumeEducation,
  ResumeExperience,
  ResumeExtraction,
  ResumeProject,
} from '../database.types';
import { groundedInSource, sanitizeExtraction } from '../resume-confidence';
import { z } from 'zod';

export type FieldValidation = 'verified' | 'needs_review' | 'missing' | 'suggestion';
export type ExtractionMethod = 'deterministic' | 'gemini' | 'openai' | 'openai_verify' | 'merged' | 'ocr';

export type FieldProvenance = {
  key: string;
  value: string | null;
  sourceText: string | null;
  page: number | null;
  method: ExtractionMethod;
  validation: FieldValidation;
  confidence: number;
};

export type HybridExtractResult = {
  extracted: ResumeExtraction;
  provenance: FieldProvenance[];
  stages: string[];
  warning: string | null;
  metrics: {
    geminiUsed: boolean;
    openaiExtractUsed: boolean;
    openaiVerifyUsed: boolean;
    conflictsResolved: number;
    fieldsVerified: number;
    fieldsNeedsReview: number;
    fieldsMissing: number;
  };
};

const personalSchema = z.object({
  fullName: z.string().max(120).nullable().optional(),
  headline: z.string().max(160).nullable().optional(),
  location: z.string().max(120).nullable().optional(),
  summary: z.string().max(2000).nullable().optional(),
  email: z.string().max(200).nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
  linkedin: z.string().max(300).nullable().optional(),
  github: z.string().max(300).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  portfolio: z.string().max(300).nullable().optional(),
});

const experienceSchema = z.object({
  company: z.string().max(160),
  title: z.string().max(160),
  location: z.string().max(120).nullable().optional(),
  start_label: z.string().max(40).nullable().optional(),
  end_label: z.string().max(40).nullable().optional(),
  is_current: z.boolean().optional(),
  description: z.string().max(2000).nullable().optional(),
  highlights: z.string().max(2000).nullable().optional(),
  source: z.string().max(400).nullable().optional(),
});

const educationSchema = z.object({
  school: z.string().max(200),
  degree: z.string().max(120).nullable().optional(),
  field_of_study: z.string().max(120).nullable().optional(),
  gpa: z.string().max(32).nullable().optional(),
  start_label: z.string().max(40).nullable().optional(),
  end_label: z.string().max(40).nullable().optional(),
  source: z.string().max(400).nullable().optional(),
});

const projectSchema = z.object({
  name: z.string().max(160),
  summary: z.string().max(2000).nullable().optional(),
  technologies: z.array(z.string().max(40)).max(16).optional(),
  url: z.string().max(300).nullable().optional(),
  github_url: z.string().max(300).nullable().optional(),
  source: z.string().max(400).nullable().optional(),
});

const geminiDocSchema = z.object({
  personal: personalSchema.optional(),
  experiences: z.array(experienceSchema).max(20).optional(),
  education: z.array(educationSchema).max(12).optional(),
  projects: z.array(projectSchema).max(24).optional(),
  skills: z.array(z.string().max(48)).max(60).optional(),
  certifications: z.array(z.string().max(160)).max(20).optional(),
  languages: z.array(z.string().max(80)).max(20).optional(),
});

const verifySchema = z.object({
  decisions: z
    .array(
      z.object({
        key: z.string(),
        choose: z.enum(['a', 'b', 'neither', 'ask_user']),
        reason: z.string().max(300).optional(),
        groundedValue: z.string().max(2000).nullable().optional(),
      }),
    )
    .max(40),
});

function norm(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function clip(value: string | null | undefined, max: number): string | null {
  const text = value?.trim() || null;
  if (!text) return null;
  return text.length > max ? text.slice(0, max) : text;
}

function findSourceSnippet(source: string, value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const hay = source;
  const needle = value.trim();
  const idx = hay.toLowerCase().indexOf(needle.toLowerCase().slice(0, 80));
  if (idx < 0) {
    const words = needle.split(/\s+/).filter((w) => w.length > 3).slice(0, 4);
    if (words.length >= 2) {
      const first = hay.toLowerCase().indexOf(words[0]!.toLowerCase());
      if (first >= 0) return hay.slice(Math.max(0, first - 20), Math.min(hay.length, first + 120)).trim();
    }
    return null;
  }
  return hay.slice(Math.max(0, idx - 20), Math.min(hay.length, idx + Math.min(needle.length, 160) + 20)).trim();
}

function acceptGrounded(source: string, value: string | null | undefined): string | null {
  const trimmed = clip(value, 2000);
  if (!trimmed) return null;
  if (!groundedInSource(source, trimmed)) return null;
  return trimmed;
}

function withProtocol(url: string): string {
  const trimmed = url.replace(/[).,;]+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function canInlineDocument(mimeType: string): boolean {
  const mime = mimeType.toLowerCase();
  return (
    mime === 'application/pdf' ||
    mime.startsWith('image/') ||
    mime === 'application/octet-stream'
  );
}

const EXTRACT_PROMPT = `You are extracting structured facts from a resume. Use ONLY content present in the document.
Return JSON with keys: personal, experiences, education, projects, skills, certifications, languages.
personal: fullName, headline, location, summary, email, phone, linkedin, github, website, portfolio.
experiences: company, title, location, start_label, end_label, is_current, description, highlights, source (short quote).
education: school, degree, field_of_study, gpa, start_label, end_label, source.
projects: name, summary, technologies, url, github_url, source.
Use null when unsure. Never invent employers, dates, metrics, or skills.
Prefer null over a guess. fullName must be a person, never a school.
"Goal:" / "Stack:" are field labels inside a project, never project names.`;

async function geminiDocumentExtract(
  bytes: Uint8Array,
  mimeType: string,
  sourceText: string,
): Promise<z.infer<typeof geminiDocSchema> | null> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const prompt = `${EXTRACT_PROMPT}

Plain-text fallback of the document (may be incomplete for scanned or multi-column layouts):
${sourceText.slice(0, 14000)}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  // Multimodal for PDF/images; Word bytes are not reliably accepted — text path only.
  if (canInlineDocument(mimeType) && bytes.byteLength > 0 && bytes.byteLength < 18 * 1024 * 1024) {
    const inlineMime = mimeType === 'application/octet-stream' ? 'application/pdf' : mimeType;
    parts.push({ inline_data: { mime_type: inlineMime, data: Buffer.from(bytes).toString('base64') } });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(55000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n').trim();
  if (!raw) return null;
  try {
    const parsed = geminiDocSchema.safeParse(JSON.parse(raw.replace(/^```json\s*|\s*```$/g, '')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function openaiDocumentExtract(sourceText: string): Promise<z.infer<typeof geminiDocSchema> | null> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return null;
  const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 8192,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: EXTRACT_PROMPT,
        },
        {
          role: 'user',
          content: `Resume text:\n${sourceText.slice(0, 14000)}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(55000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = body.choices?.[0]?.message?.content?.trim();
  if (!raw) return null;
  try {
    const parsed = geminiDocSchema.safeParse(JSON.parse(raw.replace(/^```json\s*|\s*```$/g, '')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function openaiVerifyConflicts(
  source: string,
  conflicts: Array<{ key: string; a: string | null; b: string | null }>,
): Promise<z.infer<typeof verifySchema> | null> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key || !conflicts.length) return null;
  const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 2000,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You verify resume field extraction. Choose only values literally supported by the resume text. If neither is grounded, choose ask_user or neither. Never invent facts. Agreement between models is not enough without source support. Return JSON { decisions: [{ key, choose: a|b|neither|ask_user, groundedValue, reason }] }.',
        },
        {
          role: 'user',
          content: `Resume text:\n${source.slice(0, 12000)}\n\nConflicts:\n${JSON.stringify(conflicts, null, 2)}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(40000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const raw = body.choices?.[0]?.message?.content?.trim();
  if (!raw) return null;
  try {
    const parsed = verifySchema.safeParse(JSON.parse(raw.replace(/^```json\s*|\s*```$/g, '')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function mergePersonalField(
  key: string,
  deterministic: string | null | undefined,
  aiValue: string | null | undefined,
  source: string,
  conflicts: Array<{ key: string; a: string | null; b: string | null }>,
  aiMethod: 'gemini' | 'openai' = 'gemini',
): { value: string | null; method: ExtractionMethod; provisional: FieldValidation } {
  const a = acceptGrounded(source, deterministic);
  const b = acceptGrounded(source, aiValue);
  if (a && b && norm(a) === norm(b)) {
    return { value: a, method: 'merged', provisional: 'verified' };
  }
  if (a && !b) return { value: a, method: 'deterministic', provisional: 'verified' };
  // AI-only values stay needs_review and still must pass sanitizeExtraction.
  if (!a && b) {
    return { value: b, method: aiMethod, provisional: 'needs_review' };
  }
  if (a && b && norm(a) !== norm(b)) {
    conflicts.push({ key, a, b });
    // Keep deterministic until OpenAI can verify — never switch solely because AI differs.
    return { value: a, method: 'deterministic', provisional: 'needs_review' };
  }
  return { value: null, method: 'merged', provisional: 'missing' };
}

function mergeExperiences(
  deterministic: ResumeExperience[],
  gemini: z.infer<typeof experienceSchema>[] | undefined,
  source: string,
): ResumeExperience[] {
  const out = [...deterministic];
  for (const item of gemini ?? []) {
    if (!groundedInSource(source, item.company) || !groundedInSource(source, item.title)) continue;
    const exists = out.some(
      (row) => norm(row.company) === norm(item.company) && norm(row.title) === norm(item.title),
    );
    if (exists) continue;
    out.push({
      company: item.company,
      title: item.title,
      location: acceptGrounded(source, item.location),
      employment_type: null,
      start_date: null,
      end_date: null,
      start_label: acceptGrounded(source, item.start_label),
      end_label: acceptGrounded(source, item.end_label),
      is_current: Boolean(item.is_current),
      description: acceptGrounded(source, item.description),
      highlights: acceptGrounded(source, item.highlights),
    });
  }
  return out.slice(0, 20);
}

function mergeEducation(
  deterministic: ResumeEducation[],
  gemini: z.infer<typeof educationSchema>[] | undefined,
  source: string,
): ResumeEducation[] {
  const out = [...deterministic];
  for (const item of gemini ?? []) {
    if (!groundedInSource(source, item.school)) continue;
    const exists = out.some((row) => norm(row.school) === norm(item.school));
    if (exists) continue;
    out.push({
      school: item.school,
      degree: acceptGrounded(source, item.degree),
      field_of_study: acceptGrounded(source, item.field_of_study),
      location: null,
      start_date: null,
      end_date: null,
      start_label: acceptGrounded(source, item.start_label),
      end_label: acceptGrounded(source, item.end_label),
      gpa: acceptGrounded(source, item.gpa),
      highlights: null,
    });
  }
  return out.slice(0, 12);
}

function mergeProjects(
  deterministic: ResumeProject[],
  gemini: z.infer<typeof projectSchema>[] | undefined,
  source: string,
): ResumeProject[] {
  const out = [...deterministic];
  for (const item of gemini ?? []) {
    if (!groundedInSource(source, item.name)) continue;
    const existing = out.find((row) => norm(row.name) === norm(item.name));
    if (existing) {
      if (!existing.summary) existing.summary = acceptGrounded(source, item.summary);
      if (!existing.technologies?.length) {
        existing.technologies = (item.technologies ?? []).filter((t) => groundedInSource(source, t));
      }
      continue;
    }
    out.push({
      name: item.name,
      role: null,
      summary: acceptGrounded(source, item.summary),
      technologies: (item.technologies ?? []).filter((t) => groundedInSource(source, t)),
      url: item.url && groundedInSource(source, item.url.replace(/^https?:\/\//, '')) ? withProtocol(item.url) : null,
      github_url:
        item.github_url && groundedInSource(source, 'github.com') ? withProtocol(item.github_url) : null,
      confidence: 0.7,
      needs_details: !item.summary,
      source: item.source ?? item.name,
    });
  }
  return out.slice(0, 24);
}

/**
 * Hybrid resume extraction fallback chain:
 * 1) deterministic parser (always)
 * 2) Gemini multimodal
 * 3) OpenAI extract if Gemini fails
 * 4) OpenAI conflict verification when parsers disagree
 * Values must be grounded in resume text — AI agreement alone is never enough.
 */
export async function hybridExtractResume(options: {
  bytes: Uint8Array;
  mimeType: string;
  deterministic: ResumeExtraction;
  lines: string[];
  ocr?: boolean;
}): Promise<HybridExtractResult> {
  const stages: string[] = ['deterministic'];
  const source = options.lines.join('\n');
  const base = sanitizeExtraction(options.deterministic, options.lines);
  const conflicts: Array<{ key: string; a: string | null; b: string | null }> = [];
  const provenance: FieldProvenance[] = [];

  let geminiUsed = false;
  let openaiExtractUsed = false;
  let openaiVerifyUsed = false;
  let aiDoc: z.infer<typeof geminiDocSchema> | null = null;
  let aiMethod: 'gemini' | 'openai' = 'gemini';

  if (process.env.GEMINI_API_KEY?.trim()) {
    stages.push('gemini_multimodal');
    aiDoc = await geminiDocumentExtract(options.bytes, options.mimeType, source);
    geminiUsed = Boolean(aiDoc);
  }

  if (!aiDoc && process.env.OPENAI_API_KEY?.trim()) {
    stages.push('openai_extract_fallback');
    aiDoc = await openaiDocumentExtract(source);
    openaiExtractUsed = Boolean(aiDoc);
    if (aiDoc) aiMethod = 'openai';
  }

  if (!aiDoc) stages.push('deterministic_only');

  const personal = aiDoc?.personal;
  const nameMerge = mergePersonalField('full_name', base.fullName, personal?.fullName, source, conflicts, aiMethod);
  const headlineMerge = mergePersonalField('headline', base.headline, personal?.headline, source, conflicts, aiMethod);
  const locationMerge = mergePersonalField('location', base.location, personal?.location, source, conflicts, aiMethod);
  const summaryMerge = mergePersonalField('summary', base.summary, personal?.summary, source, conflicts, aiMethod);
  const emailMerge = mergePersonalField('email', base.email, personal?.email, source, conflicts, aiMethod);
  const phoneMerge = mergePersonalField('phone', base.phone, personal?.phone, source, conflicts, aiMethod);
  const linkedinMerge = mergePersonalField(
    'linkedin_url',
    base.links.linkedin,
    personal?.linkedin ? withProtocol(personal.linkedin) : null,
    source,
    conflicts,
    aiMethod,
  );
  const githubMerge = mergePersonalField(
    'github_url',
    base.links.github,
    personal?.github ? withProtocol(personal.github) : null,
    source,
    conflicts,
    aiMethod,
  );
  const websiteMerge = mergePersonalField(
    'website_url',
    base.links.website,
    personal?.website ? withProtocol(personal.website) : null,
    source,
    conflicts,
    aiMethod,
  );
  const portfolioMerge = mergePersonalField(
    'portfolio_url',
    base.portfolio_url,
    personal?.portfolio ? withProtocol(personal.portfolio) : null,
    source,
    conflicts,
    aiMethod,
  );

  const mergedFields: Record<string, { value: string | null; method: ExtractionMethod; provisional: FieldValidation }> = {
    full_name: nameMerge,
    headline: headlineMerge,
    location: locationMerge,
    summary: summaryMerge,
    email: emailMerge,
    phone: phoneMerge,
    linkedin_url: linkedinMerge,
    github_url: githubMerge,
    website_url: websiteMerge,
    portfolio_url: portfolioMerge,
  };

  let conflictsResolved = 0;
  if (conflicts.length && process.env.OPENAI_API_KEY?.trim()) {
    stages.push('openai_verify');
    const verified = await openaiVerifyConflicts(source, conflicts);
    openaiVerifyUsed = Boolean(verified);
    if (verified) {
      for (const decision of verified.decisions) {
        const conflict = conflicts.find((c) => c.key === decision.key);
        if (!conflict) continue;
        const current = mergedFields[decision.key];
        if (!current) continue;
        if (decision.choose === 'a' && conflict.a) {
          mergedFields[decision.key] = {
            value: acceptGrounded(source, conflict.a),
            method: 'openai_verify',
            provisional: 'verified',
          };
          conflictsResolved += 1;
        } else if (decision.choose === 'b' && conflict.b) {
          const grounded = acceptGrounded(source, conflict.b);
          mergedFields[decision.key] = {
            value: grounded,
            method: 'openai_verify',
            provisional: grounded ? 'verified' : 'missing',
          };
          conflictsResolved += 1;
        } else if (decision.choose === 'ask_user' || decision.choose === 'neither') {
          const grounded = acceptGrounded(source, decision.groundedValue);
          mergedFields[decision.key] = {
            value: grounded,
            method: 'openai_verify',
            provisional: grounded ? 'needs_review' : 'missing',
          };
          conflictsResolved += 1;
        }
      }
    }
  }

  const experiences = mergeExperiences(base.experiences ?? [], aiDoc?.experiences, source);
  const education = mergeEducation(base.education ?? [], aiDoc?.education, source);
  const projects = mergeProjects(base.projects ?? [], aiDoc?.projects, source);
  const skills = [
    ...new Set([
      ...(base.skills ?? []),
      ...(aiDoc?.skills ?? []).filter((skill) => groundedInSource(source, skill)),
    ]),
  ].slice(0, 60);
  const certifications = [
    ...new Set([
      ...(base.certifications ?? []),
      ...(aiDoc?.certifications ?? []).filter((item) => groundedInSource(source, item)),
    ]),
  ].slice(0, 20);
  const languages = [
    ...new Set([
      ...(base.languages ?? []),
      ...(aiDoc?.languages ?? []).filter((item) => groundedInSource(source, item)),
    ]),
  ].slice(0, 20);

  for (const [key, field] of Object.entries(mergedFields)) {
    const snippet = findSourceSnippet(source, field.value);
    let validation = field.provisional;
    if (!field.value) validation = 'missing';
    else if (validation === 'verified' && !snippet) validation = 'needs_review';
    provenance.push({
      key,
      value: field.value,
      sourceText: snippet,
      page: null,
      method: options.ocr && field.method === 'deterministic' ? 'ocr' : field.method,
      validation,
      confidence: validation === 'verified' ? 0.92 : validation === 'needs_review' ? 0.55 : 0,
    });
  }

  const extracted: ResumeExtraction = sanitizeExtraction(
    {
      ...base,
      fullName: mergedFields.full_name?.value ?? null,
      headline: mergedFields.headline?.value ?? null,
      location: mergedFields.location?.value ?? null,
      summary: mergedFields.summary?.value ?? null,
      email: mergedFields.email?.value ?? base.email,
      phone: mergedFields.phone?.value ?? base.phone,
      links: {
        linkedin: mergedFields.linkedin_url?.value ?? null,
        github: mergedFields.github_url?.value ?? null,
        website: mergedFields.website_url?.value ?? null,
      },
      portfolio_url: mergedFields.portfolio_url?.value ?? null,
      experiences,
      education,
      projects,
      skills,
      certifications,
      languages,
      project_outcome:
        projects.length === 0 ? 'none' : projects.some((p) => p.needs_details) ? 'partial' : 'found',
      warnings: [
        ...(base.warnings ?? []),
        ...(openaiExtractUsed
          ? ['Gemini was unavailable; OpenAI extraction was used as fallback.']
          : geminiUsed
            ? []
            : ['AI analysis was unavailable; internal deterministic parser results were kept.']),
        ...(conflicts.length && !openaiVerifyUsed
          ? ['Some fields conflicted between parsers and need your review.']
          : []),
      ].filter(Boolean).slice(0, 20),
      source_lines: options.lines.slice(0, 400),
    },
    options.lines,
  );

  // Re-sync provenance after sanitize blanks low-confidence values
  for (const item of provenance) {
    const key = item.key;
    const live =
      key === 'full_name'
        ? extracted.fullName
        : key === 'headline'
          ? extracted.headline
          : key === 'location'
            ? extracted.location
            : key === 'summary'
              ? extracted.summary
              : key === 'email'
                ? extracted.email
                : key === 'phone'
                  ? extracted.phone
                  : key === 'linkedin_url'
                    ? extracted.links.linkedin
                    : key === 'github_url'
                      ? extracted.links.github
                      : key === 'website_url'
                        ? extracted.links.website
                        : key === 'portfolio_url'
                          ? extracted.portfolio_url
                          : item.value;
    if (!live) {
      item.value = null;
      item.validation = 'missing';
      item.confidence = 0;
      item.sourceText = null;
    } else {
      item.value = live;
    }
  }

  const fieldsVerified = provenance.filter((p) => p.validation === 'verified').length;
  const fieldsNeedsReview = provenance.filter((p) => p.validation === 'needs_review').length;
  const fieldsMissing = provenance.filter((p) => p.validation === 'missing').length;

  stages.push('merge_complete');

  return {
    extracted,
    provenance,
    stages,
    warning: null,
    metrics: {
      geminiUsed,
      openaiExtractUsed,
      openaiVerifyUsed,
      conflictsResolved,
      fieldsVerified,
      fieldsNeedsReview,
      fieldsMissing,
    },
  };
}
