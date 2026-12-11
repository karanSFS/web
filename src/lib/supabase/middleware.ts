import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { needsOnboarding, safeDashboardPath } from '@/lib/onboarding';
import { getSupabasePublishableKey, getSupabaseUrl } from '@/lib/supabase/env';

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(getSupabaseUrl(), getSupabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isAuthRoute = path === '/login' || path === '/signup' || path === '/forgot-password';
  const isResetRoute = path === '/reset-password';
  const isProtected =
    path.startsWith('/overview') ||
    path.startsWith('/profile') ||
    path.startsWith('/resume') ||
    path.startsWith('/experience') ||
    path.startsWith('/projects') ||
    path.startsWith('/education') ||
    path.startsWith('/knowledge-base') ||
    path.startsWith('/settings') ||
    path.startsWith('/onboarding');

  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', path);
    return NextResponse.redirect(url);
  }

  if (!user && isResetRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/forgot-password';
    return NextResponse.redirect(url);
  }

  if (user && (isAuthRoute || path === '/')) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('onboarding_status, onboarding_skipped')
      .eq('user_id', user.id)
      .maybeSingle();
    const url = request.nextUrl.clone();
    const intended = safeDashboardPath(request.nextUrl.searchParams.get('next'));
    url.pathname = needsOnboarding(profile) ? '/onboarding' : path === '/' ? '/overview' : intended === '/overview' ? '/overview' : intended;
    url.search = '';
    const response = NextResponse.redirect(url);
    if (needsOnboarding(profile)) {
      response.cookies.set('draftly_next', intended, { path: '/', maxAge: 60 * 60, sameSite: 'lax' });
    }
    return response;
  }

  if (user && isProtected && !path.startsWith('/onboarding') && !path.startsWith('/api')) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('onboarding_status, onboarding_skipped')
      .eq('user_id', user.id)
      .maybeSingle();
    if (needsOnboarding(profile)) {
      const url = request.nextUrl.clone();
      url.pathname = '/onboarding';
      url.search = '';
      const response = NextResponse.redirect(url);
      response.cookies.set('draftly_next', safeDashboardPath(path), { path: '/', maxAge: 60 * 60, sameSite: 'lax' });
      return response;
    }
  }

  return supabaseResponse;
}
