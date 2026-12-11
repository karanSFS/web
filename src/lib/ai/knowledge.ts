import 'server-only';

import type { Database, KnowledgeSource } from '@/lib/database.types';
import { dateRange } from '@/lib/dates';
import { getSupabasePublishableKey, getSupabaseUrl } from '@/lib/supabase/env';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';

type Client = SupabaseClient<Database>;

export type KnowledgeDocument = {
  sourceType: KnowledgeSource;
  sourceId: string;
  title: string;
  text: string;
  aiAllowed: boolean;
};

type Chunk = {
  source_type: KnowledgeSource;
  source_id: string;
  chunk_index: number;
  title: string;
  content: string;
  content_hash: string;
  ai_allowed: boolean;
};

export type SyncResult = { chunks: number; embedded: number; updated: number; removed: number };

const EMBED_BATCH = 16;
const CHUNK_CHARS = 1400;
const MAX_CHUNKS_PER_SOURCE = 50;

function lines(...parts: Array<[string, string | null | undefined] | string | null | undefined>) {
  return parts
    .map((part) => {
      if (!part) return null;
      if (typeof part === 'string') return part.trim() || null;
      const [label, value] = part;
      return value && value.trim() ? `${label}: ${value.trim()}` : null;
    })
    .filter(Boolean)
    .join('\n');
}

