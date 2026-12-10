import 'server-only';

import type { AiAvailability } from '@/lib/ai/client';
import type { AiRequestKind, AnswerTone, Database } from '@/lib/database.types';
import type { SupabaseClient } from '@supabase/supabase-js';

export const HOURLY_LIMIT = 30;

type Provider = {
  name: 'gemini' | 'openrouter' | 'openai';
  url: string;
  key: string | undefined;
  model: string;
  headers?: Record<string, string>;
};

function providers(): Provider[] {
  return [
    {
      name: 'gemini',
      url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      key: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    },
    {
      name: 'openrouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      key: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
      headers: {
        'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
        'X-Title': 'Draftly',
      },
    },
    {
      name: 'openai',
      url: 'https://api.openai.com/v1/chat/completions',
      key: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    },
  ];
}

/** `AI_PROVIDER` picks one explicitly; otherwise the first provider with a key wins, free tiers first. */
function activeProvider(): Provider | null {
  const all = providers().filter((p) => p.key);
  const wanted = process.env.AI_PROVIDER;
  return (wanted ? all.find((p) => p.name === wanted) : all[0]) ?? null;
}

export function aiConfigured() {
  return activeProvider() !== null;
}

export async function aiAvailability(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{ availability: AiAvailability; charLimit: number }> {
  const { data } = await supabase
    .from('user_settings')
    .select('allow_ai_drafting, default_char_limit')
    .eq('user_id', userId)
    .maybeSingle();
  const charLimit = data?.default_char_limit ?? 1000;
  if (data && !data.allow_ai_drafting) return { availability: 'disabled', charLimit };
  return { availability: aiConfigured() ? 'ready' : 'not_configured', charLimit };
}

export type ContextChunk = { title: string; content: string; source_type: string };

const TONE_GUIDE: Record<AnswerTone, string> = {
  professional: 'Clear, confident, and polished.',
  friendly: 'Warm and personable while staying professional.',
  concise: 'Direct and economical. No filler.',
};

export function buildMessages(input: {
  kind: AiRequestKind;
  question: string;
  answer?: string;
  charLimit: number;
  tone: AnswerTone;
  context: ContextChunk[];
  contact: string | null;
}) {
  const rules = [
    'You write answers to job application questions on behalf of the applicant, in the first person.',
    'Use only facts found in the applicant material below. Never invent employers, numbers, dates, or skills.',
    'If the material does not cover something, write around it rather than guessing.',
    `Tone: ${TONE_GUIDE[input.tone]}`,
    `Hard limit: ${input.charLimit} characters including spaces. Aim for 80-95% of the limit.`,
    'Return only the answer text. No headings, no quotes, no preamble, no markdown.',
    input.contact
      ? 'Contact details may be included only if the question asks for them.'
      : 'Do not include phone numbers, email addresses, or profile links.',
  ].join('\n');

  const material = input.context.length
    ? input.context.map((c, i) => `[${i + 1}] ${c.title}\n${c.content}`).join('\n\n')
    : 'No matching material.';

  let task: string;
  if (input.kind === 'shorten') {
    task = `Shorten this answer to fit within ${input.charLimit} characters. Keep the strongest facts and the same voice.\n\nQuestion: ${input.question}\n\nCurrent answer:\n${input.answer}`;
  } else if (input.kind === 'rewrite') {
    task = `Rewrite this answer so it reads better and answers the question more directly. Keep every fact accurate.\n\nQuestion: ${input.question}\n\nCurrent answer:\n${input.answer}`;
  } else {
    task = `Write an answer to this application question.\n\nQuestion: ${input.question}`;
  }

  return [
    { role: 'system' as const, content: `${rules}\n\nApplicant material:\n${material}${input.contact ? `\n\nContact details:\n${input.contact}` : ''}` },
    { role: 'user' as const, content: task },
  ];
}

export function fitToLimit(text: string, limit: number): string {
  const clean = text
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('.\n'));
  if (end > limit * 0.6) return cut.slice(0, end + 1).trim();
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > 0 ? space : limit).replace(/[,;:\s]+$/, '')}.`.slice(0, limit);
}

export class AiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}

export async function complete(messages: ReturnType<typeof buildMessages>, charLimit: number): Promise<{ text: string; model: string }> {
  const provider = activeProvider();
  if (!provider) throw new AiError('AI drafting is not set up yet.', 503, 'not_configured');
  const { model } = provider;
  let res: Response;
  try {
    res = await fetch(provider.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${provider.key}`,
        'Content-Type': 'application/json',
        ...provider.headers,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.4,
        // Reasoning models spend tokens before answering, so leave headroom beyond the answer itself.
        max_tokens: Math.min(4000, Math.ceil(charLimit / 3) + 1200),
      }),
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw new AiError('The AI service did not respond. Try again.', 504, 'timeout');
  }

  const body = (await res.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };
  if (res.status === 429) throw new AiError('The AI service is busy. Try again in a minute.', 429, 'provider_rate_limited');
  if (res.status === 401 || res.status === 403) throw new AiError('The AI service key was rejected.', 503, 'not_configured');
  const text = body.choices?.[0]?.message?.content?.trim();
  if (!res.ok || !text) throw new AiError(body.error?.message || 'The AI service returned no answer.', 502, 'provider_error');
  return { text: fitToLimit(text, charLimit), model };
}
