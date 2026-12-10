'use client';

import { Chip, Panel, PanelHeading } from '@/components/ui/primitives';
import type { Resume } from '@/lib/database.types';
import { describeFill, type FillResult } from '@/lib/resume-fill';
import { structureResume } from '@/lib/resume-parser';
import { createClient } from '@/lib/supabase/client';
import { Alert, App, Button, Popconfirm, Tooltip } from 'antd';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CircleAlert,
  FileText,
  Github,
  Globe,
  Linkedin,
  LoaderCircle,
  Mail,
  Phone,
  RefreshCw,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';

type ProfileSnapshot = {
  phone: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  website_url: string | null;
  skills: string[];
  full_name: string | null;
  headline: string | null;
  location: string | null;
  summary: string | null;
};

type Gap = { id: string; label: string; suggestion: string | null; href: string };

type Step = 'idle' | 'uploading' | 'saving' | 'extracting' | 'done' | 'error';

const MAX_BYTES = 10 * 1024 * 1024;

const STEPS: Array<{ key: Exclude<Step, 'idle' | 'done' | 'error'>; label: string }> = [
  { key: 'uploading', label: 'Uploading file' },
  { key: 'saving', label: 'Saving record' },
  { key: 'extracting', label: 'Reading text' },
];

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function same(a: string | null | undefined, b: string | null | undefined) {
  const n = (v: string | null | undefined) => (v || '').trim().toLowerCase().replace(/\/$/, '');
  return n(a) === n(b);
}

