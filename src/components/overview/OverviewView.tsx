'use client';

import { AnswerFormDrawer, type AnswerFormValues } from '@/components/overview/AnswerFormDrawer';
import { ANSWER_CATEGORIES } from '@/components/overview/answer-categories';
import { PageArt } from '@/components/art/PageArt';
import { GreetingIcon } from '@/components/overview/Illustrations';
import { AI_UNAVAILABLE, requestDraft, type AiAvailability, type DraftSource } from '@/lib/ai/client';
import type { SavedAnswer } from '@/lib/database.types';
import { createClient } from '@/lib/supabase/client';
import { App, Button, Input, Popconfirm, Tooltip } from 'antd';
import {
  BriefcaseBusiness,
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type Period = 'morning' | 'afternoon' | 'evening';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type Filter = 'all' | 'starred';

export type SetupItem = { key: string; label: string; href: string; done: boolean };

export type ProgressSummary = {
  resumeStatus: string;
  completion: number;
  missingEssential: string[];
  needsDetails: number;
  knowledgeReady: boolean;
  knowledgePending: number;
  actions: Array<{ label: string; href: string }>;
};

type OverviewViewProps = {
  firstName: string;
  userId: string;
  answers: SavedAnswer[];
  projects: Array<{ id: string; name: string }>;
  setup: SetupItem[];
  initialAnswerId?: string | null;
  ai: AiAvailability;
  charLimit: number;
  progress?: ProgressSummary;
};

type Suggestion = { kind: 'shorten' | 'rewrite'; text: string; sources: DraftSource[] };

function periodFor(hour: number): Period {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export function OverviewView({
  firstName,
  userId,
  answers,
  projects,
  setup,
  initialAnswerId,
  ai,
  charLimit,
  progress,
}: OverviewViewProps) {
  const { message } = App.useApp();
  const [period, setPeriod] = useState<Period | null>(null);
  const [items, setItems] = useState<SavedAnswer[]>(answers);
  const [filter, setFilter] = useState<Filter>('all');
  const initial = answers.find((a) => a.id === initialAnswerId) ?? answers[0] ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(initial?.id ?? null);
  const [draft, setDraft] = useState<string>(initial?.answer ?? '');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [drawer, setDrawer] = useState<{ open: boolean; editing: SavedAnswer | null }>({
    open: false,
    editing: null,
  });
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [aiBusy, setAiBusy] = useState<Suggestion['kind'] | null>(null);
  const pending = useRef<{ id: string; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPeriod(periodFor(new Date().getHours()));
  }, []);

  const projectName = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const visible = useMemo(
    () => (filter === 'starred' ? items.filter((item) => item.starred) : items),
    [filter, items],
  );
  const selected = items.find((item) => item.id === selectedId) ?? null;

  const persist = useCallback(
    async (id: string, text: string) => {
      setSaveState('saving');
      const supabase = createClient();
      const { data, error } = await supabase
        .from('saved_answers')
        .update({ answer: text })
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .single();
      if (error || !data) {
        setSaveState('error');
        return;
      }
      setItems((prev) => prev.map((item) => (item.id === id ? data : item)));
      setSaveState('saved');
    },
    [userId],
  );

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const job = pending.current;
    pending.current = null;
    if (job) void persist(job.id, job.text);
  }, [persist]);

  useEffect(() => () => flush(), [flush]);

  function select(id: string) {
    if (id === selectedId) return;
    flush();
    const next = items.find((item) => item.id === id);
    setSelectedId(id);
    setDraft(next?.answer ?? '');
    setSaveState('idle');
    setSuggestion(null);
  }

  async function runAi(kind: Suggestion['kind']) {
    if (!selected || !draft.trim()) return;
    flush();
    setAiBusy(kind);
    setSuggestion(null);
    const limit = kind === 'shorten' ? Math.max(100, Math.min(charLimit, Math.round(draft.length * 0.7))) : charLimit;
    const result = await requestDraft({ kind, question: selected.question, answer: draft, charLimit: limit });
    setAiBusy(null);
    if (!result.ok) {
      message.error(result.error);
      return;
    }
    setSuggestion({ kind, text: result.answer, sources: result.sources });
  }

  function acceptSuggestion() {
    if (!suggestion) return;
    onDraftChange(suggestion.text);
    setSuggestion(null);
    message.success('Answer replaced');
  }

  function onDraftChange(text: string) {
    if (!selected) return;
    setDraft(text);
    pending.current = { id: selected.id, text };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 800);
  }

  async function toggleStar(item: SavedAnswer) {
    const starred = !item.starred;
    setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, starred } : row)));
    const supabase = createClient();
    const { error } = await supabase
      .from('saved_answers')
      .update({ starred })
      .eq('id', item.id)
      .eq('user_id', userId);
    if (error) {
      setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, starred: !starred } : row)));
      message.error('Could not update the star. Try again.');
    }
  }

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(draft);
      message.success('Answer copied');
    } catch {
      message.error('Clipboard access was blocked by the browser.');
    }
  }

  async function removeSelected() {
    if (!selected) return;
    if (timer.current) clearTimeout(timer.current);
    pending.current = null;
    const supabase = createClient();
    const { error } = await supabase
      .from('saved_answers')
      .delete()
      .eq('id', selected.id)
      .eq('user_id', userId);
    if (error) {
      message.error('Could not delete this answer.');
      return;
    }
    const remaining = items.filter((item) => item.id !== selected.id);
    setItems(remaining);
    setSelectedId(remaining[0]?.id ?? null);
    setDraft(remaining[0]?.answer ?? '');
    setSaveState('idle');
    message.success('Answer deleted');
  }

  async function submitForm(values: AnswerFormValues): Promise<string | null> {
    const supabase = createClient();
    const payload = {
      question: values.question.trim(),
      category: values.category,
      project_id: values.project_id || null,
    };

    if (drawer.editing) {
      flush();
      const { data, error } = await supabase
        .from('saved_answers')
        .update(payload)
        .eq('id', drawer.editing.id)
        .eq('user_id', userId)
        .select()
        .single();
      if (error || !data) return error?.message ?? 'Could not save changes.';
      setItems((prev) => prev.map((item) => (item.id === data.id ? data : item)));
      message.success('Answer details updated');
      return null;
    }

    const { data, error } = await supabase
      .from('saved_answers')
      .insert({ ...payload, answer: values.answer?.trim() ?? '', user_id: userId })
      .select()
      .single();
    if (error || !data) return error?.message ?? 'Could not save this answer.';
    flush();
    setItems((prev) => [data, ...prev]);
    setFilter('all');
    setSelectedId(data.id);
    setDraft(data.answer);
    setSaveState('idle');
    message.success('Answer saved to your library');
    return null;
  }

  const openCreate = () => setDrawer({ open: true, editing: null });
  const greeting = period ? `Good ${period}` : 'Welcome back';
  const setupLeft = setup.filter((item) => !item.done);

  return (
    <div className="draftly-fade-up">
      <div className="flex items-center gap-4 pt-1">
        <GreetingIcon period={period} />
        <h1 className="m-0 text-[30px] font-extrabold leading-[1.1] tracking-[-0.035em] text-[#0F1222] sm:text-[38px]">
          {greeting}, {firstName}
        </h1>
      </div>
      <div className="mb-5 mt-4 h-[112px] overflow-hidden rounded-[16px] sm:h-[132px]">
        <PageArt scene="overview" />
      </div>
      <p className="mb-5 mt-3 text-[20px] font-bold tracking-[-0.01em] text-[#7A7F8C]">Answer library</p>

      {progress ? (
        <section aria-label="Profile progress" className="mb-5 rounded-[16px] border border-[#E7E8EC] bg-white px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="m-0 text-[15px] font-bold">Profile progress</p>
              <p className="mb-0 mt-1 text-[13.5px] text-[#6B7280]">{progress.resumeStatus}</p>
            </div>
            <p className="m-0 text-[13.5px] font-semibold text-[#2846F5]">{progress.completion}% essential profile readiness</p>
          </div>
          <p className="mb-0 mt-2 text-[13.5px] text-[#6B7280]">
            {progress.missingEssential.length
              ? `Missing essential information: ${progress.missingEssential.join(', ')}.`
              : 'Essential profile information is in place. Optional details can be added later.'}
          </p>
          <p className="mb-0 mt-1 text-[13.5px] text-[#6B7280]">
            {progress.needsDetails
              ? `${progress.needsDetails} project${progress.needsDetails === 1 ? '' : 's'} still need additional details.`
              : 'No projects are waiting for extra details.'}
          </p>
          <p className="mb-0 mt-1 text-[13.5px] text-[#6B7280]">
            {progress.knowledgeReady
              ? 'AI knowledge base is ready.'
              : progress.knowledgePending
                ? `AI knowledge base has ${progress.knowledgePending} update${progress.knowledgePending === 1 ? '' : 's'} waiting.`
                : 'AI knowledge base will index confirmed information.'}
          </p>
          {progress.actions.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {progress.actions.map((action) => (
                <Link
                  key={action.label}
                  href={action.href}
                  className="inline-flex h-9 items-center rounded-full border border-[#E7E8EC] px-3 text-[13px] font-semibold text-[#0F1222] hover:border-[#2846F5] hover:text-[#2846F5]"
                >
                  {action.label}
                </Link>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
        <section
          aria-labelledby="saved-answers-title"
          className="flex min-h-[420px] flex-col rounded-[18px] border border-[#E7E8EC] bg-white p-4 shadow-[0_1px_2px_rgba(15,18,34,0.04)]"
        >
          <div className="flex items-center justify-between px-1">
            <h2 id="saved-answers-title" className="m-0 text-[21px] font-extrabold tracking-[-0.02em]">
              Saved answers
            </h2>
            <Tooltip title="Add answer">
              <button
                type="button"
                onClick={openCreate}
                aria-label="Add answer"
                className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-[#E7E8EC] bg-white text-[#0F1222] transition hover:border-[#2846F5] hover:text-[#2846F5]"
              >
                <Plus size={20} strokeWidth={2.2} />
              </button>
            </Tooltip>
          </div>

          <div className="mt-4 flex gap-2 px-1" role="tablist" aria-label="Filter saved answers">
            {(['all', 'starred'] as const).map((value) => {
              const active = filter === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(value)}
                  className={[
                    'h-9 rounded-full border px-5 text-[14px] font-semibold transition',
                    active
                      ? 'border-transparent bg-[#E7EAFD] text-[#1F2A6B]'
                      : 'border-[#E2E4E9] bg-white text-[#4B5160] hover:border-[#C9CDD6]',
                  ].join(' ')}
                >
                  {value === 'all' ? 'All' : 'Starred'}
                </button>
              );
            })}
          </div>

          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-[#ECE9FE] text-[#5B3FD9]">
                <BriefcaseBusiness size={24} />
              </span>
              <p className="mb-1 mt-4 text-[16px] font-bold">No saved answers yet</p>
              <p className="m-0 max-w-[260px] text-[14px] leading-relaxed text-[#6B7280]">
                Save the answers you give most often so they are ready for the next application.
              </p>
              <Button type="primary" icon={<Plus size={16} />} className="mt-5" onClick={openCreate}>
                Add answer
              </Button>
            </div>
          ) : visible.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
              <Star size={22} className="text-[#C9CDD6]" />
              <p className="mb-1 mt-3 text-[15px] font-bold">No starred answers</p>
              <p className="m-0 max-w-[240px] text-[14px] text-[#6B7280]">
                Star an answer to keep it at hand here.
              </p>
            </div>
          ) : (
            <ul className="m-0 mt-4 list-none p-0 pl-2.5">
              {visible.map((item, index) => {
                const active = item.id === selectedId;
                const style = ANSWER_CATEGORIES[item.category] ?? ANSWER_CATEGORIES.general;
                const Icon = style.icon;
                const project = item.project_id ? projectName.get(item.project_id) : null;
                const nextActive = visible[index + 1]?.id === selectedId;
                return (
                  <li key={item.id} className="relative">
                    {active ? (
                      <span className="absolute -left-2.5 bottom-2 top-2 w-[4px] rounded-full bg-[#2846F5]" />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => select(item.id)}
                      aria-current={active ? 'true' : undefined}
                      className={[
                        'flex w-full items-center gap-4 rounded-[14px] py-3.5 pl-3 pr-12 text-left transition-colors',
                        active ? 'bg-[#ECEFFE]' : 'hover:bg-[#F6F7F9]',
                      ].join(' ')}
                    >
                      <span
                        className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px]"
                        style={{ background: style.tile, color: style.ink }}
                      >
                        <Icon size={24} strokeWidth={1.9} />
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-[16px] font-bold leading-snug tracking-[-0.01em] text-[#0F1222]">
                          {item.question}
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-[#6B7280]">
                          <BriefcaseBusiness size={14} className="shrink-0" />
                          <span className="truncate">{project ?? 'No project linked'}</span>
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleStar(item)}
                      aria-label={item.starred ? 'Remove star' : 'Star answer'}
                      aria-pressed={item.starred}
                      className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#6B7280] transition hover:bg-white hover:text-[#F59E0B]"
                    >
                      <Star
                        size={20}
                        strokeWidth={1.8}
                        className={item.starred ? 'fill-[#F59E0B] text-[#F59E0B]' : ''}
                      />
                    </button>
                    {index < visible.length - 1 && !active && !nextActive ? (
                      <span className="absolute bottom-0 left-3 right-3 h-px bg-[#EEF0F3]" />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-label={selected ? 'Answer editor' : 'Get started'}
          className="flex flex-col rounded-[18px] border border-[#E7E8EC] bg-white p-3 shadow-[0_1px_2px_rgba(15,18,34,0.04)]"
        >
          <div className="h-[120px] overflow-hidden rounded-[14px] sm:h-[132px]">
            <PageArt scene="answers" />
          </div>

          {selected ? (
            <div key={selected.id} className="draftly-fade-up flex flex-1 flex-col px-3 pb-3 pt-5 sm:px-4">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-8 items-center rounded-full bg-[#F1EBFF] px-3.5 text-[13px] font-semibold text-[#5B21B6]">
                  {selected.project_id ? 'Project experience' : ANSWER_CATEGORIES[selected.category].label}
                </span>
                <div className="flex items-center gap-1">
                  <Tooltip title="Edit details">
                    <Button
                      type="text"
                      aria-label="Edit answer details"
                      icon={<Pencil size={17} />}
                      onClick={() => setDrawer({ open: true, editing: selected })}
                    />
                  </Tooltip>
                  <Popconfirm
                    title="Delete this answer?"
                    description="This removes it from your library."
                    okText="Delete"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => void removeSelected()}
                  >
                    <Tooltip title="Delete">
                      <Button type="text" aria-label="Delete answer" icon={<Trash2 size={17} />} />
                    </Tooltip>
                  </Popconfirm>
                </div>
              </div>

              <h2 className="mb-4 mt-4 text-[24px] font-extrabold leading-[1.2] tracking-[-0.03em] text-[#0F1222] sm:text-[28px]">
                {selected.question}
              </h2>

              <Input.TextArea
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                onBlur={flush}
                autoSize={{ minRows: 4, maxRows: 14 }}
                maxLength={10000}
                aria-label="Edit answer"
                placeholder="Write the answer you want to reuse."
                className="draftly-answer-input"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[14px] text-[#6B7280]">
                <span className="inline-flex items-center gap-1.5">
                  Source
                  <span aria-hidden="true">·</span>
                  {selected.project_id && projectName.get(selected.project_id) ? (
                    <Link href="/projects" className="font-semibold text-[#2846F5] underline underline-offset-4">
                      {projectName.get(selected.project_id)}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDrawer({ open: true, editing: selected })}
                      className="font-semibold text-[#2846F5] underline underline-offset-4"
                    >
                      Link a project
                    </button>
                  )}
                </span>
                <span className="inline-flex items-center gap-3">
                  <SaveIndicator
                    state={saveState}
                    onRetry={() => void persist(selected.id, draft)}
                  />
                  <span>{draft.length.toLocaleString()} characters</span>
                </span>
              </div>

              {suggestion ? (
                <section
                  aria-label={suggestion.kind === 'shorten' ? 'Suggested shorter answer' : 'Suggested rewrite'}
                  className="draftly-fade-up mt-5 rounded-[14px] border border-[#DCD3FB] bg-[#F7F4FF] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="m-0 inline-flex items-center gap-2 text-[14.5px] font-extrabold text-[#4C1D95]">
                      <Sparkles size={16} />
                      {suggestion.kind === 'shorten' ? 'Shorter version' : 'Suggested rewrite'}
                    </p>
                    <span className="text-[13px] font-semibold text-[#6B7280]">
                      {suggestion.text.length.toLocaleString()} characters
                    </span>
                  </div>
                  <p className="mb-0 mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-[#1F2333]">{suggestion.text}</p>
                  {suggestion.sources.length ? (
                    <p className="mb-0 mt-3 text-[13px] text-[#6B7280]">
                      Based on {suggestion.sources.map((src) => src.title).join(', ')}
                    </p>
                  ) : null}
                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <Button onClick={() => setSuggestion(null)}>Discard</Button>
                    <Button type="primary" onClick={acceptSuggestion}>
                      Replace answer
                    </Button>
                  </div>
                </section>
              ) : null}

              <div className="mt-auto flex flex-wrap justify-end gap-3 pt-6">
                {(['shorten', 'rewrite'] as const).map((kind) => {
                  const button = (
                    <Button
                      size="large"
                      icon={kind === 'shorten' ? <Scissors size={17} /> : <RefreshCw size={17} />}
                      disabled={ai !== 'ready' || !draft.trim() || (aiBusy !== null && aiBusy !== kind)}
                      loading={aiBusy === kind}
                      onClick={() => void runAi(kind)}
                    >
                      {kind === 'shorten' ? 'Shorten' : 'Rewrite'}
                    </Button>
                  );
                  return ai === 'ready' ? (
                    <span key={kind}>{button}</span>
                  ) : (
                    <Tooltip key={kind} title={AI_UNAVAILABLE[ai]}>
                      <span>{button}</span>
                    </Tooltip>
                  );
                })}
                <Button
                  size="large"
                  type="primary"
                  icon={<Copy size={17} />}
                  onClick={() => void copyAnswer()}
                  disabled={!draft.trim()}
                  className="!px-6"
                >
                  Copy answer
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col px-3 pb-3 pt-5 sm:px-4">
              <span className="inline-flex h-8 w-fit items-center rounded-full bg-[#F1EBFF] px-3.5 text-[13px] font-semibold text-[#5B21B6]">
                Getting started
              </span>
              <h2 className="mb-2 mt-4 text-[26px] font-extrabold leading-[1.2] tracking-[-0.03em] sm:text-[28px]">
                Build your answer library
              </h2>
              <p className="m-0 max-w-[560px] text-[16px] leading-relaxed text-[#6B7280]">
                Keep polished answers to the questions applications ask again and again, linked to the project
                they came from. Edits save automatically, and you can copy any answer with one click.
              </p>
              <div className="mt-auto flex flex-wrap gap-3 pt-6">
                <Button type="primary" size="large" icon={<Plus size={17} />} onClick={openCreate}>
                  Add your first answer
                </Button>
                {projects.length === 0 ? (
                  <Link
                    href="/projects"
                    className="inline-flex h-10 items-center rounded-[12px] border border-[#E7E8EC] px-4 text-[15px] font-semibold text-[#0F1222] transition hover:border-[#2846F5] hover:text-[#2846F5]"
                  >
                    Add a project story
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        </section>
      </div>

      {setupLeft.length > 0 ? (
        <section
          aria-label="Workspace setup"
          className="mt-5 flex flex-col gap-4 rounded-[18px] border border-[#E7E8EC] bg-white px-5 py-4 lg:flex-row lg:items-center"
        >
          <div className="min-w-[200px]">
            <p className="m-0 text-[15px] font-bold">Finish setting up</p>
            <div className="mt-2 flex items-center gap-3">
              <div className="h-2 w-[140px] overflow-hidden rounded-full bg-[#EEF0F3]">
                <div
                  className="h-full rounded-full bg-[#2846F5] transition-[width] duration-700"
                  style={{ width: `${Math.round(((setup.length - setupLeft.length) / setup.length) * 100)}%` }}
                />
              </div>
              <span className="text-[13px] font-semibold text-[#6B7280]">
                {setup.length - setupLeft.length} of {setup.length}
              </span>
            </div>
          </div>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0 lg:ml-auto">
            {setup.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className={[
                    'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition',
                    item.done
                      ? 'border-transparent bg-[#E3F5EA] text-[#178A4A]'
                      : 'border-[#E7E8EC] text-[#0F1222] hover:border-[#2846F5] hover:text-[#2846F5]',
                  ].join(' ')}
                >
                  {item.done ? <Check size={15} strokeWidth={2.4} /> : null}
                  {item.label}
                  {!item.done ? <ChevronRight size={15} /> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <AnswerFormDrawer
        ai={ai}
        charLimit={charLimit}
        open={drawer.open}
        editing={drawer.editing}
        projects={projects}
        onClose={() => setDrawer({ open: false, editing: null })}
        onSubmit={submitForm}
      />
    </div>
  );
}

function SaveIndicator({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === 'saving') {
    return (
      <span className="inline-flex items-center gap-1.5" aria-live="polite">
        <LoaderCircle size={14} className="animate-spin" /> Saving
      </span>
    );
  }
  if (state === 'saved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#178A4A]" aria-live="polite">
        <Check size={14} strokeWidth={2.4} /> Saved
      </span>
    );
  }
  if (state === 'error') {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 font-semibold text-[#E11D48]"
        aria-live="assertive"
      >
        <CircleAlert size={14} /> Not saved. Retry
      </button>
    );
  }
  return null;
}
