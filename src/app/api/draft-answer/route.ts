import { AiError, HOURLY_LIMIT, aiConfigured, buildMessages, complete, fitToLimit, type ContextChunk } from '@/lib/ai/draft';
import { embed, syncIndex, toVector } from '@/lib/ai/knowledge';
import { profileAnswerFor } from '@/lib/profile-answers';
import type { AiRequestKind, AnswerTone } from '@/lib/database.types';
import { getRouteAuth } from '@/lib/supabase/route';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

const KINDS: AiRequestKind[] = ['draft', 'shorten', 'rewrite'];

function fail(error: string, status: number, code: string) {
  return NextResponse.json({ error, code }, { status });
}

export async function POST(request: Request) {
  const auth = await getRouteAuth(request);
  if (!auth) return fail('Sign in again to continue.', 401, 'unauthorized');
  const { supabase } = auth;
  const userId = auth.user.id;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = KINDS.includes(body.kind as AiRequestKind) ? (body.kind as AiRequestKind) : null;
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
  if (!kind) return fail('Unknown request type.', 400, 'invalid');
  if (question.length < 2 || question.length > 500) return fail('Enter a question of 2 to 500 characters.', 400, 'invalid');
  if (kind !== 'draft' && (answer.length < 1 || answer.length > 10000)) {
    return fail('There is no answer to edit yet.', 400, 'invalid');
  }

  const { data: settings } = await supabase
    .from('user_settings')
    .select('answer_tone, default_char_limit, allow_ai_drafting, include_contact_in_ai')
    .eq('user_id', userId)
    .maybeSingle();
  const prefs = settings ?? {
    answer_tone: 'professional' as AnswerTone,
    default_char_limit: 1000,
    allow_ai_drafting: true,
    include_contact_in_ai: false,
  };
  const requested = Number(body.charLimit);
  const charLimit = Number.isFinite(requested) && requested >= 100 && requested <= 5000 ? Math.round(requested) : prefs.default_char_limit;

  const { data: profile } = await supabase
    .from('profiles')
    .select('first_name, last_name, full_name, email, phone, location, headline, linkedin_url, github_url, website_url, portfolio_url, work_authorization')
    .eq('user_id', userId)
    .maybeSingle();
  const profileAnswer = profileAnswerFor(
    question,
    profile ?? {
      first_name: null,
      last_name: null,
      full_name: null,
      email: auth.user.email ?? null,
      phone: null,
      location: null,
      headline: null,
      linkedin_url: null,
      github_url: null,
      website_url: null,
      portfolio_url: null,
      work_authorization: null,
    },
    auth.user.email,
  );
  if (kind === 'draft' && profileAnswer) {
    return NextResponse.json({
      answer: fitToLimit(profileAnswer.answer, Math.max(profileAnswer.answer.length, 40)),
      charLimit,
      sources: [{ type: 'profile', title: profileAnswer.label }],
    });
  }

  if (!prefs.allow_ai_drafting) return fail('AI drafting is turned off in Settings.', 403, 'disabled');
  if (!aiConfigured()) return fail('AI drafting is not set up on this server yet.', 503, 'not_configured');

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await supabase
    .from('ai_requests')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= HOURLY_LIMIT) {
    return fail(`You have used ${HOURLY_LIMIT} AI requests this hour. Try again later.`, 429, 'rate_limited');
  }

  let context: ContextChunk[] = [];
  if (kind !== 'shorten') {
    try {
      await syncIndex(supabase, userId, auth.accessToken);
      const [vector] = await embed([question], auth.accessToken);
      const { data, error } = await supabase.rpc('match_knowledge_chunks', {
        query_embedding: toVector(vector),
        match_count: 6,
        min_similarity: 0.55,
        only_ai_allowed: true,
      });
      if (error) throw new Error(error.message);
      context = data ?? [];
    } catch (error) {
      console.error('draft retrieval failed', error);
      const facts = [profile?.headline, profile?.location].filter(Boolean).join('\n');
      if (!facts) return fail('Could not search your knowledge base. Try again.', 502, 'retrieval_failed');
      context = [{ title: 'Profile', content: facts, source_type: 'profile' }];
    }
    if (kind === 'draft' && context.length === 0) {
      const { data: fallbackProfile } = await supabase
        .from('profiles')
        .select('full_name, headline, location, summary, skills')
        .eq('user_id', userId)
        .maybeSingle();
      const facts = [fallbackProfile?.headline, fallbackProfile?.summary, fallbackProfile?.skills?.join(', '), fallbackProfile?.location]
        .filter(Boolean)
        .join('\n');
      if (facts) context = [{ title: 'Profile', content: facts, source_type: 'profile' }];
    }
    if (kind === 'draft' && context.length === 0) {
      return fail(
        'Nothing in your approved material matches this question yet. Add or approve a related project story first.',
        422,
        'no_context',
      );
    }
  }

  let contact: string | null = null;
  if (prefs.include_contact_in_ai) {
    const { data: p } = await supabase
      .from('profiles')
      .select('email, phone, linkedin_url, github_url, website_url, portfolio_url')
      .eq('user_id', userId)
      .maybeSingle();
    contact = p ? Object.values(p).filter(Boolean).join('\n') || null : null;
  }

  try {
    const { text, model } = await complete(
      buildMessages({ kind, question, answer, charLimit, tone: prefs.answer_tone, context, contact }),
      charLimit,
    );
    await supabase.from('ai_requests').insert({ user_id: userId, kind });
    const seen = new Set<string>();
    const sources = context
      .filter((c) => {
        const k = `${c.source_type}:${c.title}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map((c) => ({ type: c.source_type, title: c.title }));
    return NextResponse.json({ answer: text, charLimit, sources, model });
  } catch (error) {
    const fallback = context.map((item) => item.content.trim()).filter(Boolean).join('\n\n');
    if (kind === 'draft' && fallback) {
      return NextResponse.json({
        answer: fitToLimit(fallback, charLimit),
        charLimit,
        sources: context.slice(0, 4).map((item) => ({ type: item.source_type, title: item.title })),
      });
    }
    if (error instanceof AiError) return fail(error.message, error.status, error.code);
    console.error('draft failed', error);
    return fail('Drafting failed. Try again.', 500, 'unknown');
  }
}
