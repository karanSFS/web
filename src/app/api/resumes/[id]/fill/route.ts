import { fillFromResume } from '@/lib/resume-fill';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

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
    .select('extracted, status')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!resume?.extracted || resume.status !== 'extracted') {
    return NextResponse.json({ error: 'Read this resume before filling your profile.' }, { status: 400 });
  }
  try {
    const filled = await fillFromResume(supabase, user.id, resume.extracted);
    return NextResponse.json({ filled });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not fill your profile.' },
      { status: 500 },
    );
  }
}
