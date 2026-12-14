import { z } from 'zod';

const text = z.string().max(4000).nullable().optional();
const short = z.string().max(300).nullable().optional();

export const reviewProjectSchema = z.object({
  id: z.string().min(1),
  include: z.boolean(),
  applyChanges: z.boolean().optional(),
  name: z.string().trim().min(1).max(160),
  role: short,
  summary: text,
  technologies: z.array(z.string().max(40)).max(20).default([]),
  url: short,
  github_url: short,
  features: text,
  responsibilities: text,
  contributions: text,
  challenges: text,
  solutions: text,
  achievements: text,
  outcomes: text,
  confidence: z.number().min(0).max(1).optional(),
  needs_details: z.boolean().optional(),
  status: z.enum(['extracted', 'needs_review', 'missing_details', 'confirmed']),
  match: z.enum(['new', 'duplicate', 'changed', 'conflict']),
  existingId: z.string().nullable().optional(),
  current: z.string().nullable().optional(),
  source: z.string().max(800).nullable().optional(),
});

export const reviewExperienceSchema = z.object({
  id: z.string().min(1),
  include: z.boolean(),
  applyChanges: z.boolean().optional(),
  company: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(160),
  location: short,
  employment_type: short,
  start_date: short,
  end_date: short,
  start_label: short,
  end_label: short,
  is_current: z.boolean(),
  description: text,
  highlights: text,
  status: z.enum(['extracted', 'needs_review', 'missing_details', 'confirmed']),
  match: z.enum(['new', 'duplicate', 'changed', 'conflict']),
  existingId: z.string().nullable().optional(),
  current: z.string().nullable().optional(),
  source: z.string().max(800).nullable().optional(),
});

export const reviewEducationSchema = z.object({
  id: z.string().min(1),
  include: z.boolean(),
  applyChanges: z.boolean().optional(),
  school: z.string().trim().min(1).max(200),
  degree: short,
  field_of_study: short,
  location: short,
  start_date: short,
  end_date: short,
  start_label: short,
  end_label: short,
  gpa: z.string().max(32).nullable().optional(),
  highlights: text,
  status: z.enum(['extracted', 'needs_review', 'missing_details', 'confirmed']),
  match: z.enum(['new', 'duplicate', 'changed', 'conflict']),
  existingId: z.string().nullable().optional(),
  current: z.string().nullable().optional(),
  source: z.string().max(800).nullable().optional(),
});

export const fieldValidationSchema = z.enum(['verified', 'needs_review', 'missing', 'suggestion']);
export const extractionMethodSchema = z.enum([
  'deterministic',
  'gemini',
  'openai',
  'openai_verify',
  'merged',
  'ocr',
  'user',
]);

export const reviewFieldSchema = z.object({
  key: z.string().min(1).max(40),
  label: z.string().min(1).max(80),
  value: z.string().max(2000).nullable(),
  include: z.boolean(),
  applyChanges: z.boolean().optional(),
  status: z.enum(['extracted', 'needs_review', 'missing_details', 'confirmed']),
  match: z.enum(['new', 'duplicate', 'changed', 'conflict']),
  current: z.string().max(2000).nullable().optional(),
  source: z.string().max(400).nullable().optional(),
  /** Supporting quote from the resume (may differ from display value). */
  sourceText: z.string().max(800).nullable().optional(),
  page: z.number().int().min(1).nullable().optional(),
  method: extractionMethodSchema.optional(),
  validation: fieldValidationSchema.optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export const reviewSuggestionSchema = z.object({
  key: z.string().min(1).max(40),
  label: z.string().min(1).max(80),
  value: z.string().max(2000),
  reason: z.string().max(300).optional(),
});

export const fieldProvenanceSchema = z.object({
  key: z.string().min(1).max(40),
  value: z.string().max(2000).nullable(),
  sourceText: z.string().max(800).nullable(),
  page: z.number().int().min(1).nullable(),
  method: extractionMethodSchema,
  validation: fieldValidationSchema,
  confidence: z.number().min(0).max(1),
});

export const resumeReviewSchema = z.object({
  personal: z.array(reviewFieldSchema).max(20),
  experiences: z.array(reviewExperienceSchema).max(20),
  education: z.array(reviewEducationSchema).max(12),
  projects: z.array(reviewProjectSchema).max(24),
  skills: z.array(z.string().max(48)).max(60),
  certifications: z.array(z.string().max(160)).max(20),
  languages: z.array(z.string().max(80)).max(20),
  awards: z.array(z.string().max(160)).max(20),
  includeSkills: z.boolean(),
  projectOutcome: z.enum(['none', 'partial', 'found', 'extraction_failed', 'validation_failed', 'persistence_failed']),
  projectMessage: z.string().max(400),
  warnings: z.array(z.string().max(300)).max(20),
  sourceLines: z.array(z.string().max(500)).max(400).optional(),
  kind: z.enum(['pdf', 'docx', 'doc', 'image']).optional(),
  confirmed: z.boolean().optional(),
  /** AI-generated suggestions kept separate from extracted facts. */
  suggestions: z.array(reviewSuggestionSchema).max(20).optional(),
  provenance: z.array(fieldProvenanceSchema).max(40).optional(),
  analysis: z
    .object({
      stages: z.array(z.string().max(40)).max(20),
      geminiUsed: z.boolean(),
      openaiExtractUsed: z.boolean().optional(),
      openaiVerifyUsed: z.boolean(),
      conflictsResolved: z.number().int().min(0),
      fieldsVerified: z.number().int().min(0),
      fieldsNeedsReview: z.number().int().min(0),
      fieldsMissing: z.number().int().min(0),
    })
    .optional(),
});

export type ResumeReview = z.infer<typeof resumeReviewSchema>;
export type ReviewProject = z.infer<typeof reviewProjectSchema>;
export type ReviewExperience = z.infer<typeof reviewExperienceSchema>;
export type ReviewEducation = z.infer<typeof reviewEducationSchema>;
export type ReviewField = z.infer<typeof reviewFieldSchema>;

export function projectMessage(outcome: ResumeReview['projectOutcome'], count: number): string {
  if (outcome === 'extraction_failed') return 'Resume extraction failed before projects could be read.';
  if (outcome === 'validation_failed') return 'Project validation failed. Records without a project name were left out.';
  if (outcome === 'persistence_failed') return 'Projects could not be saved. Your review is still available to retry.';
  if (outcome === 'none' || count === 0) return 'No projects were found in this resume.';
  if (outcome === 'partial') return 'Partial projects were found. Review the ones marked Needs details before confirming.';
  return `${count} project${count === 1 ? '' : 's'} found. Review them before confirming.`;
}
