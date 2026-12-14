import { PageHeader } from '@/components/feedback/PageHeader';
import { ResumeWorkspace } from '@/components/resume/ResumeWorkspace';
import { createClient } from '@/lib/supabase/server';

export default async function ResumePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const userId = user!.id;

  const [{ data: resumes }, { data: profile }] = await Promise.all([
    supabase.from('resumes').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('phone, linkedin_url, github_url, website_url, skills, full_name, headline, location, summary')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  return (
    <div>
      <PageHeader title="Resume" description="Upload a PDF, DOC, DOCX, or image (PNG/JPG), review what Draftly finds, and confirm it before it is saved." scene="resume" />
      <ResumeWorkspace
        userId={userId}
        initial={resumes ?? []}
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
    </div>
  );
}
