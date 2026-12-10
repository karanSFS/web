import { syncIndex } from '@/lib/ai/knowledge';
import { getRouteAuth } from '@/lib/supabase/route';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await getRouteAuth(request);
  if (!auth) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });

  try {
    const result = await syncIndex(auth.supabase, auth.user.id, auth.accessToken);
    return NextResponse.json({ ...result, indexedAt: new Date().toISOString() });
  } catch (error) {
    console.error('reindex failed', error);
    return NextResponse.json({ error: 'Indexing failed. Your content is safe; try again.' }, { status: 502 });
  }
}
