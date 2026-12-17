import { test, expect } from '../fixtures';
import { highlight, shot } from '../helpers';
import { resetApps, stopApps } from '../apps';

test.beforeAll(async () => {
  test.setTimeout(180_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

test('why-cant-i-edit-this: the read-only fields on a Shift Central profile', async ({ asPersona }) => {
  const page = await asPersona('pm', 'sc');
  await page.goto('/staff/');
  await page.getByRole('link', { name: 'Sophie Brennan' }).first().click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText(/^Sophie Brennan.s profile$/)).toBeVisible();

  const note = dialog.getByText('Name, email, team and dates are kept in Practice HR and updated here every fifteen minutes.');
  await expect(note).toBeVisible();
  await highlight(page, note, '1');
  await shot(page, 'how-it-works/why-cant-i-edit-this-1', { clip: dialog });

  await dialog.locator('.tab', { hasText: 'Pay & time off' }).click();
  const hours = dialog.locator('.field', { has: page.locator('label', { hasText: 'Weekly hours' }) });
  await expect(hours).toContainText('from Practice HR');
  await highlight(page, hours, '1');
  await shot(page, 'how-it-works/why-cant-i-edit-this-2', { clip: dialog });
});

test('roles-and-permissions: the Permissions link sets a team manager', async ({ asPersona }) => {
  const page = await asPersona('pm', 'sc');
  await page.goto('/staff/');
  await page.getByRole('link', { name: 'Fiona Marsh' }).first().click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText(/^Fiona Marsh.s profile$/)).toBeVisible();
  await dialog.getByRole('link', { name: 'Permissions' }).click();
  const nursing = dialog.getByRole('checkbox', { name: 'Nursing', exact: true });
  await expect(nursing).toBeChecked();
  await highlight(page, nursing); // no badge: it would cover the "Management" label above
  await shot(page, 'how-it-works/roles-and-permissions-1', { clip: dialog });
});
