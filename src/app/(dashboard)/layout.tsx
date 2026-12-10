import { AppShell } from '@/components/layout/AppShell';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [{ data: profile }, { count: extensionCount }] = await Promise.all([
    supabase.from('profiles').select('first_name, full_name, email, avatar_path').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('extension_connections')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('last_seen_at', new Date(Date.now() - 30 * 24 * 3600_000).toISOString()),
  ]);

  let avatarUrl: string | null = null;
  if (profile?.avatar_path) {
    const { data } = await supabase.storage.from('avatars').createSignedUrl(profile.avatar_path, 3600);
    avatarUrl = data?.signedUrl ?? null;
  }

  const displayName =
    profile?.full_name || profile?.first_name || user.user_metadata?.full_name || null;

  return (
    <AppShell
      email={profile?.email || user.email}
      displayName={displayName}
      avatarUrl={avatarUrl}
      extensionLinked={(extensionCount ?? 0) > 0}
    >
      {children}
    </AppShell>
  );
}
