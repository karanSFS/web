import { embed, toVector } from '@/lib/ai/knowledge';
import { getRouteAuth } from '@/lib/supabase/route';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const MIN_SIMILARITY = 0.8;
const MAX_GAP_FROM_TOP = 0.05;

export async function POST(request: Request) {
  const auth = await getRouteAuth(request);
  if (!auth) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });
  const { supabase } = auth;

  const body = (await request.json().catch(() => ({}))) as { query?: unknown };
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  if (query.length < 3 || query.length > 500) {
    return NextResponse.json({ error: 'Search for 3 to 500 characters.' }, { status: 400 });
  }

  try {
    const [vector] = await embed([query], auth.accessToken);
    const { data, error } = await supabase.rpc('match_knowledge_chunks', {
      query_embedding: toVector(vector),
      match_count: 10,
      min_similarity: MIN_SIMILARITY,
    });
    if (error) throw new Error(error.message);
    const top = data?.[0]?.similarity ?? 0;
    return NextResponse.json({ results: (data ?? []).filter((r) => top - r.similarity <= MAX_GAP_FROM_TOP) });
  } catch (error) {
    console.error('semantic search failed', error);
    return NextResponse.json({ error: 'Semantic search is unavailable right now.' }, { status: 502 });
  }
}
