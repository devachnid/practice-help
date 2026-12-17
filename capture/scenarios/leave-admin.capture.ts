import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { highlight, highlightBoth, shot, spanRect } from '../helpers';
import { resetApps, runSync, startApp, stopApp, stopApps } from '../apps';
import { adminSaves, openEmployment, reloads, setUpStarter, type AsPersona } from '../hr-admin';

// Leave set-up, as Morgan Ellis (pm), the practice manager and an all-teams
// manager in Shift Central. Every test starts from the snapshot and makes the
// state it shows through the apps' own screens; none depends on another.
test.beforeEach(async () => {
  test.setTimeout(240_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

const DESKTOP = { width: 1280, height: 800 };
/** Dialogs scroll inside 88% of the window: a tall window shows them whole. */
const TALL = { width: 1280, height: 1700 };

/** Moves focus out of the form, so no box shows a focus ring or a selection. */
const blur = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

const health = (page: Page) => page.locator('section.health');
const healthItem = (page: Page, label: string) =>
  health(page).locator('.health-item').filter({ hasText: new RegExp(`^\\s*${label}`) }).first();

/** Morgan in Shift Central. */
async function morgan(asPersona: AsPersona): Promise<Page> {
  const page = await asPersona('pm', 'sc');
  await page.setViewportSize(DESKTOP);
  return page;
}

/** Opens someone's profile pop-up from the Staff list, on a tab. */
async function openProfile(page: Page, name: string, tab?: string): Promise<Locator> {
  await page.setViewportSize({ width: 1280, height: 3000 });
  await page.goto('/staff/');
  await page.getByRole('link', { name, exact: true }).first().click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText(new RegExp(`^${name}.s profile$`))).toBeVisible();
  if (tab) {
    await dialog.getByRole('link', { name: tab }).click();
    await expect(dialog.locator('section.statement')).toBeVisible();
  }
  return dialog;
}

/** A rect round a pop-up's own box, from `top` to `bottom` inside it. */
async function dialogRect(dialog: Locator, top: Locator, bottom: Locator, pad = 6) {
  const d = (await dialog.boundingBox())!;
  const t = (await top.boundingBox())!;
  const b = (await bottom.boundingBox())!;
  return { x: d.x, y: t.y - pad, width: d.width, height: b.y + b.height + pad - (t.y - pad) };
}

/** A rect round a pop-up with a margin, so a badge just outside it is not cut
 *  off. The page behind is hidden for the picture, so the margin is plain. */
async function aroundDialog(dialog: Locator, margin = 20) {
  await dialog.page().evaluate(() => {
    for (const el of Array.from(document.body.children) as HTMLElement[]) {
      if (!el.querySelector('.dialog') && !el.matches('.dialog') && !el.hasAttribute('data-capture-highlight')) el.style.visibility = 'hidden';
    }
  });
  const d = (await dialog.boundingBox())!;
  return { x: d.x - margin, y: d.y - margin, width: d.width + 2 * margin, height: d.height + 2 * margin };
}

/** Badges sit clear of the label they number. */
const CLEAR = { offset: 10 };

/** Jo Whitaker, in Practice HR's admin, gives Liam Doyle a new contract of
 *  37.5 hours a week from 1 April 2027 (the People page "Change someone's hours"). */
async function liamToFullTime(asPersona: AsPersona): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.setViewportSize({ width: 1600, height: 800 });
  await openEmployment(page, 'Liam Doyle');
  await page.locator('#id_contracts-0-to_date').fill('31/03/2027');
  await page.getByRole('link', { name: 'Add another Contract' }).click();
  await page.locator('#id_contracts-1-contract_type').selectOption({ label: 'Reception' });
  await page.locator('#id_contracts-1-basis').selectOption({ label: 'Permanent' });
  await page.locator('#id_contracts-1-from_date').fill('01/04/2027');
  await page.locator('#id_contracts-1-weekly_amount').fill('37.5');
  await adminSaves(page);
  await expect(page.getByText('was changed successfully')).toBeVisible();
  await page.close();
}

test('check-the-health-card-and-sync: the Practice HR box, Sync now and a failed read', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  await page.goto('/staff/');
  const hr = health(page).locator('.health-item').first();
  await expect(hr).toContainText('19 people, 3 Mar 10:00');
  // The seed's waiting request is stamped a moment after the apps' clock starts.
  await expect(async () => {
    await page.reload();
    await expect(healthItem(page, 'Requests waiting')).toContainText('the oldest for 0 days', { timeout: 500 });
  }).toPass({ timeout: 20_000 });
  const r1 = await spanRect(page, health(page), health(page), 10);
  await highlight(page, hr, undefined, { offset: 2 });
  await shot(page, 'leave-admin/check-the-health-card-and-sync-1', { rect: r1 });

  // Sync now: one read of Practice HR for everyone, then back to the Staff page.
  await page.setViewportSize(DESKTOP);
  await reloads(page, () => page.getByRole('button', { name: 'Sync now' }).click());
  const done = page.getByText('19 people read from Practice HR.');
  await expect(done).toBeVisible();
  const r2 = await spanRect(page, done, hr, 12);
  await highlight(page, done, undefined, { offset: 2 });
  await shot(page, 'leave-admin/check-the-health-card-and-sync-2', { rect: r2 });

  // Bank holidays not entered: 2028 has none on the list.
  await page.setViewportSize(DESKTOP);
  await expect(healthItem(page, 'Bank holidays not entered')).toContainText('2028');

  // A failed read: Practice HR is stopped, so Shift Central cannot reach it.
  await page.setViewportSize(DESKTOP);
  await stopApp('practice-hr');
  try {
    await reloads(page, () => page.getByRole('button', { name: 'Sync now' }).click());
  } finally {
    await startApp('practice-hr');
  }
  const failed = page.getByText('Practice HR could not be read: Practice HR unreachable');
  await expect(failed).toBeVisible();
  await expect(hr).toContainText('failed 3 Mar 10:00');
  const r3 = await spanRect(page, failed, hr, 12);
  await highlight(page, hr, undefined, { offset: 2 });
  await shot(page, 'leave-admin/check-the-health-card-and-sync-3', { rect: r3 });

});

