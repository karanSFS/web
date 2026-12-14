import { hybridExtractResume } from '@/lib/ai/resume-hybrid';
import { enrichProjectsFromPages } from '@/lib/firecrawl';
import { readResumeDocument, ResumeReadError } from '@/lib/resume-document';
import { parseResume } from '@/lib/resume-parser';
import { buildReview, loadReviewContext } from '@/lib/resume-review';
import { compareCorrections } from '@/lib/resume-corrections';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid resume id.' }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });

  const { data: resume } = await supabase.from('resumes').select('*').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!resume) return NextResponse.json({ error: 'Resume not found.' }, { status: 404 });

  const download = await supabase.storage.from('resumes').download(resume.file_path);
  if (download.error || !download.data) {
    return NextResponse.json({ error: 'The file could not be read from storage.' }, { status: 500 });
  }

  try {
    const bytes = new Uint8Array(await download.data.arrayBuffer());
    const document = await readResumeDocument(bytes, resume.file_name, resume.mime_type);
    let extracted = parseResume(document.lines, document.pages);
    if (document.ocr) {
      extracted.warnings = [
        ...(extracted.warnings ?? []),
        'This file was read with OCR (image or scanned PDF). Please review every field carefully before confirming.',
      ];
    }

    const hybrid = await hybridExtractResume({
      bytes,
      mimeType: resume.mime_type || (document.kind === 'image' ? 'image/png' : 'application/pdf'),
      deterministic: extracted,
      lines: document.lines,
      ocr: document.ocr,
    });
    extracted = hybrid.extracted;
    const linkEnrichment = await enrichProjectsFromPages(extracted);
    extracted = linkEnrichment.extracted;

    const context = await loadReviewContext(supabase, user.id);
    const review = buildReview(extracted, context.profile, context.experiences, context.education, context.projects, {
      kind: document.kind,
      hybrid: {
        provenance: hybrid.provenance,
        stages: hybrid.stages,
        metrics: hybrid.metrics,
      },
      suggestions: linkEnrichment.suggestions,
    });
    // Prefer keeping manually confirmed profile values — comparisons never auto-overwrite.
    const comparisons = compareCorrections(review, context.profile, context.experiences, context.education, context.projects);
    return NextResponse.json({
      review,
      comparisons,
      current: {
        full_name: context.profile?.full_name ?? null,
        first_name: context.profile?.first_name ?? null,
        last_name: context.profile?.last_name ?? null,
        headline: context.profile?.headline ?? null,
        location: context.profile?.location ?? null,
        summary: context.profile?.summary ?? null,
        skills: context.profile?.skills ?? [],
      },
    });
  } catch (error) {
    if (error instanceof ResumeReadError) return NextResponse.json({ error: error.message }, { status: 422 });
    return NextResponse.json({ error: 'The resume could not be analyzed again.' }, { status: 422 });
  }
}
