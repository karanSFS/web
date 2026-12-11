'use client';

import { ErrorNotice } from '@/components/feedback/ErrorNotice';
import { PageArt } from '@/components/art/PageArt';
import { SunriseMark } from '@/components/onboarding/OnboardingArt';
import type { EducationEntry, Profile, Project, WorkExperience } from '@/lib/database.types';
import { AiAssist } from '@/components/ai/AiAssist';
import { onboardingQuestions, type MissingQuestion } from '@/lib/missing-questions';
import { createClient } from '@/lib/supabase/client';
import { motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

const NOTICE_CHOICES = [
  { label: 'Immediate', value: 'Immediately' },
  { label: '0–15 days', value: '15 days' },
  { label: '30 days', value: '30 days' },
  { label: 'Other', value: 'Other' },
] as const;

const OTHER_NOTICE = ['60 days', '90 days', 'More than 90 days'];
const WORK_CHOICES = ['Remote', 'Hybrid', 'On-site'];

export function OnboardingDetails({
  userId,
  onBack,
  onContinue,
}: {
  userId: string;
  onBack: () => void;
  onContinue: () => void;
}) {
  const reduce = useReducedMotion();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [experiences, setExperiences] = useState<WorkExperience[]>([]);
  const [education, setEducation] = useState<EducationEntry[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [locations, setLocations] = useState<string[]>([]);
  const [locationDraft, setLocationDraft] = useState('');
  const [noticeOther, setNoticeOther] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    void Promise.all([
      supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('projects').select('*').eq('user_id', userId),
      supabase.from('work_experiences').select('*').eq('user_id', userId),
      supabase.from('education_entries').select('*').eq('user_id', userId),
    ]).then(([nextProfile, nextProjects, nextExperiences, nextEducation]) => {
      setProfile(nextProfile.data);
      setProjects(nextProjects.data ?? []);
      setExperiences(nextExperiences.data ?? []);
      setEducation(nextEducation.data ?? []);
      setReady(true);
    });
  }, [userId]);

  const questions = useMemo(
    () => onboardingQuestions(profile, projects, experiences, education),
    [profile, projects, experiences, education],
  );

  function setAnswer(id: string, value: string) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }

  function addLocation(raw: string) {
    const value = raw.trim().replace(/,$/, '');
    if (!value) return;
    setLocations((prev) => (prev.includes(value) ? prev : [...prev, value]));
    setLocationDraft('');
  }

  async function persistAnswer(question: MissingQuestion, answer: string) {
    const text = answer.trim();
    if (!text || !profile) return;
    const supabase = createClient();
    const id = question.id;
    if (id === 'phone' || id === 'location' || id === 'headline') {
      await supabase
        .from('profiles')
        .update(id === 'phone' ? { phone: text } : id === 'location' ? { location: text } : { headline: text })
        .eq('user_id', userId);
      return;
    }
    if (id.startsWith('project:')) {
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
      return;
    }
    if (id.startsWith('experience:')) {
      const [, experienceId, field] = id.split(':');
      const patch = field === 'achievement' ? { highlights: text } : { description: text };
      await supabase.from('work_experiences').update(patch).eq('id', experienceId).eq('user_id', userId);
      return;
    }
    const prefs =
      profile.career_preferences && typeof profile.career_preferences === 'object' && !Array.isArray(profile.career_preferences)
        ? { ...profile.career_preferences }
        : {};
    await supabase
      .from('profiles')
      .update({ career_preferences: { ...prefs, [id]: text } })
      .eq('user_id', userId);
  }

  async function markNotApplicable(id: string) {
    if (!profile) return;
    const supabase = createClient();
    await supabase
      .from('profiles')
      .update({ not_applicable: [...new Set([...(profile.not_applicable ?? []), id])] })
      .eq('user_id', userId);
    setAnswers((prev) => ({ ...prev, [id]: '' }));
    setProfile({ ...profile, not_applicable: [...new Set([...(profile.not_applicable ?? []), id])] });
  }

  async function saveAndContinue() {
    setBusy(true);
    setNote(null);
    const pending = { ...answers };
    if (locations.length) pending.preferred_locations = locations.join(', ');
    for (const question of questions) {
      const value = pending[question.id];
      if (value?.trim()) await persistAnswer(question, value);
    }
    setBusy(false);
    onContinue();
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
      <PageArt scene="details" variant="panel" className="h-[220px] lg:sticky lg:top-6 lg:h-[560px]" />
      <div className="flex min-w-0 flex-col">
        <div className="flex items-center gap-3">
          <SunriseMark />
          <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.03em] text-[#0F1222] sm:text-[34px]">A few more details</h1>
        </div>
        <p className="mb-0 mt-2 text-[16px] text-[#6B7280]">We only ask for what’s missing.</p>

        {!ready ? <p className="mt-8 text-[14px] text-[#6B7280]">Checking which details are still missing…</p> : null}

        {ready && questions.length === 0 ? (
          <p className="mt-8 text-[15px] text-[#4B5160]">The details needed for applications are already saved.</p>
        ) : null}

        <div className="mt-6 space-y-6">
          {questions.map((question) => (
            <section key={question.id}>
              <h2 className="m-0 text-[16px] font-extrabold text-[#0F1222]">{question.prompt}</h2>
              {question.id === 'notice_period' ? (
                <div className="mt-3">
                  <div className="flex flex-wrap gap-2">
                    {NOTICE_CHOICES.map((choice) => {
                      const selected = choice.value === 'Other' ? noticeOther : answers.notice_period === choice.value;
                      return (
                        <motion.button
                          key={choice.label}
                          type="button"
                          whileTap={reduce ? undefined : { scale: 0.96 }}
                          animate={reduce ? undefined : { scale: selected ? 1.03 : 1 }}
                          onClick={() => {
                            if (choice.value === 'Other') {
                              setNoticeOther(true);
                              setAnswer('notice_period', answers.notice_period && OTHER_NOTICE.includes(answers.notice_period) ? answers.notice_period : '');
                              return;
                            }
                            setNoticeOther(false);
                            setAnswer('notice_period', choice.value);
                          }}
                          className={`h-10 rounded-full border px-4 text-[14px] font-semibold ${
                            selected ? 'border-transparent bg-[#2846F5] text-white' : 'border-[#E2E4E9] bg-white text-[#0F1222]'
                          }`}
                        >
                          {choice.label}
                        </motion.button>
                      );
                    })}
                  </div>
                  {noticeOther ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {OTHER_NOTICE.map((option) => (
                        <motion.button
                          key={option}
                          type="button"
                          whileTap={reduce ? undefined : { scale: 0.96 }}
                          onClick={() => setAnswer('notice_period', option)}
                          className={`h-10 rounded-full border px-4 text-[14px] font-semibold ${
                            answers.notice_period === option ? 'border-transparent bg-[#2846F5] text-white' : 'border-[#E2E4E9] bg-white'
                          }`}
                        >
                          {option}
                        </motion.button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : question.id === 'preferred_locations' ? (
                <div className="mt-3 flex min-h-12 flex-wrap items-center gap-2 rounded-[12px] border border-[#E2E4E9] bg-white px-3 py-2">
                  {locations.map((city) => (
                    <motion.span
                      key={city}
                      initial={reduce ? false : { scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-[#EEF0F4] px-3 text-[13.5px] font-semibold text-[#0F1222]"
                    >
                      {city}
                      <button type="button" aria-label={`Remove ${city}`} onClick={() => setLocations((prev) => prev.filter((item) => item !== city))}>
                        <X size={13} />
                      </button>
                    </motion.span>
                  ))}
                  <input
                    value={locationDraft}
                    onChange={(event) => setLocationDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ',') {
                        event.preventDefault();
                        addLocation(locationDraft);
                      }
                      if (event.key === 'Backspace' && !locationDraft) setLocations((prev) => prev.slice(0, -1));
                    }}
                    onBlur={() => addLocation(locationDraft)}
                    placeholder={locations.length ? '' : 'Add a city or region'}
                    aria-label="Preferred work locations"
                    className="min-w-[140px] flex-1 border-0 bg-transparent text-[14px] outline-none"
                  />
                </div>
              ) : question.id === 'work_arrangement' ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {WORK_CHOICES.map((option) => {
                    const selected = (answers.work_arrangement ?? '').split(', ').includes(option);
                    return (
                      <motion.button
                        key={option}
                        type="button"
                        whileTap={reduce ? undefined : { scale: 0.96 }}
                        animate={reduce ? undefined : { scale: selected ? 1.03 : 1 }}
                        onClick={() => {
                          const set = new Set(answers.work_arrangement ? answers.work_arrangement.split(', ') : []);
                          if (set.has(option)) set.delete(option);
                          else set.add(option);
                          setAnswer('work_arrangement', [...set].join(', '));
                        }}
                        className={`h-10 rounded-full border px-4 text-[14px] font-semibold ${
                          selected ? 'border-transparent bg-[#2846F5] text-white' : 'border-[#E2E4E9] bg-white text-[#0F1222]'
                        }`}
                      >
                        {option}
                      </motion.button>
                    );
                  })}
                </div>
              ) : question.kind === 'select' || question.kind === 'chips' ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {question.options?.map((option) => {
                    const selected =
                      question.kind === 'chips'
                        ? (answers[question.id] ?? '').split(', ').includes(option)
                        : answers[question.id] === option;
                    return (
                      <motion.button
                        key={option}
                        type="button"
                        whileTap={reduce ? undefined : { scale: 0.96 }}
                        onClick={() => {
                          if (question.kind === 'chips') {
                            const set = new Set(answers[question.id] ? answers[question.id].split(', ') : []);
                            if (set.has(option)) set.delete(option);
                            else set.add(option);
                            setAnswer(question.id, [...set].join(', '));
                            return;
                          }
                          setAnswer(question.id, option);
                        }}
                        className={`h-10 rounded-full border px-4 text-[14px] font-semibold ${
                          selected ? 'border-transparent bg-[#2846F5] text-white' : 'border-[#E2E4E9] bg-white'
                        }`}
                      >
                        {option}
                      </motion.button>
                    );
                  })}
                </div>
              ) : question.kind === 'textarea' ? (
                <div className="mt-3">
                  <textarea
                    className="min-h-[88px] w-full rounded-[12px] border border-[#E2E4E9] px-3 py-2 text-[14px]"
                    value={answers[question.id] ?? ''}
                    onChange={(event) => setAnswer(question.id, event.target.value)}
                    placeholder={question.placeholder}
                    aria-label={question.prompt}
                  />
                  <AiAssist
                    field={question.id}
                    value={answers[question.id] ?? ''}
                    charLimit={800}
                    contextHint={question.prompt}
                    onApply={(text) => setAnswer(question.id, text)}
                  />
                  {question.optional ? (
                    <button type="button" className="mt-1 text-[12.5px] font-semibold text-[#4B5160]" onClick={() => void markNotApplicable(question.id)}>
                      Not applicable
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  <input
                    className="mt-3 h-11 w-full rounded-[12px] border border-[#E2E4E9] px-3 text-[14px] text-[#0F1222]"
                    value={answers[question.id] ?? ''}
                    onChange={(event) => setAnswer(question.id, event.target.value)}
                    placeholder={question.placeholder}
                    aria-label={question.prompt}
                  />
                  {question.id === 'headline' ? (
                    <AiAssist
                      field="headline"
                      value={answers[question.id] ?? ''}
                      charLimit={120}
                      contextHint={question.prompt}
                      onApply={(text) => setAnswer(question.id, text)}
                    />
                  ) : null}
                </>
              )}
            </section>
          ))}
        </div>

        {note ? <ErrorNotice className="mt-3" title="Check this detail" message={note} /> : null}

        <div className="mt-8 flex items-center justify-between gap-3">
          <button type="button" onClick={onBack} className="h-11 rounded-[12px] border border-[#E2E4E9] bg-white px-5 text-[15px] font-semibold text-[#0F1222]">
            Back
          </button>
          <button
            type="button"
            disabled={busy || !ready}
            onClick={() => void saveAndContinue()}
            className="inline-flex h-11 items-center gap-2 rounded-[12px] bg-[#2846F5] px-5 text-[15px] font-semibold text-white hover:bg-[#1F3AE0] disabled:cursor-not-allowed disabled:bg-[#8EA0F8] disabled:text-white"
          >
            {busy ? 'Saving…' : 'Continue'}
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </div>
  );
}
