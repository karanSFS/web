'use client';

import { PageArt } from '@/components/art/PageArt';
import { ErrorNotice } from '@/components/feedback/ErrorNotice';
import { InlineLoader, Skeleton } from '@/components/feedback/PageLoader';
import { PdfPreview } from '@/components/resume/PdfPreview';
import type { Resume } from '@/lib/database.types';
import type { ResumeReview, ReviewProject } from '@/lib/resume-schema';
import { createClient } from '@/lib/supabase/client';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, FileSearch, Maximize2, Minus, Pencil, Plus, Search, UserRound, Briefcase, Layers, Code2, GraduationCap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

function readReview(resume: Resume | null): ResumeReview | null {
  if (!resume?.review || typeof resume.review !== 'object') return null;
  return resume.review as ResumeReview;
}

export function OnboardingReview({
  resume,
  review,
  onReview,
  onConfirm,
  saving,
  error,
}: {
  resume: Resume;
  review: ResumeReview;
  onReview: (next: ResumeReview) => void;
  onConfirm: () => void;
  saving: boolean;
  error: string | null;
}) {
  const reduce = useReducedMotion();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [open, setOpen] = useState<string>(review.projects.length ? 'projects' : 'personal');
  const [editing, setEditing] = useState<string | null>(null);
  const [mobile, setMobile] = useState<'preview' | 'details'>('details');
  const previewBox = useRef<HTMLDivElement>(null);
  const onPages = useCallback((count: number) => setPages(count), []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || saving) return;
      const target = event.target as HTMLElement | null;
      if (target?.tagName === 'TEXTAREA' || target?.isContentEditable) return;
      event.preventDefault();
      onConfirm();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onConfirm, saving]);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    void supabase.storage
      .from('resumes')
      .createSignedUrl(resume.file_path, 900)
      .then(({ data }) => {
        if (!cancelled) setPreviewUrl(data?.signedUrl ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [resume.file_path]);

  const percent = fitWidth ? 100 : Math.round(zoom * 100);

  const preview = (
    <section className="flex min-h-[520px] min-w-0 flex-col overflow-hidden rounded-[16px] border border-[#E6E8EE] bg-white">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#EEF0F4] px-3 py-2 text-[12.5px] font-semibold text-[#4B5160]">
        <span className="mr-1 rounded-[8px] bg-[#F4F5F7] px-2 py-1">
          {page} / {pages}
        </span>
        <button type="button" aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-[8px] hover:bg-[#F4F5F7]" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
          ‹
        </button>
        <button type="button" aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-[8px] hover:bg-[#F4F5F7]" disabled={page >= pages} onClick={() => setPage((value) => Math.min(pages, value + 1))}>
          ›
        </button>
        <span className="mx-1 h-5 w-px bg-[#E6E8EE]" />
        <Search size={14} />
        <button
          type="button"
          aria-label="Zoom out"
          className="grid h-8 w-8 place-items-center rounded-[8px] hover:bg-[#F4F5F7]"
          onClick={() => {
            setFitWidth(false);
            setZoom((value) => Math.max(0.6, Number((value - 0.1).toFixed(2))));
          }}
        >
          <Minus size={14} />
        </button>
        <span className="w-10 text-center">{percent}%</span>
        <button
          type="button"
          aria-label="Zoom in"
          className="grid h-8 w-8 place-items-center rounded-[8px] hover:bg-[#F4F5F7]"
          onClick={() => {
            setFitWidth(false);
            setZoom((value) => Math.min(2.2, Number((value + 0.1).toFixed(2))));
          }}
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          aria-label="Fullscreen preview"
          className="ml-auto grid h-8 w-8 place-items-center rounded-[8px] hover:bg-[#F4F5F7]"
          onClick={() => void previewBox.current?.requestFullscreen?.()}
        >
          <Maximize2 size={14} />
        </button>
      </div>
      <div ref={previewBox} className="h-[640px] overflow-auto bg-[#F7F8FB] p-3 [scrollbar-gutter:stable]">
        {/\.(png|jpe?g|webp)$/i.test(resume.file_name) || (resume.mime_type ?? '').startsWith('image/') ? (
          previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt={resume.file_name} className="mx-auto max-h-full max-w-full rounded-[8px] object-contain shadow-sm" />
          ) : (
            <div className="space-y-3 rounded-[12px] bg-white p-4" aria-label="Loading preview" aria-busy="true">
              <InlineLoader label="Loading preview" />
              <Skeleton className="h-[360px] w-full rounded-[12px]" />
            </div>
          )
        ) : resume.file_name.toLowerCase().endsWith('.docx') || resume.file_name.toLowerCase().endsWith('.doc') ? (
          <article className="min-h-full rounded-[8px] bg-white px-6 py-5 shadow-sm">
            <p className="m-0 text-[12px] font-semibold text-[#6B7280]">{resume.file_name}</p>
            {(review.sourceLines ?? []).map((line, index) => (
              <p
                key={`${line}-${index}`}
                className={`m-0 text-[13.5px] leading-relaxed text-[#1F2433] ${highlight && line.toLowerCase().includes(highlight.toLowerCase().slice(0, 32)) ? 'bg-[#F8E7A2]' : ''}`}
              >
                {line}
              </p>
            ))}
          </article>
        ) : previewUrl ? (
          <PdfPreview url={previewUrl} fileName={resume.file_name} page={page} zoom={zoom} fitWidth={fitWidth} highlight={highlight} onPages={onPages} />
        ) : (
          <div className="space-y-3 rounded-[12px] bg-white p-4" aria-label="Loading preview" aria-busy="true">
            <InlineLoader label="Loading preview" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-[360px] w-full rounded-[12px]" />
          </div>
        )}
      </div>
    </section>
  );

  return (
    <div>
      <div className="mb-4 h-[112px] overflow-hidden rounded-[16px] sm:h-[132px]">
        <PageArt scene="review" />
      </div>
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <div className="relative z-10 flex gap-2 lg:hidden" role="tablist" aria-label="Resume review">
        {(['preview', 'details'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mobile === tab}
            onClick={() => setMobile(tab)}
            className={`h-9 rounded-full px-4 text-[13.5px] font-semibold ${mobile === tab ? 'bg-[#E8ECFF] text-[#1F2A6B]' : 'bg-white text-[#4B5160] ring-1 ring-[#E6E8EE]'}`}
          >
            {tab === 'preview' ? 'Resume preview' : 'Extracted details'}
          </button>
        ))}
      </div>
      <div className={`min-w-0 overflow-hidden ${mobile === 'preview' ? 'block' : 'hidden lg:block'}`}>{preview}</div>
      <div className={mobile === 'details' ? 'min-w-0' : 'hidden min-w-0 lg:block'}>
        <div className="flex items-start gap-3">
          <span className="mt-1 grid h-10 w-10 place-items-center rounded-[12px] bg-[#EEF2FF] text-[#2846F5]">
            <FileSearch size={18} />
          </span>
          <div>
            <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.03em] text-[#0F1222] sm:text-[32px]">Review your details</h1>
            <p className="mb-0 mt-1 text-[15px] text-[#6B7280]">Check the extracted information from your resume and make any updates before continuing.</p>
          </div>
        </div>

        <h2 className="mb-3 mt-6 text-[16px] font-extrabold text-[#0F1222]">Extracted details</h2>
        {review.projectMessage ? <p className="mt-0 text-[13.5px] text-[#6B7280]">{review.projectMessage}</p> : null}
        {review.warnings.map((warning) => (
          <p key={warning} className="mt-0 text-[13px] text-[#B4410F]">
            {warning}
          </p>
        ))}

        <div className="space-y-2">
          <Accordion
            id="personal"
            title="Personal details"
            icon={<UserRound size={16} />}
            open={open === 'personal'}
            reduce={Boolean(reduce)}
            onToggle={() => setOpen((value) => (value === 'personal' ? '' : 'personal'))}
          >
            {review.personal.map((item) => (
              <div key={item.key} className="border-t border-[#F0F1F4] py-2 first:border-t-0">
                <button type="button" className="w-full cursor-pointer text-left" onClick={() => setHighlight(item.source ?? item.value)}>
                  <p className="m-0 text-[12px] font-semibold text-[#6B7280]">{item.label}</p>
                  {editing !== item.key ? (
                    <p className={`m-0 text-[14px] font-semibold ${item.value ? 'text-[#0F1222]' : 'text-[#9AA0AC]'}`}>
                      {item.value || (item.status === 'needs_review' ? 'Please verify' : 'Not detected — add if needed')}
                    </p>
                  ) : null}
                </button>
                {editing === item.key ? (
                  <input
                    className="mt-1 h-10 w-full cursor-text rounded-[10px] border border-[#D9DDE6] px-3 text-[14px]"
                    value={item.value ?? ''}
                    aria-label={item.label}
                    autoFocus
                    onChange={(event) =>
                      onReview({
                        ...review,
                        personal: review.personal.map((field) =>
                          field.key === item.key ? { ...field, value: event.target.value, include: Boolean(event.target.value) } : field,
                        ),
                      })
                    }
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        setEditing(null);
                      }
                      if (event.key === 'Escape') setEditing(null);
                    }}
                    onBlur={() => setEditing(null)}
                  />
                ) : null}
                <div className="mt-1 flex gap-3">
                  <button
                    type="button"
                    className="cursor-pointer text-[12.5px] font-semibold text-[#2846F5]"
                    onClick={() => setEditing((prev) => (prev === item.key ? null : item.key))}
                  >
                    {editing === item.key ? 'Done' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    className="cursor-pointer text-[12.5px] font-semibold text-[#2846F5]"
                    onClick={() =>
                      onReview({
                        ...review,
                        personal: review.personal.map((field) => (field.key === item.key ? { ...field, include: !field.include } : field)),
                      })
                    }
                  >
                    {item.include ? 'Exclude' : 'Include'}
                  </button>
                </div>
              </div>
            ))}
          </Accordion>

          <Accordion
            id="experience"
            title="Experience"
            icon={<Briefcase size={16} />}
            open={open === 'experience'}
            reduce={Boolean(reduce)}
            onToggle={() => setOpen((value) => (value === 'experience' ? '' : 'experience'))}
          >
            {review.experiences.length === 0 ? <p className="m-0 text-[13.5px] text-[#6B7280]">No experience was found.</p> : null}
            {review.experiences.map((item) => (
              <div key={item.id} className="border-t border-[#F0F1F4] py-3 first:border-t-0">
                <button type="button" className="w-full text-left" onClick={() => setHighlight(item.source ?? item.company)}>
                  <p className="m-0 text-[14.5px] font-extrabold text-[#0F1222]">
                    {item.title} · {item.company}
                  </p>
                  <p className="m-0 text-[12.5px] text-[#6B7280]">
                    {[item.start_label, item.is_current ? 'Present' : item.end_label].filter(Boolean).join(' – ') || 'Dates not listed'}
                  </p>
                </button>
                {editing === item.id ? (
                  <div className="mt-2 space-y-2">
                    <input
                      className="h-10 w-full rounded-[10px] border border-[#D9DDE6] px-3 text-[14px]"
                      value={item.title}
                      aria-label="Job title"
                      onChange={(event) =>
                        onReview({
                          ...review,
                          experiences: review.experiences.map((row) => (row.id === item.id ? { ...row, title: event.target.value } : row)),
                        })
                      }
                    />
                    <input
                      className="h-10 w-full rounded-[10px] border border-[#D9DDE6] px-3 text-[14px]"
                      value={item.company}
                      aria-label="Company"
                      onChange={(event) =>
                        onReview({
                          ...review,
                          experiences: review.experiences.map((row) => (row.id === item.id ? { ...row, company: event.target.value } : row)),
                        })
                      }
                    />
                    <textarea
                      className="min-h-[72px] w-full rounded-[10px] border border-[#D9DDE6] px-3 py-2 text-[14px]"
                      value={item.description ?? ''}
                      aria-label={`Description for ${item.title}`}
                      onChange={(event) =>
                        onReview({
                          ...review,
                          experiences: review.experiences.map((row) => (row.id === item.id ? { ...row, description: event.target.value } : row)),
                        })
                      }
                    />
                  </div>
                ) : (
                  <p className="mb-0 mt-1 text-[13px] text-[#4B5160]">{item.description || 'Description not listed'}</p>
                )}
                <div className="mt-1 flex gap-3">
                  <button type="button" className="text-[12.5px] font-semibold text-[#2846F5]" onClick={() => setEditing(item.id)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="text-[12.5px] font-semibold text-[#6B7280]"
                    onClick={() => onReview({ ...review, experiences: review.experiences.filter((row) => row.id !== item.id) })}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </Accordion>

          {review.education.length ? (
            <Accordion
              id="education"
              title="Education"
              icon={<GraduationCap size={16} />}
              open={open === 'education'}
              reduce={Boolean(reduce)}
              onToggle={() => setOpen((value) => (value === 'education' ? '' : 'education'))}
            >
              {review.education.map((item) => (
                <div key={item.id} className="border-t border-[#F0F1F4] py-3 first:border-t-0">
                  <button type="button" className="w-full text-left" onClick={() => setHighlight(item.source ?? item.school)}>
                    <p className="m-0 text-[14.5px] font-extrabold">{[item.degree, item.school].filter(Boolean).join(', ')}</p>
                    <p className="m-0 text-[12.5px] text-[#6B7280]">{item.gpa ? `Score ${item.gpa}` : 'Score not listed'}</p>
                  </button>
                  {editing === item.id ? (
                    <input
                      className="mt-2 h-10 w-full rounded-[10px] border border-[#D9DDE6] px-3 text-[14px]"
                      value={item.school}
                      aria-label="School"
                      onChange={(event) =>
                        onReview({
                          ...review,
                          education: review.education.map((row) => (row.id === item.id ? { ...row, school: event.target.value } : row)),
                        })
                      }
                    />
                  ) : null}
                  <button type="button" className="mt-1 text-[12.5px] font-semibold text-[#2846F5]" onClick={() => setEditing(item.id)}>
                    Edit
                  </button>
                </div>
              ))}
            </Accordion>
          ) : null}

          <Accordion
            id="skills"
            title="Skills"
            icon={<Layers size={16} />}
            open={open === 'skills'}
            reduce={Boolean(reduce)}
            onToggle={() => setOpen((value) => (value === 'skills' ? '' : 'skills'))}
          >
            <div className="flex flex-wrap gap-2">
              {review.skills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => setHighlight(skill)}
                  className="rounded-full bg-[#EEF2FF] px-3 py-1 text-[13px] font-semibold text-[#2846F5]"
                >
                  {skill}
                </button>
              ))}
              {review.skills.length === 0 ? <p className="m-0 text-[13.5px] text-[#6B7280]">No skills were found.</p> : null}
            </div>
          </Accordion>

          <Accordion
            id="projects"
            title={`Projects (${review.projects.length})`}
            icon={<Code2 size={16} />}
            open={open === 'projects'}
            reduce={Boolean(reduce)}
            onToggle={() => setOpen((value) => (value === 'projects' ? '' : 'projects'))}
          >
            {review.projects.length === 0 ? <p className="m-0 text-[13.5px] text-[#6B7280]">{review.projectMessage}</p> : null}
            {review.projects.map((item) => (
              <ProjectRow
                key={item.id}
                item={item}
                editing={editing === item.id}
                highlighted={highlight === item.name}
                onSelect={() => setHighlight(item.name)}
                onEdit={() => setEditing(item.id)}
                onChange={(next) => onReview({ ...review, projects: review.projects.map((row) => (row.id === item.id ? next : row)) })}
                onRemove={() => onReview({ ...review, projects: review.projects.filter((row) => row.id !== item.id) })}
              />
            ))}
            <button
              type="button"
              className="mt-2 inline-flex items-center gap-1 text-[14px] font-semibold text-[#2846F5]"
              onClick={() =>
                onReview({
                  ...review,
                  projects: [
                    ...review.projects,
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
                })
              }
            >
              <Plus size={15} /> Add project
            </button>
          </Accordion>
        </div>

        {error ? <ErrorNotice className="mt-3" title="Could not confirm these details" message={error} /> : null}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          <p className="m-0 text-[12.5px] text-[#6B7280]">Press Enter in a field to save · Ctrl/Cmd+Enter to confirm</p>
          <button
            type="button"
            disabled={saving}
            onClick={onConfirm}
            title="Confirm (Ctrl/Cmd+Enter)"
            className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-[12px] bg-[#2846F5] px-5 text-[15px] font-semibold text-white shadow-[0_8px_18px_rgba(40,70,245,0.22)] transition hover:bg-[#1F3AE0] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Confirm and continue'}
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </div>
    </div>
  );
}

function Accordion({
  id,
  title,
  icon,
  open,
  reduce,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  open: boolean;
  reduce: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className={`overflow-hidden rounded-[14px] border ${open ? 'border-[#D9E1FF] bg-[#F7F8FF]' : 'border-[#E6E8EE] bg-white'}`}>
      <button type="button" className="flex w-full items-center gap-2 px-3 py-3 text-left" onClick={onToggle} aria-expanded={open} aria-controls={id}>
        <span className="text-[#4B5160]">{icon}</span>
        <span className="flex-1 text-[14.5px] font-extrabold text-[#0F1222]">{title}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: reduce ? 0 : 0.2 }}>
          <ChevronDown size={16} className="text-[#6B7280]" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={id}
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduce ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.22 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function ProjectRow({
  item,
  editing,
  highlighted,
  onSelect,
  onEdit,
  onChange,
  onRemove,
}: {
  item: ReviewProject;
  editing: boolean;
  highlighted: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onChange: (next: ReviewProject) => void;
  onRemove: () => void;
}) {
  return (
    <div className={`border-t border-[#E7EAF4] py-3 first:border-t-0 ${highlighted ? 'rounded-[10px] bg-[#FFF6D8]/70 px-2' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={onSelect}>
          {editing ? (
            <input
              className="h-10 w-full rounded-[10px] border border-[#D9DDE6] px-3 text-[14px] font-bold"
              value={item.name}
              aria-label="Project name"
              onChange={(event) => onChange({ ...item, name: event.target.value || 'Untitled project' })}
            />
          ) : (
            <p className="m-0 text-[15px] font-extrabold text-[#0F1222]">{item.name}</p>
          )}
          {editing ? (
            <textarea
              className="mt-2 min-h-[64px] w-full rounded-[10px] border border-[#D9DDE6] px-3 py-2 text-[13.5px]"
              value={item.summary ?? ''}
              aria-label={`Summary for ${item.name}`}
              onChange={(event) => onChange({ ...item, summary: event.target.value })}
            />
          ) : (
            <p className="mb-0 mt-1 text-[13.5px] leading-relaxed text-[#5C6370]">{item.summary || 'Description not listed'}</p>
          )}
          {item.technologies.length ? (
            <p className="mb-0 mt-1 text-[12.5px] font-semibold text-[#2846F5]">{item.technologies.join(' · ')}</p>
          ) : null}
        </button>
        <div className="flex shrink-0 items-center gap-2">
          {item.needs_details ? (
            <span className="rounded-full bg-[#FFF4D6] px-2 py-1 text-[11.5px] font-semibold text-[#9A6B00]">Needs details</span>
          ) : null}
          <button type="button" aria-label={`Edit ${item.name}`} className="grid h-8 w-8 place-items-center rounded-[8px] text-[#2846F5] hover:bg-white" onClick={onEdit}>
            <Pencil size={15} />
          </button>
        </div>
      </div>
      {editing ? (
        <div className="mt-2 flex gap-3">
          <button type="button" className="text-[12.5px] font-semibold text-[#2846F5]" onClick={() => onChange({ ...item, include: !item.include })}>
            {item.include ? 'Exclude' : 'Include'}
          </button>
          <button type="button" className="text-[12.5px] font-semibold text-[#6B7280]" onClick={onRemove}>
            Remove
          </button>
        </div>
      ) : null}
    </div>
  );
}

export { readReview };
