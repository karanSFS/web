import { ExperienceManager } from '@/components/records/ExperienceManager';
import { PageHeader } from '@/components/feedback/PageHeader';
import { createClient } from '@/lib/supabase/server';

export default async function ExperiencePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data } = await supabase
    .from('work_experiences')
    .select('*')
    .eq('user_id', user!.id)
    .order('start_date', { ascending: false });

  return (
    <div>
      <PageHeader
        title="Work Experience"
        description="Your roles and outcomes, ready to reuse on any application."
        scene="experience"
      />
      <ExperienceManager initial={data ?? []} userId={user!.id} />
    </div>
  );
}
