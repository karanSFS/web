import { expect, test } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const widths = [1440, 1280, 1024, 768, 390] as const;
const outDir = path.join(__dirname, '../../../docs/phase2a-screenshots');
const credPath = path.join(outDir, 'e2e-credentials.json');

test('dashboard overview across breakpoints', async ({ page }) => {
  test.skip(!existsSync(credPath), 'Run signup harness first to create e2e-credentials.json');
  const { email, password } = JSON.parse(readFileSync(credPath, 'utf8')) as {
    email: string;
    password: string;
  };

  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(overview|onboarding)/, { timeout: 20000 });
  if (page.url().includes('/onboarding')) {
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening),|Hello,/i })).toBeVisible({
    timeout: 20000,
  });

  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(outDir, `overview-${width}.png`),
      fullPage: true,
    });
  }
});