test('check-and-confirm-allowances: Bethan Lloyd’s worked-out figures', async ({ asPersona }) => {
  // Jo sets the Reception contract type's usual terms and adds Bethan in
  // Practice HR; Shift Central's next read works her allowances out.
  await setUpStarter(asPersona);
  await runSync();

  const page = await morgan(asPersona);
  await page.goto('/staff/allowances/');
  const toCheck = page.locator('main table').first();
  const row = toCheck.getByRole('row', { name: /Bethan Lloyd 2027/ });
  await expect(row).toContainText('worked out, not yet checked');
  const confirm = row.getByRole('button', { name: /^Confirm/ });
  const r1 = await spanRect(page, page.getByRole('heading', { name: 'Allowances to check' }), page.getByRole('button', { name: /Confirm all shown/ }), 12);
  const working = row.locator('td').nth(5);
  await highlightBoth(page, working.getByText('worked out, not yet checked'), working.locator('.field-help'), '2', { offset: 2 });
  await highlight(page, confirm, '3', { offset: -4 });
  await shot(page, 'leave-admin/check-and-confirm-allowances-1', { rect: r1 });

  await page.setViewportSize(DESKTOP);
  await reloads(page, () => confirm.click());
  const done = page.getByText('1 allowance confirmed.');
  await expect(done).toBeVisible();
  await expect(toCheck.getByRole('row', { name: /Bethan Lloyd 2027/ })).toHaveCount(0);
  const r2 = await spanRect(page, done, page.getByRole('button', { name: /Confirm all shown/ }), 12);
  await highlight(page, done, undefined, { offset: 2 });
  await shot(page, 'leave-admin/check-and-confirm-allowances-2', { rect: r2 });

  // Typed figures that are not what the contract now gives.
  await page.setViewportSize(DESKTOP);
  const differ = page.locator('main table').nth(1);
  const sophie = differ.getByRole('row', { name: /Sophie Brennan 2027/ });
  await expect(sophie).toContainText('typed figures that are not the contract');
  // Only Sophie's 2027 row is kept for the picture; the other rows are hidden.
  await differ.locator('tbody tr').evaluateAll((rows) => rows.forEach((r) => {
    if (!/Sophie Brennan\s*2027/.test(r.textContent ?? '')) (r as HTMLElement).style.display = 'none';
  }));
  const r3 = await spanRect(page, page.getByRole('heading', { name: 'Allowances that differ from the contract' }), sophie, 4);
  await highlight(page, sophie.getByRole('button', { name: /Use the worked-out figure/ }), undefined, { offset: 2 });
  await shot(page, 'leave-admin/check-and-confirm-allowances-3', { rect: r3 });

  // Bethan's 2027 figure now reads as checked on her profile.
  const dialog = await openProfile(page, 'Bethan Lloyd', 'Pay & time off');
  await expect(dialog).toContainText('worked out, checked by Morgan Ellis on 3 Mar 2027');
});

