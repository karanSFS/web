import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const STATUSES = new Set(['pending', 'in_progress', 'skipped', 'complete']);
const STEPS = new Set(['upload', 'analyze', 'review', 'missing', 'finish']);

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    status?: string;
    step?: string;
    skipped?: boolean;
  } | null;
  const patch: { onboarding_status?: string; onboarding_step?: string; onboarding_skipped?: boolean } = {};
  if (body?.status && STATUSES.has(body.status)) patch.onboarding_status = body.status;
  if (body?.step && STEPS.has(body.step)) patch.onboarding_step = body.step;
  if (typeof body?.skipped === 'boolean') patch.onboarding_skipped = body.skipped;
  if (!Object.keys(patch).length) return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 });
  const { error } = await supabase.from('profiles').update(patch).eq('user_id', user.id);
  if (error) return NextResponse.json({ error: 'Onboarding progress could not be saved.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
