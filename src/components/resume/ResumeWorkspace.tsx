'use client';

import { ErrorNotice } from '@/components/feedback/ErrorNotice';
import { InlineLoader, Skeleton } from '@/components/feedback/PageLoader';
import { MissingAssistant } from '@/components/onboarding/MissingAssistant';
import { ResumeReanalyze } from '@/components/resume/ResumeReanalyze';
import { PdfPreview } from '@/components/resume/PdfPreview';
import { Chip } from '@/components/ui/primitives';
import type { Resume } from '@/lib/database.types';
import {
  detectResumeKind,
  extensionForKind,
  isAllowedResumeFile,
  mimeForKind,
  RESUME_ACCEPT,
  RESUME_ACCEPT_LABEL,
} from '@/lib/resume-formats';
import { resumeReviewSchema, type ResumeReview, type ReviewField } from '@/lib/resume-schema';
import { createClient } from '@/lib/supabase/client';
import { App, Button, Input, Popconfirm } from 'antd';
import { GeistSans } from 'geist/font/sans';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';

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

const MAX_BYTES = 10 * 1024 * 1024;
const STAGES = [
  { key: 'uploading', label: 'Uploading resume' },
  { key: 'reading', label: 'Reading document' },
  { key: 'extracting', label: 'Deterministic extraction' },
  { key: 'gemini', label: 'AI analysis (Gemini → OpenAI fallback)' },
  { key: 'projects', label: 'Verifying projects and skills' },
  { key: 'review', label: 'Preparing trusted review' },
] as const;

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function statusLabel(status: string, validation?: string | null) {
  if (status === 'confirmed') return 'Confirmed';
  if (validation === 'verified' && status === 'extracted') return 'Verified';
  if (status === 'needs_review' || validation === 'needs_review') return 'Needs review';
  if (status === 'missing_details' || validation === 'missing') return 'Ask you';
  if (validation === 'suggestion') return 'AI suggestion';
  return 'Extracted';
}

function statusTone(status: string, validation?: string | null): 'success' | 'orange' | 'blue' | 'muted' {
  if (status === 'confirmed' || validation === 'verified') return 'success';
  if (status === 'needs_review' || validation === 'needs_review') return 'orange';
  if (status === 'missing_details' || validation === 'missing') return 'blue';
  return 'muted';
}

function readReview(resume: Resume | null): ResumeReview | null {
  if (!resume?.review) return null;
  const parsed = resumeReviewSchema.safeParse(resume.review);
  return parsed.success ? parsed.data : null;
}

