import {
  authMethods,
  createReauthCookie,
  DELETE_REAUTH_PENDING_COOKIE,
  deletionSecret,
  reauthCookieOptions,
} from '@/lib/account-deletion';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });

  const secret = deletionSecret();
  if (!secret) return NextResponse.json({ error: 'Account deletion is not configured.' }, { status: 503 });

  const methods = authMethods(user);
  if (!methods.google) {
    return NextResponse.json({ error: 'This account does not use Google sign-in.' }, { status: 400 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(DELETE_REAUTH_PENDING_COOKIE, createReauthCookie(user.id, secret), reauthCookieOptions);
  return response;
}
