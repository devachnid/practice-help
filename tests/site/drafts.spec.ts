import { test, expect } from '@playwright/test';

const BANNER = 'Draft: not yet approved. Do not rely on this page.';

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

  test('fixtures never appear in the sidebar', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('nav[aria-label="Main"]').getByText('Published task')).toHaveCount(0);
  });
});

test.describe('drafts build', () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'drafts'));

  test('draft page is built with the banner', async ({ page }) => {
    const res = await page.goto('/_fixtures/draft-task/');
    expect(res?.status()).toBe(200);
    await expect(page.getByText(BANNER)).toBeVisible();
  });

  test('role page lists both tasks', async ({ page }) => {
    await page.goto('/_fixtures/role-employee/');
    const main = page.locator('main');
    await expect(main.getByRole('link', { name: 'Published task' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Draft task' })).toBeVisible();
  });
});
