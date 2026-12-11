'use client';

import { ErrorNotice } from '@/components/feedback/ErrorNotice';
import { InlineLoader, Skeleton } from '@/components/feedback/PageLoader';
import { Button, Input } from 'antd';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';

type Action = 'generate' | 'improve' | 'rewrite' | 'shorten' | 'expand' | 'regenerate';

export function AiAssist({
  field,
  value,
  charLimit = 2000,
  contextHint,
  onApply,
}: {
  field: string;
  value: string;
  charLimit?: number;
  contextHint?: string;
  onApply: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState('');
  const [previous, setPrevious] = useState<string | null>(null);
  const [clarification, setClarification] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const empty = !value.trim();

  async function run(action: Action) {
    setBusy(true);
    setError(null);
    setClarification(null);
    setOpen(true);
    try {
      const response = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          field,
          text: action === 'generate' ? value : suggestion || value,
          charLimit,
          contextHint,
        }),
      });
      const body = (await response.json()) as { text?: string; clarification?: string; error?: string };
      if (body.clarification) {
        setClarification(body.clarification);
        return;
      }
      if (!response.ok || !body.text) {
        setError(body.error ?? 'The AI suggestion could not be prepared.');
        return;
      }
      setPrevious(value);
      setSuggestion(body.text.slice(0, charLimit));
    } catch {
      setError('The AI suggestion could not be prepared. Your text is unchanged.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => void run(empty ? 'generate' : 'improve')}
        disabled={busy}
        className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#D9D4F5] bg-[#F6F3FF] px-3 text-[13px] font-semibold text-[#4C3BCF] hover:bg-[#EFEAFF] disabled:cursor-not-allowed disabled:bg-[#EEEAF8] disabled:text-[#5B5678]"
      >
        <Sparkles size={14} />
        {busy ? 'Working…' : empty ? 'Generate with AI' : 'Improve with AI'}
      </button>
      {open ? (
        <div className="mt-2 rounded-[12px] border border-[#E4DFF8] bg-white p-3">
          {busy ? (
            <div className="space-y-2">
              <InlineLoader label="Preparing a suggestion" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ) : null}
          {clarification ? <p className="m-0 text-[13.5px] text-[#3F4554]">{clarification}</p> : null}
          {error ? <ErrorNotice title="Suggestion unavailable" message={error} /> : null}
          {suggestion ? (
            <>
              <Input.TextArea
                value={suggestion}
                onChange={(event) => setSuggestion(event.target.value.slice(0, charLimit))}
                autoSize={{ minRows: 3, maxRows: 8 }}
                maxLength={charLimit}
                aria-label={`AI suggestion for ${field}`}
              />
              <p className="mb-0 mt-1 text-[12px] text-[#6B7280]">
                {suggestion.length} / {charLimit} characters. Edit the suggestion before applying it.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="small" disabled={busy} onClick={() => void run('rewrite')}>
                  Rewrite
                </Button>
                <Button size="small" disabled={busy} onClick={() => void run('shorten')}>
                  Shorten
                </Button>
                <Button size="small" disabled={busy} onClick={() => void run('expand')}>
                  Expand
                </Button>
                <Button size="small" disabled={busy} onClick={() => void run('regenerate')}>
                  Regenerate
                </Button>
                <Button
                  size="small"
                  disabled={previous == null}
                  onClick={() => {
                    if (previous != null) onApply(previous);
                    setSuggestion('');
                    setOpen(false);
                  }}
                >
                  Undo
                </Button>
                <Button
                  size="small"
                  type="primary"
                  disabled={busy || !suggestion.trim()}
                  onClick={() => {
                    onApply(suggestion.trim().slice(0, charLimit));
                    setOpen(false);
                  }}
                >
                  Apply suggestion
                </Button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
