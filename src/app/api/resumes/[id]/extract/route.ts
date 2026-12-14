import { hybridExtractResume } from '@/lib/ai/resume-hybrid';
import { enrichProjectsFromPages } from '@/lib/firecrawl';
import { readResumeDocument, ResumeReadError } from '@/lib/resume-document';
import { parseResume } from '@/lib/resume-parser';
import { buildReview, loadReviewContext } from '@/lib/resume-review';
import type { Json, ResumeExtraction } from '@/lib/database.types';
import { createClient } from '@/lib/supabase/server';
import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid resume id.' }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });

  const { data: resume } = await supabase
    .from('resumes')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!resume) return NextResponse.json({ error: 'Resume not found.' }, { status: 404 });

  const stage = async (processing_stage: string) => {
    await supabase
      .from('resumes')
      .update({ status: 'processing', processing_stage, error_message: null })
      .eq('id', id)
      .eq('user_id', user.id);
  };

  async function fail(message: string, status = 422) {
    const { data } = await supabase
      .from('resumes')
      .update({ status: 'failed', error_message: message, processing_stage: 'failed' })
      .eq('id', id)
      .eq('user_id', user!.id)
      .select()
      .single();
    return NextResponse.json({ error: message, resume: data }, { status });
  }

  await stage('reading');
  const download = await supabase.storage.from('resumes').download(resume.file_path);
  if (download.error || !download.data) return fail('The file could not be read from storage.', 500);

  try {
    const bytes = new Uint8Array(await download.data.arrayBuffer());
    const contentHash = createHash('sha256').update(bytes).digest('hex');
    const document = await readResumeDocument(bytes, resume.file_name, resume.mime_type);
    await stage('extracting');
    let extracted = parseResume(document.lines, document.pages);
    if (document.ocr) {
      extracted.warnings = [
        ...(extracted.warnings ?? []),
        'This file was read with OCR (image or scanned PDF). Please review every field carefully before confirming.',
      ];
    }

    await stage('gemini');
    const hybrid = await hybridExtractResume({
      bytes,
      mimeType: resume.mime_type || (document.kind === 'image' ? 'image/png' : 'application/pdf'),
      deterministic: extracted,
      lines: document.lines,
      ocr: document.ocr,
    });
    extracted = hybrid.extracted;

    await stage('projects');
    const linkEnrichment = await enrichProjectsFromPages(extracted);
    extracted = linkEnrichment.extracted;

    await stage('review');
    const context = await loadReviewContext(supabase, user.id);
    const reviewOptions = {
      kind: document.kind,
      hybrid: {
        provenance: hybrid.provenance,
        stages: hybrid.stages,
        metrics: hybrid.metrics,
      },
      suggestions: linkEnrichment.suggestions,
    };
    let review;
    try {
      review = buildReview(
        extracted,
        context.profile,
        context.experiences,
        context.education,
        context.projects,
        reviewOptions,
      );
    } catch {
      extracted.project_outcome = 'validation_failed';
      extracted.warnings = [...(extracted.warnings ?? []), 'Project validation failed. Review the extracted information.'];
      review = buildReview(
        { ...extracted, projects: (extracted.projects ?? []).filter((project) => project.name?.trim()) },
        context.profile,
        context.experiences,
        context.education,
        context.projects,
        reviewOptions,
      );
      review.projectOutcome = 'validation_failed';
      review.projectMessage = 'Project validation failed. Records without a project name were left out.';
    }

    const { data: previous } = await supabase
      .from('resumes')
      .select('id')
      .eq('user_id', user.id)
      .eq('content_hash', contentHash)
      .neq('id', id)
      .limit(1);
    if (previous?.length) {
      review.warnings = [...review.warnings, 'This resume matches a file you already uploaded. Existing records will be compared, not duplicated.'];
    }

    const { data, error } = await supabase
      .from('resumes')
      .update({
        status: 'extracted',
        extracted: extracted as ResumeExtraction,
        review: review as unknown as Json,
        content_hash: contentHash,
        processing_stage: 'ready',
        error_message: null,
        confirmed_at: null,
        mime_type:
          document.kind === 'docx'
            ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : document.kind === 'image'
              ? resume.mime_type || 'image/png'
              : document.kind === 'doc'
                ? 'application/msword'
                : 'application/pdf',
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();
    if (error) return fail('The extracted details could not be saved.', 500);

    await supabase.from('resume_imports').insert({
      user_id: user.id,
      resume_id: id,
      content_hash: contentHash,
      status: 'review',
      summary: {
        projects: review.projects.length,
        outcome: review.projectOutcome,
        hybrid: review.analysis ?? null,
      },
    });
    await supabase
      .from('profiles')
      .update({ onboarding_status: 'in_progress', onboarding_step: 'review' })
      .eq('user_id', user.id)
      .in('onboarding_status', ['pending', 'in_progress']);

    return NextResponse.json({ resume: data, review });
  } catch (error) {
    if (error instanceof ResumeReadError) return fail(error.message);
    console.error('resume extraction failed', error instanceof Error ? error.message : 'unknown error');
    return fail('We could not finish reading this resume. Retry reading, or upload the file again.');
  }
}
