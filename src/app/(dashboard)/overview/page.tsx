import { OverviewView, type SetupItem } from '@/components/overview/OverviewView';
import { aiAvailability } from '@/lib/ai/draft';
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

  const [{ data: profile }, experience, education, projects, answers, ai] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('work_experiences').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('education_entries').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('projects').select('id, name').eq('user_id', userId).order('updated_at', { ascending: false }),
    supabase
      .from('saved_answers')
      .select('*')
      .eq('user_id', userId)
      .order('starred', { ascending: false })
      .order('updated_at', { ascending: false }),
    aiAvailability(supabase, userId),
  ]);

  const firstName =
    profile?.first_name || profile?.full_name?.split(/\s+/)[0] || user?.email?.split('@')[0] || 'there';

  const profileReady = Boolean(profile?.full_name?.trim() && profile?.phone?.trim() && profile?.location?.trim());
  const projectRows = projects.data ?? [];

  const setup: SetupItem[] = [
    { key: 'profile', label: 'Profile details', href: '/profile', done: profileReady },
    { key: 'experience', label: 'Work experience', href: '/experience', done: (experience.count ?? 0) > 0 },
    { key: 'education', label: 'Education', href: '/education', done: (education.count ?? 0) > 0 },
    { key: 'projects', label: 'Project story', href: '/projects', done: projectRows.length > 0 },
  ];

  return (
    <OverviewView
      key={answer ?? 'library'}
      firstName={firstName}
      userId={userId}
      answers={answers.data ?? []}
      projects={projectRows}
      setup={setup}
      initialAnswerId={answer ?? null}
      ai={ai.availability}
      charLimit={ai.charLimit}
    />
  );
}