test('add-an-hours-change-by-hand: Liam Doyle to 37.5 hours from 1 April', async ({ asPersona }) => {
  await liamToFullTime(asPersona);
  await runSync();

  const page = await morgan(asPersona);
  await page.goto('/staff/allowances/');
  const row = page.locator('main table').first().getByRole('row', { name: /Liam Doyle 2027/ });
  await expect(row).toContainText('hours changed on 1 April; add the hours change');
  const add = row.getByRole('link', { name: /Add hours change/ });
  const r1 = await spanRect(page, page.getByRole('heading', { name: 'Allowances to check' }), page.locator('main table').first(), 12);
  await highlight(page, add, '1', { offset: 4, side: 'right' });
  await shot(page, 'leave-admin/add-an-hours-change-by-hand-1', { rect: r1 });

  await page.setViewportSize(TALL);
  await add.click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText('Add hours change — Liam Doyle')).toBeVisible();
  await dialog.getByLabel('From').fill('2027-04-01');
  await dialog.getByLabel('Weekly hours').fill('37.5');
  await dialog.getByLabel('Days per week').fill('5');
  await dialog.getByLabel('New annual leave allowance (full year, hours)').fill('187.5');
  await dialog.getByLabel('New bank holiday allowance (full year, hours)').fill('60');
  await dialog.getByLabel('Reason').fill('New contract: 37.5 hours, Monday to Friday, from 1 April');
  await blur(page);
  const save = dialog.getByRole('button', { name: 'Add hours change' });
  await highlightBoth(page, dialog.locator('label[for="id_annual_hours"]'), dialog.getByLabel('New bank holiday allowance (full year, hours)'), '3', CLEAR);
  await shot(page, 'leave-admin/add-an-hours-change-by-hand-2', { rect: await aroundDialog(dialog) });
  await reloads(page, () => save.click());
  await expect(page.locator('main table').first().getByRole('row', { name: /Liam Doyle/ })).toHaveCount(0);

  // On his profile: the two rows for 2027, and the statement shares the year between them.
  const profile = await openProfile(page, 'Liam Doyle', 'Pay & time off');
  const rows = profile.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'How it was worked out' }) });
  await expect(rows).toContainText('1 Apr 2027');
  const lines = profile.locator('section.statement table').first();
  const first = lines.getByRole('row').filter({ hasText: /^Annual leave allowance .*weeks of 52/ });
  await expect(first).toHaveCount(2);
  await expect(first.last()).toContainText('1 Apr–31 Dec: 39 weeks of 52 at 187.50 h');
  const april = rows.getByRole('row', { name: /1 Apr 2027/ });
  const r3 = await dialogRect(profile, profile.getByRole('heading', { name: 'Where the allowances come from' }), rows, 2);
  await highlight(page, april, undefined, { offset: 1 });
  await shot(page, 'leave-admin/add-an-hours-change-by-hand-3', { rect: r3 });
  const r4 = await dialogRect(profile, lines.getByRole('row').first(), lines.getByRole('row').filter({ hasText: /^Bank holiday allowance rounded/ }));
  await highlightBoth(page, first.first(), first.last(), undefined, { offset: 1 });
  await shot(page, 'leave-admin/add-an-hours-change-by-hand-4', { rect: r4 });
});