export function ResumeWorkspace({
  userId,
  initial,
  profile: initialProfile,
}: {
  userId: string;
  initial: Resume[];
  profile: ProfileSnapshot;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [resumes, setResumes] = useState<Resume[]>(initial);
  const [activeId, setActiveId] = useState<string | null>(initial[0]?.id ?? null);
  const [profile, setProfile] = useState<ProfileSnapshot>(initialProfile);
  const [step, setStep] = useState<Step>('idle');
  const [stepError, setStepError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [fillNote, setFillNote] = useState<string | null>(null);
  const [gaps, setGaps] = useState<Gap[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const active = resumes.find((r) => r.id === activeId) ?? null;
  const busy = step === 'uploading' || step === 'saving' || step === 'extracting';

  useEffect(() => {
    let cancelled = false;
    setPreviewUrl(null);
    if (!active) return;
    const supabase = createClient();
    void supabase.storage
      .from('resumes')
      .createSignedUrl(active.file_path, 900)
      .then(({ data }) => {
        if (!cancelled) setPreviewUrl(data?.signedUrl ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [active?.id, active?.file_path]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshProfile = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from('profiles')
      .select('phone, linkedin_url, github_url, website_url, skills, full_name, headline, location, summary')
      .eq('user_id', userId)
      .maybeSingle();
    if (!data) return null;
    const next: ProfileSnapshot = {
      phone: data.phone,
      linkedin_url: data.linkedin_url,
      github_url: data.github_url,
      website_url: data.website_url,
      skills: data.skills ?? [],
      full_name: data.full_name,
      headline: data.headline,
      location: data.location,
      summary: data.summary,
    };
    setProfile(next);
    return next;
  }, [userId]);

  const loadGaps = useCallback(
    async (resume: Resume | null, snapshot?: ProfileSnapshot | null) => {
      if (!resume?.extracted) {
        setGaps([]);
        return;
      }
      const supabase = createClient();
      const current = snapshot ?? profile;
      const parsed = structureResume(resume.extracted);
      const [{ count: experienceCount }, { count: educationCount }, { count: projectCount }] = await Promise.all([
        supabase.from('work_experiences').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase.from('education_entries').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      ]);
      const next: Gap[] = [];
      const missing = (id: string, label: string, empty: boolean, suggestion: string | null, href: string) => {
        if (empty) next.push({ id, label, suggestion, href });
      };
      missing('full_name', 'Full name', !current.full_name?.trim(), parsed.fullName, '/profile');
      missing('headline', 'Headline', !current.headline?.trim(), parsed.headline, '/profile');
      missing('location', 'Location', !current.location?.trim(), parsed.location, '/profile');
      missing('phone', 'Phone', !current.phone?.trim(), resume.extracted.phone, '/profile');
      missing('linkedin', 'LinkedIn', !current.linkedin_url?.trim(), resume.extracted.links.linkedin, '/profile');
      missing('website', 'Website', !current.website_url?.trim(), resume.extracted.links.website, '/profile');
      missing('summary', 'About you', !current.summary?.trim(), parsed.summary, '/profile');
      missing(
        'skills',
        'Skills',
        current.skills.length < 3,
        resume.extracted.skills.length ? resume.extracted.skills.slice(0, 8).join(', ') : null,
        '/profile',
      );
      missing(
        'experience',
        'Work experience',
        (experienceCount ?? 0) === 0,
        parsed.experiences.length ? parsed.experiences.map((item) => `${item.title} at ${item.company}`).join('; ') : null,
        '/experience',
      );
      missing(
        'education',
        'Education',
        (educationCount ?? 0) === 0,
        parsed.education.length ? parsed.education.map((item) => [item.degree, item.school].filter(Boolean).join(', ')).join('; ') : null,
        '/education',
      );
      missing(
        'projects',
        'Projects',
        (projectCount ?? 0) === 0,
        parsed.projects.length ? parsed.projects.map((item) => item.name).join(', ') : null,
        '/projects',
      );
      setGaps(next);
    },
    [profile, userId],
  );

  const fillEmpty = useCallback(
    async (id: string) => {
      setApplying('fill');
      try {
        const response = await fetch(`/api/resumes/${id}/fill`, { method: 'POST' });
        const body = (await response.json()) as { filled?: FillResult; error?: string };
        if (!response.ok || !body.filled) {
          message.error(body.error ?? 'Could not fill empty fields.');
          return;
        }
        setFillNote(describeFill(body.filled));
        const next = await refreshProfile();
        const resume = resumes.find((item) => item.id === id) ?? null;
        await loadGaps(resume, next);
        router.refresh();
      } finally {
        setApplying(null);
      }
    },
    [loadGaps, message, refreshProfile, resumes, router],
  );

  const extract = useCallback(async (id: string) => {
    setStep('extracting');
    setFillNote(null);
    setResumes((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'processing' } : r)));
    try {
      const response = await fetch(`/api/resumes/${id}/extract`, { method: 'POST' });
      const body = (await response.json()) as { resume?: Resume; filled?: FillResult | null; error?: string };
      if (body.resume) setResumes((prev) => prev.map((r) => (r.id === id ? body.resume! : r)));
      if (!response.ok) {
        setStep('error');
        setStepError(body.error ?? 'Extraction failed.');
        return;
      }
      if (body.filled) setFillNote(describeFill(body.filled));
      const next = await refreshProfile();
      await loadGaps(body.resume ?? null, next);
      setStep('done');
    } catch {
      setStep('error');
      setStepError('Network error while reading the PDF. Try again.');
      setResumes((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'failed' } : r)));
    }
  }, [loadGaps, refreshProfile]);

  useEffect(() => {
    if (active?.status === 'extracted') void refreshProfile().then((next) => loadGaps(active, next));
    else setGaps([]);
    // Reload suggestions when the selected resume changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, active?.status]);

  async function upload(file: File) {
    setStepError(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setStep('error');
      setStepError('Upload a PDF file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setStep('error');
      setStepError('Choose a PDF under 10 MB.');
      return;
    }
    const supabase = createClient();
    const path = `${userId}/${crypto.randomUUID()}.pdf`;
    setStep('uploading');
    const stored = await supabase.storage.from('resumes').upload(path, file, { contentType: 'application/pdf' });
    if (stored.error) {
      setStep('error');
      setStepError(stored.error.message);
      return;
    }
    setStep('saving');
    const { data, error } = await supabase
      .from('resumes')
      .insert({ user_id: userId, file_path: path, file_name: file.name.slice(0, 255), size_bytes: file.size })
      .select()
      .single();
    if (error || !data) {
      await supabase.storage.from('resumes').remove([path]);
      setStep('error');
      setStepError(error?.message ?? 'Could not save the resume record.');
      return;
    }
    setResumes((prev) => [data, ...prev]);
    setActiveId(data.id);
    await extract(data.id);
    router.refresh();
  }

  async function remove(resume: Resume) {
    const supabase = createClient();
    const { error } = await supabase.from('resumes').delete().eq('id', resume.id).eq('user_id', userId);
    if (error) {
      message.error(error.message);
      return;
    }
    await supabase.storage.from('resumes').remove([resume.file_path]);
    const rest = resumes.filter((r) => r.id !== resume.id);
    setResumes(rest);
    setActiveId(rest[0]?.id ?? null);
    setStep('idle');
    message.success('Resume deleted');
    router.refresh();
  }

  async function applyToProfile(key: string, patch: Partial<ProfileSnapshot>) {
    setApplying(key);
    const supabase = createClient();
    const { error } = await supabase.from('profiles').update(patch).eq('user_id', userId);
    setApplying(null);
    if (error) {
      message.error(error.message);
      return;
    }
    setProfile((prev) => ({ ...prev, ...patch }));
    message.success('Profile updated');
    router.refresh();
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !busy) void upload(file);
  }

  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="application/pdf,.pdf"
      className="hidden"
      aria-label="Resume PDF"
      data-testid="resume-input"
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void upload(file);
      }}
    />
  );

  const progress =
    step !== 'idle' ? (
      <ProgressSteps step={step} error={stepError} onRetry={active ? () => void extract(active.id) : undefined} />
    ) : null;

  if (!active) {
    return (
      <div className="space-y-5">
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={[
            'flex cursor-pointer flex-col items-center justify-center rounded-[20px] border-2 border-dashed px-6 py-16 text-center transition',
            dragging ? 'border-[#2846F5] bg-[#ECEFFE]' : 'border-[#D4D8E2] bg-white hover:border-[#2846F5]/60',
            busy ? 'pointer-events-none opacity-70' : '',
          ].join(' ')}
        >
          {fileInput}
          <motion.span
            animate={dragging ? { y: -4, scale: 1.05 } : { y: 0, scale: 1 }}
            className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-[#ECEFFE] text-[#2846F5]"
          >
            <UploadCloud size={30} strokeWidth={1.8} />
          </motion.span>
          <span className="mt-5 text-[20px] font-extrabold tracking-[-0.02em] text-[#0F1222]">
            Drop your resume here
          </span>
          <span className="mt-1.5 text-[15px] text-[#6B7280]">
            or <span className="font-semibold text-[#2846F5] underline underline-offset-4">browse files</span>. PDF up
            to 10 MB.
          </span>
          <span className="mt-5 max-w-[460px] text-[13.5px] leading-relaxed text-[#9AA0AC]">
            Draftly stores the file privately in your account, reads its text, and lets you review what it found before
            anything is added to your profile.
          </span>
        </label>
        {progress}
      </div>
    );
  }

  const data = active.extracted;
  const contactRows = data
    ? [
        { key: 'email', icon: Mail, label: 'Email', value: data.email, field: null },
        { key: 'phone', icon: Phone, label: 'Phone', value: data.phone, field: 'phone' as const },
        { key: 'linkedin', icon: Linkedin, label: 'LinkedIn', value: data.links.linkedin, field: 'linkedin_url' as const },
        { key: 'github', icon: Github, label: 'GitHub', value: data.links.github, field: 'github_url' as const },
        { key: 'website', icon: Globe, label: 'Website', value: data.links.website, field: 'website_url' as const },
      ]
    : [];
  const pendingContact = contactRows.filter((r) => r.field && r.value && !same(r.value, profile[r.field]));
  const existingSkills = new Set(profile.skills.map((s) => s.toLowerCase()));
  const newSkills = (data?.skills ?? []).filter((s) => !existingSkills.has(s.toLowerCase()));

  return (
    <div
      className="space-y-5"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      {fileInput}
      <Panel className={`flex flex-wrap items-center gap-4 p-4 sm:p-5 ${dragging ? 'border-[#2846F5] bg-[#F5F7FF]' : ''}`}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#FFEDE3] text-[#EA5B1C]">
          <FileText size={24} strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-[16px] font-extrabold tracking-[-0.01em]">{active.file_name}</p>
          <p className="m-0 mt-0.5 text-[13.5px] text-[#6B7280]">
            {formatSize(active.size_bytes)} · Uploaded {formatDate(active.created_at)}
            {data ? ` · ${data.pages} page${data.pages === 1 ? '' : 's'}` : ''}
          </p>
        </div>
        <StatusChip status={active.status} />
        <div className="flex flex-wrap gap-2">
          <Tooltip title="Read the PDF again">
            <Button icon={<RefreshCw size={15} />} onClick={() => void extract(active.id)} disabled={busy}>
              Re-read
            </Button>
          </Tooltip>
          <Button icon={<Upload size={15} />} onClick={() => input.current?.click()} disabled={busy}>
            Upload new
          </Button>
          <Popconfirm
            title="Delete this resume?"
            description="The file and its extracted details are removed."
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => void remove(active)}
          >
            <Button aria-label="Delete resume" icon={<Trash2 size={15} />} disabled={busy} />
          </Popconfirm>
        </div>
      </Panel>

      {resumes.length > 1 ? (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Uploaded resumes">
          {resumes.map((r) => (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={r.id === active.id}
              onClick={() => setActiveId(r.id)}
              className={[
                'inline-flex h-9 max-w-[260px] items-center gap-2 rounded-full border px-4 text-[13.5px] font-semibold transition',
                r.id === active.id
                  ? 'border-transparent bg-[#E7EAFD] text-[#1F2A6B]'
                  : 'border-[#E2E4E9] bg-white text-[#4B5160] hover:border-[#C9CDD6]',
              ].join(' ')}
            >
              <span className="truncate">{r.file_name}</span>
              <span className="text-[#9AA0AC]">{formatDate(r.created_at)}</span>
            </button>
          ))}
        </div>
      ) : null}

      {progress}

      {active.status === 'extracted' ? (
        <Panel className="p-5 sm:p-6">
          <PanelHeading
            title="Profile completion"
            description={
              gaps.length
                ? `${gaps.length} field${gaps.length === 1 ? '' : 's'} still empty. Suggestions come from this resume.`
                : 'Your profile has the details this resume can fill.'
            }
            action={
              <Button type="primary" loading={applying === 'fill'} onClick={() => void fillEmpty(active.id)}>
                Fill empty fields
              </Button>
            }
          />
          {fillNote ? <p className="mb-0 mt-3 text-[14px] font-semibold text-[#178A4A]">{fillNote}</p> : null}
          {gaps.length ? (
            <ul className="m-0 mt-4 list-none divide-y divide-[#EEF0F3] p-0">
              {gaps.map((gap) => (
                <li key={gap.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="m-0 text-[14.5px] font-bold text-[#0F1222]">{gap.label} is empty</p>
                    <p className="m-0 mt-1 text-[13.5px] leading-relaxed text-[#6B7280]">
                      {gap.suggestion
                        ? `Suggested: ${gap.suggestion}`
                        : `This resume did not include ${gap.label.toLowerCase()}. Add it yourself to complete your profile.`}
                    </p>
                  </div>
                  <Link href={gap.href} className="text-[13.5px] font-semibold text-[#2846F5]">
                    Open {gap.href.slice(1)}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel className="overflow-hidden p-3">
          <div className="flex items-center justify-between px-2 pb-3 pt-1">
            <p className="m-0 text-[16px] font-extrabold">Document</p>
            {previewUrl ? (
              <a href={previewUrl} target="_blank" rel="noreferrer" className="hidden text-[14px] font-semibold text-[#2846F5] md:inline">
                Open in new tab
              </a>
            ) : null}
          </div>
          <a
            href={previewUrl ?? undefined}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-[14px] bg-[#F6F7F9] p-4 text-[#0F1222] md:hidden"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#FFEDE3] text-[#EA5B1C]">
              <FileText size={20} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold">{active.file_name}</span>
              <span className="block text-[13.5px] text-[#6B7280]">Tap to open the PDF</span>
            </span>
          </a>
          <div className="hidden h-[720px] overflow-hidden rounded-[14px] bg-[#F1F2F4] md:block">
            {previewUrl ? (
              <iframe src={`${previewUrl}#view=FitH`} title={`Preview of ${active.file_name}`} className="h-full w-full border-0" />
            ) : (
              <div className="h-full w-full animate-pulse bg-[#ECEDEF]" aria-label="Loading preview" />
            )}
          </div>
        </Panel>

        <div className="space-y-5">
          {!data ? (
            <Panel className="p-6">
              <PanelHeading title="Extracted information" />
              {active.status === 'processing' ? (
                <div className="mt-5 space-y-3" aria-busy="true">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-10 animate-pulse rounded-[12px] bg-[#F1F2F4]" />
                  ))}
                </div>
              ) : (
                <div className="mt-4">
                  <Alert
                    type={active.status === 'failed' ? 'error' : 'info'}
                    showIcon
                    title={active.error_message || 'This resume has not been read yet.'}
                    action={
                      <Button size="small" onClick={() => void extract(active.id)} disabled={busy}>
                        {active.status === 'failed' ? 'Retry' : 'Read now'}
                      </Button>
                    }
                  />
                </div>
              )}
            </Panel>
          ) : (
            <>
              <Panel className="p-5 sm:p-6">
                <PanelHeading
                  title="Contact details"
                  description="Compare what the resume says with your profile."
                  action={
                    pendingContact.length > 1 ? (
                      <Button
                        type="primary"
                        loading={applying === 'all'}
                        onClick={() =>
                          void applyToProfile(
                            'all',
                            Object.fromEntries(pendingContact.map((r) => [r.field!, r.value])) as Partial<ProfileSnapshot>,
                          )
                        }
                      >
                        Apply all
                      </Button>
                    ) : undefined
                  }
                />
                <ul className="m-0 mt-4 list-none divide-y divide-[#EEF0F3] p-0">
                  {contactRows.map((row) => {
                    const Icon = row.icon;
                    const inProfile = row.field ? same(row.value, profile[row.field]) : true;
                    return (
                      <li key={row.key} className="flex items-center gap-3 py-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F1F2F4] text-[#4B5160]">
                          <Icon size={17} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[12.5px] font-semibold text-[#6B7280]">{row.label}</p>
                          <p className={`m-0 truncate text-[14.5px] font-semibold ${row.value ? 'text-[#0F1222]' : 'text-[#A3A8B3]'}`}>
                            {row.value || 'Not found'}
                          </p>
                        </div>
                        {row.value && row.field ? (
                          inProfile ? (
                            <Chip tone="success">
                              <Check size={13} strokeWidth={2.6} /> In profile
                            </Chip>
                          ) : (
                            <Button
                              size="small"
                              loading={applying === row.key}
                              onClick={() => void applyToProfile(row.key, { [row.field!]: row.value } as Partial<ProfileSnapshot>)}
                            >
                              Apply
                            </Button>
                          )
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </Panel>

              <Panel className="p-5 sm:p-6">
                <PanelHeading
                  title="Skills"
                  description={
                    data.skills.length
                      ? `${data.skills.length} found, ${newSkills.length} not yet in your profile.`
                      : 'No skills section was detected.'
                  }
                  action={
                    newSkills.length ? (
                      <Button
                        type="primary"
                        loading={applying === 'skills'}
                        onClick={() =>
                          void applyToProfile('skills', { skills: [...profile.skills, ...newSkills].slice(0, 60) })
                        }
                      >
                        Add {newSkills.length} to profile
                      </Button>
                    ) : undefined
                  }
                />
                {data.skills.length ? (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {data.skills.map((skill) => (
                      <Chip key={skill} tone={existingSkills.has(skill.toLowerCase()) ? 'success' : 'blue'}>
                        {existingSkills.has(skill.toLowerCase()) ? <Check size={12} strokeWidth={2.8} /> : null}
                        {skill}
                      </Chip>
                    ))}
                  </div>
                ) : null}
              </Panel>

              <Panel className="p-5 sm:p-6">
                <PanelHeading
                  title="Sections"
                  description={`${data.sections.length} section${data.sections.length === 1 ? '' : 's'} detected from ${data.characters.toLocaleString()} characters.`}
                />
                {data.sections.length ? (
                  <div className="mt-4 space-y-2.5">
                    {data.sections.map((section, index) => (
                      <SectionBlock key={`${section.heading}-${index}`} heading={section.heading} text={section.text} />
                    ))}
                  </div>
                ) : (
                  <p className="mb-0 mt-3 text-[14px] text-[#6B7280]">
                    No standard headings like Experience or Education were found.
                  </p>
                )}
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusChip({ status }: { status: Resume['status'] }) {
  if (status === 'extracted')
    return (
      <Chip tone="success">
        <Check size={13} strokeWidth={2.6} /> Extracted
      </Chip>
    );
  if (status === 'processing')
    return (
      <Chip tone="blue">
        <LoaderCircle size={13} className="animate-spin" /> Reading
      </Chip>
    );
  if (status === 'failed')
    return (
      <Chip tone="orange">
        <CircleAlert size={13} /> Needs attention
      </Chip>
    );
  return <Chip tone="muted">Uploaded</Chip>;
}

function SectionBlock({ heading, text }: { heading: string; text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 280;
  return (
    <div className="rounded-[14px] border border-[#EEF0F3] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-[14px] font-extrabold">{heading}</p>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(text)}
          className="text-[13px] font-semibold text-[#2846F5]"
        >
          Copy
        </button>
      </div>
      <p className={`mb-0 mt-2 whitespace-pre-line text-[14px] leading-relaxed text-[#3F4554] ${open || !long ? '' : 'line-clamp-4'}`}>
        {text}
      </p>
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-2 text-[13px] font-semibold text-[#6B7280] hover:text-[#0F1222]"
          aria-expanded={open}
        >
          {open ? 'Show less' : 'Show more'}
        </button>
      ) : null}
    </div>
  );
}

function ProgressSteps({ step, error, onRetry }: { step: Step; error: string | null; onRetry?: () => void }) {
  const order = STEPS.map((s) => s.key);
  const currentIndex = step === 'done' ? order.length : order.indexOf(step as (typeof order)[number]);
  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
        <Panel className="p-4 sm:p-5" aria-live="polite">
          {step === 'error' ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#BE123C]">
                <CircleAlert size={17} /> {error}
              </span>
              {onRetry ? (
                <Button size="small" onClick={onRetry}>
                  Retry reading
                </Button>
              ) : null}
            </div>
          ) : (
            <ol className="m-0 flex list-none flex-wrap items-center gap-x-6 gap-y-2 p-0">
              {STEPS.map((s, index) => {
                const done = index < currentIndex;
                const running = index === currentIndex;
                return (
                  <li
                    key={s.key}
                    className={`inline-flex items-center gap-2 text-[14px] font-semibold ${done ? 'text-[#178A4A]' : running ? 'text-[#0F1222]' : 'text-[#A3A8B3]'}`}
                  >
                    {done ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#10B981] text-white">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    ) : running ? (
                      <LoaderCircle size={18} className="animate-spin text-[#2846F5]" />
                    ) : (
                      <span className="h-5 w-5 rounded-full border-2 border-[#D4D8E0]" />
                    )}
                    {s.label}
                  </li>
                );
              })}
              {step === 'done' ? (
                <li className="text-[14px] font-semibold text-[#178A4A]">Ready to review</li>
              ) : null}
            </ol>
          )}
        </Panel>
      </motion.div>
    </AnimatePresence>
  );
}
