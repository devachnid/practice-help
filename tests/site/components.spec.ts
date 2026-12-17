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
    const video = page.locator('.clip video');
    for (const a of ['muted', 'loop', 'playsinline', 'controls']) expect(await video.getAttribute(a), a).not.toBeNull();
    expect(await video.getAttribute('poster')).toMatch(/\.webp$/);
    await expect(page.locator('.clip .caption')).toHaveText('A short sample clip.');
    // Finding M10: the caption names the video and is not read a second time.
    expect(await video.evaluate((v) => v.getAttribute('aria-labelledby'))).toBe(await page.locator('.clip .caption').getAttribute('id'));
    expect(await page.locator('.clip .caption').getAttribute('aria-hidden')).toBe('true');
    await expect(video).toHaveAccessibleName('A short sample clip.');
    // The caption itself is hidden, so the tree never reads it as a paragraph too. (ariaSnapshot leaves
    // out the video's own name, so the count is 0 or 1 by browser version; 2 would mean a repeat.)
    const snapshot = await page.locator('main').ariaSnapshot();
    expect(snapshot.split('A short sample clip.').length - 1).toBeLessThanOrEqual(1);
  });

  test('Clip plays once scrolled into view', async ({ page }) => {
    await page.goto(PAGE);
    const video = page.locator('.clip video');
    await video.scrollIntoViewIfNeeded();
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused), { timeout: 5000 }).toBe(true);
  });

  test('Clip stays paused under reduced motion', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:4321${PAGE}`);
    const video = page.locator('.clip video');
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

  test('Sources lists a rules page\'s requirement IDs, but no file paths, in the production build', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('.sources')).toContainText('Based on: LV-08a, LV-08b. Checked against');
    await expect(page.locator('.sources')).not.toContainText('shift-central/');
  });

  test('a wide Markdown table scrolls in a named, focusable region', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE);
    const region = page.getByRole('region', { name: 'Table: A wide table' });
    expect(await region.getAttribute('tabindex')).toBe('0');
    await expect(region.locator('table')).toHaveCount(1);
    expect(await region.evaluate((r) => r.scrollWidth > r.clientWidth)).toBe(true);
    await region.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => region.evaluate((r) => r.scrollLeft)).toBeGreaterThan(0);
  });

  test('Timeline: the caption names the scroll region, which holds the data table; nothing else repeats it', async ({ page }) => {
    await page.goto(PAGE);
    const timeline = page.locator('.timeline').first();
    const region = page.getByRole('region', { name: 'Leave and sick pay across 2027.' });
    await expect(region).toHaveCount(1);
    expect(await region.getAttribute('tabindex')).toBe('0');
    await expect(region.locator('table tbody tr')).toHaveCount(3);
    await expect(region.locator('table caption')).toHaveCount(0);
    expect(await timeline.locator('svg').first().getAttribute('aria-hidden')).toBe('true');
    await expect(timeline.locator('svg').first().locator('rect.seg')).toHaveCount(3);
    await expect(timeline.locator('.caption')).toHaveText('Leave and sick pay across 2027.');
    expect(await timeline.locator('.caption').getAttribute('aria-hidden')).toBe('true');
    // Finding M10: the caption is in the accessibility tree once.
    const snapshot = await page.locator('main').ariaSnapshot();
    expect(snapshot.split('Leave and sick pay across 2027.').length - 1).toBe(1);
  });

  test('Timeline legend lists each tone with its label', async ({ page }) => {
    await page.goto(PAGE);
    const legend = page.locator('.timeline').first().locator('ul.legend li');
    await expect(legend).toHaveText(['Full pay', 'Half pay']);
    await expect(legend.first().locator('rect.tone-full')).toHaveCount(1);
  });

  test('animated Timeline shows every segment under reduced motion', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:4321${PAGE}`);
    const seg = page.locator('.timeline').nth(1).locator('rect.seg').first();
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