test('make-a-leave-adjustment: Sophie Brennan’s carry-over from 2026', async ({ asPersona, phone }) => {
  const page = await morgan(asPersona);
  const profile = await openProfile(page, 'Sophie Brennan', 'Pay & time off');
  const adjust = profile.getByRole('link', { name: 'Adjust…' });
  await adjust.scrollIntoViewIfNeeded();
  await adjust.click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText('Adjust leave — Sophie Brennan')).toBeVisible();
  await page.setViewportSize(TALL);
  await dialog.getByLabel('Leave year').selectOption({ label: 'Starting 1 Jan 2027' });
  await dialog.getByLabel('Account').selectOption({ label: 'Annual leave' });
  await dialog.getByLabel('Hours').fill('15:00');
  await dialog.getByLabel('Reason').fill('carried over from FindMyShift 2026');
  await blur(page);
  await highlightBoth(page, dialog.locator('label[for="id_hours"]'), dialog.getByLabel('Reason'), '4', CLEAR);
  await shot(page, 'leave-admin/make-a-leave-adjustment-1', { rect: await aroundDialog(dialog) });
  await reloads(page, () => dialog.getByRole('button', { name: 'Add adjustment' }).click());

  // Sophie sees the line, and its reason, on My leave.
  const sophie = await phone('employee', 'sc');
  await sophie.goto('/time-off/mine/');
  const line = sophie.locator('section.statement table').first().getByRole('row', { name: /carried over from FindMyShift 2026/ });
  await expect(line).toContainText('15 h');
  await line.scrollIntoViewIfNeeded();
  await sophie.evaluate(() => window.scrollBy(0, 160));
  await highlight(sophie, line, undefined, { offset: 1 });
  await shot(sophie, 'leave-admin/make-a-leave-adjustment-2');
});

test('add-bank-holidays: the England and Wales bank holidays for 2028', async ({ asPersona }) => {
  // gov.uk's published list for England and Wales, 2028.
  const days: [string, string][] = [
    ['2028-01-03', "New Year's Day (substitute day)"],
    ['2028-04-14', 'Good Friday'],
    ['2028-04-17', 'Easter Monday'],
    ['2028-05-01', 'Early May bank holiday'],
    ['2028-05-29', 'Spring bank holiday'],
    ['2028-08-28', 'Summer bank holiday'],
    ['2028-12-25', 'Christmas Day'],
    ['2028-12-26', 'Boxing Day'],
  ];
  const page = await morgan(asPersona);
  await page.goto('/time-off/bank-holidays/');
  await reloads(page, () => page.getByRole('link', { name: 'Next year' }).click());
  await expect(page.getByText('No bank holidays are listed for 2028.')).toBeVisible();
  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Add a bank holiday' }) });
  await form.getByLabel('Day').fill(days[0][0]);
  await form.getByLabel('Name').fill(days[0][1]);
  await blur(page);
  const main = (await page.locator('main').boundingBox())!;
  const r1 = { ...(await spanRect(page, page.locator('main form.filters'), form, 20)), x: main.x, width: main.width };
  await highlight(page, page.getByRole('link', { name: 'Next year' }), '2', { offset: 2, side: 'right' });
  await highlightBoth(page, form.getByLabel('Day'), form.getByLabel('Name'), '3', { offset: 2, side: 'right' });
  await shot(page, 'leave-admin/add-bank-holidays-1', { rect: r1 });

  await page.setViewportSize(DESKTOP);
  for (const [day, name] of days) {
    await form.getByLabel('Day').fill(day);
    await form.getByLabel('Name').fill(name);
    await reloads(page, () => form.getByRole('button', { name: 'Add bank holiday' }).click());
    await expect(page.locator('main table').getByText(name, { exact: true })).toBeVisible();
  }
  const table = page.locator('main table');
  await expect(table.locator('tbody tr')).toHaveCount(8);
  const r2 = await spanRect(page, page.locator('main form.filters'), table, 12);
  await highlight(page, table.locator('tbody'), undefined, { offset: 1 });
  await shot(page, 'leave-admin/add-bank-holidays-2', { rect: r2 });

  // The Health card no longer lists 2028.
  await page.setViewportSize(DESKTOP);
  await page.goto('/staff/');
  await expect(healthItem(page, 'Bank holidays not entered')).not.toContainText('2028');

  // Add for everyone, on a 2027 day with a written rota in the weeks before:
  // the dialog only, nothing is booked.
  await page.goto('/time-off/bank-holidays/');
  const goodFriday = page.locator('main table tbody tr', { hasText: 'Good Friday' });
  await goodFriday.getByRole('link', { name: 'Add for everyone' }).click();
  const everyone = page.locator('.dialog');
  await expect(everyone.getByRole('button', { name: 'Add bank holiday for everyone ticked' })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 2400 });
  await blur(page);
  await shot(page, 'leave-admin/add-bank-holidays-3', { rect: await aroundDialog(everyone) });
});