export function ResumeWorkspace({
  userId,
  initial,
  profile: _profile,
  onboarding = false,
  onConfirmed,
}: {
  userId: string;
  initial: Resume[];
  profile: ProfileSnapshot;
  onboarding?: boolean;
  onConfirmed?: () => void;
}) {
  void _profile;
  const router = useRouter();
  const { message } = App.useApp();
  const [resumes, setResumes] = useState<Resume[]>(initial);
  const [activeId, setActiveId] = useState<string | null>(initial[0]?.id ?? null);
  const [review, setReview] = useState<ResumeReview | null>(readReview(initial[0] ?? null));
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [sourceNote, setSourceNote] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'preview' | 'details'>('details');
  const [saving, setSaving] = useState(false);
  const [showMissing, setShowMissing] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const previewBox = useRef<HTMLDivElement>(null);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const prepared = useRef<string | null>(null);

  const active = resumes.find((item) => item.id === activeId) ?? null;
  const busy = Boolean(stage && stage !== 'ready' && stage !== 'failed');

  const onPages = useCallback((count: number) => setPages(count), []);

  useEffect(() => {
    let cancelled = false;
    setPreviewUrl(null);
    setPage(1);
    if (!active) return;
    const supabase = createClient();
    void supabase.storage
      .from('resumes')
      .createSignedUrl(active.file_path, 900)
      .then(({ data }) => {
        if (!cancelled) setPreviewUrl(data?.signedUrl ?? null);
      });
    void supabase.storage
      .from('resumes')
      .createSignedUrl(active.file_path, 900, { download: active.file_name })
      .then(({ data }) => {
        if (!cancelled) setDownloadUrl(data?.signedUrl ?? null);
      });
    return () => {
      cancelled = true;
    };
    // active object identity changes during status polls; key off stable fields only
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resume file identity
  }, [active?.id, active?.file_path, active?.file_name]);

  useEffect(() => {
    setReview(readReview(active));
    setShowMissing(Boolean(active?.confirmed_at));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- review payload / confirmation
  }, [active?.id, active?.review, active?.confirmed_at]);

  useEffect(() => {
    if (mobileTab !== 'preview') return;
    previewBox.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [mobileTab]);

  const extract = useCallback(async (id: string) => {
    setError(null);
    setStage('reading');
    setResumes((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'processing' } : item)));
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
      if (body.resume) setResumes((prev) => prev.map((item) => (item.id === id ? body.resume! : item)));
      if (!response.ok) {
        setStage('failed');
        setError(body.error ?? 'Resume extraction failed.');
        return;
      }
      if (body.review) setReview(body.review);
      setStage('ready');
      await fetch('/api/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'in_progress', step: 'review' }),
      }).catch(() => undefined);
    } catch {
      setStage('failed');
      setError('The connection was interrupted while reading the resume. Retry without uploading again.');
      setResumes((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'failed' } : item)));
    } finally {
      if (poll.current) clearInterval(poll.current);
      poll.current = null;
    }
  }, []);

  useEffect(() => {
    if (!active || active.review || active.status !== 'extracted' || prepared.current === active.id) return;
    prepared.current = active.id;
    void extract(active.id);
  }, [active, extract]);

  // Enter finishes an open field edit; Ctrl/Cmd+Enter confirms when review is ready.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter') return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      if (busy || saving) return;

      if (editing && !event.metaKey && !event.ctrlKey) {
        // FieldRow also handles onPressEnter; this covers native inputs.
        if (target.tagName === 'INPUT' || target.closest('.ant-input')) {
          event.preventDefault();
          setEditing(null);
        }
        return;
      }

      if ((event.metaKey || event.ctrlKey) && review && !showMissing) {
        event.preventDefault();
        void confirm();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => () => {
    if (poll.current) clearInterval(poll.current);
  }, []);

  async function upload(file: File) {
    setError(null);
    if (!isAllowedResumeFile(file)) {
      setError('Upload a PDF, DOC, DOCX, PNG, JPG, or WEBP resume.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Choose a file under 10 MB.');
      return;
    }
    const kind = detectResumeKind(file.name, file.type);
    if (!kind) {
      setError('Upload a PDF, DOC, DOCX, PNG, JPG, or WEBP resume.');
      return;
    }
    const supabase = createClient();
    const ext = extensionForKind(kind, file.name);
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    setStage('uploading');
    const contentType = mimeForKind(kind, file.name);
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
    await extract(data.id);
    router.refresh();
  }

  async function saveReview(next: ResumeReview) {
    if (!active) return;
    setReview(next);
    setSaving(true);
    const response = await fetch(`/api/resumes/${active.id}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ review: next }),
    });
    setSaving(false);
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      message.error(body.error ?? 'The review could not be saved.');
    }
  }

  async function confirm() {
    if (!active || !review) return;
    setSaving(true);
    const response = await fetch(`/api/resumes/${active.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ review }),
    });
    const body = (await response.json()) as { resume?: Resume; error?: string };
    setSaving(false);
    if (!response.ok || !body.resume) {
      setError(body.error ?? 'Database persistence failed.');
      message.error(body.error ?? 'Could not confirm the extracted information.');
      return;
    }
    setResumes((prev) => prev.map((item) => (item.id === active.id ? body.resume! : item)));
    setReview(readReview(body.resume));
    setShowMissing(true);
    message.success('Extracted information confirmed');
    onConfirmed?.();
    router.refresh();
  }

  async function finishLater() {
    if (review) await saveReview(review);
    await fetch('/api/onboarding', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'in_progress', step: review ? 'review' : 'upload' }),
    });
    message.success('Progress saved');
    if (onboarding) router.push('/overview');
  }

  async function remove(resume: Resume) {
    const supabase = createClient();
    const { error: deleteError } = await supabase.from('resumes').delete().eq('id', resume.id).eq('user_id', userId);
    if (deleteError) {
      message.error(deleteError.message);
      return;
    }
    await supabase.storage.from('resumes').remove([resume.file_path]);
    const rest = resumes.filter((item) => item.id !== resume.id);
    setResumes(rest);
    setActiveId(rest[0]?.id ?? null);
    setReview(readReview(rest[0] ?? null));
    setStage(null);
    message.success('Resume deleted');
    router.refresh();
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !busy) void upload(file);
  }

  function selectSource(value: string | null | undefined) {
    if (!value) return;
    setHighlight(value);
    setSourceNote(value);
    setMobileTab('preview');
  }

  const fileInput = (
    <input
      id="draftly-resume-file"
      ref={input}
      type="file"
      accept={RESUME_ACCEPT}
      className="sr-only"
      aria-label="Resume file"
      data-testid="resume-input"
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void upload(file);
      }}
    />
  );

  const stageIndex = stage === 'ready' || stage === 'confirmed' ? STAGES.length : Math.max(0, STAGES.findIndex((entry) => entry.key === stage));
  const stageLabel = STAGES.find((entry) => entry.key === stage)?.label ?? (stage === 'ready' ? 'Ready to review' : null);
  const progress = stage ? (
    <div className="rounded-[14px] border border-[#E7E8EC] bg-white px-4 py-3" aria-live="polite" aria-busy={busy}>
      {stage === 'failed' || error ? (
        <ErrorNotice
          title="We could not finish reading this resume"
          message={error ?? 'The document was uploaded, but the review could not be prepared. Retry reading without uploading again.'}
          action={
            active ? (
              <Button size="small" onClick={() => void extract(active.id)}>
                Retry reading
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-3">
          {busy ? (
            <div className="flex items-center gap-3">
              <span className="draftly-loader-ring inline-block h-8 w-8 shrink-0 rounded-full" aria-hidden />
              <div className="min-w-0">
                <p className="m-0 text-[14px] font-extrabold text-[#0F1222]">{stageLabel ?? 'Reading resume…'}</p>
                <p className="m-0 text-[12.5px] text-[#6B7280]">
                  Hybrid analysis may take longer on complex layouts. Draftly never invents missing facts — uncertain fields stay blank for you to confirm.
                </p>
              </div>
            </div>
          ) : null}
          <div className="h-1.5 overflow-hidden rounded-full bg-[#EEF0F6]" role="progressbar" aria-valuemin={0} aria-valuemax={STAGES.length} aria-valuenow={Math.min(stageIndex + 1, STAGES.length)}>
            <span
              className={`block h-full rounded-full bg-[#2846F5] transition-[width] duration-500 ${busy ? 'draftly-loader-bar w-1/2' : ''}`}
              style={busy ? undefined : { width: `${Math.round((Math.min(stageIndex, STAGES.length) / STAGES.length) * 100)}%` }}
            />
          </div>
          <ol className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
            {STAGES.map((item, index) => {
              const done = index < stageIndex || stage === 'ready';
              const running = item.key === stage;
              return (
                <li key={item.key} className={`text-[13.5px] font-semibold ${done ? 'text-[#178A4A]' : running ? 'text-[#0F1222]' : 'text-[#A3A8B3]'}`}>
                  {running && busy ? <span className="draftly-inline-spinner mr-1.5 inline-block h-3 w-3 rounded-full border-2 border-[#2846F5]/25 border-t-[#2846F5] align-[-1px]" aria-hidden /> : null}
                  {item.label}
                </li>
              );
            })}
            {stage === 'ready' ? <li className="text-[13.5px] font-semibold text-[#178A4A]">Ready to review</li> : null}
          </ol>
        </div>
      )}
    </div>
  ) : null;

  if (!active) {
    return (
      <div className={`space-y-4 ${GeistSans.className}`}>
        {fileInput}
        <label
          htmlFor="draftly-resume-file"
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              input.current?.click();
            }
          }}
          tabIndex={0}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-[16px] border-2 border-dashed px-6 py-14 text-center outline-none focus-visible:border-[#2846F5] focus-visible:ring-2 focus-visible:ring-[#2846F5]/40 ${dragging ? 'border-[#2846F5] bg-[#ECEFFE]' : 'border-[#D4D8E2] bg-[#FFFcf8]'}`}
        >
          <UploadCloud size={28} className="text-[#2846F5]" aria-hidden />
          <span className="mt-4 text-[20px] font-extrabold text-[#0F1222]">Drop your resume here</span>
          <span className="mt-1 text-[15px] text-[#6B7280]">{RESUME_ACCEPT_LABEL}. You review everything before it is saved.</span>
          <span className="mt-4 text-[14px] font-semibold text-[#2846F5]">Or click to choose a file</span>
        </label>
        {progress}
        {error && !stage ? <ErrorNotice title="Resume could not be uploaded" message={error} /> : null}
      </div>
    );
  }

  const preview = (
    <section className="flex min-h-[520px] min-w-0 flex-col overflow-hidden rounded-[16px] border border-[#E7E8EC] bg-[#FFFcf8]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E8EC] px-3 py-2">
        <p className="m-0 w-full truncate text-[14px] font-bold sm:mr-auto sm:w-auto">{active.file_name}</p>
        <Button size="small" aria-label="Previous page" icon={<ChevronLeft size={14} />} disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} />
        <span className="text-[12.5px] font-semibold text-[#6B7280]">
          {page} / {pages}
        </span>
        <Button size="small" aria-label="Next page" icon={<ChevronRight size={14} />} disabled={page >= pages} onClick={() => setPage((value) => Math.min(pages, value + 1))} />
        <Button size="small" aria-label="Zoom out" icon={<Minus size={14} />} onClick={() => { setFitWidth(false); setZoom((value) => Math.max(0.6, Number((value - 0.15).toFixed(2)))); }} />
        <Button size="small" aria-label="Zoom in" icon={<Plus size={14} />} onClick={() => { setFitWidth(false); setZoom((value) => Math.min(2.2, Number((value + 0.15).toFixed(2)))); }} />
        <Button size="small" onClick={() => setFitWidth(true)}>
          Fit width
        </Button>
        <Button size="small" aria-label="Fullscreen preview" icon={<Maximize2 size={14} />} onClick={() => void previewBox.current?.requestFullscreen?.()} />
        {downloadUrl ? (
          <a href={downloadUrl} className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-[#E7E8EC] px-2 text-[12.5px] font-semibold text-[#0F1222]">
            <Download size={14} /> Download
          </a>
        ) : null}
        <Button size="small" icon={<Upload size={14} />} onClick={() => input.current?.click()} disabled={busy}>
          Replace
        </Button>
      </div>
      <div ref={previewBox} className="h-[640px] overflow-auto bg-[#F7F5F2] p-3 [scrollbar-gutter:stable]">
        {/\.(png|jpe?g|webp)$/i.test(active.file_name) || (active.mime_type ?? '').startsWith('image/') ? (
          previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt={active.file_name} className="mx-auto max-h-full max-w-full rounded-[12px] object-contain shadow-sm" />
          ) : (
            <div className="space-y-3 rounded-[12px] bg-white p-4" aria-label="Loading preview" aria-busy="true">
              <InlineLoader label="Loading preview" />
              <Skeleton className="h-[420px] w-full rounded-[12px]" />
            </div>
          )
        ) : active.file_name.toLowerCase().endsWith('.docx') || active.file_name.toLowerCase().endsWith('.doc') ? (
          <div className="whitespace-pre-wrap rounded-[12px] bg-white p-4 text-[13.5px] leading-relaxed text-[#3F4554]">
            {(review?.sourceLines ?? []).length ? (
              (review?.sourceLines ?? []).map((line, index) => (
                <p key={`${line}-${index}`} className={`m-0 ${highlight && line.toLowerCase().includes(highlight.toLowerCase().slice(0, 32)) ? 'bg-[#F4C430]/40' : ''}`}>
                  {line}
                </p>
              ))
            ) : (
              <p className="m-0 text-[#6B7280]">Word preview shows extracted text after reading finishes.</p>
            )}
          </div>
        ) : previewUrl ? (
          <PdfPreview url={previewUrl} fileName={active.file_name} page={page} zoom={zoom} fitWidth={fitWidth} highlight={highlight} onPages={onPages} />
        ) : (
          <div className="space-y-3 rounded-[12px] bg-white p-4" aria-label="Loading preview" aria-busy="true">
            <InlineLoader label="Loading preview" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-[420px] w-full rounded-[12px]" />
          </div>
        )}
      </div>
      {sourceNote ? <p className="m-0 border-t border-[#E7E8EC] px-3 py-2 text-[12.5px] text-[#6B7280]">Source: {sourceNote}</p> : null}
    </section>
  );

  const details = (
    <section className="h-[700px] min-w-0 overflow-auto rounded-[16px] border border-[#E7E8EC] bg-white p-3">
      {!review ? (
        active.status === 'failed' ? (
          <ErrorNotice
            title="We could not finish reading this resume"
            message={active.error_message || 'Retry reading to prepare the review again.'}
          />
        ) : busy ? (
          <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-4 px-4 text-center" role="status" aria-live="polite" aria-busy="true">
            <span className="draftly-loader-ring inline-block h-12 w-12 rounded-full" aria-hidden />
            <div>
              <p className="m-0 text-[16px] font-extrabold text-[#0F1222]">{stageLabel ?? 'Reading your resume…'}</p>
              <p className="mb-0 mt-1 text-[13.5px] text-[#6B7280]">Extracted details will show here when this step finishes.</p>
            </div>
            <div className="w-full max-w-[280px] space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-5/6" />
            </div>
          </div>
        ) : (
          <p className="text-[14px] text-[#6B7280]">Extracted information will appear here after the resume is read.</p>
        )
      ) : (
        <div className="space-y-3">
          <p className="m-0 break-words text-[13.5px] text-[#6B7280]">{review.projectMessage}</p>
          {review.analysis ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[#F7F8FC] px-3 py-2">
              <p className="m-0 text-[12.5px] text-[#3F4554]">
                {review.analysis.fieldsVerified} verified · {review.analysis.fieldsNeedsReview} need review · {review.analysis.fieldsMissing} ask you
                {review.analysis.geminiUsed
                  ? ' · Gemini checked'
                  : review.analysis.openaiExtractUsed
                    ? ' · OpenAI fallback'
                    : ' · Internal parser'}
                {review.analysis.openaiVerifyUsed ? ' · OpenAI verified conflicts' : ''}
              </p>
              <Button
                size="small"
                onClick={() =>
                  setReview((prev) =>
                    prev
                      ? {
                          ...prev,
                          personal: prev.personal.map((field) =>
                            field.validation === 'verified' && field.value
                              ? { ...field, include: true, status: 'extracted' }
                              : field,
                          ),
                          experiences: prev.experiences.map((row) =>
                            row.status === 'extracted' ? { ...row, include: true } : row,
                          ),
                          education: prev.education.map((row) =>
                            row.status === 'extracted' ? { ...row, include: true } : row,
                          ),
                          projects: prev.projects.map((row) =>
                            row.status === 'extracted' ? { ...row, include: true } : row,
                          ),
                        }
                      : prev,
                  )
                }
              >
                Include all verified
              </Button>
            </div>
          ) : null}
          {review.warnings.map((warning) => (
            <p key={warning} className="m-0 text-[13px] text-[#B4410F]">
              {warning}
            </p>
          ))}
          <Section
            title="Contact details"
            count={review.personal.filter((item) => item.value).length}
            hint="Uncertain fields are listed first. Select a field to highlight supporting resume text."
          >
            <p className="sr-only">Personal information</p>
            {review.personal.map((item) => (
              <FieldRow
                key={item.key}
                label={item.label}
                value={item.value}
                status={active.confirmed_at ? 'confirmed' : item.status}
                validation={item.validation}
                method={item.method}
                sourceText={item.sourceText}
                match={item.match}
                current={item.current}
                editing={editing === item.key}
                onSelect={() => selectSource(item.sourceText ?? item.source ?? item.value)}
                onEdit={() => setEditing(item.key)}
                onDone={() => setEditing(null)}
                onChange={(value) =>
                  setReview((prev) =>
                    prev
                      ? {
                          ...prev,
                          personal: prev.personal.map((field) =>
                            field.key === item.key
                              ? { ...field, value, include: Boolean(value), validation: value ? 'needs_review' : 'missing', method: 'user' }
                              : field,
                          ),
                        }
                      : prev,
                  )
                }
                onToggle={() =>
                  setReview((prev) =>
                    prev
                      ? { ...prev, personal: prev.personal.map((field) => (field.key === item.key ? { ...field, include: !field.include } : field)) }
                      : prev,
                  )
                }
                include={item.include}
                conflict={item.match === 'conflict'}
                applyChanges={Boolean(item.applyChanges)}
                onApply={() =>
                  setReview((prev) =>
                    prev
                      ? {
                          ...prev,
                          personal: prev.personal.map((field: ReviewField) =>
                            field.key === item.key ? { ...field, applyChanges: !field.applyChanges, include: true } : field,
                          ),
                        }
                      : prev,
                  )
                }
                onRemove={() =>
                  setReview((prev) =>
                    prev
                      ? {
                          ...prev,
                          personal: prev.personal.map((field) =>
                            field.key === item.key ? { ...field, include: false, value: null, validation: 'missing' } : field,
                          ),
                        }
                      : prev,
                  )
                }
              />
            ))}
          </Section>
          {(review.suggestions?.length ?? 0) > 0 ? (
            <Section title="AI suggestions (not facts)" count={review.suggestions!.length} hint="These are optional wording ideas — they are not copied from your resume as facts.">
              {review.suggestions!.map((item) => (
                <div key={`${item.key}-${item.value}`} className="rounded-[12px] border border-dashed border-[#D4D8E2] px-3 py-2">
                  <p className="m-0 text-[12px] font-semibold text-[#6B7280]">{item.label}</p>
                  <p className="m-0 text-[14px] text-[#3F4554]">{item.value}</p>
                  {item.reason ? <p className="mb-0 mt-1 text-[12px] text-[#9AA0AC]">{item.reason}</p> : null}
                </div>
              ))}
            </Section>
          ) : null}
          <Section title="Experience" count={review.experiences.length}>
            {review.experiences.map((item) => (
              <article key={item.id} className="rounded-[12px] border border-[#EEF0F3] p-3">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="text-left" onClick={() => selectSource(item.source)}>
                    <p className="m-0 text-[14px] font-bold">
                      {item.title} · {item.company}
                    </p>
                    <p className="m-0 text-[12.5px] text-[#6B7280]">
                      {[item.start_label, item.is_current ? 'Present' : item.end_label].filter(Boolean).join(' – ') || 'Dates not listed'}
                    </p>
                  </button>
                  <Chip tone={statusTone(active.confirmed_at ? 'confirmed' : item.status)}>
                    {statusLabel(active.confirmed_at ? 'confirmed' : item.status)}
                  </Chip>
                </div>
                {item.match !== 'new' ? <p className="mb-0 mt-1 text-[12.5px] text-[#6B7280]">{item.match === 'conflict' ? `Conflict with saved record: ${item.current}` : item.match === 'duplicate' ? 'Already saved. Empty fields can be filled.' : 'Changed compared with the saved record.'}</p> : null}
                <Input.TextArea
                  className="mt-2"
                  rows={2}
                  value={item.description ?? ''}
                  aria-label={`Description for ${item.title}`}
                  onChange={(event) =>
                    setReview((prev) =>
                      prev
                        ? { ...prev, experiences: prev.experiences.map((row) => (row.id === item.id ? { ...row, description: event.target.value } : row)) }
                        : prev,
                    )
                  }
                />
                <div className="mt-2 flex gap-2">
                  <Button size="small" onClick={() => setReview((prev) => (prev ? { ...prev, experiences: prev.experiences.map((row) => (row.id === item.id ? { ...row, include: !row.include } : row)) } : prev))}>
                    {item.include ? 'Exclude' : 'Include'}
                  </Button>
                  {item.match === 'conflict' ? (
                    <Button size="small" onClick={() => setReview((prev) => (prev ? { ...prev, experiences: prev.experiences.map((row) => (row.id === item.id ? { ...row, applyChanges: true, include: true } : row)) } : prev))}>
                      Use extracted value
                    </Button>
                  ) : null}
                  <Button size="small" onClick={() => setReview((prev) => (prev ? { ...prev, experiences: prev.experiences.filter((row) => row.id !== item.id) } : prev))}>
                    Remove
                  </Button>
                </div>
              </article>
            ))}
            <Button
              size="small"
              className="mt-2"
              onClick={() =>
                setReview((prev) =>
                  prev
                    ? {
                        ...prev,
                        experiences: [
                          ...prev.experiences,
                          {
                            id: `exp-${crypto.randomUUID()}`,
                            include: true,
                            company: 'Company',
                            title: 'Role',
                            location: null,
                            employment_type: null,
                            start_date: null,
                            end_date: null,
                            start_label: null,
                            end_label: null,
                            is_current: false,
                            description: null,
                            highlights: null,
                            status: 'needs_review',
                            match: 'new',
                          },
                        ],
                      }
                    : prev,
                )
              }
            >
              Add experience
            </Button>
          </Section>
          <Section title="Education" count={review.education.length}>
            {review.education.map((item) => (
              <article key={item.id} className="rounded-[12px] border border-[#EEF0F3] p-3">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="text-left" onClick={() => selectSource(item.source)}>
                    <p className="m-0 text-[14px] font-bold">{[item.degree, item.school].filter(Boolean).join(', ')}</p>
                    <p className="m-0 text-[12.5px] text-[#6B7280]">{item.gpa ? `Score ${item.gpa}` : 'Score not listed'}</p>
                  </button>
                  <Chip tone={statusTone(active.confirmed_at ? 'confirmed' : item.status)}>
                    {statusLabel(active.confirmed_at ? 'confirmed' : item.status)}
                  </Chip>
                </div>
                <Input
                  className="mt-2"
                  value={item.school}
                  aria-label="School"
                  onChange={(event) =>
                    setReview((prev) =>
                      prev ? { ...prev, education: prev.education.map((row) => (row.id === item.id ? { ...row, school: event.target.value } : row)) } : prev,
                    )
                  }
                />
                <div className="mt-2 flex gap-2">
                  <Button size="small" onClick={() => setReview((prev) => (prev ? { ...prev, education: prev.education.map((row) => (row.id === item.id ? { ...row, include: !row.include } : row)) } : prev))}>
                    {item.include ? 'Exclude' : 'Include'}
                  </Button>
                  <Button size="small" onClick={() => setReview((prev) => (prev ? { ...prev, education: prev.education.filter((row) => row.id !== item.id) } : prev))}>
                    Remove
                  </Button>
                </div>
              </article>
            ))}
          </Section>
          <Section title="Projects" count={review.projects.length}>
            {review.projects.length === 0 ? <p className="m-0 text-[13.5px] text-[#6B7280]">{review.projectMessage}</p> : null}
            {review.projects.map((item) => (
              <article key={item.id} className="rounded-[12px] border border-[#EEF0F3] p-3">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="text-left" onClick={() => selectSource(item.name)}>
                    <p className="m-0 text-[14px] font-bold">{item.name}</p>
                    <p className="m-0 text-[12.5px] text-[#6B7280]">{item.summary || 'Description not listed'}</p>
                  </button>
                  <Chip tone={statusTone(active.confirmed_at ? 'confirmed' : item.status)}>{item.needs_details ? 'Needs details' : statusLabel(active.confirmed_at ? 'confirmed' : item.status)}</Chip>
                </div>
                {item.match === 'conflict' ? <p className="mb-0 mt-1 text-[12.5px] text-[#B4410F]">Conflict with saved project details.</p> : null}
                {item.match === 'duplicate' ? <p className="mb-0 mt-1 text-[12.5px] text-[#6B7280]">Possible duplicate of a saved project.</p> : null}
                <Input
                  className="mt-2"
                  value={item.name}
                  aria-label="Project name"
                  onChange={(event) =>
                    setReview((prev) =>
                      prev ? { ...prev, projects: prev.projects.map((row) => (row.id === item.id ? { ...row, name: event.target.value } : row)) } : prev,
                    )
                  }
                />
                <Input.TextArea
                  className="mt-2"
                  rows={2}
                  value={item.summary ?? ''}
                  aria-label={`Summary for ${item.name}`}
                  onChange={(event) =>
                    setReview((prev) =>
                      prev ? { ...prev, projects: prev.projects.map((row) => (row.id === item.id ? { ...row, summary: event.target.value } : row)) } : prev,
                    )
                  }
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="small" onClick={() => setReview((prev) => (prev ? { ...prev, projects: prev.projects.map((row) => (row.id === item.id ? { ...row, include: !row.include } : row)) } : prev))}>
                    {item.include ? 'Exclude' : 'Include'}
                  </Button>
                  {item.match === 'conflict' ? (
                    <Button size="small" onClick={() => setReview((prev) => (prev ? { ...prev, projects: prev.projects.map((row) => (row.id === item.id ? { ...row, applyChanges: true, include: true } : row)) } : prev))}>
                      Use extracted value
                    </Button>
                  ) : null}
                  <Button size="small" onClick={() => setReview((prev) => (prev ? { ...prev, projects: prev.projects.filter((row) => row.id !== item.id) } : prev))}>
                    Remove
                  </Button>
                </div>
              </article>
            ))}
            <Button
              size="small"
              className="mt-2"
              onClick={() =>
                setReview((prev) =>
                  prev
                    ? {
                        ...prev,
                        projects: [
                          ...prev.projects,
                          {
                            id: `project-${crypto.randomUUID()}`,
                            include: true,
                            name: 'Untitled project',
                            role: null,
                            summary: null,
                            technologies: [],
                            url: null,
                            github_url: null,
                            status: 'needs_review',
                            match: 'new',
                            needs_details: true,
                          },
                        ],
                      }
                    : prev,
                )
              }
            >
              Add project
            </Button>
          </Section>
          <Section title="Skills" count={review.skills.length}>
            <div className="flex flex-wrap gap-1.5">
              {review.skills.map((skill) => (
                <button key={skill} type="button" onClick={() => selectSource(skill)}>
                  <Chip tone="blue">{skill}</Chip>
                </button>
              ))}
            </div>
          </Section>
          <Section title="Certifications" count={review.certifications.length}>
            {review.certifications.length ? review.certifications.map((item) => <p key={item} className="m-0 text-[13.5px]">{item}</p>) : <p className="m-0 text-[13.5px] text-[#6B7280]">No certifications found.</p>}
          </Section>
          <Section title="Additional information" count={review.languages.length + review.awards.length}>
            {review.languages.map((item) => (
              <p key={`lang-${item}`} className="m-0 text-[13.5px]">
                Language: {item}
              </p>
            ))}
            {review.awards.map((item) => (
              <p key={`award-${item}`} className="m-0 text-[13.5px]">
                {item}
              </p>
            ))}
            {!review.languages.length && !review.awards.length ? <p className="m-0 text-[13.5px] text-[#6B7280]">No additional information found.</p> : null}
          </Section>
        </div>
      )}
    </section>
  );

  return (
    <div className={`max-w-full space-y-4 overflow-x-hidden pb-40 ${GeistSans.className}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDrop={onDrop}>
      {fileInput}
      <div className="flex flex-wrap items-center gap-2 rounded-[16px] border border-[#E7E8EC] bg-white px-4 py-3">
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <p className="m-0 truncate text-[15px] font-extrabold">{active.file_name}</p>
          <p className="m-0 text-[12.5px] text-[#6B7280]">
            {formatSize(active.size_bytes)}
            {busy ? ` · ${stageLabel ?? 'Processing'}…` : active.confirmed_at ? ' · Confirmed' : review ? ' · Ready to review' : ` · ${active.status}`}
          </p>
        </div>
        <Button icon={<RefreshCw size={15} />} onClick={() => void extract(active.id)} disabled={busy}>
          Re-read
        </Button>
        <Button icon={<Upload size={15} />} onClick={() => input.current?.click()} disabled={busy}>
          Upload new
        </Button>
        <Popconfirm title="Delete this resume?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => void remove(active)}>
          <Button aria-label="Delete resume" icon={<Trash2 size={15} />} disabled={busy} />
        </Popconfirm>
      </div>

      {resumes.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {resumes.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveId(item.id)}
              className={`h-9 cursor-pointer rounded-full border px-3 text-[13px] font-semibold ${item.id === active.id ? 'border-transparent bg-[#E7EAFD]' : 'border-[#E2E4E9] bg-white'}`}
            >
              {item.file_name}
            </button>
          ))}
        </div>
      ) : null}

      {progress}

      {active ? <ResumeReanalyze resumeId={active.id} /> : null}

      {review ? (
        <section className="rounded-[16px] border border-[#E7E8EC] bg-white px-4 py-3">
          <h2 className="m-0 text-[16px] font-extrabold">Profile completion</h2>
          <p className="mb-0 mt-1 text-[13.5px] text-[#6B7280]">
            {review.projects.length
              ? `${review.projects.length} project${review.projects.length === 1 ? '' : 's'} ready to review. Confirm once to save the extracted information.`
              : review.projectMessage}
          </p>
        </section>
      ) : null}

      <div className="relative z-10 flex gap-2 lg:hidden" role="tablist" aria-label="Resume review">
        {(['preview', 'details'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab}
            onClick={() => setMobileTab(tab)}
            className={`h-9 cursor-pointer rounded-full px-4 text-[13.5px] font-semibold ${mobileTab === tab ? 'bg-[#E7EAFD] text-[#1F2A6B]' : 'bg-white text-[#4B5160]'}`}
          >
            {tab === 'preview' ? 'Resume preview' : 'Extracted details'}
          </button>
        ))}
      </div>

      <div className="grid min-w-0 max-w-full gap-4 lg:grid-cols-[minmax(0,45%)_minmax(0,55%)]">
        <div className={`min-w-0 overflow-hidden ${mobileTab === 'preview' ? 'block' : 'hidden lg:block'}`}>{preview}</div>
        <div className={mobileTab === 'details' ? 'block' : 'hidden lg:block'}>{details}</div>
      </div>

      {showMissing ? (
        <div className="space-y-3">
          <h2 className="m-0 text-[18px] font-extrabold">Complete missing details</h2>
          <MissingAssistant userId={userId} />
        </div>
      ) : null}

      <div className="z-20 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[#E7E8EC] bg-white px-3 py-3 shadow-[0_10px_30px_rgba(15,18,34,0.08)] lg:fixed lg:bottom-3 lg:left-[calc(var(--draftly-sider)+24px)] lg:right-6">
        <Button onClick={() => router.push(onboarding ? '/overview' : '/overview')}>Back</Button>
        <div className="flex flex-wrap gap-2">
          {onboarding ? (
            <Button loading={saving} onClick={() => void finishLater()}>
              Save and finish later
            </Button>
          ) : null}
          <Button type="primary" loading={saving} disabled={!review || busy} onClick={() => void confirm()} htmlType="button" title="Confirm (Ctrl/Cmd+Enter)">
            Confirm and continue
          </Button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, count, children, hint }: { title: string; count: number; children: ReactNode; hint?: string }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-[14px] border border-[#E7E8EC]">
      <button type="button" className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className="text-[14px] font-extrabold">{title}</span>
        <span className="text-[12.5px] font-semibold text-[#6B7280]">{count}</span>
      </button>
      {open ? (
        <div className="space-y-2 px-3 pb-3">
          {hint ? <p className="m-0 text-[12px] text-[#6B7280]">{hint}</p> : null}
          {children}
        </div>
      ) : null}
    </div>
  );
}

function FieldRow({
  label,
  value,
  status,
  validation,
  method,
  sourceText,
  match,
  current,
  editing,
  include,
  conflict,
  applyChanges,
  onSelect,
  onEdit,
  onDone,
  onChange,
  onToggle,
  onApply,
  onRemove,
}: {
  label: string;
  value: string | null;
  status: string;
  validation?: string | null;
  method?: string | null;
  sourceText?: string | null;
  match: string;
  current?: string | null;
  editing: boolean;
  include: boolean;
  conflict: boolean;
  applyChanges: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDone?: () => void;
  onChange: (value: string) => void;
  onToggle: () => void;
  onApply: () => void;
  onRemove: () => void;
}) {
  return (
    <div
      className={`rounded-[12px] border px-3 py-2 ${
        validation === 'needs_review' || status === 'needs_review' ? 'border-[#F0C7A0] bg-[#FFF8F1]' : 'border-[#EEF0F3]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="cursor-pointer text-left" onClick={onSelect}>
          <p className="m-0 text-[12px] font-semibold text-[#6B7280]">{label}</p>
          {!editing ? (
            <p className={`m-0 break-words text-[14px] font-semibold ${value ? 'text-[#0F1222]' : 'text-[#9AA0AC]'}`}>
              {value || 'Not detected — add if needed'}
            </p>
          ) : null}
        </button>
        <Chip tone={statusTone(status, validation)}>{statusLabel(status, validation)}</Chip>
      </div>
      {editing ? (
        <Input
          className="mt-2"
          value={value ?? ''}
          autoFocus
          onChange={(event) => onChange(event.target.value)}
          onPressEnter={() => onDone?.()}
          onBlur={() => onDone?.()}
          aria-label={label}
        />
      ) : null}
      {sourceText && value ? (
        <p className="mb-0 mt-1 text-[12px] text-[#6B7280]">
          Source: “{sourceText.length > 120 ? `${sourceText.slice(0, 117)}…` : sourceText}”
        </p>
      ) : null}
      {method ? <p className="mb-0 mt-0.5 text-[11px] uppercase tracking-wide text-[#A3A8B3]">{method.replace(/_/g, ' ')}</p> : null}
      {conflict ? <p className="mb-0 mt-1 text-[12.5px] text-[#B4410F]">Saved value: {current || 'Empty'}. Extracted value is kept for review.</p> : null}
      {match === 'duplicate' ? <p className="mb-0 mt-1 text-[12.5px] text-[#6B7280]">Already matches your profile.</p> : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="cursor-pointer text-[12.5px] font-semibold text-[#2846F5]" onClick={editing ? () => onDone?.() : onEdit}>
          {editing ? 'Done' : 'Edit'}
        </button>
        <button type="button" className="cursor-pointer text-[12.5px] font-semibold text-[#2846F5]" onClick={onToggle}>
          {include ? 'Exclude' : 'Include'}
        </button>
        {conflict ? (
          <button type="button" className="cursor-pointer text-[12.5px] font-semibold text-[#2846F5]" onClick={onApply}>
            {applyChanges ? 'Will update saved value' : 'Use extracted value'}
          </button>
        ) : null}
        <button type="button" className="cursor-pointer text-[12.5px] font-semibold text-[#6B7280]" onClick={onRemove}>
          Remove
        </button>
      </div>
    </div>
  );
}
