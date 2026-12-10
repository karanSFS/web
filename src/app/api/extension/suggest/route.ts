import { aiAvailability } from '@/lib/ai/draft';
import { embed, syncIndex, toVector } from '@/lib/ai/knowledge';
import { getRouteAuth } from '@/lib/supabase/route';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MIN_SIMILARITY = 0.8;
const MAX_GAP_FROM_TOP = 0.05;

/** Ranks the user's saved answers against an application question for the extension assistant. */
export async function POST(request: Request) {
  const auth = await getRouteAuth(request);
  if (!auth) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });
  const { supabase, user, accessToken } = auth;

  const body = (await request.json().catch(() => ({}))) as { question?: unknown };
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';
  const { availability, charLimit } = await aiAvailability(supabase, user.id);

  if (question.length < 3) return NextResponse.json({ ai: availability, charLimit, ranked: [] });

  try {
    await syncIndex(supabase, user.id, accessToken);
    const [vector] = await embed([question], accessToken);
    const { data, error } = await supabase.rpc('match_knowledge_chunks', {
      query_embedding: toVector(vector),
      match_count: 20,
      min_similarity: MIN_SIMILARITY,
    });
    if (error) throw new Error(error.message);
    const answers = (data ?? []).filter((row) => row.source_type === 'answer');
    const top = answers[0]?.similarity ?? 0;
    const ranked: Array<{ id: string; similarity: number }> = [];
    for (const row of answers) {
      if (top - row.similarity > MAX_GAP_FROM_TOP) break;
      if (!ranked.some((r) => r.id === row.source_id)) {
        ranked.push({ id: row.source_id, similarity: row.similarity });
      }
    }
    return NextResponse.json({ ai: availability, charLimit, ranked });
  } catch (error) {
    console.error('extension suggest failed', error);
    return NextResponse.json({ ai: availability, charLimit, ranked: [], degraded: true });
  }
}
