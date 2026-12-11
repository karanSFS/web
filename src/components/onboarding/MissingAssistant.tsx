'use client';

import { missingQuestions, type MissingQuestion } from '@/lib/missing-questions';
import type { EducationEntry, Profile, Project, WorkExperience } from '@/lib/database.types';
import { createClient } from '@/lib/supabase/client';
import { Button, Input } from 'antd';
import { useEffect, useMemo, useState } from 'react';

type Props = {
  userId: string;
  onDone?: () => void;
  onLater?: () => void;
};

export function MissingAssistant({ userId, onDone, onLater }: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [experiences, setExperiences] = useState<WorkExperience[]>([]);
  const [education, setEducation] = useState<EducationEntry[]>([]);
  const [index, setIndex] = useState(0);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  async function reload() {
    const supabase = createClient();
    const [{ data: nextProfile }, { data: nextProjects }, { data: nextExperiences }, { data: nextEducation }] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('projects').select('*').eq('user_id', userId),
      supabase.from('work_experiences').select('*').eq('user_id', userId),
      supabase.from('education_entries').select('*').eq('user_id', userId),
    ]);
    setProfile(nextProfile);
    setProjects(nextProjects ?? []);
    setExperiences(nextExperiences ?? []);
    setEducation(nextEducation ?? []);
    setReady(true);
  }

  useEffect(() => {
    void reload();
    // Load once for this user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const questions = useMemo(
    () => missingQuestions(profile, projects, experiences, education),
    [profile, projects, experiences, education],
  );
  const current: MissingQuestion | undefined = questions[Math.min(index, Math.max(questions.length - 1, 0))];

  useEffect(() => {
    setValue('');
    setNote(null);
  }, [current?.id]);

  async function persist(answer: string | null, notApplicable: boolean) {
    if (!current || !profile) return;
    setBusy(true);
    const supabase = createClient();
    const id = current.id;
    if (notApplicable) {
      await supabase
        .from('profiles')
        .update({ not_applicable: [...new Set([...(profile.not_applicable ?? []), id])] })
        .eq('user_id', userId);
    } else if (answer?.trim()) {
      const text = answer.trim();
      if (id === 'phone' || id === 'location' || id === 'headline') {
        await supabase
          .from('profiles')
          .update(id === 'phone' ? { phone: text } : id === 'location' ? { location: text } : { headline: text })
          .eq('user_id', userId);
      } else if (id.startsWith('project:')) {
        const [, projectId, field] = id.split(':');
        const patch =
          field === 'contributions'
            ? { contributions: text }
            : field === 'challenges'
              ? { challenges: text }
              : field === 'solutions'
                ? { solutions: text }
                : { outcomes: text };
        await supabase.from('projects').update(patch).eq('id', projectId).eq('user_id', userId);
        const project = projects.find((item) => item.id === projectId);
        if (project) {
          const next = { ...project, ...patch };
          const needs = !next.contributions?.trim() || !next.challenges?.trim() || !next.solutions?.trim();
          await supabase.from('projects').update({ needs_details: needs }).eq('id', projectId).eq('user_id', userId);
        }
      } else if (id.startsWith('experience:')) {
        const [, experienceId, field] = id.split(':');
        const patch = field === 'achievement' ? { highlights: text } : { description: text };
        await supabase.from('work_experiences').update(patch).eq('id', experienceId).eq('user_id', userId);
      } else {
        const prefs =
          profile.career_preferences && typeof profile.career_preferences === 'object' && !Array.isArray(profile.career_preferences)
            ? { ...profile.career_preferences }
            : {};
        await supabase
          .from('profiles')
          .update({ career_preferences: { ...prefs, [id]: text } })
          .eq('user_id', userId);
      }
    }
    await reload();
    setBusy(false);
    setIndex(0);
  }

  async function rewrite() {
    if (!value.trim()) return;
    setBusy(true);
    try {
      const response = await fetch('/api/onboarding/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: value }),
      });
      const body = (await response.json()) as { text?: string; error?: string };
      if (body.text) setValue(body.text);
      else setNote(body.error ?? 'The rewrite could not be completed.');
    } catch {
      setNote('The rewrite could not be completed. Your original answer is unchanged.');
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <p className="text-[14px] text-[#6B7280]">Checking which details are still missing…</p>;

  if (!questions.length) {
    return (
      <div className="rounded-[16px] border border-[#E7E8EC] bg-white p-5">
        <h2 className="m-0 text-[20px] font-extrabold">No remaining questions</h2>
        <p className="mb-0 mt-2 text-[14px] text-[#6B7280]">The details needed for applications are already saved or marked not applicable.</p>
        {onDone ? (
          <Button type="primary" className="mt-4" onClick={onDone}>
            Continue
          </Button>
        ) : null}
      </div>
    );
  }

  if (!current) return null;

  return (
    <div className="rounded-[16px] border border-[#E7E8EC] bg-white p-5">
      <p className="m-0 text-[13px] font-semibold text-[#5B3FD9]">{current.group}</p>
      <h2 className="mb-1 mt-2 text-[22px] font-extrabold tracking-[-0.02em]">{current.prompt}</h2>
      <p className="mt-0 text-[13px] text-[#6B7280]">
        {current.optional ? 'Optional. ' : ''}
        {questions.length} question{questions.length === 1 ? '' : 's'} remaining.
      </p>

      {current.kind === 'select' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {current.options?.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setValue(option)}
              className={`h-10 rounded-full border px-4 text-[14px] font-semibold ${value === option ? 'border-transparent bg-[#E7EAFD] text-[#1F2A6B]' : 'border-[#E2E4E9] bg-white'}`}
            >
              {option}
            </button>
          ))}
        </div>
      ) : current.kind === 'chips' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {current.options?.map((option) => {
            const selected = value.split(', ').includes(option);
            return (
              <button
                key={option}
                type="button"
                onClick={() => {
                  const set = new Set(value ? value.split(', ') : []);
                  if (set.has(option)) set.delete(option);
                  else set.add(option);
                  setValue([...set].join(', '));
                }}
                className={`h-10 rounded-full border px-4 text-[14px] font-semibold ${selected ? 'border-transparent bg-[#F1EBFF] text-[#5B21B6]' : 'border-[#E2E4E9] bg-white'}`}
              >
                {option}
              </button>
            );
          })}
        </div>
      ) : current.kind === 'textarea' ? (
        <Input.TextArea
          className="mt-3"
          rows={4}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => {
            if (value.trim()) void persist(value, false);
          }}
          placeholder={current.placeholder}
          aria-label={current.prompt}
        />
      ) : (
        <Input
          className="mt-3"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => {
            if (value.trim()) void persist(value, false);
          }}
          placeholder={current.placeholder}
          aria-label={current.prompt}
        />
      )}

      {note ? <p className="mb-0 mt-2 text-[13px] text-[#BE123C]">{note}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={index === 0 || busy} onClick={() => setIndex((prev) => Math.max(0, prev - 1))}>
          Back
        </Button>
        <Button disabled={busy} onClick={() => setIndex((prev) => Math.min(questions.length - 1, prev + 1))}>
          Skip
        </Button>
        <Button disabled={busy} onClick={() => void persist(null, true)}>
          Not applicable
        </Button>
        {current.kind === 'textarea' || current.kind === 'text' ? (
          <Button disabled={busy || !value.trim()} onClick={() => void rewrite()}>
            Rewrite
          </Button>
        ) : null}
        <Button type="primary" loading={busy} disabled={!value.trim()} onClick={() => void persist(value, false)}>
          Continue
        </Button>
        {onLater ? (
          <Button disabled={busy} onClick={onLater}>
            Save and finish later
          </Button>
        ) : null}
      </div>
    </div>
  );
}
