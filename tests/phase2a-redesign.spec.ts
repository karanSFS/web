import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const widths = [1440, 1280, 1024, 768, 390] as const;
const outDir = path.join(__dirname, '../../../docs/phase2a-redesign');
const credPath = path.join(__dirname, '../../../docs/phase2a-screenshots/e2e-credentials.json');
const greeting = /Good (morning|afternoon|evening),|Welcome back,/i;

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

async function signIn(page: Page, email: string, password: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(overview|onboarding)/, { timeout: 20000 });
  if (page.url().includes('/onboarding')) {
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await expect(page.getByRole('heading', { name: greeting })).toBeVisible({ timeout: 20000 });
}

async function clearReviewerRecords(client: SupabaseClient, userId: string) {
  await client.from('knowledge_chunks').delete().eq('user_id', userId);
  await client.from('saved_answers').delete().eq('user_id', userId);
  await client.from('projects').delete().eq('user_id', userId).like('name', 'Draftly%');
}

test.use({ actionTimeout: 15000 });

test.describe('Phase 2A redesign review', () => {
  test('auth pages across breakpoints', async ({ page }) => {
    test.setTimeout(120000);
    mkdirSync(outDir, { recursive: true });
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      for (const route of [
        { path: '/login', heading: 'Welcome back', file: 'login' },
        { path: '/signup', heading: 'Create an account', file: 'signup' },
        { path: '/forgot-password', heading: 'Reset password', file: 'forgot-password' },
      ]) {
        await page.goto(route.path);
        await expect(page.getByRole('heading', { name: route.heading })).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(outDir, `${route.file}-${width}.png`), fullPage: true });
      }
    }
  });

  test('answer library: empty state, create, edit, star, copy, delete', async ({ page, context }) => {
    test.skip(!existsSync(credPath), 'Missing review credentials');
    test.setTimeout(180000);
    mkdirSync(outDir, { recursive: true });
    const { email, password } = JSON.parse(readFileSync(credPath, 'utf8')) as { email: string; password: string };
    const env = readEnv();
    const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false },
    });
    const { data: auth, error: authError } = await client.auth.signInWithPassword({ email, password });
    expect(authError).toBeNull();
    const userId = auth.user!.id;
    await clearReviewerRecords(client, userId);

    try {
      await signIn(page, email, password);
      await page.goto('/overview');
      await expect(page.getByText('No saved answers yet')).toBeVisible({ timeout: 15000 });
      await expect(page.getByRole('heading', { name: 'Build your answer library' })).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(outDir, 'overview-empty-1440.png'), fullPage: true });

      const { data: projects, error: projectError } = await client
        .from('projects')
        .insert([
          { user_id: userId, name: 'Draftly', approved_for_ai: true },
          { user_id: userId, name: 'Draftly Web Workspace', approved_for_ai: true },
        ])
        .select('id, name');
      expect(projectError).toBeNull();
      const extension = projects!.find((p) => p.name === 'Draftly')!;
      const workspace = projects!.find((p) => p.name === 'Draftly Web Workspace')!;

      const { error: answerError } = await client.from('saved_answers').insert([
        {
          user_id: userId,
          project_id: workspace.id,
          category: 'customer',
          question: 'Solving a customer problem',
          answer:
            'Applicants re-typed the same project stories into every form, so I built a workspace that stores them once and links each saved answer to its source project.',
        },
        {
          user_id: userId,
          project_id: workspace.id,
          category: 'collaboration',
          question: 'Working with feedback',
          answer:
            'Review feedback said the dashboard felt generic, so I rebuilt the layout around the answer library and re-verified it at five breakpoints.',
        },
        {
          user_id: userId,
          project_id: extension.id,
          category: 'achievement',
          question: 'A project I am proud of',
          answer:
            'Draftly recovers long job applications after a crash or refresh, keeping drafts on the device and never submitting anything on the user’s behalf.',
        },
      ]);
      expect(answerError).toBeNull();

      await page.reload();
      await page.getByRole('button', { name: 'Add answer' }).first().click();
      const drawer = page.getByRole('dialog', { name: 'Add an answer' });
      await drawer.getByLabel('Question').fill('Describe a technical challenge you solved.');
      await drawer.getByLabel('Type').click();
      await page.getByTitle('Technical challenge').click();
      await drawer.getByLabel('Source project').click();
      await page.getByTitle('Draftly', { exact: true }).click();
      await drawer
        .getByLabel('Answer')
        .fill(
          'I built a form recovery engine in Draftly that snapshots long application forms locally and restores them after a refresh or crash.',
        );
      await drawer.getByRole('button', { name: 'Save answer' }).click();
      await expect(page.getByRole('heading', { name: 'Describe a technical challenge you solved.' })).toBeVisible();

      const editor = page.getByRole('textbox', { name: 'Edit answer' });
      await editor.click();
      await editor.press('End');
      await editor.pressSequentially(' It runs entirely on-device.');
      await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 10000 });
      const { data: stored } = await client
        .from('saved_answers')
        .select('answer')
        .eq('question', 'Describe a technical challenge you solved.')
        .single();
      expect(stored?.answer).toContain('It runs entirely on-device.');

      const firstStar = page.getByRole('button', { name: 'Star answer' }).first();
      await firstStar.click();
      await page.getByRole('tab', { name: 'Starred' }).click();
      await expect(page.getByRole('region', { name: 'Saved answers' }).getByRole('listitem')).toHaveCount(1);
      await page.getByRole('tab', { name: 'All' }).click();

      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.getByRole('button', { name: 'Copy answer' }).click();
      await expect(page.getByText('Answer copied')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Shorten' })).toBeDisabled();

      await page.reload();
      await page.getByRole('button', { name: /Describe a technical challenge/ }).click();
      await expect(page.getByRole('heading', { name: greeting })).toBeVisible();
      for (const width of widths) {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        await page.reload();
        await expect(page.getByRole('heading', { name: 'Describe a technical challenge you solved.' })).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(outDir, `overview-${width}.png`), fullPage: true });
      }

      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(outDir, 'overview-expanded-1440.png') });
      await page.getByRole('button', { name: 'Collapse sidebar' }).click();
      await page.getByRole('button', { name: 'Expand sidebar' }).click();

      await page.getByRole('button', { name: 'Delete answer' }).click();
      await page.getByRole('button', { name: 'Delete', exact: true }).click();
      await expect(page.getByText('Answer deleted')).toBeVisible();

      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: 'Open menu' }).click();
      await expect(page.getByRole('link', { name: 'My Profile' })).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(outDir, 'mobile-menu-390.png') });
    } finally {
      await clearReviewerRecords(client, userId);
      const { count } = await client
        .from('saved_answers')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);
      expect(count).toBe(0);
    }
  });
});
