import { PageHeader } from '@/components/feedback/PageHeader';
import { KnowledgeBase, type KbEntry } from '@/components/kb/KnowledgeBase';
import { indexStatus } from '@/lib/ai/knowledge';
import { createClient } from '@/lib/supabase/server';

function join(...parts: Array<string | null | undefined>) {
  return parts.filter((p) => p && p.trim()).join('\n');
}

export default async function KnowledgeBasePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const userId = user!.id;

  const [projects, answers, experiences, education, resume] = await Promise.all([
    supabase.from('projects').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
    supabase.from('saved_answers').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
    supabase.from('work_experiences').select('*').eq('user_id', userId).order('start_date', { ascending: false }),
    supabase.from('education_entries').select('*').eq('user_id', userId).order('start_date', { ascending: false }),
    supabase
      .from('resumes')
      .select('id, file_name, extracted')
      .eq('user_id', userId)
      .eq('status', 'extracted')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const status = await indexStatus(supabase, userId).catch(() => null);
  const projectRows = projects.data ?? [];
  const projectNames = new Map(projectRows.map((p) => [p.id, p.name]));

  const entries: KbEntry[] = [
    ...projectRows.map((p) => ({
      id: p.id,
      category: 'story' as const,
      title: p.name,
      subtitle: [p.role, p.technologies?.join(', ')].filter(Boolean).join(' · ') || null,
      body: join(p.summary, p.contributions, p.challenges, p.solutions, p.achievements),
      href: '/projects',
      aiReady: p.approved_for_ai,
    })),
    ...(answers.data ?? []).map((a) => ({
      id: a.id,
      category: 'answer' as const,
      title: a.question,
      subtitle: a.project_id ? (projectNames.get(a.project_id) ?? null) : null,
      body: a.answer,
      href: `/overview?answer=${a.id}`,
      aiReady: false,
    })),
    ...(experiences.data ?? []).map((e) => ({
      id: e.id,
      category: 'experience' as const,
      title: e.title,
      subtitle: [e.company, e.location].filter(Boolean).join(' · '),
      body: join(e.description, e.highlights),
      href: '/experience',
      aiReady: false,
    })),
    ...(education.data ?? []).map((e) => ({
      id: e.id,
      category: 'education' as const,
      title: e.school,
      subtitle: [e.degree, e.field_of_study].filter(Boolean).join(', ') || null,
      body: join(e.highlights),
      href: '/education',
      aiReady: false,
    })),
    ...(resume.data?.extracted?.sections ?? []).map((s, index) => ({
      id: `${resume.data!.id}-${index}`,
      category: 'resume' as const,
      title: s.heading,
      subtitle: resume.data!.file_name,
      body: s.text,
      href: '/resume',
      aiReady: false,
    })),
  ];

  return (
    <div>
      <PageHeader title="Knowledge Base" description="Everything Draftly knows about your work, in one searchable place." scene="knowledge" />
      <KnowledgeBase
        entries={entries}
        approvedStories={projectRows.filter((p) => p.approved_for_ai).length}
        totalStories={projectRows.length}
        status={status}
      />
    </div>
  );
}
