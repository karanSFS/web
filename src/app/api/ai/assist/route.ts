import { assistField, type AssistAction } from '@/lib/ai/assist';
import { AiError, HOURLY_LIMIT, aiConfigured, type ContextChunk } from '@/lib/ai/draft';
import { embed, syncIndex, toVector } from '@/lib/ai/knowledge';
import { getRouteAuth } from '@/lib/supabase/route';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ACTIONS: AssistAction[] = ['generate', 'improve', 'rewrite', 'shorten', 'expand', 'regenerate'];

export async function POST(request: Request) {
  const auth = await getRouteAuth(request);
  if (!auth) return NextResponse.json({ error: 'Sign in again to continue.', code: 'unauthorized' }, { status: 401 });
  const { supabase, user } = { supabase: auth.supabase, user: auth.user };

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = ACTIONS.includes(body.action as AssistAction) ? (body.action as AssistAction) : null;
  const field = typeof body.field === 'string' ? body.field.trim().slice(0, 80) : '';
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 8000) : '';
  const hint = typeof body.contextHint === 'string' ? body.contextHint.trim().slice(0, 400) : '';
  const requested = Number(body.charLimit);
  const charLimit = Number.isFinite(requested) && requested >= 40 && requested <= 5000 ? Math.round(requested) : 800;
  if (!action || !field) return NextResponse.json({ error: 'Choose a field and an AI action.', code: 'invalid' }, { status: 400 });
  if (action !== 'generate' && !text) return NextResponse.json({ error: 'There is no text to improve yet.', code: 'invalid' }, { status: 400 });

  const { data: settings } = await supabase.from('user_settings').select('allow_ai_drafting').eq('user_id', user.id).maybeSingle();
  if (settings && !settings.allow_ai_drafting) {
    return NextResponse.json({ error: 'AI drafting is turned off in Settings.', code: 'disabled' }, { status: 403 });
  }
  if (!aiConfigured() && process.env.DRAFTLY_AI_MOCK !== '1') {
    return NextResponse.json({ error: 'AI drafting is not set up on this server yet.', code: 'not_configured' }, { status: 503 });
  }

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await supabase.from('ai_requests').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
  if ((count ?? 0) >= HOURLY_LIMIT) {
    return NextResponse.json({ error: `You have used ${HOURLY_LIMIT} AI requests this hour. Try again later.`, code: 'rate_limited' }, { status: 429 });
  }

  let context: ContextChunk[] = [];
  try {
    if (process.env.DRAFTLY_AI_MOCK !== '1') {
      await syncIndex(supabase, user.id, auth.accessToken).catch(() => undefined);
      const query = [field, hint, text].filter(Boolean).join('\n').slice(0, 500);
      const [vector] = await embed([query || field], auth.accessToken);
      const { data } = await supabase.rpc('match_knowledge_chunks', {
        query_embedding: toVector(vector),
        match_count: 6,
        min_similarity: 0.2,
        only_ai_allowed: false,
      });
      context = data ?? [];
    }
  } catch {
    context = [];
  }

  if (!context.length) {
    const [{ data: profile }, { data: projects }, { data: experiences }, { data: resume }] = await Promise.all([
      supabase.from('profiles').select('full_name, headline, location, summary, skills').eq('user_id', user.id).maybeSingle(),
      supabase.from('projects').select('name, role, summary, technologies, contributions, challenges, solutions, achievements').eq('user_id', user.id).limit(8),
      supabase.from('work_experiences').select('title, company, description, highlights').eq('user_id', user.id).limit(6),
      supabase.from('resumes').select('extracted').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (profile) {
      context.push({
        title: 'Profile',
        source_type: 'profile',
        content: [profile.full_name, profile.headline, profile.location, profile.summary, profile.skills?.join(', ')].filter(Boolean).join('\n'),
      });
    }
    for (const project of projects ?? []) {
      context.push({
        title: project.name,
        source_type: 'project',
        content: [project.role, project.summary, project.technologies?.join(', '), project.contributions, project.challenges, project.solutions, project.achievements]
          .filter(Boolean)
          .join('\n'),
      });
    }
    for (const experience of experiences ?? []) {
      context.push({
        title: `${experience.title} at ${experience.company}`,
        source_type: 'experience',
        content: [experience.description, experience.highlights].filter(Boolean).join('\n'),
      });
    }
    const sections = resume?.extracted?.sections ?? [];
    if (sections.length) {
      context.push({
        title: 'Resume',
        source_type: 'resume',
        content: sections
          .map((section) => `${section.heading}\n${section.text}`)
          .join('\n')
          .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
          .slice(0, 4000),
      });
    }
    context = context.filter((item) => item.content.trim());
  }

  try {
    const result = await assistField({ action, field, text, charLimit, context, hint });
    await supabase.from('ai_requests').insert({ user_id: user.id, kind: action === 'shorten' ? 'shorten' : action === 'rewrite' ? 'rewrite' : 'draft' });
    if (result.clarification) return NextResponse.json({ clarification: result.clarification, charLimit });
    return NextResponse.json({ text: result.text, charLimit });
  } catch (error) {
    const fallback = context.map((item) => item.content.trim()).find(Boolean);
    if (fallback) return NextResponse.json({ text: fallback.slice(0, charLimit), charLimit });
    if (error instanceof AiError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    return NextResponse.json({ error: 'The AI suggestion could not be prepared. Your text is unchanged.' }, { status: 502 });
  }
}
