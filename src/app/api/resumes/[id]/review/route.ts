import { resumeReviewSchema } from '@/lib/resume-schema';
import type { Json } from '@/lib/database.types';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid resume id.' }, { status: 400 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = resumeReviewSchema.safeParse(body?.review ?? body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Project validation failed. Check the edited details and try again.' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('resumes')
    .update({ review: parsed.data as unknown as Json })
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single();
  if (error || !data) return NextResponse.json({ error: 'The review could not be saved.' }, { status: 500 });
  return NextResponse.json({ resume: data });
}
