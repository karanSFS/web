import { syncIndex } from '@/lib/ai/knowledge';
import type { Json } from '@/lib/database.types';
import { confirmReview } from '@/lib/resume-review';
import { resumeReviewSchema } from '@/lib/resume-schema';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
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

  const body = await request.json().catch(() => ({}));
  const parsed = resumeReviewSchema.safeParse(body?.review ?? resume.review);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Project validation failed. Check the extracted details before confirming.', code: 'validation_failed' },
      { status: 400 },
    );
  }

  try {
    const filled = await confirmReview(supabase, user.id, id, parsed.data);
    const review = { ...parsed.data, confirmed: true };
    const { data, error } = await supabase
      .from('resumes')
      .update({
        review: review as unknown as Json,
        confirmed_at: new Date().toISOString(),
        processing_stage: 'confirmed',
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();
    if (error) {
      return NextResponse.json(
        { error: 'Projects could not be saved. Your review is still available to retry.', code: 'persistence_failed' },
        { status: 500 },
      );
    }
    await supabase.from('resume_imports').insert({
      user_id: user.id,
      resume_id: id,
      content_hash: resume.content_hash,
      status: 'confirmed',
      summary: filled,
    });
    await supabase.from('profiles').update({ onboarding_step: 'missing', onboarding_status: 'in_progress' }).eq('user_id', user.id).eq('onboarding_status', 'in_progress');

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      try {
        await syncIndex(supabase, user.id, session.access_token);
      } catch {
        // Confirmed records stay saved even if indexing is delayed.
      }
    }
    return NextResponse.json({ resume: data, filled });
  } catch (error) {
    await supabase.from('resume_imports').insert({
      user_id: user.id,
      resume_id: id,
      content_hash: resume.content_hash,
      status: 'failed',
      summary: { error: error instanceof Error ? error.message : 'persistence_failed' },
    });
    return NextResponse.json(
      {
        error: 'Database persistence failed. Your confirmed profile was left unchanged where the save did not finish. Retry confirmation.',
        code: 'persistence_failed',
      },
      { status: 500 },
    );
  }
}
