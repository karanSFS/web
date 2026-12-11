import {
  createReauthCookie,
  DELETE_REAUTH_COOKIE,
  DELETE_REAUTH_PENDING_COOKIE,
  deletionSecret,
  reauthCookieMatches,
  reauthCookieOptions,
} from '@/lib/account-deletion';
import { createClient } from '@/lib/supabase/server';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const requested = searchParams.get('next') ?? '/overview';
  const next = requested.startsWith('/') && !requested.startsWith('//') ? requested : '/overview';

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      let destination = next;
      if (!next.startsWith('/settings')) {
        const {
          data: { user: signedIn },
        } = await supabase.auth.getUser();
        if (signedIn) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('onboarding_status, onboarding_skipped')
            .eq('user_id', signedIn.id)
            .maybeSingle();
          const unfinished =
            profile &&
            !profile.onboarding_skipped &&
            profile.onboarding_status !== 'skipped' &&
            profile.onboarding_status !== 'complete' &&
            (profile.onboarding_status === 'pending' || profile.onboarding_status === 'in_progress');
          if (unfinished) destination = '/onboarding';
        }
      }
      const response = NextResponse.redirect(`${origin}${destination}`);
      if (destination === '/onboarding') {
        response.cookies.set('draftly_next', next, { path: '/', maxAge: 60 * 60, sameSite: 'lax' });
      }
      if (next.startsWith('/settings') && next.includes('delete_reauth=1')) {
        const secret = deletionSecret();
        const store = await cookies();
        const pending = store.get(DELETE_REAUTH_PENDING_COOKIE)?.value;
        const {
          data: { user },
        } = await supabase.auth.getUser();
        const pendingUser = pending?.split('.')[0];
        if (secret && user && pendingUser && reauthCookieMatches(pending, pendingUser, secret) && pendingUser === user.id) {
          response.cookies.set(DELETE_REAUTH_COOKIE, createReauthCookie(user.id, secret), reauthCookieOptions);
        }
        response.cookies.set(DELETE_REAUTH_PENDING_COOKIE, '', { path: '/', maxAge: 0 });
      }
      return response;
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback`);
}
