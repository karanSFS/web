import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const credPath = path.join(__dirname, '../../../docs/phase2a-screenshots/e2e-credentials.json');
// Built by `DRAFTLY_APP_URL=<app url> npm run build:e2e -w extension`, separate from the dist users load.
const extensionDir = path.join(__dirname, '../../../extension/dist-e2e');
const outDir = path.join(__dirname, '../../../docs/phase2e-screenshots');
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';
const applyUrl = 'https://apply.draftly-test.dev/careers/apply';

const SEEDED = [
  {
    question: 'Why do you want to join a fast-growing startup?',
    answer:
      'I do my best work where ownership is real. At a fast-growing startup I can ship end to end, talk to users weekly, and see the effect of each release, which is how I grew fastest on my last two projects.',
    category: 'general',
    starred: true,
  },
  {
    question: 'Describe a project you are proud of',
    answer:
      'I built a Chrome extension that recovers long application forms after a crash. It fingerprints fields so drafts survive page reloads and never overwrites anything the user already typed.',
    category: 'technical',
    starred: false,
  },
  {
    question: 'What is your notice period?',
    answer: 'Thirty days, and I can start sooner for the right team.',
    category: 'general',
    starred: false,
  },
];

const APPLY_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Apply · Acme</title>
<style>body{font-family:system-ui;max-width:720px;margin:40px auto;padding:0 20px;color:#1d1d1f}
label{display:block;font-weight:600;margin:20px 0 6px}textarea,input{width:100%;padding:10px;font:inherit;border:1px solid #ccc;border-radius:8px}
textarea{min-height:120px}button{margin-top:20px;padding:10px 18px}</style></head>
<body><h1>Software Engineer · Acme</h1>
<form id="apply" onsubmit="event.preventDefault(); window.__submitted = true;">
<label for="full-name">Full name</label><input id="full-name" name="name" type="text">
<label for="why">Why do you want to join our fast-growing startup?</label>
<textarea id="why" name="why" maxlength="600"></textarea>
<div class="q"><label for="proud">Tell us about a project you led and are proud of</label>
<p>Maximum 800 characters.</p><textarea id="proud" name="proud"></textarea></div>
<button type="submit">Submit application</button>
</form></body></html>`;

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

async function cleanup(client: SupabaseClient, userId: string) {
  await client.from('knowledge_chunks').delete().eq('user_id', userId);
  await client.from('saved_answers').delete().eq('user_id', userId);
  await client.from('extension_connections').delete().eq('user_id', userId);
}

async function openPopup(context: BrowserContext, extensionId: string): Promise<Page> {
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 360, height: 640 });
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  return popup;
}

async function popupShot(popup: Page, name: string) {
  await popup.waitForTimeout(300);
  const height = await popup.evaluate(() => document.documentElement.scrollHeight);
  await popup.setViewportSize({ width: 360, height });
  await popup.screenshot({ path: path.join(outDir, name) });
}

test.describe('Phase 2E extension sync and assistant', () => {
  test.skip(!existsSync(credPath), 'Missing review credentials');
  test.skip(!existsSync(path.join(extensionDir, 'manifest.json')), 'Build the extension first');

  test('sign in, assistant suggestions, insert without submit, save, disconnect', async () => {
    test.setTimeout(240000);
    mkdirSync(outDir, { recursive: true });
    const { email, password } = JSON.parse(readFileSync(credPath, 'utf8')) as { email: string; password: string };
    const env = readEnv();
    const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false },
    });
    const { data: auth, error: authError } = await client.auth.signInWithPassword({ email, password });
    expect(authError).toBeNull();
    const userId = auth.user!.id;
    await cleanup(client, userId);

    const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'draftly-ext-'));
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      viewport: { width: 1440, height: 900 },
      args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
    });

    try {
      const { error: seedError } = await client
        .from('saved_answers')
        .insert(SEEDED.map((row) => ({ ...row, user_id: userId })));
      expect(seedError).toBeNull();

      let [worker] = context.serviceWorkers();
      if (!worker) worker = await context.waitForEvent('serviceworker');
      const extensionId = worker.url().split('/')[2];

      // Popup: signed out, then signed in.
      const popup = await openPopup(context, extensionId);
      await expect(popup.getByRole('heading', { name: 'Sign in to Draftly' })).toBeVisible();
      await expect(popup.getByRole('heading', { name: 'Form recovery' })).toBeVisible();
      await expect(popup.locator('#app-name')).toBeVisible();
      await popupShot(popup, 'popup-signed-out.png');

      await popup.setViewportSize({ width: 360, height: 640 });
      await popup.getByLabel('Email').fill(email);
      await popup.getByLabel('Password').fill('not-the-password');
      await popup.getByRole('button', { name: 'Sign in' }).click();
      await expect(popup.getByRole('alert')).toHaveText('Email or password is incorrect.');

      await popup.getByLabel('Password').fill(password);
      await popup.getByRole('button', { name: 'Sign in' }).click();
      await expect(popup.locator('#account-email')).toHaveText(email);
      await expect(popup.locator('#library-count')).toHaveText('3');
      await expect(popup.getByRole('button', { name: 'Open assistant on this page' })).toBeVisible();
      await popupShot(popup, 'popup-signed-in.png');
      await popup.close();

      const { data: links } = await client.from('extension_connections').select('browser, extension_version');
      expect(links).toHaveLength(1);
      expect(links![0].extension_version).toBe('0.2.0');

      // Application page with the floating assistant.
      await context.route('https://apply.draftly-test.dev/**', (route) =>
        route.fulfill({ status: 200, contentType: 'text/html', body: APPLY_HTML }),
      );
      const page = await context.newPage();
      await page.goto(applyUrl);
      const launcher = page.getByRole('button', { name: 'Open Draftly assistant' });
      await expect(launcher).toBeHidden();

      await page.locator('#why').click();
      await expect(launcher).toBeVisible();
      await launcher.click();

      const panel = page.getByRole('dialog', { name: 'Draftly assistant' });
      await expect(panel).toBeVisible();
      await expect(panel.getByText('Why do you want to join our fast-growing startup?')).toBeVisible();
      await expect(panel.getByText('600 character limit')).toBeVisible();
      const best = panel.getByRole('list', { name: 'Best matches' });
      await expect(best.getByText(SEEDED[0].question)).toBeVisible({ timeout: 20000 });
      await page.waitForTimeout(1500);
      await expect(best.getByText(SEEDED[2].question)).toHaveCount(0);
      await page.screenshot({ path: path.join(outDir, 'assistant-panel.png') });

      await best.getByRole('button', { name: `Insert answer: ${SEEDED[0].question}` }).click();
      await expect(page.locator('#why')).toHaveValue(SEEDED[0].answer);
      await expect(panel.getByRole('status')).toContainText('Inserted');
      expect(await page.evaluate(() => (window as unknown as { __submitted?: boolean }).__submitted)).toBeFalsy();

      // Search box inside the panel never becomes the target question.
      await panel.getByLabel('Search your answers').fill('notice');
      await expect(panel.getByText(SEEDED[2].question)).toBeVisible();
      await expect(panel.getByText('Why do you want to join our fast-growing startup?')).toBeVisible();
      await panel.getByLabel('Search your answers').fill('');

      // Soft limit read from page text, and replace confirmation for existing text.
      const proud = page.locator('#proud');
      await proud.click();
      await proud.fill('I led the migration of our billing system to event sourcing over one quarter.');
      await expect(panel.getByText('800 character limit (from page text)')).toBeVisible();
      await panel.getByRole('button', { name: `Insert answer: ${SEEDED[1].question}` }).first().click();
      await expect(panel.getByText('This field already has text. Replace it?')).toBeVisible();
      await page.screenshot({ path: path.join(outDir, 'assistant-replace-confirm.png') });
      await panel.getByRole('button', { name: 'Cancel' }).click();
      await expect(proud).toHaveValue(/billing system/);

      await panel.getByRole('button', { name: 'Save this answer to library' }).click();
      await expect(panel.getByRole('status')).toContainText('Saved to your answer library');
      await expect
        .poll(async () => {
          const { data } = await client
            .from('saved_answers')
            .select('question, answer')
            .eq('question', 'Tell us about a project you led and are proud of');
          return data?.[0]?.answer ?? null;
        })
        .toContain('billing system');

      // AI draft tab reflects the server state honestly.
      await panel.getByRole('tab', { name: 'AI draft' }).click();
      if (env.GEMINI_API_KEY || env.OPENROUTER_API_KEY || env.OPENAI_API_KEY) {
        await panel.getByRole('button', { name: 'Draft answer' }).click();
        const draftField = panel.getByRole('textbox', { name: 'Edit AI draft' });
        await expect(draftField).not.toHaveValue('', { timeout: 60000 });
        const drafted = await draftField.inputValue();
        expect(drafted.length).toBeLessThanOrEqual(800);
        console.log(`Extension AI draft (${drafted.length} chars):\n${drafted}`);
        await panel.getByRole('button', { name: 'Insert answer' }).click();
        await expect(panel.getByText('This field already has text. Replace it?')).toBeVisible();
        await panel.getByRole('button', { name: 'Replace text' }).click();
        await expect(proud).toHaveValue(drafted);
      } else {
        await expect(panel.getByText('AI drafting is not set up on the Draftly server yet.')).toBeVisible();
      }
      await page.screenshot({ path: path.join(outDir, 'assistant-draft-tab.png') });

      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      expect(await page.evaluate(() => (window as unknown as { __submitted?: boolean }).__submitted)).toBeFalsy();

      // Narrow viewport keeps the panel inside the screen.
      await page.setViewportSize({ width: 390, height: 780 });
      await launcher.click();
      await expect(panel).toBeVisible();
      const box = await panel.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390);
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(outDir, 'assistant-panel-390.png') });

      // Dashboard shows the linked browser and can disconnect it.
      const web = await context.newPage();
      await web.goto(`${baseURL}/login`);
      await web.getByLabel('Email').fill(email);
      await web.getByLabel('Password').fill(password);
      await web.getByRole('button', { name: 'Sign in' }).click();
      await web.waitForURL(/\/(overview|onboarding)/, { timeout: 30000 });
      if (web.url().includes('/onboarding')) {
        await web.getByRole('button', { name: 'Skip for now' }).click();
        await web.waitForURL(/\/overview/, { timeout: 20000 });
      }
      await expect(web.getByRole('link', { name: /Extension linked/ }).first()).toBeVisible();
      await web.goto(`${baseURL}/settings#extension`);
      const linked = web.getByRole('list', { name: 'Linked browsers' });
      await expect(linked.getByText('Chrome · v0.2.0')).toBeVisible();
      await linked.getByRole('button', { name: 'Disconnect' }).click();
      await web.getByRole('button', { name: 'Disconnect' }).last().click();
      await expect(web.getByText('Not linked', { exact: true })).toBeVisible({ timeout: 15000 });

      const after = await openPopup(context, extensionId);
      await expect(after.getByRole('heading', { name: 'Sign in to Draftly' })).toBeVisible({ timeout: 15000 });
      await expect(after.locator('#signin-reason')).toHaveText('This browser was disconnected from your Draftly account.');
    } finally {
      await context.close();
      rmSync(userDataDir, { recursive: true, force: true });
      await cleanup(client, userId);
    }
  });
});
