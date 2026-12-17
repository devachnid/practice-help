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
