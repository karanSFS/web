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
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid resume id.' }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });

  const { data: resume } = await supabase.from('resumes').select('*').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!resume) return NextResponse.json({ error: 'Resume not found.' }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as { review?: unknown; approved?: unknown };
  const parsed = resumeReviewSchema.safeParse(body.review);
  const approved = Array.isArray(body.approved) ? body.approved.filter((item): item is string => typeof item === 'string') : [];
  if (!parsed.success) return NextResponse.json({ error: 'The proposed corrections could not be read.' }, { status: 400 });
  if (!approved.length) return NextResponse.json({ error: 'Select at least one correction to apply.' }, { status: 400 });

  const selected = new Set(approved);
  const review = {
    ...parsed.data,
    personal: parsed.data.personal.map((field) => ({
      ...field,
      include: selected.has(`personal:${field.key}`),
      applyChanges: selected.has(`personal:${field.key}`),
    })),
    includeSkills: selected.has('skills'),
    experiences: parsed.data.experiences.map((item) => ({
      ...item,
      include: selected.has(`experience:${item.id}`),
      applyChanges: selected.has(`experience:${item.id}`),
    })),
    education: parsed.data.education.map((item) => ({
      ...item,
      include: selected.has(`education:${item.id}`),
      applyChanges: selected.has(`education:${item.id}`),
    })),
    projects: parsed.data.projects.map((item) => ({
      ...item,
      include: selected.has(`project:${item.id}`),
      applyChanges: selected.has(`project:${item.id}`),
    })),
  };

  try {
    const { data: profile } = await supabase.from('profiles').select('skills').eq('user_id', user.id).maybeSingle();
    if (selected.has('skills') && profile) {
      const kept = (profile.skills ?? []).filter(
        (skill) => !/^(core languages|frontend & ui|state & apis|integrations & tools|backend, data & auth)$/i.test(skill.trim()),
      );
      await supabase.from('profiles').update({ skills: kept }).eq('user_id', user.id);
    }

    const filled = await confirmReview(supabase, user.id, id, review);
    if (selected.has('skills')) {
      const { data: latest } = await supabase.from('profiles').select('skills').eq('user_id', user.id).maybeSingle();
      const category = /^(core languages|frontend & ui|state & apis|integrations & tools|backend, data & auth)$/i;
      const kept = (latest?.skills ?? []).filter((skill) => {
        const text = skill.trim();
        if (category.test(text)) return false;
        return !(text.split(/\s+/).length > 4 && !/[()]/.test(text));
      });
      const next = [...kept];
      for (const skill of review.skills) {
        if (!next.some((item) => item.toLowerCase() === skill.toLowerCase())) next.push(skill);
      }
      await supabase.from('profiles').update({ skills: next.slice(0, 60) }).eq('user_id', user.id);
    }

    if (selected.has('personal:full_name')) {
      const full = review.personal.find((field) => field.key === 'full_name')?.value;
      if (full) {
        const parts = full.trim().split(/\s+/);
        await supabase
          .from('profiles')
          .update({
            first_name: parts[0] ?? null,
            last_name: parts.length > 1 ? parts.slice(1).join(' ') : null,
          })
          .eq('user_id', user.id);
      }
    }

    await supabase
      .from('resumes')
      .update({ review: { ...parsed.data, confirmed: true } as unknown as Json, confirmed_at: resume.confirmed_at ?? new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user.id);

    const {
      data: { session },
    } = await supabase.auth.getSession();
    let indexed = false;
    if (session?.access_token) {
      try {
        await syncIndex(supabase, user.id, session.access_token);
        indexed = true;
      } catch {
        indexed = false;
      }
    }
    return NextResponse.json({ ok: true, filled, indexed });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The selected corrections could not be saved.' },
      { status: 500 },
    );
  }
}
