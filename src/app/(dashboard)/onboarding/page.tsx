import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { createClient } from '@/lib/supabase/server';

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const userId = user!.id;
  const [{ data: profile }, { data: resumes }] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('resumes').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
  ]);

  if (profile?.onboarding_status === 'pending') {
    await supabase.from('profiles').update({ onboarding_status: 'in_progress' }).eq('user_id', userId);
  }

  const processed = (resumes ?? []).find((resume) => resume.review || resume.status === 'extracted');
  const step = profile?.onboarding_step && profile.onboarding_step !== 'upload'
    ? profile.onboarding_step
    : processed
      ? processed.confirmed_at
        ? 'missing'
        : 'review'
      : 'upload';

  return (
    <OnboardingFlow
      userId={userId}
      initialStep={step}
      resumes={resumes ?? []}
      profile={{
        phone: profile?.phone ?? null,
        linkedin_url: profile?.linkedin_url ?? null,
        github_url: profile?.github_url ?? null,
        website_url: profile?.website_url ?? null,
        skills: profile?.skills ?? [],
        full_name: profile?.full_name ?? null,
        headline: profile?.headline ?? null,
        location: profile?.location ?? null,
        summary: profile?.summary ?? null,
      }}
    />
  );
}
