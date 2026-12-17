import { expect, test } from '@playwright/test';

const PAGE = '/_fixtures/components/';

test.describe('components fixture', () => {
  test('Shot renders an img with the alt text and links to a larger version', async ({ page }) => {
    await page.goto(PAGE);
    const img = page.getByRole('img', { name: 'A sample screen with a blue banner' });
    await expect(img).toBeVisible();
    const link = page.locator('a.shot-link', { has: img });
    const href = await link.getAttribute('href');
    expect(href).toMatch(/\.webp$/);
    const res = await page.request.get(href!);
    expect(res.status()).toBe(200);
    await expect(page.locator('figure.shot figcaption').first()).toHaveText('The sample screen.');
  });

  test('phone Shot is narrow', async ({ page }) => {
    await page.goto(PAGE);
    const img = page.getByRole('img', { name: 'A sample phone screen' });
    expect(await img.getAttribute('width')).toBe('390');
  });

  test('Clip has the right attributes and a caption', async ({ page }) => {
    await page.goto(PAGE);
    const video = page.locator('figure.clip video');
    for (const a of ['muted', 'loop', 'playsinline', 'controls']) expect(await video.getAttribute(a), a).not.toBeNull();
    expect(await video.getAttribute('poster')).toMatch(/\.webp$/);
    await expect(page.locator('figure.clip figcaption')).toHaveText('A short sample clip.');
  });

  test('Clip plays once scrolled into view', async ({ page }) => {
    await page.goto(PAGE);
    const video = page.locator('figure.clip video');
    await video.scrollIntoViewIfNeeded();
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused), { timeout: 5000 }).toBe(true);
  });

  test('Clip stays paused under reduced motion', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:4321${PAGE}`);
    const video = page.locator('figure.clip video');
    await video.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    expect(await video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    await ctx.close();
  });

  test('UnderReview has its heading', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.getByText('This rule is under review').first()).toBeVisible();
    await expect(page.getByText('Whether the entitlement changes part way through the year.')).toBeVisible();
  });

  test('UnderReview names one open question, or several', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.getByText('Open question Q-03.', { exact: true })).toBeVisible();
    await expect(page.getByText('Open questions Q-01 and Q-13.', { exact: true })).toBeVisible();
  });

  test('Sources lists the page sources', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('.sources')).toContainText('Based on: LV-08a, LV-08b.');
  });

  test('Timeline is an image with the caption as its label and a table of the data', async ({ page }) => {
    await page.goto(PAGE);
    const svg = page.locator('figure.timeline svg[role="img"]').first();
    expect(await svg.getAttribute('aria-label')).toBe('Leave and sick pay across 2027.');
    await expect(page.locator('figure.timeline').first().locator('table tbody tr')).toHaveCount(3);
    await expect(svg.locator('rect.seg')).toHaveCount(3);
  });

  test('Timeline legend lists each tone with its label', async ({ page }) => {
    await page.goto(PAGE);
    const legend = page.locator('figure.timeline').first().locator('ul.legend li');
    await expect(legend).toHaveText(['Full pay', 'Half pay']);
    await expect(legend.first().locator('rect.tone-full')).toHaveCount(1);
  });

  test('animated Timeline shows every segment under reduced motion', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:4321${PAGE}`);
    const seg = page.locator('figure.timeline').nth(1).locator('rect.seg').first();
    expect(await seg.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    expect(await seg.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
    await ctx.close();
  });

  test('no horizontal page scroll at 390 px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
