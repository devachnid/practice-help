import { test, expect } from '@playwright/test';

test('home renders with brand', async ({ page }) => {
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow');
  const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(family).toContain('Atkinson Hyperlegible Next');
});

test.describe('Content Security Policy', () => {
  for (const path of ['/', '/_fixtures/components/']) {
    test(`no CSP violations on ${path}`, async ({ page }) => {
      const messages: string[] = [];
      page.on('console', (m) => messages.push(m.text()));
      page.on('pageerror', (e) => messages.push(String(e)));
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(messages.filter((t) => t.includes('Content Security Policy'))).toEqual([]);
    });
  }

  test('search dialog opens and queries without CSP errors', async ({ page }) => {
    const messages: string[] = [];
    page.on('console', (m) => messages.push(m.text()));
    await page.goto('/');
    await page.locator('button[data-open-modal]').first().click();
    const input = page.locator('dialog input[type=search], dialog .pagefind-ui__search-input, dialog input').first();
    await expect(input).toBeVisible();
    await input.fill('practice');
    await expect(page.locator('dialog .pagefind-ui__result, dialog [data-pagefind-ui] a, dialog ul a').first()).toBeVisible({ timeout: 10_000 });
    expect(messages.filter((t) => t.includes('Content Security Policy'))).toEqual([]);
  });
});

const ROLES = ['employee', 'line-manager', 'hr-manager', 'practice-manager'];
// Passed into the page as a value, so TypeScript does not try to resolve the site's own module.
const PAGEFIND = '/pagefind/pagefind.js';

test('favicon is served', async ({ request }) => {
  const res = await request.get('/favicon.svg');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('image/svg+xml');
});

test('every link on the home page opens a page', async ({ page, request }) => {
  await page.goto('/');
  const hrefs = await page.locator('main a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
  for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);
});

// The home and role pages are navigation pages, built in both builds; their lists hold built pages only.
test('the home page has a role card for each role', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('main .sl-link-card a[href^="/roles/"]');
  await expect(cards).toHaveCount(ROLES.length);
  expect(await cards.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(ROLES.map((r) => `/roles/${r}/`));
});

test('every link on a role page opens a page, and its contents links land on headings', async ({ page, request }) => {
  for (const role of ROLES) {
    await page.goto(`/roles/${role}/`);
    await expect(page.getByText('Draft: not yet approved')).toHaveCount(0);
    const hrefs = await page.locator('main a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
    for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);
    const anchors = await page.locator('starlight-toc a[href^="#"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!.slice(1)));
    for (const id of anchors.filter((a) => a !== '_top')) await expect(page.locator(`[id="${id}"]`), id).toHaveCount(1);
  }
});

// Most content is a draft until approved, so these run against the SHOW_DRAFTS=1 build.
test.describe('with drafts shown', () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'drafts'));

  test('a search for "leave" finds pages', async ({ page }) => {
    await page.goto('/');
    const count = await page.evaluate(async (url) => {
      const pagefind = await import(/* @vite-ignore */ url);
      return (await pagefind.search('leave')).results.length;
    }, PAGEFIND);
    expect(count).toBeGreaterThan(0);
  });

  test('at 390 px the menu opens and lists How the rules work', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/roles/employee/');
    const sidebar = page.locator('#starlight__sidebar');
    await expect(sidebar).toBeHidden();
    await page.locator('button.sl-menu-button').click();
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByText('How the rules work', { exact: true })).toBeVisible();
  });
});
