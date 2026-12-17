import { test, expect, type Page } from '@playwright/test';

const BANNER = 'Draft: not yet approved. Do not rely on this page.';

// Titles of the Pagefind results for a query, run in the browser against the build's own index.
async function searchTitles(page: Page, query: string): Promise<string[]> {
  return page.evaluate(async (q) => {
    const pagefind = await import(/* @vite-ignore */ '/pagefind/pagefind.js');
    const { results } = await pagefind.search(q);
    return Promise.all(results.map(async (r: { data: () => Promise<{ meta: { title: string } }> }) => (await r.data()).meta.title));
  }, query);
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

  test('role page lists both tasks', async ({ page }) => {
    await page.goto('/_fixtures/role-employee/');
    const main = page.locator('main');
    await expect(main.getByRole('link', { name: 'Published task' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Draft task' })).toBeVisible();
  });
});
