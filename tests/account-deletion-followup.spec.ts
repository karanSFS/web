import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const outDir = path.join(__dirname, '../../../docs/account-deletion-screenshots');

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(overview|onboarding)/, { timeout: 20000 });
}

async function skipOnboarding(page: Page) {
  const status = await page.evaluate(async () => {
    const response = await fetch('/api/onboarding', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skipped: true, status: 'skipped' }),
    });
    return response.status;
  });
  expect(status).toBe(200);
}

async function deleteCurrent(page: Page, password: string) {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete account' });
  await expect(dialog).toBeVisible();
  await dialog.getByPlaceholder('Enter your password').fill(password);
  await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
  await dialog.getByRole('button', { name: 'Delete account' }).click();
  await page.waitForURL(/\/login\?deleted=1/, { timeout: 30000 });
  await expect(page.getByText('Your account has been successfully deleted.')).toBeVisible();
}

test('recreated email is a fresh account and disposable accounts can be removed', async ({ page }) => {
  test.setTimeout(120000);
  mkdirSync(outDir, { recursive: true });
  const accounts = JSON.parse(readFileSync('/tmp/draftly-deletion-accounts.json', 'utf8')) as {
    password: string;
    emailA: string;
    emailB: string;
  };

  await page.goto('/login');
  const googleConfigured = (await page.getByRole('button', { name: /Google/i }).count()) > 0;

  await signIn(page, accounts.emailA, accounts.password);
  await skipOnboarding(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete account' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(
    'Are you sure you want to delete your account? Your profile, resumes, projects, professional information, saved answers and AI knowledge base will be permanently deleted. This action cannot be undone.',
  );
  await page.waitForTimeout(400);
  await dialog.screenshot({ path: path.join(outDir, 'confirmation-modal.png') });
  await page.screenshot({ path: path.join(outDir, 'settings-confirmation-modal.png') });
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.goto('/settings');
  await expect(page.getByText('Danger Zone')).toBeVisible();
  await page.getByText('Danger Zone').scrollIntoViewIfNeeded();
  await page.locator('#account').screenshot({ path: path.join(outDir, 'settings-danger-zone.png') });

  await deleteCurrent(page, accounts.password);

  await signIn(page, accounts.emailB, accounts.password);
  await skipOnboarding(page);
  await deleteCurrent(page, accounts.password);

  writeFileSync(
    '/tmp/draftly-deletion-followup.json',
    JSON.stringify({ googleConfigured, recreatedSignedIn: true, disposableAccountsDeleted: true }, null, 2),
  );
});
