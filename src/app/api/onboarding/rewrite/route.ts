import { rewriteAnswer } from '@/lib/ai/resume-extract';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { text?: string } | null;
  const text = body?.text?.trim() ?? '';
  if (!text) return NextResponse.json({ error: 'Write an answer before rewriting it.' }, { status: 400 });
  try {
    const rewritten = await rewriteAnswer(text);
    return NextResponse.json({ text: rewritten });
  } catch {
    return NextResponse.json({ error: 'The rewrite could not be completed. Your original answer is unchanged.' }, { status: 502 });
  }
}
