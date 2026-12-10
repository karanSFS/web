import 'server-only';

import type { Database } from '@/lib/database.types';
import { getSupabasePublishableKey, getSupabaseUrl } from '@/lib/supabase/env';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export type RouteAuth = { supabase: SupabaseClient<Database>; user: User; accessToken: string };

/** Accepts the extension's bearer token or the dashboard's session cookies. */
export async function getRouteAuth(request: Request): Promise<RouteAuth | null> {
  const header = request.headers.get('authorization');
  if (header && /^Bearer\s+/i.test(header)) {
    const token = header.replace(/^Bearer\s+/i, '').trim();
    if (!token) return null;
    const supabase = createClient<Database>(getSupabaseUrl(), getSupabasePublishableKey(), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser(token);
    return user ? { supabase, user, accessToken: token } : null;
  }

  const supabase = (await createServerClient()) as unknown as SupabaseClient<Database>;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) return null;
  return { supabase, user, accessToken: session.access_token };
}
