import { test, expect, type Page } from '@playwright/test';

const BANNER = 'Draft: not yet approved. Do not rely on this page.';

// Titles of the Pagefind results for a query, run in the browser against the build's own index.
async function searchTitles(page: Page, query: string): Promise<string[]> {
  // The module URL is passed in as a value, so TypeScript does not try to resolve the site's own module.
  return page.evaluate(
    async ({ q, url }) => {
      const pagefind = await import(/* @vite-ignore */ url);
      const { results } = await pagefind.search(q);
      return Promise.all(results.map(async (r: { data: () => Promise<{ meta: { title: string } }> }) => (await r.data()).meta.title));
    },
    { q: query, url: '/pagefind/pagefind.js' },
  );
}

// The "default" project runs against the build without drafts; the "drafts" project against SHOW_DRAFTS=1.
test.describe('default build', () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'default'));

  test('draft page is not built', async ({ page }) => {
    const res = await page.goto('/_fixtures/draft-task/');
    expect(res?.status()).toBe(404);
  });

  test('role page lists published tasks only', async ({ page }) => {
    await page.goto('/_fixtures/role-employee/');
    const main = page.locator('main');
    await expect(main.getByRole('heading', { name: 'Test' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Published task' })).toBeVisible();
    await expect(main.getByText('Draft task')).toHaveCount(0);
  });

  test('published page shows a role chip and no banner', async ({ page }) => {
    await page.goto('/_fixtures/published-task/');
    await expect(page.getByRole('list', { name: 'Who this page is for' }).getByText('Employee')).toBeVisible();
    await expect(page.getByText(BANNER)).toHaveCount(0);
  });

  test('a link to a draft is plain text, and a Related list of only drafts is gone (finding C1)', async ({ page }) => {
    await page.goto('/_fixtures/published-task/');
    const content = page.locator('.sl-markdown-content');
    await expect(content.getByText('It names the draft task and')).toBeVisible();
    await expect(content.locator('a[href="/_fixtures/draft-task/"]')).toHaveCount(0);
    await expect(content.getByRole('heading', { name: 'Related tasks' })).toHaveCount(0);
    await expect(content.getByRole('heading', { name: 'Related rules' })).toBeVisible();
    await expect(content.getByRole('link', { name: 'Components', exact: true })).toBeVisible();
  });

  test('Sources shows no file paths, only the commits checked against (finding I2)', async ({ page }) => {
    await page.goto('/_fixtures/published-task/');
    const sources = page.locator('.sources');
    await expect(sources).toHaveText(/^Checked against /);
    await expect(sources).not.toContainText('shift-central/');
    await expect(sources).not.toContainText('LV-01');
  });

  test('there is no review status page (finding M11)', async ({ page }) => {
    expect((await page.goto('/review-status/'))?.status()).toBe(404);
    await page.goto('/_fixtures/published-task/');
    await expect(page.locator('nav[aria-label="Main"]').getByText('Review status')).toHaveCount(0);
  });

  test('no sitemap and no canonical link (finding M3)', async ({ page, request }) => {
    expect((await request.get('/sitemap-index.xml')).status()).toBe(404);
    await page.goto('/');
    await expect(page.locator('link[rel="canonical"], link[rel="sitemap"]')).toHaveCount(0);
  });

  test('sidebar and search have the published task but not the draft', async ({ page }) => {
    // The home page is a splash page with no sidebar, so read it from a fixture page.
    await page.goto('/_fixtures/published-task/');
    const nav = page.locator('nav[aria-label="Main"]');
    await expect(nav.locator('a', { hasText: 'Published task' })).toHaveCount(1);
    await expect(nav.locator('a', { hasText: 'Draft task' })).toHaveCount(0);
    expect(await searchTitles(page, 'task')).toEqual(expect.arrayContaining(['Published task']));
    expect(await searchTitles(page, 'task')).not.toContain('Draft task');
  });
});

test.describe('drafts build', () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'drafts'));

  test('draft page is built with the banner', async ({ page }) => {
    const res = await page.goto('/_fixtures/draft-task/');
    expect(res?.status()).toBe(200);
    await expect(page.getByText(BANNER)).toBeVisible();
  });

  test('sidebar and search have both tasks', async ({ page }) => {
    // The home page is a splash page with no sidebar, so read it from a fixture page.
    await page.goto('/_fixtures/published-task/');
    const nav = page.locator('nav[aria-label="Main"]');
    await expect(nav.locator('a', { hasText: 'Published task' })).toHaveCount(1);
    await expect(nav.locator('a', { hasText: 'Draft task' })).toHaveCount(1);
    expect(await searchTitles(page, 'task')).toEqual(expect.arrayContaining(['Published task', 'Draft task']));
  });

  test('the same links stay links (finding C1)', async ({ page }) => {
    await page.goto('/_fixtures/published-task/');
    const content = page.locator('.sl-markdown-content');
    await expect(content.getByRole('link', { name: 'the draft task' })).toHaveAttribute('href', '/_fixtures/draft-task/');
    await expect(content.getByRole('heading', { name: 'Related tasks' })).toBeVisible();
  });

  test('Sources shows reviewers every source, file paths included (finding I2)', async ({ page }) => {
    await page.goto('/_fixtures/published-task/');
    await expect(page.locator('.sources')).toContainText('Based on: shift-central/leave/views/request.py, LV-01. Checked against');
  });

  test('the review status page lists every page with its status (finding M11)', async ({ page }) => {
    const res = await page.goto('/review-status/');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Review status' })).toBeVisible();
    const rules = page.getByRole('region', { name: 'Table: How the rules work' });
    await expect(rules.getByRole('row', { name: /^Sick pay Approved \d{4}-\d{2}-\d{2}, \S/ })).toHaveCount(1);
    // Every page has a status: Draft, or Approved with the date and who approved it.
    const statuses = await page.locator('main tbody tr td:nth-child(2)').allInnerTexts();
    expect(statuses.length).toBeGreaterThan(50);
    for (const s of statuses) expect(s.trim()).toMatch(/^(Draft|Approved)$/);
    await expect(page.locator('nav[aria-label="Main"]').getByRole('link', { name: 'Review status' })).toHaveCount(1);
    const titles = await page.evaluate(async (url) => {
      const pagefind = await import(/* @vite-ignore */ url);
      const { results } = await pagefind.search('review status');
      return Promise.all(results.map(async (r: { data: () => Promise<{ meta: { title: string } }> }) => (await r.data()).meta.title));
    }, '/pagefind/pagefind.js');
    expect(titles).not.toContain('Review status');
  });

  test('role page lists both tasks', async ({ page }) => {
    await page.goto('/_fixtures/role-employee/');
    const main = page.locator('main');
    await expect(main.getByRole('link', { name: 'Published task' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Draft task' })).toBeVisible();
  });
});
