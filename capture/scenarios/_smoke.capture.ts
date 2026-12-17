import { test, expect } from '../fixtures';
import { clip, highlight, shot } from '../helpers';
import { resetApps, stopApps } from '../apps';

test.beforeAll(async () => {
  test.setTimeout(180_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

test('smoke: Shift Central home with a highlighted menu link', async ({ asPersona }) => {
  const page = await asPersona('employee', 'sc');
  await page.goto('/');
  await highlight(page, page.locator('.sidebar-nav .nav-link').first(), '1');
  await shot(page, '_smoke/sc-home');
});

test('smoke: Practice HR home', async ({ asPersona }) => {
  const page = await asPersona('pm', 'hr');
  await page.goto('/');
  await shot(page, '_smoke/hr-home');
});

test('smoke: the phone menu opens and closes', async () => {
  await clip(
    '_smoke/menu',
    async (page) => {
      await page.goto('/');
      const menu = page.locator('.phone-menu');
      await page.waitForTimeout(600);
      await menu.locator('summary').click();
      await expect(menu).toHaveAttribute('open', '');
      await page.waitForTimeout(1200);
      await menu.locator('summary').click();
      await expect(menu).not.toHaveAttribute('open', '');
      await page.waitForTimeout(600);
    },
    'employee',
    'sc',
    { phone: true },
  );
});

test('smoke: each asPersona call gets its own session (never shared)', async ({ asPersona }) => {
  const first = await asPersona('employee', 'sc');
  const second = await asPersona('employee', 'sc');
  const key = async (p: typeof first) => (await p.context().cookies()).find((c) => c.name === 'sessionid')?.value;
  const a = await key(first);
  const b = await key(second);
  expect(a).toBeTruthy();
  expect(b).toBeTruthy();
  expect(a).not.toBe(b);
});
