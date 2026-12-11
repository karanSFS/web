'use client';

import { ErrorNotice } from '@/components/feedback/ErrorNotice';
import { InlineLoader, Skeleton } from '@/components/feedback/PageLoader';
import type { CorrectionItem } from '@/lib/resume-corrections';
import type { ResumeReview } from '@/lib/resume-schema';
import { App, Button, Checkbox } from 'antd';
import { useState } from 'react';

export function ResumeReanalyze({ resumeId }: { resumeId: string }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<ResumeReview | null>(null);
  const [items, setItems] = useState<CorrectionItem[]>([]);
  const [approved, setApproved] = useState<string[]>([]);

  async function analyze() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/resumes/${resumeId}/reanalyze`, { method: 'POST' });
      const body = (await response.json()) as { review?: ResumeReview; comparisons?: CorrectionItem[]; error?: string };
      if (!response.ok || !body.review) {
        setError(body.error ?? 'The resume could not be analyzed again.');
        return;
      }
      setReview(body.review);
      setItems(body.comparisons ?? []);
      setApproved((body.comparisons ?? []).filter((item) => item.recommended).map((item) => item.id));
    } catch {
      setError('The resume could not be analyzed again.');
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!review) return;
    setApplying(true);
    setError(null);
    try {
      const response = await fetch(`/api/resumes/${resumeId}/apply-corrections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ review, approved }),
      });
      const body = (await response.json()) as { error?: string; indexed?: boolean };
      if (!response.ok) {
        setError(body.error ?? 'The selected corrections could not be saved.');
        return;
      }
      message.success(body.indexed ? 'Selected corrections saved and search index updated.' : 'Selected corrections saved.');
      setReview(null);
      setItems([]);
    } catch {
      setError('The selected corrections could not be saved.');
    } finally {
      setApplying(false);
    }
  }

  return (
    <section className="rounded-[16px] border border-[#E7E8EC] bg-[#FFFcf8] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-[16px] font-extrabold text-[#0F1222]">Re-analyze resume</h2>
          <p className="mb-0 mt-1 text-[13.5px] text-[#4B5160]">
            Compare newly read details with your saved profile. Only the corrections you approve are applied.
          </p>
        </div>
        <Button onClick={() => void analyze()} loading={busy}>
          Re-analyze Resume
        </Button>
      </div>
      {busy ? (
        <div className="mt-4 space-y-2" aria-busy="true">
          <InlineLoader label="Comparing resume details" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
          <Skeleton className="h-16 w-full rounded-[12px]" />
        </div>
      ) : null}
      {error ? <ErrorNotice className="mt-3" title="Re-analysis could not finish" message={error} /> : null}
      {review ? (
        <div className="mt-4 space-y-3">
          {items.length === 0 ? <p className="m-0 text-[14px] text-[#4B5160]">No differences were found.</p> : null}
          {items.map((item) => (
            <label key={item.id} className="block rounded-[12px] border border-[#E7E8EC] bg-white p-3">
              <span className="flex items-start gap-2">
                <Checkbox
                  checked={approved.includes(item.id)}
                  onChange={(event) =>
                    setApproved((prev) => (event.target.checked ? [...prev, item.id] : prev.filter((id) => id !== item.id)))
                  }
                />
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6D4AFF]">{item.group}</span>
                  <span className="block text-[14px] font-bold text-[#0F1222]">{item.label}</span>
                  <span className="mt-2 grid gap-2 sm:grid-cols-2">
                    <span className="rounded-[10px] bg-[#F6F7F9] p-2 text-[13px] text-[#3F4554]">
                      <span className="block text-[11px] font-semibold text-[#6B7280]">Current</span>
                      {item.current}
                    </span>
                    <span className="rounded-[10px] bg-[#EEF2FF] p-2 text-[13px] text-[#0F1222]">
                      <span className="block text-[11px] font-semibold text-[#2846F5]">Proposed</span>
                      {item.proposed}
                    </span>
                  </span>
                </span>
              </span>
            </label>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button type="primary" loading={applying} disabled={!approved.length} onClick={() => void apply()}>
              Apply selected corrections
            </Button>
            <Button
              onClick={() => {
                setReview(null);
                setItems([]);
              }}
            >
              Keep current information
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
