'use client';

import { NAV_ITEMS } from '@/components/layout/nav-items';
import { createClient } from '@/lib/supabase/client';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

type Hit = { href: string; label: string; detail: string };

export function WorkspaceSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<Hit[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const supabase = createClient();
    void Promise.all([
      supabase.from('work_experiences').select('id, title, company'),
      supabase.from('projects').select('id, name'),
      supabase.from('education_entries').select('id, school, degree'),
      supabase.from('saved_answers').select('id, question'),
    ]).then(([experiences, projects, education, answers]) => {
      const next: Hit[] = [];
      for (const row of answers.data ?? []) {
        next.push({ href: `/overview?answer=${row.id}`, label: row.question, detail: 'Saved answer' });
      }
      for (const row of experiences.data ?? []) {
        next.push({
          href: '/experience',
          label: row.title,
          detail: row.company,
        });
      }
      for (const row of projects.data ?? []) {
        next.push({ href: '/projects', label: row.name, detail: 'Project' });
      }
      for (const row of education.data ?? []) {
        next.push({
          href: '/education',
          label: row.school,
          detail: row.degree || 'Education',
        });
      }
      setRecords(next);
    });
  }, [open]);

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pages: Hit[] = NAV_ITEMS.map((item) => ({
      href: item.href,
      label: item.label,
      detail: 'Page',
    }));
    const all = [...pages, ...records];
    if (!q) return pages;
    return all.filter((item) => `${item.label} ${item.detail}`.toLowerCase().includes(q)).slice(0, 8);
  }, [query, records]);

  function go(href: string) {
    setOpen(false);
    setQuery('');
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-11 min-w-[280px] items-center gap-3 rounded-full border border-[#E7E8EC] bg-white pl-4 pr-2 text-left text-[15px] text-[#4B5160] shadow-[0_1px_2px_rgba(15,18,34,0.04)] transition hover:border-[#D4D6DD] lg:inline-flex"
      >
        <Search size={19} className="text-[#4B5160]" />
        <span className="flex-1">Search your workspace</span>
        <kbd className="rounded-[8px] bg-[#F1F2F4] px-2 py-1 font-sans text-[12px] font-semibold text-[#4B5160]">
          ⌘ K
        </kbd>
      </button>
      <button
        type="button"
        aria-label="Search workspace"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-[#E7E8EC] bg-white text-[#4B5160] lg:hidden"
      >
        <Search size={18} />
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-[#0F1222]/30 px-4 pt-[12vh]">
          <button
            type="button"
            aria-label="Close search"
            className="absolute inset-0 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search workspace"
            className="relative z-10 w-full max-w-[520px] overflow-hidden rounded-[14px] border border-[#E7E8EC] bg-white shadow-[0_18px_40px_rgba(11,18,40,0.16)]"
          >
            <div className="flex items-center gap-2 border-b border-[#E7E8EC] px-3">
              <Search size={16} className="text-[#6B7280]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search answers, pages, roles, projects, and schools"
                className="h-12 w-full bg-transparent text-[14px] text-[#0F1222] outline-none"
              />
            </div>
            <ul className="max-h-[320px] overflow-auto p-2">
              {hits.length === 0 ? (
                <li className="px-3 py-4 text-[13px] text-[#6B7280]">No matching records.</li>
              ) : (
                hits.map((hit) => (
                  <li key={`${hit.href}-${hit.label}`}>
                    <button
                      type="button"
                      onClick={() => go(hit.href)}
                      className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left hover:bg-[#F8F8F6]"
                    >
                      <span className="text-[14px] font-medium text-[#0F1222]">{hit.label}</span>
                      <span className="text-[12px] text-[#6B7280]">{hit.detail}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
