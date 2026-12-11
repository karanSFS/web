import {
  authMethods,
  DELETE_REAUTH_COOKIE,
  deletionSecret,
  reauthCookieMatches,
} from '@/lib/account-deletion';
import { deleteUserStorage } from '@/lib/account-storage';
import { createClient } from '@/lib/supabase/server';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const host = request.headers.get('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function clearAuthCookies() {
  const store = await cookies();
  for (const cookie of store.getAll()) {
    if (cookie.name.startsWith('sb-') || cookie.name.includes('auth-token') || cookie.name.startsWith('draftly_delete_reauth')) {
      store.set(cookie.name, '', { path: '/', maxAge: 0 });
    }
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: 'This deletion request was rejected.' }, { status: 403 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });

  const secret = deletionSecret();
  if (!secret) {
    return NextResponse.json({ error: 'Account deletion is not configured.' }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as {
    confirmation?: unknown;
    password?: unknown;
    userId?: unknown;
    user_id?: unknown;
  } | null;

  // The user id is always taken from the verified session. Any id in the body is ignored.
  void body?.userId;
  void body?.user_id;

  const confirmation = typeof body?.confirmation === 'string' ? body.confirmation.trim() : '';
  if (confirmation !== 'DELETE') {
    return NextResponse.json({ error: 'Type DELETE to confirm account deletion.' }, { status: 400 });
  }

  const methods = authMethods(user);
  if (methods.password) {
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password || !user.email) {
      return NextResponse.json({ error: 'Enter your current password to confirm this deletion.' }, { status: 401 });
    }
    const signedInId = user.id;
    const reauth = await supabase.auth.signInWithPassword({ email: user.email, password });
    if (reauth.error || reauth.data.user?.id !== signedInId) {
      return NextResponse.json({ error: 'The password you entered is incorrect.' }, { status: 401 });
    }
  } else if (methods.google) {
    const store = await cookies();
    const marker = store.get(DELETE_REAUTH_COOKIE)?.value;
    if (!reauthCookieMatches(marker, user.id, secret)) {
      return NextResponse.json(
        { error: 'Sign in with Google again before deleting this account.' },
        { status: 401 },
      );
    }
  } else {
    return NextResponse.json({ error: 'Reauthenticate with your current sign-in method before deleting this account.' }, { status: 401 });
  }

  const {
    data: { user: verified },
  } = await supabase.auth.getUser();
  if (!verified || verified.id !== user.id) {
    return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });
  }

  const begun = await supabase.rpc('begin_own_account_deletion');
  if (begun.error) {
    return NextResponse.json({ error: 'Account deletion could not be started. Try again.' }, { status: 500 });
  }
  if (begun.data === 'busy') {
    return NextResponse.json({ error: 'Account deletion is already in progress.' }, { status: 409 });
  }

  const fail = async (message: string, status = 500) => {
    await supabase.rpc('fail_own_account_deletion', { failure_reason: message });
    return NextResponse.json({ error: message, retryable: true }, { status });
  };

  try {
    await supabase.auth.signOut({ scope: 'others' });
    await deleteUserStorage(supabase, verified.id);
    await supabase.rpc('touch_own_account_deletion', { storage_done: true });
    await deleteUserStorage(supabase, verified.id);

    const { count } = await supabase
      .from('knowledge_chunks')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', verified.id);
    void count;

    const completed = await supabase.rpc('complete_own_account_deletion', { server_secret: secret });
    if (completed.error || completed.data !== true) {
      const detail = completed.error?.message ?? '';
      if (detail.includes('Storage cleanup')) {
        return fail('Account deletion could not finish because stored files could not be removed. You can try again.');
      }
      return fail('Account deletion could not finish. Your account is still available. You can try again.');
    }

    const remaining = await supabase.auth.getUser();
    if (remaining.data.user?.id === verified.id) {
      const stillThere = await supabase.from('profiles').select('user_id').eq('user_id', verified.id).maybeSingle();
      if (stillThere.data) {
        return fail('Account deletion could not finish. Your account is still available. You can try again.');
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/stored files|Storage/i.test(message)) {
      return fail('Account deletion could not finish because stored files could not be removed. You can try again.');
    }
    return fail('Account deletion could not finish. Your account is still available. You can try again.');
  }

  try {
    await supabase.auth.signOut({ scope: 'global' });
  } catch {
    // The auth account is already gone; cookies are cleared below.
  }
  await clearAuthCookies();

  return NextResponse.json({ ok: true });
}
