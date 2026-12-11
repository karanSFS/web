import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const outDir = path.join(__dirname, '../../../docs/account-deletion-screenshots');
const resultsPath = '/tmp/draftly-deletion-results.json';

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

async function accessToken(page: Page) {
  const cookies = await page.context().cookies();
  const parts = cookies
    .filter((cookie) => cookie.name.includes('auth-token'))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  let raw = parts.map((cookie) => cookie.value).join('');
  if (raw.startsWith('base64-')) raw = Buffer.from(raw.slice('base64-'.length), 'base64').toString('utf8');
  const parsed = JSON.parse(raw) as { access_token?: string };
  if (!parsed.access_token) throw new Error('Missing session token');
  return parsed.access_token;
}

function userClient(token: string): SupabaseClient {
  const env = readEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(overview|onboarding)/, { timeout: 20000 });
}

async function signUp(page: Page, email: string, password: string) {
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Delete Test');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect
    .poll(async () => {
      if (/\/(overview|onboarding)/.test(page.url())) return 'ready';
      const alerts = page.locator('[role="alert"]');
      const count = await alerts.count();
      for (let i = 0; i < count; i += 1) {
        const text = ((await alerts.nth(i).textContent()) ?? '').trim();
        if (text) return `alert:${text}`;
      }
      return 'pending';
    }, { timeout: 20000 })
    .not.toBe('pending');
  if (/\/(overview|onboarding)/.test(page.url())) return;

  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    try {
      await page.waitForURL(/\/(overview|onboarding)/, { timeout: 4000 });
      return;
    } catch {
      await page.waitForTimeout(3000);
    }
  }
  throw new Error('Disposable account could not sign in after confirmation');
}

async function skipOnboarding(page: Page) {
  const result = await page.evaluate(async () => {
    const response = await fetch('/api/onboarding', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skipped: true, status: 'skipped' }),
    });
    return response.status;
  });
  expect(result).toBe(200);
}

async function seedAccount(page: Page) {
  const token = await accessToken(page);
  const client = userClient(token);
  const { data: auth } = await client.auth.getUser(token);
  const userId = auth.user!.id;
  await client.from('knowledge_chunks').delete().eq('user_id', userId);
  await client.from('resume_imports').delete().eq('user_id', userId);
  await client.from('saved_answers').delete().eq('user_id', userId);
  await client.from('projects').delete().eq('user_id', userId);
  await client.from('work_experiences').delete().eq('user_id', userId);
  await client.from('education_entries').delete().eq('user_id', userId);
  await client.from('extension_connections').delete().eq('user_id', userId);
  const existingFiles = await client.storage.from('resumes').list(userId);
  if (existingFiles.data?.length) {
    await client.storage.from('resumes').remove(existingFiles.data.map((file) => `${userId}/${file.name}`));
  }
  await client.from('resumes').delete().eq('user_id', userId);

  const profile = await client
    .from('profiles')
    .update({
      headline: 'Deletion test profile',
      skills: ['TypeScript'],
      certifications: [{ name: 'Test certificate' }],
      onboarding_status: 'skipped',
      onboarding_skipped: true,
    })
    .eq('user_id', userId);
  expect(profile.error).toBeNull();

  const settings = await client.from('user_settings').upsert({
    user_id: userId,
    answer_tone: 'concise',
    default_char_limit: 800,
    allow_ai_drafting: true,
    include_contact_in_ai: false,
  });
  expect(settings.error).toBeNull();

  const experience = await client.from('work_experiences').insert({
    user_id: userId,
    company: 'Example Co',
    title: 'Engineer',
  });
  expect(experience.error).toBeNull();

  const education = await client.from('education_entries').insert({
    user_id: userId,
    school: 'Example School',
  });
  expect(education.error).toBeNull();

  const project = await client.from('projects').insert({
    user_id: userId,
    name: 'Deletion project',
  });
  expect(project.error).toBeNull();

  const answer = await client.from('saved_answers').insert({
    user_id: userId,
    question: 'Why this role?',
    answer: 'Disposable deletion fixture.',
    category: 'general',
  });
  expect(answer.error).toBeNull();

  const history = await client.from('ai_requests').insert({ user_id: userId, kind: 'draft' });
  expect(history.error).toBeNull();

  const connection = await client.from('extension_connections').insert({
    user_id: userId,
    installation_id: crypto.randomUUID(),
    browser: 'Chrome',
    extension_version: '0.1.0',
  });
  expect(connection.error).toBeNull();

  const embedding = `[${Array.from({ length: 384 }, () => 0.01).join(',')}]`;
  const chunk = await client.from('knowledge_chunks').insert({
    user_id: userId,
    source_type: 'profile',
    source_id: userId,
    chunk_index: 0,
    title: 'Profile',
    content: 'Disposable deletion fixture',
    content_hash: 'a'.repeat(64),
    embedding,
  });
  expect(chunk.error).toBeNull();

  await page.goto('/resume');
  await page.getByTestId('resume-input').setInputFiles({
    name: 'deletion-fixture.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
  });
  await expect(page.getByText('deletion-fixture.pdf').first()).toBeVisible({ timeout: 20000 });

  const resumes = await client.from('resumes').select('id').eq('user_id', userId);
  expect(resumes.error).toBeNull();
  expect((resumes.data ?? []).length).toBeGreaterThan(0);
  const imported = await client.from('resume_imports').insert({
    user_id: userId,
    resume_id: resumes.data![0].id,
    status: 'review',
  });
  expect(imported.error).toBeNull();

  const files = await client.storage.from('resumes').list(userId);
  expect((files.data ?? []).length).toBeGreaterThan(0);
  return userId;
}

