import { ProjectManager } from '@/components/records/ProjectManager';
import { PageHeader } from '@/components/feedback/PageHeader';
import { createClient } from '@/lib/supabase/server';

export default async function ProjectsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data } = await supabase
    .from('projects')
    .select('*')
    .eq('user_id', user!.id)
    .order('updated_at', { ascending: false });

  return (
    <div>
      <PageHeader title="Projects" description="Your project stories, the source material for tailored answers." scene="projects" />
      <ProjectManager initial={data ?? []} userId={user!.id} />
    </div>
  );
}
