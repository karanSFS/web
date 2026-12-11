import { ProfileForm } from '@/components/profile/ProfileForm';
import { PageHeader } from '@/components/feedback/PageHeader';
import { createClient } from '@/lib/supabase/server';

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data: profile }, { data: resumes }] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', user!.id).maybeSingle(),
    supabase.from('resumes').select('id').eq('user_id', user!.id).order('created_at', { ascending: false }).limit(1),
  ]);

  let avatarUrl: string | null = null;
  if (profile?.avatar_path) {
    const { data } = await supabase.storage.from('avatars').createSignedUrl(profile.avatar_path, 3600);
    avatarUrl = data?.signedUrl ?? null;
  }

  return (
    <div>
      <PageHeader title="My Profile" description="The details Draftly reuses across every application." />
      <ProfileForm profile={profile} email={user?.email} avatarUrl={avatarUrl} resumeId={resumes?.[0]?.id ?? null} />
    </div>
  );
}
