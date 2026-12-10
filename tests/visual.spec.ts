import { expect, test } from '@playwright/test';
import path from 'node:path';

const widths = [1440, 1280, 1024, 768, 390] as const;
const outDir = path.join(__dirname, '../../../docs/phase2a-screenshots');

test.describe('Phase 2A visual review', () => {
  for (const width of widths) {
    test(`login @ ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await page.goto('/login');
      await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
      await page.screenshot({
        path: path.join(outDir, `login-${width}.png`),
        fullPage: true,
      });
    });

    test(`signup @ ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await page.goto('/signup');
      await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
      await page.screenshot({
        path: path.join(outDir, `signup-${width}.png`),
        fullPage: true,
      });
    });
  }

  test('dashboard shell after signup session', async ({ page, request }) => {
    const email = `draftly.review.${Date.now()}@mailinator.com`;
    const password = 'DraftlyReview1!';

    // Create account through UI so cookies/session match browser
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/signup');
    await page.getByLabel('Full name').fill('Design Reviewer');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();

    // Either redirected to overview (auto-confirm) or shown confirm message
    await page.waitForTimeout(3000);
    const onOverview = page.url().includes('/overview');
    if (!onOverview) {
      await page.goto('/login');
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password').fill(password);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.waitForTimeout(3000);
    }

    if (!page.url().includes('/overview')) {
      test.info().annotations.push({
        type: 'note',
        description:
          'Dashboard screenshot skipped — enable Auth → Providers → Email → disable Confirm email for Draftly project, then re-run.',
      });
      await page.goto('/login');
      await page.screenshot({
        path: path.join(outDir, 'dashboard-blocked-auth.png'),
        fullPage: true,
      });
      return;
    }

    await expect(page.getByRole('heading', { name: /Good to see you/i })).toBeVisible({
      timeout: 15000,
    });

    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await page.waitForTimeout(300);
      await page.screenshot({
        path: path.join(outDir, `overview-${width}.png`),
        fullPage: true,
      });
    }

    void request;
  });
});
