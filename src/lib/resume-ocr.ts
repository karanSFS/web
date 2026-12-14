import 'server-only';

function providers() {
  const list = [
    {
      name: 'gemini' as const,
      key: process.env.GEMINI_API_KEY?.trim(),
      model: process.env.GEMINI_MODEL || 'gemini-2.0-flash-lite',
    },
    {
      name: 'openai' as const,
      key: process.env.OPENAI_API_KEY?.trim(),
      model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
      url: 'https://api.openai.com/v1/chat/completions',
    },
    {
      name: 'openrouter' as const,
      key: process.env.OPENROUTER_API_KEY?.trim(),
      model: process.env.OPENROUTER_MODEL || 'google/gemini-2.0-flash-001',
      url: 'https://openrouter.ai/api/v1/chat/completions',
    },
  ].filter((item) => item.key);
  const wanted = process.env.AI_PROVIDER;
  if (wanted) {
    const match = list.find((item) => item.name === wanted);
    return match ? [match] : list;
  }
  return list;
}

export function ocrConfigured(): boolean {
  return providers().length > 0;
}

function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function linesFromOcrText(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

const OCR_PROMPT =
  'Extract ALL readable text from this resume/CV exactly as written. Preserve line breaks between sections. Do not invent content. Return plain text only.';

async function geminiOcr(bytes: Uint8Array, mimeType: string, model: string, key: string): Promise<string | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: OCR_PROMPT },
            { inline_data: { mime_type: mimeType, data: toBase64(bytes) } },
          ],
        },
      ],
      generationConfig: { temperature: 0, maxOutputTokens: 8192 },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('\n').trim() || null;
}

async function openAiStyleOcr(
  bytes: Uint8Array,
  mimeType: string,
  model: string,
  key: string,
  url: string,
): Promise<string | null> {
  if (!mimeType.startsWith('image/')) return null;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 4096,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: OCR_PROMPT },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${toBase64(bytes)}` } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return body.choices?.[0]?.message?.content?.trim() || null;
}

/** OCR images (and PDFs via Gemini when available). Returns text lines or null. */
export async function ocrResumeBytes(bytes: Uint8Array, mimeType: string): Promise<string[] | null> {
  for (const provider of providers()) {
    try {
      let text: string | null = null;
      if (provider.name === 'gemini' && provider.key) {
        text = await geminiOcr(bytes, mimeType, provider.model, provider.key);
      } else if (provider.key && 'url' in provider && provider.url) {
        text = await openAiStyleOcr(bytes, mimeType, provider.model, provider.key, provider.url);
      }
      if (text && text.replace(/\s+/g, '').length >= 20) {
        return linesFromOcrText(text);
      }
    } catch {
      // Try next provider
    }
  }
  return null;
}
