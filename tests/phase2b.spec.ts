import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const credPath = path.join(__dirname, '../../../docs/phase2a-screenshots/e2e-credentials.json');
const outDir = path.join(__dirname, '../../../docs/phase2b-screenshots');
const widths = [1440, 1280, 1024, 768, 390] as const;
const greeting = /Good (morning|afternoon|evening),|Welcome back,/i;

test.use({ actionTimeout: 15000 });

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

async function shot(page: Page, name: string, fullPage = true) {
  await page.waitForTimeout(350);
  const viewport = page.viewportSize()!;
  if (fullPage) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: viewport.width, height: Math.max(height, viewport.height) });
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: path.join(outDir, name) });
  await page.setViewportSize(viewport);
}

async function resetReviewer(client: SupabaseClient, userId: string) {
  const { data: files } = await client.storage.from('resumes').list(userId);
  if (files?.length) await client.storage.from('resumes').remove(files.map((f) => `${userId}/${f.name}`));
  await client.from('resumes').delete().eq('user_id', userId);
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
  await client.from('profiles').update({ skills: [], summary: null, headline: null }).eq('user_id', userId);
}

const RESUME_HTML = `<!doctype html><html><body style="font-family: Arial; padding: 32px; font-size: 12px">
<h1 style="margin:0">Alex Morgan</h1>
<p>alex.morgan.draftly@example.com | +1 415 555 0134 | linkedin.com/in/alex-morgan-draftly | github.com/alexmorgan-draftly</p>
<h2>SUMMARY</h2><p>Frontend engineer focused on accessible, fast web applications.</p>
<h2>EXPERIENCE</h2><p>Senior Frontend Engineer, Northwind Apps, 2021 - Present</p><p>Led the rebuild of the onboarding flow.</p>
<h2>EDUCATION</h2><p>B.Tech Computer Science, State Institute of Technology, 2014 - 2018</p>
<h2>SKILLS</h2><p>React, TypeScript, Node.js, PostgreSQL, Playwright</p>
</body></html>`;

