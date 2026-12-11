import { PageHeader } from '@/components/feedback/PageHeader';
import { SettingsView } from '@/components/settings/SettingsView';
import { authMethods, DELETE_REAUTH_COOKIE, deletionSecret, reauthCookieMatches } from '@/lib/account-deletion';
import { aiConfigured } from '@/lib/ai/draft';
import { createClient } from '@/lib/supabase/server';
import { googleSignInEnabled } from '@/lib/supabase/providers';
import { cookies } from 'next/headers';

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data: settings }, { data: extensions }, googleEnabled] = await Promise.all([
    supabase
      .from('user_settings')
      .select('answer_tone, default_char_limit, allow_ai_drafting, include_contact_in_ai')
      .eq('user_id', user!.id)
      .maybeSingle(),
    supabase
      .from('extension_connections')
      .select('*')
      .eq('user_id', user!.id)
      .order('last_seen_at', { ascending: false }),
    googleSignInEnabled(),
  ]);

  const methods = user ? authMethods(user) : { password: true, google: false };
  const secret = deletionSecret();
  const cookieStore = await cookies();
  const googleReauthenticated = Boolean(
    user && secret && reauthCookieMatches(cookieStore.get(DELETE_REAUTH_COOKIE)?.value, user.id, secret),
  );

  return (
    <div>
      <PageHeader title="Settings" description="Account, answer defaults, privacy, and the Chrome extension." scene="settings" />
      <SettingsView
        userId={user!.id}
        aiConfigured={aiConfigured()}
        extensions={extensions ?? []}
        email={user?.email ?? ''}
        usesPassword={methods.password}
        usesGoogle={methods.google}
        googleEnabled={googleEnabled}
        googleReauthenticated={googleReauthenticated}
        initial={
          settings ?? {
            answer_tone: 'professional',
            default_char_limit: 1000,
            allow_ai_drafting: true,
            include_contact_in_ai: false,
          }
        }
      />
    </div>
  );
}
