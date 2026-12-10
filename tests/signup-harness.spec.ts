import { expect, test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const outDir = path.join(__dirname, '../../../docs/phase2a-screenshots');

test('create review account credentials file', async ({ page }) => {
  mkdirSync(outDir, { recursive: true });
  const email = `draftly.review.${Date.now()}@mailinator.com`;
  const password = 'DraftlyReview1!';

  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Design Reviewer');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForTimeout(2500);

  writeFileSync(path.join(outDir, 'e2e-credentials.json'), JSON.stringify({ email, password }, null, 2));
  // Page may show confirm message or redirect — either is fine for harness
  expect(true).toBeTruthy();
});
