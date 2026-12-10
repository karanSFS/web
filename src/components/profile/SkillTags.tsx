'use client';

import { Plus, X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

type SkillTagsProps = {
  value?: string[];
  onChange?: (value: string[]) => void;
  max?: number;
};

export function SkillTags({ value = [], onChange, max = 60 }: SkillTagsProps) {
  const [draft, setDraft] = useState('');

  function add(raw: string) {
    const incoming = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item && item.length <= 40);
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
      <div className="flex min-h-[52px] flex-wrap items-center gap-2 rounded-[14px] border border-[#E7E8EC] bg-white p-2 transition focus-within:border-[#2846F5] focus-within:shadow-[0_0_0_3px_rgba(40,70,245,0.12)]">
        {value.map((skill) => (
          <span
            key={skill}
            className="group inline-flex h-8 items-center gap-1 rounded-full bg-[#E7EAFD] pl-3 pr-1 text-[13.5px] font-semibold text-[#1F2A9B]"
          >
            {skill}
            <button
              type="button"
              onClick={() => remove(skill)}
              aria-label={`Remove ${skill}`}
              className="flex h-6 w-6 items-center justify-center rounded-full text-[#4B5BC4] transition hover:bg-white hover:text-[#E11D48]"
            >
              <X size={13} strokeWidth={2.4} />
            </button>
          </span>
        ))}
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
