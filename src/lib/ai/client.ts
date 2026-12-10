import type { AiRequestKind } from '@/lib/database.types';

export type AiAvailability = 'ready' | 'not_configured' | 'disabled';

export const AI_UNAVAILABLE: Record<Exclude<AiAvailability, 'ready'>, string> = {
  not_configured: 'AI drafting is not set up on this server yet',
  disabled: 'AI drafting is turned off in Settings',
};

export type DraftSource = { type: string; title: string };

export type DraftResult =
  | { ok: true; answer: string; sources: DraftSource[]; charLimit: number }
  | { ok: false; error: string; code: string };

export async function requestDraft(input: {
  kind: AiRequestKind;
  question: string;
  answer?: string;
  charLimit?: number;
}): Promise<DraftResult> {
  try {
    const res = await fetch('/api/draft-answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const body = (await res.json().catch(() => ({}))) as {
      answer?: string;
      sources?: DraftSource[];
      charLimit?: number;
      error?: string;
      code?: string;
    };
    if (!res.ok || !body.answer) {
      return { ok: false, error: body.error ?? 'Drafting failed. Try again.', code: body.code ?? 'unknown' };
    }
    return { ok: true, answer: body.answer, sources: body.sources ?? [], charLimit: body.charLimit ?? 0 };
  } catch {
    return { ok: false, error: 'Could not reach Draftly. Check your connection and try again.', code: 'network' };
  }
}
