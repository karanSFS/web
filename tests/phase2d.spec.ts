import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const credPath = path.join(__dirname, '../../../docs/phase2a-screenshots/e2e-credentials.json');
const outDir = path.join(__dirname, '../../../docs/phase2d-screenshots');
const widths = [1440, 1280, 1024, 768, 390] as const;

test.use({ actionTimeout: 20000 });

function readEnv(): Record<string, string> {
  const raw = readFileSync(path.join(__dirname, '../.env.local'), 'utf8');
  return Object.fromEntries(
    raw
      .split('\n')
      .filter((line) => line.includes('=') && !line.startsWith('#'))
      .map((line) => {
        const index = line.indexOf('=');
        return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^"|"$/g, '')];
      }),
  );
}

async function shot(page: Page, name: string) {
  await page.waitForTimeout(350);
  const viewport = page.viewportSize()!;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: viewport.width, height: Math.max(height, viewport.height) });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, name) });
  await page.setViewportSize(viewport);
}

async function reset(client: SupabaseClient, userId: string) {
  await client.from('knowledge_chunks').delete().eq('user_id', userId);
  await client.from('saved_answers').delete().eq('user_id', userId);
  await client.from('projects').delete().eq('user_id', userId);
  await client.from('work_experiences').delete().eq('user_id', userId);
  await client.from('education_entries').delete().eq('user_id', userId);
  await client.from('user_settings').upsert({
    user_id: userId,
    answer_tone: 'professional',
    default_char_limit: 1000,
    allow_ai_drafting: true,
    include_contact_in_ai: false,
  });
}