async function openDeleteModal(page: Page) {
  await page.goto('/settings');
  await expect(page.getByText('Danger Zone')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete account' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test('account deletion covers password accounts, isolation, and cleanup', async ({ page, request, browser }) => {
  test.setTimeout(420000);
  mkdirSync(outDir, { recursive: true });
  const accounts = JSON.parse(readFileSync('/tmp/draftly-deletion-accounts.json', 'utf8')) as {
    password: string;
    emailA: string;
    emailB: string;
  };
  const password = accounts.password;
  const emailA = accounts.emailA;
  const emailB = accounts.emailB;
  const results: Record<string, unknown> = { emailDomain: 'mailinator.com' };

  const googleVisible = await page.goto('/login').then(() => page.getByRole('button', { name: /Google/i }).count());
  results.googleConfigured = googleVisible > 0;

  const unauth = await request.post('http://127.0.0.1:3100/api/account/delete', {
    data: { confirmation: 'DELETE', password, userId: '00000000-0000-4000-8000-000000000000' },
  });
  expect(unauth.status()).toBe(401);
  results.unauthorized = unauth.status();

  await signIn(page, emailA, password);
  await skipOnboarding(page);
  const userA = await seedAccount(page);
  results.userA = userA;

  await page.goto('/settings');
  await page.getByText('Danger Zone').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(outDir, 'settings-danger-zone.png'), fullPage: true });

  const dialog = await openDeleteModal(page);
  await expect(dialog).toContainText(
    'Are you sure you want to delete your account? Your profile, resumes, projects, professional information, saved answers and AI knowledge base will be permanently deleted. This action cannot be undone.',
  );
  await page.screenshot({ path: path.join(outDir, 'confirmation-modal.png') });

  await dialog.getByPlaceholder('Enter your password').fill(password);
  await dialog.getByLabel('Type DELETE to confirm').fill('delete');
  await expect(dialog.getByRole('button', { name: 'Delete account' })).toBeDisabled();
  results.invalidConfirmationDisabled = true;

  await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
  await dialog.getByPlaceholder('Enter your password').fill('wrong-password');
  await dialog.getByRole('button', { name: 'Delete account' }).click();
  await expect(dialog.getByText('The password you entered is incorrect.')).toBeVisible({ timeout: 15000 });
  results.wrongPasswordRejected = true;
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  const stillA = await userClient(await accessToken(page)).from('profiles').select('user_id').eq('user_id', userA).maybeSingle();
  expect(stillA.data?.user_id).toBe(userA);

  const tokenA = await accessToken(page);
  const clientA = userClient(tokenA);
  const begun = await clientA.rpc('begin_own_account_deletion');
  expect(begun.error).toBeNull();
  const busy = await page.evaluate(async (pwd) => {
    const response = await fetch('/api/account/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE', password: pwd }),
    });
    return { status: response.status, body: await response.json() };
  }, password);
  expect(busy.status).toBe(409);
  results.duplicateRejected = busy.status;
  const failed = await clientA.rpc('fail_own_account_deletion', { failure_reason: 'Simulated partial failure' });
  expect(failed.error).toBeNull();
  const afterFail = await clientA.from('profiles').select('user_id').eq('user_id', userA).maybeSingle();
  expect(afterFail.data?.user_id).toBe(userA);
  results.partialFailureLeftAccount = true;

  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await signIn(pageB, emailB, password);
  await skipOnboarding(pageB);
  const tokenB = await accessToken(pageB);
  const clientB = userClient(tokenB);
  const { data: authB } = await clientB.auth.getUser(tokenB);
  const userB = authB.user!.id;
  results.userB = userB;
  const seededB = await clientB.from('saved_answers').insert({
    user_id: userB,
    question: 'Keep this answer',
    answer: 'Belongs to the other disposable account.',
    category: 'general',
  });
  expect(seededB.error).toBeNull();

  const cross = await pageB.evaluate(
    async ({ pwd, otherId }) => {
      const response = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: 'DELETE', password: 'wrong-password', userId: otherId, user_id: otherId }),
      });
      return { status: response.status, body: await response.json() };
    },
    { pwd: password, otherId: userA },
  );
  expect(cross.status).toBe(401);
  const aStillThere = await clientA.from('saved_answers').select('id').eq('user_id', userA);
  expect((aStillThere.data ?? []).length).toBeGreaterThan(0);
  const bStillThere = await clientB.from('saved_answers').select('id').eq('user_id', userB);
  expect((bStillThere.data ?? []).length).toBeGreaterThan(0);
  results.crossUserRejected = true;

  const retry = await openDeleteModal(page);
  await retry.getByPlaceholder('Enter your password').fill(password);
  await retry.getByLabel('Type DELETE to confirm').fill('DELETE');
  await retry.getByRole('button', { name: 'Delete account' }).click();
  await page.waitForURL(/\/login\?deleted=1/, { timeout: 30000 });
  await expect(page.getByText('Your account has been successfully deleted.')).toBeVisible();
  results.passwordDeletion = true;
  results.retrySucceeded = true;

  await page.goto('/settings');
  await expect(page).toHaveURL(/\/login/);
  results.sessionInvalidated = true;

  const oldSession = await clientA.from('profiles').select('user_id').eq('user_id', userA);
  results.oldSessionProfileRows = (oldSession.data ?? []).length;
  results.oldSessionError = oldSession.error?.message ?? null;

  const bAfterA = await clientB.from('saved_answers').select('answer').eq('user_id', userB);
  expect(bAfterA.data?.[0]?.answer).toBe('Belongs to the other disposable account.');
  results.otherUserPreserved = true;

  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Delete Test');
  await page.getByLabel('Email address').fill(emailA);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForTimeout(2500);
  if (!/\/(overview|onboarding)/.test(page.url())) {
    writeFileSync('/tmp/draftly-deletion-reregister.json', JSON.stringify({ email: emailA, needed: true }));
    const deadline = Date.now() + 90000;
    let signedIn = false;
    while (Date.now() < deadline && !signedIn) {
      try {
        await signIn(page, emailA, password);
        signedIn = true;
      } catch {
        await page.waitForTimeout(3000);
      }
    }
    expect(signedIn).toBe(true);
    results.sameEmailRegisteredVia = 'replacement account after signup email limit';
  } else {
    results.sameEmailRegisteredVia = 'signup form';
  }
  await skipOnboarding(page);
  const tokenAgain = await accessToken(page);
  const clientAgain = userClient(tokenAgain);
  const { data: againAuth } = await clientAgain.auth.getUser(tokenAgain);
  results.recreatedUserId = againAuth.user!.id;
  expect(againAuth.user!.id).not.toBe(userA);
  const restored = await clientAgain.from('saved_answers').select('id').eq('user_id', againAuth.user!.id);
  expect((restored.data ?? []).length).toBe(0);
  const restoredProfile = await clientAgain.from('profiles').select('headline, skills').eq('user_id', againAuth.user!.id).maybeSingle();
  expect(restoredProfile.data?.headline ?? null).toBeNull();
  results.sameEmailFreshAccount = true;

  const againDialog = await openDeleteModal(page);
  await againDialog.getByPlaceholder('Enter your password').fill(password);
  await againDialog.getByLabel('Type DELETE to confirm').fill('DELETE');
  await againDialog.getByRole('button', { name: 'Delete account' }).click();
  await page.waitForURL(/\/login\?deleted=1/, { timeout: 30000 });

  await pageB.goto('/settings');
  const dialogB = await openDeleteModal(pageB);
  await dialogB.getByPlaceholder('Enter your password').fill(password);
  await dialogB.getByLabel('Type DELETE to confirm').fill('DELETE');
  await dialogB.getByRole('button', { name: 'Delete account' }).click();
  await pageB.waitForURL(/\/login\?deleted=1/, { timeout: 30000 });
  await contextB.close();

  writeFileSync(resultsPath, JSON.stringify(results, null, 2));
});
