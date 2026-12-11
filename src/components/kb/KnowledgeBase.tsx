'use client';

import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorNotice } from '@/components/feedback/ErrorNotice';
import { InlineLoader } from '@/components/feedback/PageLoader';
import { Chip, FilterPills, IconTile, Panel, type Tone } from '@/components/ui/primitives';
import type { IndexStatus } from '@/lib/ai/knowledge';
import type { KnowledgeSource } from '@/lib/database.types';
import { App, Button } from 'antd';
import {
  BookOpenText,
  Briefcase,
  Check,
  CircleDashed,
  FileText,
  FolderKanban,
  GraduationCap,
  MessageSquareText,
  RefreshCw,
  Search,
  Sparkles,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export type KbCategory = 'story' | 'answer' | 'experience' | 'education' | 'resume';

export type KbEntry = {
  id: string;
  category: KbCategory;
  title: string;
  subtitle: string | null;
  body: string;
  href: string;
  aiReady: boolean;
};

const CATEGORY: Record<KbCategory, { label: string; plural: string; icon: LucideIcon; tone: Tone }> = {
  story: { label: 'Project story', plural: 'Stories', icon: FolderKanban, tone: 'violet' },
  answer: { label: 'Saved answer', plural: 'Answers', icon: MessageSquareText, tone: 'blue' },
  experience: { label: 'Experience', plural: 'Experience', icon: Briefcase, tone: 'orange' },
  education: { label: 'Education', plural: 'Education', icon: GraduationCap, tone: 'green' },
  resume: { label: 'Resume section', plural: 'Resume', icon: FileText, tone: 'slate' },
};

type Filter = 'all' | KbCategory;

const SOURCE: Record<KnowledgeSource, { label: string; plural: string; icon: LucideIcon; tone: Tone; href: string }> = {
  project: { label: 'Project story', plural: 'Stories', icon: FolderKanban, tone: 'violet', href: '/projects' },
  answer: { label: 'Saved answer', plural: 'Answers', icon: MessageSquareText, tone: 'blue', href: '/overview' },
  experience: { label: 'Experience', plural: 'Experience', icon: Briefcase, tone: 'orange', href: '/experience' },
  education: { label: 'Education', plural: 'Education', icon: GraduationCap, tone: 'green', href: '/education' },
  resume: { label: 'Resume', plural: 'Resume', icon: FileText, tone: 'slate', href: '/resume' },
  profile: { label: 'Profile', plural: 'Profile', icon: UserRound, tone: 'blue', href: '/profile' },
};

type SemanticResult = {
  id: string;
  source_type: KnowledgeSource;
  source_id: string;
  title: string;
  content: string;
  similarity: number;
};

function passageText(content: string, title: string) {
  return content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && line !== title && !/^(Project|Name|Question):/.test(line))
    .map((line) => line.replace(/^[A-Z][\w ]{1,30}:\s*/, ''))
    .join('\n');
}

function relativeTime(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function tokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}+#.-]/gu, ''))
    .filter((t) => t.length > 1);
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlight(text: string, terms: string[]): ReactNode {
  if (!terms.length) return text;
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
  return text.split(pattern).map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="rounded-[4px] bg-[#FEF3C7] px-0.5 text-inherit">
        {part}
      </mark>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

function snippet(body: string, terms: string[]): string {
  const flat = body
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i, lines) => (i < lines.length - 1 && !/[.!?:;]$/.test(line) ? `${line} ·` : line))
    .join(' ')
    .replace(/\s+/g, ' ');
  if (!terms.length) return flat.slice(0, 220);
  const lower = flat.toLowerCase();
  const hit = terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
  if (hit === undefined) return flat.slice(0, 220);
  const start = Math.max(0, hit - 80);
  return `${start > 0 ? '…' : ''}${flat.slice(start, start + 220)}${start + 220 < flat.length ? '…' : ''}`;
}