test('set-a-blackout: Reception, the week the new phones go in', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  await page.setViewportSize(TALL);
  await page.goto('/time-off/blackouts/');
  await page.getByRole('link', { name: 'Add blackout +' }).click();
  const dialog = page.locator('.dialog');
  await expect(dialog.locator('#dialog-title')).toHaveText('Add blackout');
  await dialog.getByLabel('First day').fill('2027-05-17');
  await dialog.getByLabel('Last day').fill('2027-05-21');
  await dialog.getByRole('checkbox', { name: 'Reception', exact: true }).check();
  await dialog.getByLabel('Note').fill('New phone system goes live');
  await blur(page);
  const teams = dialog.locator('fieldset');
  // Tightly packed ticks: a close outline, the badge at the far right.
  await highlight(page, dialog.getByRole('checkbox', { name: 'Reception', exact: true }).locator('xpath=ancestor::label[1]'), '3', { offset: 1, side: 'right' });
  await shot(page, 'leave-admin/set-a-blackout-1', { rect: await aroundDialog(dialog) });
  await expect(teams).toBeVisible();
  await reloads(page, () => dialog.getByRole('button', { name: 'Add blackout' }).click());

  await page.setViewportSize(DESKTOP);
  await expect(page).toHaveURL(/\/time-off\/blackouts\/$/);
  const table = page.locator('main table');
  const row = table.getByRole('row', { name: /17 May 2027/ });
  await expect(row).toContainText('Reception');
  const r2 = await spanRect(page, page.locator('main p.muted'), table, 12);
  await highlight(page, row, undefined, { offset: 1 });
  await shot(page, 'leave-admin/set-a-blackout-2', { rect: r2 });

  // What Sophie, a receptionist, sees when she asks for a day that week.
  const sophie = await asPersona('employee', 'sc');
  await sophie.goto('/time-off/request/');
  await sophie.getByLabel('Type of time off').selectOption({ label: 'Holiday' });
  await sophie.getByLabel('First day off').fill('2027-05-18');
  await reloads(sophie, () => sophie.getByLabel('Last day off').fill('2027-05-18'));
  const refused = sophie.getByText('Leave cannot be requested on one of these days (a blackout period)');
  await expect(refused).toBeVisible();
  await expect(sophie.getByRole('button', { name: 'Send request' })).toHaveCount(0);
  const r3 = await spanRect(sophie, refused, sophie.getByText(/^Balance before/), 12);
  await highlight(sophie, refused, undefined, { offset: 2 });
  await shot(sophie, 'leave-admin/set-a-blackout-3', { rect: r3 });
});

test('grant-team-manager-permission: Elena Fischer for Admin/Secretarial', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  const profile = await openProfile(page, 'Elena Fischer');
  const link = profile.getByRole('link', { name: 'Permissions' });
  await page.setViewportSize(TALL);
  await highlight(page, link, '2', CLEAR);
  await shot(page, 'leave-admin/grant-team-manager-permission-1', { rect: await aroundDialog(profile) });

  await link.click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText('Permissions — Elena Fischer')).toBeVisible();
  const tick = dialog.getByRole('checkbox', { name: 'Admin/Secretarial', exact: true });
  await tick.check();
  // The dialog posts in place and redraws itself with "Saved.".
  await dialog.getByRole('button', { name: 'Update permissions' }).click();
  await expect(dialog.getByText('Saved.')).toBeVisible();
  await expect(tick).toBeChecked();
  await blur(page);
  await highlightBoth(page, tick, dialog.getByText('Admin/Secretarial', { exact: true }), '3', { offset: 0, side: 'right' });
  await highlight(page, dialog.getByText('Saved.'), undefined, { offset: 2 });
  await shot(page, 'leave-admin/grant-team-manager-permission-2', { rect: await aroundDialog(dialog) });

  // An all-teams manager's dialog: set in Practice HR, no team ticks. Rosa is
  // an all-teams manager from her sign-in, when Practice HR says so.
  await asPersona('allteams', 'sc');
  await page.setViewportSize(DESKTOP);
  const rosa = await openProfile(page, 'Rosa Delgado');
  await rosa.getByRole('link', { name: 'Permissions' }).click();
  const rosaDialog = page.locator('.dialog');
  const line = rosaDialog.getByText(/all teams, set in Practice HR/);
  await expect(line).toBeVisible();
  await page.setViewportSize(TALL);
  await highlight(page, line.locator('xpath=ancestor-or-self::p[1]'), undefined, { offset: 2 });
  await shot(page, 'leave-admin/grant-team-manager-permission-3', { clip: rosaDialog });
});
