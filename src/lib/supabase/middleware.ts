import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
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
    const url = request.nextUrl.clone();
    url.pathname = '/overview';
    return NextResponse.redirect(url);
  }

  if (user && isProtected && !path.startsWith('/onboarding') && !path.startsWith('/api')) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('onboarding_status, onboarding_skipped')
      .eq('user_id', user.id)
      .maybeSingle();
    if (profile?.onboarding_status === 'pending' && !profile.onboarding_skipped) {
      const url = request.nextUrl.clone();
      url.pathname = '/onboarding';
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
