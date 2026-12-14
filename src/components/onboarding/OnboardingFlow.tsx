'use client';

import { Logo } from '@/components/brand/Logo';
import { ErrorNotice } from '@/components/feedback/ErrorNotice';
import { InlineLoader, Skeleton } from '@/components/feedback/PageLoader';
import { PageArt } from '@/components/art/PageArt';
import { FolderArt, ScanArt, SunriseMark } from '@/components/onboarding/OnboardingArt';
import { OnboardingDetails } from '@/components/onboarding/OnboardingDetails';
import { OnboardingReview, readReview } from '@/components/onboarding/OnboardingReview';
import type { Resume } from '@/lib/database.types';
import { safeDashboardPath } from '@/lib/onboarding';
import type { ResumeReview } from '@/lib/resume-schema';
import { createClient } from '@/lib/supabase/client';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { GeistSans } from 'geist/font/sans';
import { Check, LogOut, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';

const STEPS = [
  { key: 'upload', label: 'Upload' },
  { key: 'analyze', label: 'Analyze' },
  { key: 'review', label: 'Review' },
  { key: 'missing', label: 'Details' },
  { key: 'finish', label: 'Finish' },
] as const;

type Step = (typeof STEPS)[number]['key'];

const MAX_BYTES = 10 * 1024 * 1024;

const CHECKS = [
  { key: 'uploaded', label: 'Resume uploaded' },
  { key: 'extracted', label: 'Text extracted' },
  { key: 'projects', label: 'Finding projects and skills' },
  { key: 'review', label: 'Preparing your review' },
] as const;

function stepIndex(step: Step) {
  return STEPS.findIndex((item) => item.key === step);
}

function checkState(stage: string | null, key: (typeof CHECKS)[number]['key']) {
  const order = ['uploading', 'reading', 'extracting', 'projects', 'review', 'ready', 'confirmed'];
  const current = stage ? order.indexOf(stage) : 0;
  if (key === 'uploaded') return current >= 1 || stage === 'uploading' ? (current >= 1 ? 'done' : 'active') : 'todo';
  if (key === 'extracted') return current >= 3 ? 'done' : current >= 1 ? 'active' : 'todo';
  if (key === 'projects') return current >= 4 ? 'done' : current >= 3 ? 'active' : 'todo';
  return current >= 5 || stage === 'ready' ? 'done' : current >= 4 ? 'active' : 'todo';
}

function intendedDashboard() {
  const match = document.cookie.match(/(?:^|; )draftly_next=([^;]*)/);
  return safeDashboardPath(match ? decodeURIComponent(match[1]) : '/overview');
}

export function OnboardingFlow({
  userId,
  initialStep,
  resumes: initialResumes,
  firstName,
}: {
  userId: string;
  initialStep: string;
  resumes: Resume[];
  firstName: string;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const start = STEPS.some((step) => step.key === initialStep) ? (initialStep as Step) : 'upload';
  const [step, setStep] = useState<Step>(start);
  const [direction, setDirection] = useState(1);
  const [resumes, setResumes] = useState(initialResumes);
  const [activeId, setActiveId] = useState<string | null>(initialResumes[0]?.id ?? null);
  const [review, setReview] = useState<ResumeReview | null>(readReview(initialResumes[0] ?? null));
  const [stage, setStage] = useState<string | null>(initialResumes[0]?.processing_stage ?? null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState({ projects: 0, skills: 0, roles: 0 });
  const input = useRef<HTMLInputElement>(null);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const started = useRef<string | null>(null);
  const active = resumes.find((item) => item.id === activeId) ?? resumes[0] ?? null;

  const persist = useCallback(async (next: Step, status = 'in_progress') => {
    await fetch('/api/onboarding', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, step: next }),
    }).catch(() => undefined);
  }, []);

  const go = useCallback(
    (next: Step) => {
      setDirection(stepIndex(next) >= stepIndex(step) ? 1 : -1);
      setStep(next);
      void persist(next);
    },
    [persist, step],
  );

  const extract = useCallback(
    async (id: string) => {
      setError(null);
      setStage('reading');
      if (poll.current) clearInterval(poll.current);
      poll.current = setInterval(() => {
        void fetch(`/api/resumes/${id}`)
          .then((response) => response.json())
          .then((body: { resume?: { processing_stage?: string | null } }) => {
            if (body.resume?.processing_stage && body.resume.processing_stage !== 'failed') {
              setStage(body.resume.processing_stage);
            }
          })
          .catch(() => undefined);
      }, 700);
      try {
        const response = await fetch(`/api/resumes/${id}/extract`, { method: 'POST' });
        const body = (await response.json()) as { resume?: Resume; review?: ResumeReview; error?: string };
        if (body.resume) {
          setResumes((prev) => prev.map((item) => (item.id === id ? body.resume! : item)));
          setActiveId(id);
        }
        if (!response.ok) {
          setStage('failed');
          setError(body.error ?? 'Resume extraction failed.');
          return;
        }
        if (body.review) setReview(body.review);
        else if (body.resume) setReview(readReview(body.resume));
        setStage('ready');
        setDirection(1);
        setStep('review');
        await persist('review');
      } catch {
        setStage('failed');
        setError('The connection was interrupted while reading the resume. Retry without uploading again.');
      } finally {
        if (poll.current) clearInterval(poll.current);
        poll.current = null;
      }
    },
    [persist],
  );

  useEffect(() => {
    if (step !== 'analyze' || !active) return;
    if (active.review && active.status !== 'processing') {
      setReview(readReview(active));
      setStep('review');
      return;
    }
    if (started.current === active.id) return;
    started.current = active.id;
    void extract(active.id);
  }, [active, extract, step]);

  useEffect(
    () => () => {
      if (poll.current) clearInterval(poll.current);
    },
    [],
  );

  useEffect(() => {
    if (step !== 'finish') return;
    const supabase = createClient();
    void Promise.all([
      supabase.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      supabase.from('profiles').select('skills').eq('user_id', userId).maybeSingle(),
      supabase.from('work_experiences').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    ]).then(([projects, profile, roles]) => {
      setSummary({
        projects: projects.count ?? 0,
        skills: profile.data?.skills?.length ?? review?.skills.length ?? 0,
        roles: roles.count ?? 0,
      });
    });
  }, [review?.skills.length, step, userId]);

  async function upload(file: File) {
    setError(null);
    const name = file.name.toLowerCase();
    const pdf = file.type === 'application/pdf' || name.endsWith('.pdf');
    const docx = name.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (!pdf && !docx) {
      setError('Upload a PDF or DOCX resume.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Choose a file under 10 MB.');
      return;
    }
    const supabase = createClient();
    const ext = docx ? 'docx' : 'pdf';
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    setStage('uploading');
    setDirection(1);
    setStep('analyze');
    void persist('analyze');
    const contentType = docx ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf';
    const stored = await supabase.storage.from('resumes').upload(path, file, { contentType });
    if (stored.error) {
      setStage('failed');
      setError(stored.error.message || 'The resume could not be uploaded.');
      return;
    }
    const { data, error: insertError } = await supabase
      .from('resumes')
      .insert({
        user_id: userId,
        file_path: path,
        file_name: file.name.slice(0, 255),
        size_bytes: file.size,
        mime_type: contentType,
      })
      .select()
      .single();
    if (insertError || !data) {
      await supabase.storage.from('resumes').remove([path]);
      setStage('failed');
      setError(insertError?.message ?? 'Could not save the resume record.');
      return;
    }
    setResumes((prev) => [data, ...prev]);
    setActiveId(data.id);
    started.current = data.id;
    await extract(data.id);
  }

  async function saveReview(next: ResumeReview) {
    if (!active) return;
    setReview(next);
    await fetch(`/api/resumes/${active.id}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ review: next }),
    }).catch(() => undefined);
  }

  async function confirm() {
    if (!active || !review) return;
    setSaving(true);
    setError(null);
    const response = await fetch(`/api/resumes/${active.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ review }),
    });
    const body = (await response.json()) as { resume?: Resume; error?: string };
    setSaving(false);
    if (!response.ok || !body.resume) {
      setError(body.error ?? 'Could not confirm the extracted information.');
      return;
    }
    setResumes((prev) => prev.map((item) => (item.id === active.id ? body.resume! : item)));
    setReview(readReview(body.resume) ?? review);
    go('missing');
    router.refresh();
  }

  async function skip() {
    await fetch('/api/onboarding', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'skipped', skipped: true, step }),
    });
    router.push(intendedDashboard());
    router.refresh();
  }

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  async function finish() {
    await persist('finish', 'complete');
    router.push('/overview');
    router.refresh();
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void upload(file);
  }

  const currentIndex = stepIndex(step);

  return (
    <div className={`min-h-svh bg-[#FFFcf8] text-[#0F1222] ${GeistSans.className}`}>
      <header className="mx-auto flex w-full max-w-[1180px] items-center justify-between gap-3 px-4 pb-2 pt-5 sm:px-6">
        <Logo size={30} />
        <div className="flex items-center gap-3 sm:gap-4">
          {step !== 'finish' ? (
            <button type="button" onClick={() => void skip()} className="text-[14.5px] font-semibold text-[#2846F5] hover:underline">
              Skip for now
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E4E6EC] bg-white px-3 text-[14px] font-semibold text-[#0F1222] hover:bg-[#F7F8FB]"
          >
            <LogOut size={15} />
            Log out
          </button>
        </div>
      </header>

      <nav aria-label="Onboarding progress" className="mx-auto mt-3 w-full max-w-[560px] px-4">
        <ol className="relative m-0 flex list-none items-start justify-between p-0">
          <span className="absolute left-[8%] right-[8%] top-[15px] h-[2px] bg-[#E6E8EE]" />
          <motion.span
            className="absolute left-[8%] top-[15px] h-[2px] bg-[#22C55E]"
            initial={false}
            animate={{ width: `${Math.max(0, currentIndex) * 21}%` }}
            transition={{ duration: reduce ? 0 : 0.35 }}
          />
          {STEPS.map((item, index) => {
            const done = index < currentIndex;
            const current = index === currentIndex;
            return (
              <li key={item.key} className="relative z-10 flex w-16 flex-col items-center sm:w-20">
                <motion.span
                  layout={!reduce}
                  className={`grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold ${
                    done ? 'bg-[#22C55E] text-white' : current ? 'bg-[#2846F5] text-white' : 'bg-[#EEF0F4] text-[#6B7280]'
                  }`}
                  animate={reduce ? undefined : { scale: current ? 1.06 : 1 }}
                >
                  {done ? <Check size={16} strokeWidth={3} /> : index + 1}
                </motion.span>
                <span className={`mt-1.5 text-[12.5px] font-semibold ${current ? 'text-[#0F1222]' : 'text-[#8A909C]'}`}>{item.label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      <main className="mx-auto w-full max-w-[1180px] px-4 pb-10 pt-8 sm:px-6">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            initial={reduce ? false : { opacity: 0, x: direction * 36 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: direction * -36 }}
            transition={{ duration: reduce ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {step === 'upload' ? (
              <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
                <PageArt scene="upload" variant="panel" className="h-[220px] lg:h-[520px]" />
                <div>
                  <div className="flex items-center gap-3">
                    <SunriseMark />
                    <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.03em] sm:text-[34px]">Welcome to Draftly, {firstName}</h1>
                  </div>
                  <p className="mb-0 mt-2 max-w-[520px] text-[16px] leading-relaxed text-[#6B7280]">
                    Upload your resume and we’ll fill in your profile. You can review everything before saving.
                  </p>
                  <input
                    id="draftly-onboarding-resume-file"
                    ref={input}
                    type="file"
                    accept="application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    aria-label="Resume file"
                    data-testid="resume-input"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) void upload(file);
                    }}
                  />
                  <label
                    htmlFor="draftly-onboarding-resume-file"
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    className={`mt-6 block cursor-pointer rounded-[18px] border-2 border-dashed px-5 py-8 text-center outline-none focus-visible:ring-2 focus-visible:ring-[#2846F5]/40 ${
                      dragging ? 'border-[#2846F5] bg-[#EEF2FF]' : 'border-[#7C8CFF] bg-[#F4F6FF]'
                    }`}
                  >
                    <FolderArt />
                    <p className="mb-0 mt-2 text-[22px] font-extrabold">Drop your resume here</p>
                    <span className="mt-4 inline-flex h-11 items-center rounded-[12px] bg-[#2846F5] px-5 text-[15px] font-semibold text-white hover:bg-[#1F3AE0]">
                      Choose file
                    </span>
                    <p className="mb-0 mt-2 text-[13.5px] text-[#6B7280]">PDF or DOCX</p>
                  </label>
                  <p className="mb-0 mt-3 flex items-center gap-2 text-[13.5px] text-[#6B7280]">
                    <ShieldCheck size={16} className="text-[#2846F5]" />
                    Only you can access your resume.
                  </p>
                  {error ? <ErrorNotice className="mt-4" title="Resume could not be uploaded" message={error} /> : null}
                  {active?.review ? (
                    <button type="button" className="mt-4 text-[14px] font-semibold text-[#2846F5]" onClick={() => go(active.confirmed_at ? 'missing' : 'review')}>
                      Continue with {active.file_name}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {step === 'analyze' ? (
              <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
                <PageArt scene="analyze" variant="panel" className="h-[220px] lg:h-[520px]" />
                <div>
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-[#EEF2FF] text-[#2846F5]" aria-hidden="true">
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M4 8V5h3M16 5h3v3M20 16v3h-3M8 19H5v-3" />
                        <rect x="8" y="8" width="8" height="8" rx="1.5" />
                      </svg>
                    </span>
                    <div>
                      <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.03em] sm:text-[32px]">Reading your resume</h1>
                      <p className="mb-0 mt-1 text-[15px] text-[#6B7280]">{active?.file_name ?? 'Uploading your resume'}</p>
                    </div>
                  </div>
                  <ScanArt />
                  {stage !== 'failed' && !error ? (
                    <div className="mx-auto mt-2 max-w-[360px] rounded-[16px] border border-[#E7E8EC] bg-white px-4 py-3">
                      <InlineLoader label="Reading your resume" />
                      <div className="mt-3 space-y-2">
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-3 w-5/6" />
                        <Skeleton className="h-3 w-2/3" />
                      </div>
                    </div>
                  ) : null}
                  <ol className="mx-auto mt-4 max-w-[320px] list-none space-y-3 p-0" aria-live="polite">
                    {CHECKS.map((item) => {
                      const state = stage === 'failed' ? 'todo' : checkState(stage, item.key);
                      return (
                        <li key={item.key} className="flex items-center gap-3 text-[15px] font-semibold">
                          {state === 'done' ? (
                            <span className="grid h-6 w-6 place-items-center rounded-full bg-[#22C55E] text-white">
                              <Check size={14} strokeWidth={3} />
                            </span>
                          ) : state === 'active' ? (
                            <span className="grid h-6 w-6 place-items-center">
                              <span className={`h-5 w-5 rounded-full border-2 border-[#2846F5] border-t-transparent ${reduce ? '' : 'animate-spin'}`} />
                            </span>
                          ) : (
                            <span className="h-6 w-6 rounded-full border-2 border-[#D5D8E0]" />
                          )}
                          <span className={state === 'todo' ? 'text-[#8A909C]' : 'text-[#0F1222]'}>{item.label}</span>
                        </li>
                      );
                    })}
                  </ol>
                  {error || stage === 'failed' ? (
                    <ErrorNotice
                      className="mt-5"
                      title="We could not finish reading this resume"
                      message={error ?? 'The document was uploaded, but the review could not be prepared. Retry reading without uploading again.'}
                      action={
                        active ? (
                          <button
                            type="button"
                            className="h-10 rounded-[10px] bg-[#2846F5] px-4 text-[14px] font-semibold text-white hover:bg-[#1F3AE0] active:bg-[#1A31C4] active:text-white"
                            onClick={() => {
                              started.current = null;
                              void extract(active.id);
                            }}
                          >
                            Retry reading
                          </button>
                        ) : (
                          <button type="button" className="h-10 rounded-[10px] border border-[#E2E4E9] bg-white px-4 text-[14px] font-semibold text-[#0F1222] active:bg-[#EEF2FF] active:text-[#0F1222]" onClick={() => go('upload')}>
                            Choose another file
                          </button>
                        )
                      }
                    />
                  ) : null}
                </div>
              </div>
            ) : null}

            {step === 'review' ? (
              active && review ? (
                <OnboardingReview
                  resume={active}
                  review={review}
                  onReview={(next) => void saveReview(next)}
                  onConfirm={() => void confirm()}
                  saving={saving}
                  error={error}
                />
              ) : (
                <div className="rounded-[16px] border border-[#E6E8EE] bg-white p-6">
                  <p className="m-0 text-[15px] text-[#4B5160]">Extracted details will appear after the resume is read.</p>
                  <button type="button" className="mt-4 text-[14px] font-semibold text-[#2846F5]" onClick={() => go(active ? 'analyze' : 'upload')}>
                    {active ? 'Continue reading' : 'Upload a resume'}
                  </button>
                </div>
              )
            ) : null}

            {step === 'missing' ? <OnboardingDetails userId={userId} onBack={() => go('review')} onContinue={() => go('finish')} /> : null}

            {step === 'finish' ? (
              <div className="relative text-center">
                <PageArt scene="finish" className="h-[160px] sm:h-[210px]" />
                <div className="relative mx-auto mt-6 h-16 w-40">
                  {!reduce
                    ? ['#60A5FA', '#F472B6', '#FBBF24', '#34D399', '#A78BFA', '#FB7185'].flatMap((color, colorIndex) =>
                        [0, 1, 2].map((piece) => {
                          const index = colorIndex * 3 + piece;
                          return (
                            <motion.span
                              key={`${color}-${piece}`}
                              className="absolute left-1/2 top-1/2 h-2 w-1.5 rounded-[2px]"
                              style={{ background: color }}
                              initial={{ opacity: 0, x: 0, y: 0 }}
                              animate={{
                                opacity: [0, 1, 0],
                                x: Math.cos(index * 0.9) * (48 + piece * 18),
                                y: Math.sin(index * 1.3) * 28 - 16,
                                rotate: index * 28,
                              }}
                              transition={{ duration: 1.5, delay: 0.12 }}
                            />
                          );
                        }),
                      )
                    : null}
                  <motion.div
                    className="absolute left-1/2 top-1 grid h-14 w-14 -translate-x-1/2 place-items-center rounded-full bg-[#22C55E] text-white shadow-[0_8px_20px_rgba(34,197,94,0.28)]"
                    initial={reduce ? false : { scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                  >
                    <Check size={28} strokeWidth={3} />
                  </motion.div>
                </div>
                <h1 className="mb-0 mt-4 text-[30px] font-extrabold tracking-[-0.03em] sm:text-[36px]">You’re all set, {firstName}!</h1>
                <p className="mb-0 mt-2 text-[16px] text-[#6B7280]">Your profile is ready to use.</p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  <span className="rounded-full bg-[#EAF1FF] px-3 py-1.5 text-[13.5px] font-semibold text-[#2846F5]">
                    {summary.projects} project{summary.projects === 1 ? '' : 's'}
                  </span>
                  <span className="rounded-full bg-[#F3EEFF] px-3 py-1.5 text-[13.5px] font-semibold text-[#6D4AFF]">
                    {summary.skills} skill{summary.skills === 1 ? '' : 's'}
                  </span>
                  <span className="rounded-full bg-[#E9F8EF] px-3 py-1.5 text-[13.5px] font-semibold text-[#178A4A]">
                    {summary.roles} role{summary.roles === 1 ? '' : 's'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void finish()}
                  className="mt-6 inline-flex h-12 items-center gap-2 rounded-[12px] bg-[#2846F5] px-6 text-[15px] font-semibold text-white hover:bg-[#1F3AE0]"
                >
                  Go to dashboard
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