test.describe('Phase 2B pages', () => {
  test.skip(!existsSync(credPath), 'Missing review credentials');

  test('profile, records, resume, knowledge base, and settings', async ({ page, browser }) => {
    test.setTimeout(300000);
    mkdirSync(outDir, { recursive: true });
    const { email, password } = JSON.parse(readFileSync(credPath, 'utf8')) as { email: string; password: string };
    const env = readEnv();
    const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false },
    });
    const { data: auth, error: authError } = await client.auth.signInWithPassword({ email, password });
    expect(authError).toBeNull();
    const userId = auth.user!.id;
    await resetReviewer(client, userId);

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.text().includes('deprecated')) consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/login');
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password').fill(password);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.waitForURL(/\/(overview|onboarding)/, { timeout: 20000 });
      if (page.url().includes('/onboarding')) {
        await expect(page.getByRole('button', { name: 'Skip for now' })).toBeVisible();
        await expect(page.locator('aside')).toHaveCount(0);
        await page.getByRole('button', { name: 'Skip for now' }).click();
      }
      await expect(page.getByRole('heading', { name: greeting })).toBeVisible({ timeout: 20000 });

      await page.goto('/profile');
      await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();
      await page.getByLabel('Headline').fill('Frontend engineer, React and TypeScript');
      await page.getByLabel('Phone').fill('+91 98765 43210');
      await page.getByLabel('Location').fill('Bengaluru, India');
      await page.getByLabel('About you').fill('I build accessible, fast web applications and design systems.');
      const skill = page.getByLabel('Add a skill');
      for (const s of ['React', 'TypeScript', 'Design systems']) {
        await skill.fill(s);
        await skill.press('Enter');
      }
      await expect(page.getByText('Unsaved changes')).toBeVisible();
      await page.getByRole('button', { name: 'Save profile' }).click();
      await expect(page.getByText('Profile saved.')).toBeVisible({ timeout: 10000 });
      await page.reload();
      await expect(page.getByRole('button', { name: 'Remove Design systems' })).toBeVisible();

      await page.goto('/experience');
      await expect(page.getByText('No work experience yet')).toBeVisible();
      for (const role of [
        { title: 'Senior Frontend Engineer', company: 'Northwind Apps', start: '2021-04-01', current: true },
        { title: 'Frontend Engineer', company: 'Contoso Labs', start: '2018-07-01', end: '2021-03-31', current: false },
      ]) {
        await page.getByRole('button', { name: 'Add experience' }).first().click();
        const drawer = page.getByRole('dialog', { name: 'Add experience' });
        await drawer.getByLabel('Title').fill(role.title);
        await drawer.getByLabel('Company').fill(role.company);
        await drawer.getByLabel('Location').fill('Bengaluru');
        await drawer.getByLabel('Start').fill(role.start);
        if (role.current) await drawer.getByText('I currently work here').click();
        else await drawer.getByLabel('End').fill(role.end!);
        await drawer.getByLabel('Highlights').fill('Cut page load time by 40%\nLed a team of four engineers');
        await drawer.getByRole('button', { name: 'Add experience' }).click();
        await expect(page.getByRole('heading', { name: role.title, exact: true })).toBeVisible({ timeout: 10000 });
      }
      await expect(page.getByText('Current role')).toBeVisible();
      await expect(page.getByText('Cut page load time by 40%').first()).toBeVisible();

      await page.goto('/education');
      await page.getByRole('button', { name: 'Add education' }).first().click();
      const edu = page.getByRole('dialog', { name: 'Add education' });
      await edu.getByLabel('School').fill('State Institute of Technology');
      await edu.getByLabel('Degree').fill('B.Tech');
      await edu.getByLabel('Field of study').fill('Computer Science');
      await edu.getByLabel('Score').fill('8.6/10');
      await edu.getByLabel('Start').fill('2014-08-01');
      await edu.getByLabel('End').fill('2018-05-31');
      await edu.getByRole('button', { name: 'Add education' }).click();
      await expect(page.getByText('out of 10')).toBeVisible({ timeout: 10000 });
      await expect(page.getByText('Completed')).toBeVisible();

      await page.goto('/projects');
      await page.getByRole('button', { name: 'Add project' }).first().click();
      const proj = page.getByRole('dialog', { name: 'Add project' });
      await proj.getByLabel('Name', { exact: true }).fill('Draftly');
      await proj.getByLabel('Your role').fill('Creator');
      await proj.getByLabel('Summary').fill('A Chrome extension and workspace that recovers long job applications.');
      const tech = proj.getByLabel('Technologies');
      for (const t of ['TypeScript', 'Postgres']) {
        await tech.fill(t);
        await tech.press('Enter');
      }
      await proj.getByLabel('Contributions').fill('Designed the form recovery engine and the dashboard.');
      await proj.getByLabel('Challenges').fill('Forms on job portals change structure between visits.');
      await proj.getByRole('switch', { name: 'Approve for AI drafting' }).click();
      await proj.getByRole('button', { name: 'Add project' }).click();
      const card = page.getByRole('listitem').filter({ hasText: 'Draftly' });
      await expect(card.getByText('Approved for AI')).toBeVisible({ timeout: 10000 });
      await expect(card.getByText('Postgres')).toBeVisible();
      await card.getByRole('button', { name: 'View story' }).click();
      await expect(page.getByText('Forms on job portals change structure between visits.')).toBeVisible();
      await shot(page, 'project-story-1440.png', false);
      await page.getByRole('button', { name: 'Close', exact: true }).click();

      const pdfPage = await browser.newPage();
      await pdfPage.setContent(RESUME_HTML);
      const pdfPath = path.join(os.tmpdir(), 'draftly-test-resume.pdf');
      await pdfPage.pdf({ path: pdfPath, format: 'A4' });
      await pdfPage.close();

      await page.goto('/resume');
      await expect(page.getByText('Drop your resume here')).toBeVisible();
      await shot(page, 'resume-empty-1440.png');
      await page.getByTestId('resume-input').setInputFiles(pdfPath);
      await expect(page.getByText('Ready to review')).toBeVisible({ timeout: 45000 });
      await expect(page.getByText('alex.morgan.draftly@example.com')).toBeVisible();
      await expect(page.getByText('https://linkedin.com/in/alex-morgan-draftly')).toBeVisible();
      await expect(page.locator('iframe[title^="Preview of"]')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Profile completion' })).toBeVisible();
      await expect(page.getByText('No projects were found in this resume.').first()).toBeVisible();
      await page.getByRole('button', { name: 'Confirm and continue' }).click();
      await expect(page.getByText('Extracted information confirmed')).toBeVisible({ timeout: 20000 });
      const addSkills = page.getByRole('button', { name: /Add \d+ to profile/ });
      if (await addSkills.count()) {
        await addSkills.click();
        await expect(page.getByText('Profile updated')).toBeVisible();
      }
      const { data: prof } = await client.from('profiles').select('skills').eq('user_id', userId).single();
      expect(prof?.skills).toEqual(expect.arrayContaining(['React', 'PostgreSQL', 'Playwright']));
      const { data: importedEdu } = await client.from('education_entries').select('school');
      expect(importedEdu?.some((row) => /State Institute/i.test(row.school))).toBeTruthy();
      const { data: importedExp } = await client.from('work_experiences').select('company, title');
      expect(importedExp?.some((row) => /Northwind/i.test(row.company))).toBeTruthy();

      await page.goto('/knowledge-base');
      await page.getByRole('searchbox', { name: 'Search knowledge base' }).fill('recovery');
      await expect(page.getByText(/result(s)? for “recovery”/)).toBeVisible();
      await page.getByRole('tab', { name: /Stories/ }).click();
      await expect(page.locator('mark').first()).toBeVisible();
      await shot(page, 'knowledge-base-search-1440.png');
      await page.getByRole('searchbox', { name: 'Search knowledge base' }).fill('');
      await page.getByRole('tab', { name: /All/ }).click();

      await page.goto('/settings');
      await page.getByRole('radio', { name: /Concise/ }).click();
      await page.getByLabel('Default character limit').fill('750');
      await page.getByRole('button', { name: 'Save preferences' }).click();
      await expect(page.getByText('Answer preferences saved')).toBeVisible();
      await page.getByRole('switch', { name: 'Include contact details in AI drafts' }).click();
      await expect(page.getByText('Privacy setting saved')).toBeVisible();
      await page.reload();
      await expect(page.getByRole('radio', { name: /Concise/ })).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByLabel('Default character limit')).toHaveValue('750');
      await expect(page.getByRole('switch', { name: 'Include contact details in AI drafts' })).toHaveAttribute(
        'aria-checked',
        'true',
      );

      for (const width of widths) {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        for (const route of ['profile', 'experience', 'education', 'projects', 'resume', 'knowledge-base', 'settings']) {
          await page.goto(`/${route}`);
          await expect(page.locator('main h1')).toBeVisible();
          if (route === 'resume') await expect(page.getByText('Contact details')).toBeVisible();
          await shot(page, `${route}-${width}.png`);
        }
      }

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/projects');
      await page.getByRole('listitem').filter({ hasText: 'Draftly' }).getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
      await expect(page.getByText('No project stories yet')).toBeVisible();

      await page.goto('/resume');
      await page.getByRole('button', { name: 'Delete resume' }).click();
      await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
      await expect(page.getByText('Drop your resume here')).toBeVisible();

      const relevant = consoleErrors.filter((t) => !t.includes('favicon'));
      expect(relevant, relevant.join('\n')).toEqual([]);
    } finally {
      await resetReviewer(client, userId);
    }
  });
});
