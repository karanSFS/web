import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { displayFirstName } from '@/lib/profile-quality';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/onboarding');

  const userId = user.id;
  const [{ data: profile }, { data: resumes }] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('resumes').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
  ]);

  if (profile?.onboarding_status === 'complete') redirect('/overview');

  if (profile?.onboarding_status === 'pending') {
    await supabase.from('profiles').update({ onboarding_status: 'in_progress' }).eq('user_id', userId);
  }

  const latest = resumes?.[0] ?? null;
  const processed = (resumes ?? []).find((resume) => resume.review || resume.status === 'extracted');
  const saved = profile?.onboarding_step;
  let step = 'upload';
  if (saved === 'finish' || saved === 'missing' || saved === 'review' || saved === 'analyze') {
    step = saved;
  } else if (processed) {
    step = processed.confirmed_at ? 'missing' : 'review';
  } else if (latest && (latest.status === 'processing' || latest.status === 'uploaded')) {
    step = 'analyze';
  }

  if (step === 'review' && !processed?.review && !latest?.review) step = latest ? 'analyze' : 'upload';
  if (step === 'analyze' && (latest?.review || processed?.review)) step = latest?.confirmed_at || processed?.confirmed_at ? 'missing' : 'review';
  if ((step === 'missing' || step === 'finish') && !(latest?.confirmed_at || processed?.confirmed_at) && profile?.onboarding_step !== 'finish') {
    step = processed?.review || latest?.review ? 'review' : 'upload';
  }

  const metadataName = typeof user.user_metadata?.first_name === 'string' ? user.user_metadata.first_name : '';
  const firstName = displayFirstName(
    {
      first_name: profile?.first_name || metadataName,
      full_name: profile?.full_name || (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null),
      email: profile?.email ?? user.email ?? null,
    },
    user.email,
  );

  return <OnboardingFlow userId={userId} initialStep={step} resumes={resumes ?? []} firstName={firstName} />;
}
