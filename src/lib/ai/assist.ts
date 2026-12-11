import 'server-only';

import { aiConfigured, complete, fitToLimit, type ContextChunk } from '@/lib/ai/draft';

export type AssistAction = 'generate' | 'improve' | 'rewrite' | 'shorten' | 'expand' | 'regenerate';

export function mockAssist(action: AssistAction, field: string, text: string, charLimit: number): { text?: string; clarification?: string } {
  const source = text.trim();
  if (action === 'generate' && !source && field === 'clarify') {
    return { clarification: 'Add a project name or a few facts before generating this field.' };
  }
  const base = source || `Professional ${field.replace(/[_-]+/g, ' ')} based on the saved profile.`;
  if (action === 'shorten') return { text: fitToLimit(base, Math.max(40, Math.floor(charLimit * 0.6))) };
  if (action === 'expand') return { text: fitToLimit(`${base} This keeps the same facts and adds no new claims.`, charLimit) };
  return { text: fitToLimit(base, charLimit) };
}

export async function assistField(input: {
  action: AssistAction;
  field: string;
  text: string;
  charLimit: number;
  context: ContextChunk[];
  hint?: string;
}): Promise<{ text?: string; clarification?: string }> {
  if (process.env.DRAFTLY_AI_MOCK === '1') return mockAssist(input.action, input.field, input.text, input.charLimit);
  if (!aiConfigured()) return { clarification: 'AI assistance is not set up on this server yet.' };

  const material = input.context.length
    ? input.context.map((item, index) => `[${index + 1}] ${item.title}\n${item.content}`).join('\n\n')
    : 'No matching material.';
  const insufficient = input.context.length === 0 && input.text.trim().length < 12 && input.action === 'generate';
  if (insufficient) {
    return { clarification: 'There is not enough saved information to generate this field. Add a few facts, then try again.' };
  }

  const task = {
    generate: `Write the ${input.field} field from the saved material only.`,
    improve: `Improve the ${input.field} field. Keep every fact accurate.`,
    rewrite: `Rewrite the ${input.field} field so it reads more clearly. Keep every fact accurate.`,
    shorten: `Shorten the ${input.field} field while keeping the strongest facts.`,
    expand: `Expand the ${input.field} field using only facts already present in the material or current text.`,
    regenerate: `Write a fresh version of the ${input.field} field from the saved material and current text. Keep every fact accurate.`,
  }[input.action];

  const result = await complete(
    [
      {
        role: 'system',
        content: [
          'You help a job applicant write profile and application text.',
          'Use only facts in the current text and the applicant material.',
          'Never invent experience, employers, contributions, metrics, or achievements.',
          'Do not include email addresses, phone numbers, or profile links unless the field asks for them.',
          `Stay within ${input.charLimit} characters.`,
          'If the material is not enough to write this field honestly, return JSON {"clarification":"question for the user"}.',
          'Otherwise return JSON {"text":"..."}.',
          `Applicant material:\n${material}`,
        ].join('\n'),
      },
      {
        role: 'user',
        content: `${task}\nField: ${input.field}\nContext: ${input.hint ?? ''}\nCurrent text:\n${input.text || '(empty)'}`,
      },
    ],
    input.charLimit,
  );

  const raw = result.text.replace(/^```json\s*|\s*```$/g, '').trim();
  try {
    const parsed = JSON.parse(raw) as { text?: string; clarification?: string };
    if (parsed.clarification?.trim()) return { clarification: parsed.clarification.trim().slice(0, 400) };
    if (parsed.text?.trim()) return { text: fitToLimit(parsed.text.trim(), input.charLimit) };
  } catch {
    if (raw) return { text: fitToLimit(raw, input.charLimit) };
  }
  return { clarification: 'The suggestion could not be prepared from the available information.' };
}
