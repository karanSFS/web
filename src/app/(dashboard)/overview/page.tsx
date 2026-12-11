import { OverviewView, type SetupItem } from '@/components/overview/OverviewView';
import { aiAvailability } from '@/lib/ai/draft';
import { indexStatus } from '@/lib/ai/knowledge';
import { missingQuestions } from '@/lib/missing-questions';
import { displayFirstName, meaningfulHeadline, meaningfulLocation, meaningfulName } from '@/lib/profile-quality';
import { createClient } from '@/lib/supabase/server';

type OverviewPageProps = {
  searchParams: Promise<{ answer?: string }>;
};

export default async function OverviewPage({ searchParams }: OverviewPageProps) {
  const { answer } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const userId = user!.id;

  const [{ data: profile }, experience, education, projects, answers, ai, resumes, index] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('work_experiences').select('*').eq('user_id', userId),
    supabase.from('education_entries').select('*').eq('user_id', userId),
    supabase.from('projects').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
    supabase
      .from('saved_answers')
      .select('*')
      .eq('user_id', userId)
      .order('starred', { ascending: false })
      .order('updated_at', { ascending: false }),
    aiAvailability(supabase, userId),
    supabase.from('resumes').select('id, status, confirmed_at, review').eq('user_id', userId).order('created_at', { ascending: false }),
    indexStatus(supabase, userId).catch(() => null),
  ]);

  const firstName = displayFirstName(profile, user?.email);

  const experienceRows = experience.data ?? [];
  const educationRows = education.data ?? [];
  const projectRows = projects.data ?? [];
  const resumeRows = resumes.data ?? [];
  const latest = resumeRows[0] ?? null;

  const essential = [
    meaningfulName(profile?.full_name, user?.email),
    Boolean(profile?.phone?.trim() || profile?.email?.trim()),
    meaningfulHeadline(profile?.headline) || meaningfulLocation(profile?.location),
    experienceRows.length > 0 || educationRows.length > 0,
  ];
  const essentialDone = essential.filter(Boolean).length;
  const profileReady = essentialDone === essential.length;

  const missingEssential: string[] = [];
  if (!meaningfulName(profile?.full_name, user?.email)) missingEssential.push('full name');
  if (!profile?.phone?.trim() && !profile?.email?.trim()) missingEssential.push('contact details');
  if (!meaningfulLocation(profile?.location) && !meaningfulHeadline(profile?.headline)) missingEssential.push('title or location');
  if (!experienceRows.length && !educationRows.length) missingEssential.push('experience or education');

  const needsDetails = projectRows.filter((project) => project.needs_details);
  const reviewProjects = latest?.review && typeof latest.review === 'object' && !Array.isArray(latest.review) && Array.isArray((latest.review as { projects?: unknown[] }).projects)
    ? ((latest.review as { projects: unknown[] }).projects.length)
    : 0;
  const remainingQuestions = missingQuestions(profile ?? null, projectRows, experienceRows, educationRows).length;

  const actions: Array<{ label: string; href: string }> = [];
  if (profile?.onboarding_status === 'in_progress' || profile?.onboarding_status === 'skipped' || profile?.onboarding_status === 'pending') {
    actions.push({ label: 'Continue resume setup', href: '/onboarding' });
  }
  if (remainingQuestions > 0) {
    actions.push({ label: `Complete ${remainingQuestions} remaining detail${remainingQuestions === 1 ? '' : 's'}`, href: '/resume' });
  }
  if (needsDetails[0]) {
    actions.push({ label: `Add a challenge to ${needsDetails[0].name}`, href: '/projects' });
  }
  if (latest && !latest.confirmed_at && reviewProjects > 0) {
    actions.push({ label: `Review ${reviewProjects} extracted project${reviewProjects === 1 ? '' : 's'}`, href: '/resume' });
  }

  const setup: SetupItem[] = [
    { key: 'profile', label: 'Profile details', href: '/profile', done: profileReady },
    { key: 'experience', label: 'Work experience', href: '/experience', done: experienceRows.length > 0 },
    { key: 'education', label: 'Education', href: '/education', done: educationRows.length > 0 },
    { key: 'projects', label: 'Project story', href: '/projects', done: projectRows.length > 0 },
  ];

  const resumeStatus = !latest
    ? 'No resume imported yet'
    : latest.status === 'failed'
      ? 'Resume extraction failed'
      : latest.confirmed_at
        ? 'Resume imported and confirmed'
        : latest.status === 'extracted'
          ? 'Resume extracted and waiting for review'
          : 'Resume uploaded';

  return (
    <OverviewView
      key={answer ?? 'library'}
      firstName={firstName}
      userId={userId}
      answers={answers.data ?? []}
      projects={projectRows.map((project) => ({ id: project.id, name: project.name }))}
      setup={setup}
      initialAnswerId={answer ?? null}
      ai={ai.availability}
      charLimit={ai.charLimit}
      progress={{
        resumeStatus,
        completion: Math.round((essentialDone / essential.length) * 100),
        missingEssential,
        needsDetails: needsDetails.length,
        knowledgeReady: Boolean(index && index.indexed > 0 && index.pending === 0),
        knowledgePending: index?.pending ?? 0,
        actions,
      }}
    />
  );
}
