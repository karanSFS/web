import { PageHeader } from '@/components/feedback/PageHeader';
import { SettingsView } from '@/components/settings/SettingsView';
import { aiConfigured } from '@/lib/ai/draft';
import { createClient } from '@/lib/supabase/server';

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data: settings }, { data: extensions }] = await Promise.all([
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
  ]);

  return (
    <div>
      <PageHeader title="Settings" description="Account, answer defaults, privacy, and the Chrome extension." />
      <SettingsView
        userId={user!.id}
        aiConfigured={aiConfigured()}
        extensions={extensions ?? []}
        email={user?.email ?? ''}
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
