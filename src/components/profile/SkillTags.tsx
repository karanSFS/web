'use client';

import { Plus, X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

type SkillTagsProps = {
  value?: string[];
  onChange?: (value: string[]) => void;
  max?: number;
};

function skillGroup(skill: string): string {
  const value = skill.toLowerCase();
  if (/react|next|vue|css|html|tailwind|ui|frontend|framer|vite|design|component|responsive/.test(value)) return 'Frontend';
  if (/node|postgres|mongo|sql|supabase|api|server|auth|oauth|jwt|database|neon/.test(value)) return 'Backend and data';
  if (/redux|state|query|cache|caching/.test(value)) return 'State and data flow';
  if (/git|vercel|docker|figma|cursor|stripe|firebase|openai|gemini|openrouter/.test(value)) return 'Tools';
  return 'Other';
}

export function SkillTags({ value = [], onChange, max = 60 }: SkillTagsProps) {
  const [draft, setDraft] = useState('');
  const groups = value.reduce<Record<string, string[]>>((acc, skill) => {
    const group = skillGroup(skill);
    acc[group] = [...(acc[group] ?? []), skill];
    return acc;
  }, {});

  function add(raw: string) {
    const incoming = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item && item.length <= 48);
    if (!incoming.length) return;
    const lower = new Set(value.map((item) => item.toLowerCase()));
    const next = [...value];
    for (const item of incoming) {
      if (!lower.has(item.toLowerCase()) && next.length < max) {
        next.push(item);
        lower.add(item.toLowerCase());
      }
    }
    onChange?.(next);
    setDraft('');
  }

  function remove(skill: string) {
    onChange?.(value.filter((item) => item !== skill));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add(draft);
    } else if (event.key === 'Backspace' && !draft && value.length) {
      remove(value[value.length - 1]);
    }
  }

  return (
    <div>
      {value.length ? (
        <div className="mb-3 space-y-2">
          {Object.entries(groups).map(([group, skills]) => (
            <div key={group}>
              <p className="mb-1 mt-0 text-[12px] font-bold uppercase tracking-[0.04em] text-[#6D4AFF]">{group}</p>
              <div className="flex flex-wrap gap-1.5">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="group inline-flex h-8 items-center gap-1 rounded-full bg-[#F1EBFF] pl-3 pr-1 text-[13.5px] font-semibold text-[#4C3BCF]"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => remove(skill)}
                      aria-label={`Remove ${skill}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[#5B4BC4] transition hover:bg-white hover:text-[#E11D48]"
                    >
                      <X size={13} strokeWidth={2.4} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex min-h-[52px] flex-wrap items-center gap-2 rounded-[14px] border border-[#E7E8EC] bg-white p-2 transition focus-within:border-[#2846F5] focus-within:shadow-[0_0_0_3px_rgba(40,70,245,0.12)]">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => add(draft)}
          aria-label="Add a skill"
          placeholder={value.length ? 'Add another skill' : 'Type a skill and press Enter'}
          className="h-8 min-w-[160px] flex-1 bg-transparent px-2 text-[15px] text-[#0F1222] outline-none placeholder:text-[#9AA0AC]"
        />
        {draft.trim() ? (
          <button
            type="button"
            onClick={() => add(draft)}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-[#2846F5] px-3 text-[13px] font-semibold text-white"
          >
            <Plus size={14} /> Add
          </button>
        ) : null}
      </div>
      <p className="mb-0 mt-2 text-[13px] text-[#9AA0AC]">
        {value.length} of {max} skills. Separate several with commas.
      </p>
    </div>
  );
}