export async function loadDocuments(supabase: Client, userId: string): Promise<KnowledgeDocument[]> {
  const [profile, projects, answers, experiences, education, resume] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, headline, location, summary, skills, work_authorization')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('projects').select('*').eq('user_id', userId),
    supabase.from('saved_answers').select('*').eq('user_id', userId),
    supabase.from('work_experiences').select('*').eq('user_id', userId),
    supabase.from('education_entries').select('*').eq('user_id', userId),
    supabase
      .from('resumes')
      .select('id, file_name, extracted, confirmed_at')
      .eq('user_id', userId)
      .eq('status', 'extracted')
      .not('confirmed_at', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const docs: KnowledgeDocument[] = [];
  const p = profile.data;
  if (p) {
    const text = lines(
      ['Name', p.full_name],
      ['Headline', p.headline],
      ['Location', p.location],
      ['Work authorization', p.work_authorization],
      ['Summary', p.summary],
      ['Skills', p.skills?.join(', ')],
    );
    if (text) docs.push({ sourceType: 'profile', sourceId: userId, title: 'Profile', text, aiAllowed: true });
  }

  for (const row of projects.data ?? []) {
    docs.push({
      sourceType: 'project',
      sourceId: row.id,
      title: row.name,
      aiAllowed: row.approved_for_ai,
      text: lines(
        ['Project', row.name],
        ['Role', row.role],
        ['Dates', row.start_date ? dateRange(row.start_date, row.end_date) : null],
        ['Technologies', row.technologies?.join(', ')],
        ['Summary', row.summary],
        ['Features', row.features],
        ['Contributions', row.contributions],
        ['Challenges', row.challenges],
        ['Solutions', row.solutions],
        ['Achievements', row.achievements],
        ['Outcomes', row.outcomes],
      ),
    });
  }

  for (const row of answers.data ?? []) {
    docs.push({
      sourceType: 'answer',
      sourceId: row.id,
      title: row.question,
      aiAllowed: true,
      text: lines(['Question', row.question], ['Answer', row.answer]),
    });
  }

  for (const row of experiences.data ?? []) {
    docs.push({
      sourceType: 'experience',
      sourceId: row.id,
      title: `${row.title} at ${row.company}`,
      aiAllowed: true,
      text: lines(
        `${row.title} at ${row.company}`,
        ['Dates', row.start_label || row.end_label ? [row.start_label, row.is_current ? 'Present' : row.end_label].filter(Boolean).join(' – ') : row.start_date ? dateRange(row.start_date, row.end_date, row.is_current) : null],
        ['Employment type', row.employment_type],
        ['Location', row.location],
        ['Description', row.description],
        ['Highlights', row.highlights],
      ),
    });
  }

  for (const row of education.data ?? []) {
    const degree = [row.degree, row.field_of_study].filter(Boolean).join(' in ');
    docs.push({
      sourceType: 'education',
      sourceId: row.id,
      title: degree ? `${degree}, ${row.school}` : row.school,
      aiAllowed: true,
      text: lines(
        degree ? `${degree}, ${row.school}` : row.school,
        ['Dates', row.start_label || row.end_label ? [row.start_label, row.end_label].filter(Boolean).join(' – ') : row.start_date ? dateRange(row.start_date, row.end_date) : null],
        ['Score', row.gpa],
        ['Location', row.location],
        ['Highlights', row.highlights],
      ),
    });
  }

  const sections = resume.data?.extracted?.sections ?? [];
  if (resume.data && sections.length) {
    docs.push({
      sourceType: 'resume',
      sourceId: resume.data.id,
      title: resume.data.file_name,
      aiAllowed: true,
      text: sections
        .map((s) => `${s.heading}\n${s.text}`)
        .join('\n\n')
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
        .replace(/\+?\d[\d\s().-]{7,18}\d/g, '[phone]'),
    });
  }

  return docs.filter((d) => d.text.trim().length > 0);
}

export function chunkText(text: string, size = CHUNK_CHARS): string[] {
  const paragraphs = text
    .split(/\n{2,}|\n(?=[A-Z][\w ]{1,40}:)/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };
  for (const paragraph of paragraphs) {
    if (paragraph.length > size) {
      push();
      const sentences = paragraph.match(/[^.!?\n]+[.!?]?\s*/g) ?? [paragraph];
      for (const sentence of sentences) {
        if ((current + sentence).length > size) push();
        current += sentence.length > size ? sentence.slice(0, size) : sentence;
      }
      push();
    } else if ((current + '\n' + paragraph).length > size) {
      push();
      current = paragraph;
    } else {
      current = current ? `${current}\n${paragraph}` : paragraph;
    }
  }
  push();
  return chunks.slice(0, MAX_CHUNKS_PER_SOURCE);
}

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function toChunks(docs: KnowledgeDocument[]): Chunk[] {
  return docs.flatMap((doc) =>
    chunkText(doc.text).map((content, index) => ({
      source_type: doc.sourceType,
      source_id: doc.sourceId,
      chunk_index: index,
      title: doc.title.slice(0, 300),
      content,
      content_hash: hash(content),
      ai_allowed: doc.aiAllowed,
    })),
  );
}

export async function embed(texts: string[], accessToken: string): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    const res = await fetch(`${getSupabaseUrl()}/functions/v1/embed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: getSupabasePublishableKey(),
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ input: texts.slice(i, i + EMBED_BATCH) }),
      signal: AbortSignal.timeout(25000),
    });
    const body = (await res.json().catch(() => ({}))) as { embeddings?: number[][]; error?: string };
    if (!res.ok || !body.embeddings) throw new Error(body.error ?? `Embedding service returned ${res.status}`);
    out.push(...body.embeddings);
  }
  return out;
}

export const toVector = (values: number[]) => `[${values.join(',')}]`;

const key = (c: { source_type: string; source_id: string; chunk_index: number }) =>
  `${c.source_type}:${c.source_id}:${c.chunk_index}`;

async function planIndex(supabase: Client, userId: string) {
  const [docs, existing] = await Promise.all([
    loadDocuments(supabase, userId),
    supabase
      .from('knowledge_chunks')
      .select('id, source_type, source_id, chunk_index, title, content_hash, ai_allowed, updated_at')
      .eq('user_id', userId),
  ]);
  if (existing.error) throw new Error(existing.error.message);

  const rows = existing.data ?? [];
  const wanted = toChunks(docs);
  const current = new Map(rows.map((row) => [key(row), row]));
  const wantedKeys = new Set(wanted.map(key));

  const toEmbed = wanted.filter((c) => current.get(key(c))?.content_hash !== c.content_hash);
  const toRelabel = wanted.filter((c) => {
    const row = current.get(key(c));
    return row && row.content_hash === c.content_hash && (row.ai_allowed !== c.ai_allowed || row.title !== c.title);
  });
  const toRemove = rows.filter((row) => !wantedKeys.has(key(row))).map((row) => row.id);
  return { rows, wanted, current, toEmbed, toRelabel, toRemove };
}

export type IndexStatus = {
  indexed: number;
  pending: number;
  bySource: Partial<Record<KnowledgeSource, number>>;
  indexedAt: string | null;
};

export async function indexStatus(supabase: Client, userId: string): Promise<IndexStatus> {
  const { rows, toEmbed, toRelabel, toRemove } = await planIndex(supabase, userId);
  const bySource: Partial<Record<KnowledgeSource, number>> = {};
  for (const row of rows) bySource[row.source_type] = (bySource[row.source_type] ?? 0) + 1;
  const indexedAt = rows.reduce<string | null>((max, row) => (!max || row.updated_at > max ? row.updated_at : max), null);
  return { indexed: rows.length, pending: toEmbed.length + toRelabel.length + toRemove.length, bySource, indexedAt };
}

export async function syncIndex(supabase: Client, userId: string, accessToken: string): Promise<SyncResult> {
  const { wanted, current, toEmbed, toRelabel, toRemove } = await planIndex(supabase, userId);

  if (toEmbed.length) {
    const vectors = await embed(
      toEmbed.map((c) => `${c.title}\n${c.content}`),
      accessToken,
    );
    const { error } = await supabase.from('knowledge_chunks').upsert(
      toEmbed.map((c, i) => ({ ...c, user_id: userId, embedding: toVector(vectors[i]) })),
      { onConflict: 'user_id,source_type,source_id,chunk_index' },
    );
    if (error) throw new Error(error.message);
  }

  for (const c of toRelabel) {
    const { error } = await supabase
      .from('knowledge_chunks')
      .update({ ai_allowed: c.ai_allowed, title: c.title })
      .eq('id', current.get(key(c))!.id);
    if (error) throw new Error(error.message);
  }

  if (toRemove.length) {
    const { error } = await supabase.from('knowledge_chunks').delete().in('id', toRemove);
    if (error) throw new Error(error.message);
  }

  return { chunks: wanted.length, embedded: toEmbed.length, updated: toRelabel.length, removed: toRemove.length };
}
