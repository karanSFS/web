import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const outDir = path.join(__dirname, '../../../docs/account-deletion-screenshots');

test('capture settings danger zone and confirmation modal', async ({ page }) => {
  test.setTimeout(90000);
  mkdirSync(outDir, { recursive: true });
  const accounts = JSON.parse(readFileSync('/tmp/draftly-deletion-accounts.json', 'utf8')) as {
    password: string;
    emailA: string;
  };

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/login');
  await page.getByLabel('Email address').fill(accounts.emailA);
  await page.getByLabel('Password', { exact: true }).fill(accounts.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(overview|onboarding)/, { timeout: 20000 });
  await page.evaluate(async () => {
    await fetch('/api/onboarding', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skipped: true, status: 'skipped' }),
    });
  });

  await page.goto('/settings');
  await expect(page.getByText('Danger Zone')).toBeVisible();
  await page.getByText('Danger Zone').scrollIntoViewIfNeeded();
  await page.locator('#account').screenshot({ path: path.join(outDir, 'settings-danger-zone.png') });

  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete account' });
  await expect(dialog).toBeVisible();
  await dialog.getByPlaceholder('Enter your password').fill(accounts.password);
  await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
  await page.waitForTimeout(300);
  await dialog.screenshot({ path: path.join(outDir, 'confirmation-modal.png') });
  await page.screenshot({ path: path.join(outDir, 'settings-confirmation-modal.png') });

  await dialog.getByRole('button', { name: 'Delete account' }).click();
  await page.waitForURL(/\/login\?deleted=1/, { timeout: 30000 });
  await expect(page.getByText('Your account has been successfully deleted.')).toBeVisible();
  await page.screenshot({ path: path.join(outDir, 'login-deleted.png') });
});
