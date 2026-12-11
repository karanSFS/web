import { EducationManager } from '@/components/records/EducationManager';
import { PageHeader } from '@/components/feedback/PageHeader';
import { createClient } from '@/lib/supabase/server';

export default async function EducationPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data } = await supabase
    .from('education_entries')
    .select('*')
    .eq('user_id', user!.id)
    .order('start_date', { ascending: false });

  return (
    <div>
      <PageHeader title="Education" description="Schools, degrees, scores, and dates for application forms." scene="education" />
      <EducationManager initial={data ?? []} userId={user!.id} />
    </div>
  );
}