export function KnowledgeBase({
  entries,
  approvedStories,
  totalStories,
  status,
}: {
  entries: KbEntry[];
  approvedStories: number;
  totalStories: number;
  status: IndexStatus | null;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const inputRef = useRef<HTMLInputElement>(null);
  const [indexing, setIndexing] = useState(false);
  const [semantic, setSemantic] = useState<SemanticResult[] | null>(null);
  const [semanticState, setSemanticState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [mounted, setMounted] = useState(false);
  const indexed = (status?.indexed ?? 0) > 0;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const q = query.trim();
    if (!indexed || q.length < 3) {
      setSemantic(null);
      setSemanticState('idle');
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSemanticState('loading');
      try {
        const res = await fetch('/api/knowledge/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: q }),
          signal: controller.signal,
        });
        const body = (await res.json()) as { results?: SemanticResult[]; error?: string };
        if (!res.ok) throw new Error(body.error);
        const seen = new Set<string>();
        setSemantic(
          (body.results ?? []).filter((r) => {
            const k = `${r.source_type}:${r.source_id}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          }),
        );
        setSemanticState('idle');
      } catch {
        if (!controller.signal.aborted) setSemanticState('error');
      }
    }, 450);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, indexed]);

  async function reindex() {
    setIndexing(true);
    try {
      const res = await fetch('/api/knowledge/reindex', { method: 'POST' });
      const body = (await res.json()) as { error?: string; embedded?: number; removed?: number };
      if (!res.ok) throw new Error(body.error);
      message.success('Knowledge base indexed');
      router.refresh();
    } catch (error) {
      message.error(error instanceof Error && error.message ? error.message : 'Indexing failed. Try again.');
    } finally {
      setIndexing(false);
    }
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(target?.tagName ?? '') && !target?.isContentEditable) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const terms = useMemo(() => tokens(query), [query]);

  const matches = useMemo(() => {
    if (!terms.length) return entries.map((entry) => ({ entry, score: 0 }));
    return entries
      .map((entry) => {
        const title = entry.title.toLowerCase();
        const sub = (entry.subtitle || '').toLowerCase();
        const body = entry.body.toLowerCase();
        let score = 0;
        for (const term of terms) {
          const inTitle = title.includes(term);
          const inSub = sub.includes(term);
          const inBody = body.includes(term);
          if (!inTitle && !inSub && !inBody) return { entry, score: 0 };
          score += (inTitle ? 4 : 0) + (inSub ? 2 : 0) + (inBody ? 1 : 0);
        }
        return { entry, score };
      })
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score);
  }, [entries, terms]);

  const counts = useMemo(() => {
    const c: Record<KbCategory, number> = { story: 0, answer: 0, experience: 0, education: 0, resume: 0 };
    for (const m of matches) c[m.entry.category] += 1;
    return c;
  }, [matches]);

  const visible = filter === 'all' ? matches : matches.filter((m) => m.entry.category === filter);
  const totals = useMemo(() => {
    const c: Record<KbCategory, number> = { story: 0, answer: 0, experience: 0, education: 0, resume: 0 };
    for (const e of entries) c[e.category] += 1;
    return c;
  }, [entries]);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={BookOpenText}
        title="Your knowledge base is empty"
        description="It fills up from your project stories, saved answers, experience, education, and resume. Add any of them to start searching."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/projects" className="draftly-primary-link inline-flex h-11 items-center rounded-[12px] px-5 text-[15px] font-semibold">
              Add a project story
            </Link>
            <Link
              href="/resume"
              className="inline-flex h-11 items-center rounded-[12px] border border-[#E7E8EC] bg-white px-5 text-[15px] font-semibold text-[#0F1222] hover:border-[#2846F5] hover:text-[#2846F5]"
            >
              Upload resume
            </Link>
          </div>
        }
      />
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">
        <Panel className="p-4 sm:p-5">
          <label className="flex h-14 items-center gap-3 rounded-full border border-[#E7E8EC] bg-[#FAFAFB] px-5 transition focus-within:border-[#2846F5] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(40,70,245,0.12)]">
            <Search size={20} className="shrink-0 text-[#6B7280]" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              type="search"
              aria-label="Search knowledge base"
              placeholder="Search stories, answers, roles, and resume text"
              className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-[#0F1222] outline-none placeholder:text-[#9AA0AC]"
            />
            <kbd className="hidden rounded-[8px] bg-[#F1F2F4] px-2 py-1 font-sans text-[12px] font-semibold text-[#4B5160] sm:inline">/</kbd>
          </label>
          <div className="mt-4">
            <FilterPills
              label="Filter by source"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: matches.length },
                ...(Object.keys(CATEGORY) as KbCategory[])
                  .filter((key) => totals[key] > 0)
                  .map((key) => ({ value: key as Filter, label: CATEGORY[key].plural, count: counts[key] })),
              ]}
            />
          </div>
        </Panel>

        {query.trim().length >= 3 && indexed ? (
          <Panel className="p-4 sm:p-5" aria-labelledby="semantic-heading">
            <div className="flex items-center justify-between gap-2">
              <p id="semantic-heading" className="m-0 inline-flex items-center gap-2 text-[15px] font-extrabold">
                <Sparkles size={16} className="text-[#5B3FD9]" /> Closest by meaning
              </p>
              {semanticState === 'loading' ? (
                <InlineLoader label="Searching" />
              ) : null}
            </div>
            {semanticState === 'error' ? (
              <div className="mt-3">
                <ErrorNotice title="Semantic search is unavailable" message="Keyword results are shown below. You can try the meaning search again in a moment." />
              </div>
            ) : semantic && semantic.length === 0 && semanticState === 'idle' ? (
              <p className="mb-0 mt-3 text-[14px] text-[#6B7280]">Nothing close in meaning. Try describing it differently.</p>
            ) : (
              <ul className="m-0 mt-3 list-none space-y-2 p-0">
                {(semantic ?? []).slice(0, 5).map((r) => {
                  const meta = SOURCE[r.source_type];
                  return (
                    <li key={r.id}>
                      <Link
                        href={r.source_type === 'answer' ? `/overview?answer=${r.source_id}` : meta.href}
                        className="group flex items-start gap-3 rounded-[14px] p-2.5 transition hover:bg-[#F5F7FF]"
                      >
                        <IconTile icon={meta.icon} tone={meta.tone} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-[14.5px] font-bold text-[#0F1222] group-hover:text-[#2846F5]">{r.title}</span>
                            <span className="text-[12.5px] font-semibold text-[#9AA0AC]">{meta.label}</span>
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-relaxed text-[#4B5160]">
                            {snippet(passageText(r.content, r.title), [])}
                          </span>
                        </span>
                        <Chip tone={r.similarity >= 0.84 ? 'violet' : 'muted'} className="!h-6 shrink-0 !text-[12px]">
                          {r.similarity >= 0.84 ? 'Strong match' : 'Related'}
                        </Chip>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        ) : null}

        <p className="m-0 text-[14px] font-semibold text-[#6B7280]" aria-live="polite">
          {terms.length && visible.length === 0 && semantic?.length
            ? 'No exact keyword matches'
            : terms.length
            ? `${visible.length} result${visible.length === 1 ? '' : 's'} for “${query.trim()}”`
            : `${visible.length} source${visible.length === 1 ? '' : 's'}`}
        </p>

        {visible.length === 0 && semantic?.length ? null : visible.length === 0 ? (
          <Panel className="flex flex-col items-center px-6 py-12 text-center">
            <Search size={26} className="text-[#C9CDD6]" />
            <p className="mb-1 mt-3 text-[16px] font-extrabold">No matches</p>
            <p className="m-0 max-w-[360px] text-[14.5px] text-[#6B7280]">
              Try fewer or different words. Search looks for every word in titles and text.
            </p>
          </Panel>
        ) : (
          <ul className="m-0 list-none space-y-3 p-0">
            {visible.map(({ entry }) => {
              const meta = CATEGORY[entry.category];
              return (
                <li key={`${entry.category}-${entry.id}`}>
                  <Link
                    href={entry.href}
                    className="group flex gap-4 rounded-[18px] border border-[#E7E8EC] bg-white p-4 transition hover:border-[#C9D1F5] hover:shadow-[0_10px_30px_rgba(15,18,34,0.05)] sm:p-5"
                  >
                    <IconTile icon={meta.icon} tone={meta.tone} size={46} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="m-0 text-[16px] font-extrabold tracking-[-0.01em] text-[#0F1222] group-hover:text-[#2846F5]">
                          {highlight(entry.title, terms)}
                        </p>
                        <Chip tone="muted" className="!h-6 !text-[12px]">
                          {meta.label}
                        </Chip>
                        {entry.aiReady ? (
                          <Chip tone="violet" className="!h-6 !text-[12px]">
                            AI-ready
                          </Chip>
                        ) : null}
                      </div>
                      {entry.subtitle ? (
                        <p className="m-0 mt-0.5 text-[13.5px] font-medium text-[#6B7280]">{highlight(entry.subtitle, terms)}</p>
                      ) : null}
                      {entry.body ? (
                        <p className="mb-0 mt-2 line-clamp-2 text-[14.5px] leading-relaxed text-[#3F4554]">
                          {highlight(snippet(entry.body, terms), terms)}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <aside className="space-y-5 lg:sticky lg:top-6 lg:h-fit">
        <Panel className="p-5" aria-labelledby="indexing-heading">
          <div className="flex items-center justify-between gap-2">
            <p id="indexing-heading" className="m-0 text-[16px] font-extrabold">
              AI indexing
            </p>
            {!status ? (
              <Chip tone="muted">Unavailable</Chip>
            ) : !indexed ? (
              <Chip tone="muted">
                <CircleDashed size={13} /> Not indexed yet
              </Chip>
            ) : status.pending > 0 ? (
              <Chip tone="orange">
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> {status.pending} change{status.pending === 1 ? '' : 's'}
              </Chip>
            ) : (
              <Chip tone="success">
                <Check size={13} strokeWidth={2.6} /> Up to date
              </Chip>
            )}
          </div>
          <p className="mb-0 mt-2 text-[14px] leading-relaxed text-[#6B7280]">
            {indexed
              ? `${status!.indexed} passage${status!.indexed === 1 ? '' : 's'} indexed for search by meaning and answer drafting.${status!.indexedAt && mounted ? ` Updated ${relativeTime(status!.indexedAt)}.` : ''}`
              : 'Index your material to search by meaning and to draft answers from it.'}
          </p>
          {indexed ? (
            <dl className="m-0 mt-4 space-y-2.5 text-[14px]">
              {(Object.keys(SOURCE) as KnowledgeSource[])
                .filter((key) => status!.bySource[key])
                .map((key) => {
                  const Icon = SOURCE[key].icon;
                  return (
                    <div key={key} className="flex items-center justify-between">
                      <dt className="inline-flex items-center gap-2 text-[#3F4554]">
                        <Icon size={15} className="text-[#9AA0AC]" />
                        {SOURCE[key].plural}
                      </dt>
                      <dd className="m-0 font-bold">{status!.bySource[key]}</dd>
                    </div>
                  );
                })}
            </dl>
          ) : null}
          {status && (!indexed || status.pending > 0) ? (
            <Button
              type={indexed ? 'default' : 'primary'}
              block
              className="!mt-4"
              icon={<RefreshCw size={15} />}
              loading={indexing}
              onClick={() => void reindex()}
            >
              {indexed ? 'Update index' : 'Index now'}
            </Button>
          ) : null}
        </Panel>

        <Panel className="p-5">
          <p className="m-0 text-[16px] font-extrabold">Story approval</p>
          <p className="mb-0 mt-1 text-[14px] text-[#6B7280]">
            {approvedStories} of {totalStories} project stor{totalStories === 1 ? 'y is' : 'ies are'} approved for AI use.
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#EEF0F3]">
            <div
              className="h-full rounded-full bg-[#7C3AED] transition-[width] duration-500"
              style={{ width: `${totalStories ? Math.round((approvedStories / totalStories) * 100) : 0}%` }}
            />
          </div>
          <Link href="/projects" className="mt-4 inline-flex text-[14px] font-semibold text-[#2846F5]">
            Review stories
          </Link>
        </Panel>
      </aside>
    </div>
  );
}