test.describe('Phase 2D semantic index and drafting', () => {
  test.skip(!existsSync(credPath), 'Missing review credentials');

  test('index, semantic search, approval filtering, and drafting guards', async ({ page }) => {
    test.setTimeout(240000);
    mkdirSync(outDir, { recursive: true });
    const { email, password } = JSON.parse(readFileSync(credPath, 'utf8')) as { email: string; password: string };
    const env = readEnv();
    const url = env.NEXT_PUBLIC_SUPABASE_URL;
    const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const client = createClient(url, key, { auth: { persistSession: false } });
    const { data: auth, error: authError } = await client.auth.signInWithPassword({ email, password });
    expect(authError).toBeNull();
    const userId = auth.user!.id;
    await reset(client, userId);

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    try {
      const { data: approved } = await client
        .from('projects')
        .insert({
          user_id: userId,
          name: 'Draftly',
          role: 'Creator',
          approved_for_ai: true,
          technologies: ['TypeScript', 'Chrome extensions', 'Postgres'],
          summary: 'A Chrome extension that saves job application form progress locally so nothing is lost after a crash.',
          challenges: 'Job portals rebuild their forms between visits, so saved fields had to be matched by label and position.',
          achievements: 'Recovered every field across 35 test portals in the regression suite.',
        })
        .select('id')
        .single();
      await client.from('projects').insert({
        user_id: userId,
        name: 'Internal pricing engine',
        role: 'Backend engineer',
        approved_for_ai: false,
        technologies: ['Go'],
        summary: 'Confidential pricing rules service for wholesale customers.',
      });
      await client.from('work_experiences').insert({
        user_id: userId,
        title: 'Frontend Engineer',
        company: 'Northwind Apps',
        start_date: '2021-04-01',
        is_current: true,
        highlights: 'Mentored two junior engineers through code reviews and pairing sessions.',
      });

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/login');
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password').fill(password);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.waitForURL(/\/(overview|onboarding)/, { timeout: 20000 });
      if (page.url().includes('/onboarding')) {
        await page.getByRole('button', { name: 'Skip for now' }).click();
        await page.waitForURL('**/overview');
      }

      await page.goto('/knowledge-base');
      const indexing = page.getByRole('region', { name: 'AI indexing' });
      await expect(indexing.getByText('Not indexed yet')).toBeVisible();
      await indexing.getByRole('button', { name: 'Index now' }).click();
      await expect(page.getByText('Knowledge base indexed')).toBeVisible({ timeout: 60000 });
      await expect(indexing.getByText('Up to date')).toBeVisible({ timeout: 15000 });
      await expect(indexing.getByText(/passages? indexed/)).toBeVisible();

      const { data: chunks } = await client.from('knowledge_chunks').select('source_type, title, ai_allowed');
      expect(chunks?.find((c) => c.title === 'Internal pricing engine')?.ai_allowed).toBe(false);
      expect(chunks?.find((c) => c.title === 'Draftly')?.ai_allowed).toBe(true);

      await page.getByRole('searchbox', { name: 'Search knowledge base' }).fill('not losing work when the browser crashes');
      const semantic = page.getByRole('region', { name: 'Closest by meaning' });
      await expect(semantic.getByRole('link').first()).toContainText('Draftly', { timeout: 20000 });
      await expect(semantic.getByText('Internal pricing engine')).toHaveCount(0);
      await expect(page.getByText('No exact keyword matches')).toBeVisible();
      await shot(page, 'kb-semantic-1440.png');

      const embedRes = await fetch(`${url}/functions/v1/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${auth.session!.access_token}` },
        body: JSON.stringify({ input: ['pricing rules for wholesale customers'] }),
      });
      const { embeddings } = (await embedRes.json()) as { embeddings: number[][] };
      const vector = `[${embeddings[0].join(',')}]`;
      const { data: allMatches } = await client.rpc('match_knowledge_chunks', {
        query_embedding: vector,
        match_count: 10,
        min_similarity: 0.5,
      });
      const { data: aiMatches } = await client.rpc('match_knowledge_chunks', {
        query_embedding: vector,
        match_count: 10,
        min_similarity: 0.5,
        only_ai_allowed: true,
      });
      expect(allMatches?.some((m: { title: string }) => m.title === 'Internal pricing engine')).toBe(true);
      expect(aiMatches?.some((m: { title: string }) => m.title === 'Internal pricing engine')).toBe(false);

      const anon = createClient(url, key, { auth: { persistSession: false } });
      const { data: anonRows } = await anon.from('knowledge_chunks').select('id');
      expect(anonRows ?? []).toHaveLength(0);
      const { error: anonRpc } = await anon.rpc('match_knowledge_chunks', { query_embedding: vector });
      expect(anonRpc).not.toBeNull();
      const anonEmbed = await fetch(`${url}/functions/v1/embed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: key },
        body: JSON.stringify({ input: ['x'] }),
      });
      expect(anonEmbed.status).toBe(401);

      await client
        .from('projects')
        .update({ solutions: 'Matched fields by label text first, then by position as a fallback.' })
        .eq('id', approved!.id);
      await page.reload();
      await expect(indexing.getByText(/1 change/)).toBeVisible();
      await indexing.getByRole('button', { name: 'Update index' }).click();
      await expect(indexing.getByText('Up to date')).toBeVisible({ timeout: 60000 });

      const draft = await page.request.post('/api/draft-answer', {
        data: { kind: 'draft', question: 'Tell us about a hard technical problem you solved.' },
      });
      const draftBody = await draft.json();
      const configured = draft.status() !== 503;
      if (!configured) {
        expect(draftBody.code).toBe('not_configured');
      } else {
        expect(draft.status(), JSON.stringify(draftBody)).toBe(200);
        expect(draftBody.answer.length).toBeLessThanOrEqual(1000);
        console.log(`AI draft (${draftBody.answer.length} chars):\n${draftBody.answer}`);
        expect(draftBody.sources.some((s: { title: string }) => s.title === 'Internal pricing engine')).toBe(false);
      }

      const invalid = await page.request.post('/api/draft-answer', { data: { kind: 'draft', question: 'hi' } });
      expect(invalid.status()).toBe(400);

      await page.goto('/settings');
      await page.getByRole('switch', { name: 'Use approved stories for AI drafting' }).click();
      await expect(page.getByText('Privacy setting saved')).toBeVisible();
      const disabled = await page.request.post('/api/draft-answer', {
        data: { kind: 'draft', question: 'Tell us about a hard technical problem you solved.' },
      });
      expect(disabled.status()).toBe(403);
      await page.getByRole('switch', { name: 'Use approved stories for AI drafting' }).click();
      await expect(page.getByText('Privacy setting saved').last()).toBeVisible();
      await shot(page, 'settings-1440.png');

      await page.goto('/overview');
      await page.getByRole('button', { name: 'Add answer' }).first().click();
      const dialog = page.getByRole('dialog', { name: 'Add an answer' });
      const draftButton = dialog.getByRole('button', { name: 'Draft with AI' });
      if (configured) {
        await dialog.getByLabel('Question').fill('Tell us about a hard technical problem you solved.');
        await draftButton.click();
        await expect(dialog.getByText(/Drafted from/)).toBeVisible({ timeout: 60000 });
      } else {
        await expect(draftButton).toBeDisabled();
      }
      await shot(page, 'overview-drawer-1440.png');
      await dialog.getByRole('button', { name: 'Cancel' }).click();

      for (const width of widths) {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        await page.goto('/knowledge-base');
        await expect(page.getByRole('region', { name: 'AI indexing' }).getByText('Up to date')).toBeVisible();
        await shot(page, `knowledge-base-${width}.png`);
      }

      expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
    } finally {
      await reset(client, userId);
    }
  });
});
