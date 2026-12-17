import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { highlight, highlightBoth, shot, spanRect } from '../helpers';
import { resetApps, runSync, stopApps } from '../apps';
import {
  STARTER, adminSaves, fillEmployee, fillEmployment, fillPattern, fillUsualTerms, openEmployment, reloads, setUpStarter,
  type AsPersona,
} from '../hr-admin';

// Practice HR's admin, as Jo Whitaker (HR admin). The new person is Bethan Lloyd,
// a receptionist who starts on Monday 15 March 2027: no seed holds her, so each
// test that needs her makes her through the admin's own forms. Every test starts
// from the snapshot and none depends on another.
test.beforeEach(async () => {
  test.setTimeout(120_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

const WIDTH = 1280;
// The employment page's tables are wide: at 1280 the contract type box shows only "Re…".
const WIDE = 1600;

/** Jo in Practice HR's admin. */
async function jo(asPersona: AsPersona, width = WIDTH): Promise<Page> {
  const page = await asPersona('hr', 'hr');
  await page.setViewportSize({ width, height: 800 });
  return page;
}

/** Hides the admin's menu, which opens at this width, so the tables get the room. */
async function hideMenu(page: Page): Promise<void> {
  const menu = page.getByRole('link', { name: /Working patterns$/ });
  if (await menu.isVisible()) await page.getByText('dock_to_right', { exact: true }).click();
  await expect(menu).toBeHidden();
}

/** Moves focus out of the form, so no box shows a focus ring or a selection. */
const blur = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

/** The nearest element holding both of two fields: one inline row of the employment page. */
const rowOf = (page: Page, first: string, last: string) =>
  page.locator(`#${first}`).locator(`xpath=ancestor::*[.//*[@id="${last}"]][1]`);
const positionRow = (page: Page, n = 0) => rowOf(page, `id_positions-${n}-title`, `id_positions-${n}-to_date`);
const contractRow = (page: Page, n = 0) => rowOf(page, `id_contracts-${n}-contract_type`, `id_contracts-${n}-notes`);

test('add-a-new-employee: Bethan Lloyd, then Shift Central', async ({ asPersona }) => {
  const page = await jo(asPersona);

  // Before you start: the contract type's usual leave terms (Going live step 1).
  // With them set, a new contract needs nothing entered for its leave.
  await fillUsualTerms(page);
  await blur(page);
  const r1 = await spanRect(page, page.locator('#id_name'), page.getByRole('link', { name: 'Add another Step' }).first(), 16);
  await highlight(page, page.locator('#id_leave_base'), undefined, { offset: 2 });
  await shot(page, 'people/add-a-new-employee-1', { rect: { ...r1, x: 0, width: WIDTH } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was changed successfully')).toBeVisible();

  // The record.
  await fillEmployee(page);
  await blur(page);
  const r2 = await spanRect(page, page.locator('#id_first_name'), page.locator('#id_invite_to'), 24);
  await highlightBoth(page, page.getByText('Create a login account', { exact: true }), page.locator('#id_create_login'), '3', { offset: 2 });
  await shot(page, 'people/add-a-new-employee-2', { rect: { ...r2, x: 0, width: WIDTH } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was added successfully')).toBeVisible();

  // The employment.
  await page.setViewportSize({ width: WIDE, height: 800 });
  await fillEmployment(page);
  await hideMenu(page);
  await blur(page);
  const r3 = await spanRect(page, page.locator('#id_employee'), page.getByRole('link', { name: 'Add another Contract' }), 24);
  await highlight(page, positionRow(page), '5', { offset: 2 });
  await highlight(page, contractRow(page), '6', { offset: 2 });
  await shot(page, 'people/add-a-new-employee-3', { rect: { ...r3, x: 0, width: WIDE } });
  await page.setViewportSize({ width: WIDE, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was added successfully')).toBeVisible();

  // The contract took the type's usual terms: nothing to change.
  await openEmployment(page, STARTER.name);
  await hideMenu(page);
  const terms = page.getByRole('link', { name: 'Change leave terms' });
  await expect(terms.locator('xpath=ancestor::td[1]')).toContainText('Usual for Reception: 22 days');
  const r4 = await spanRect(page, page.locator('th', { hasText: 'Contract type' }).first(), contractRow(page), 16);
  await highlight(page, terms.locator('xpath=ancestor::td[1]'), '8', { offset: 0 });
  await shot(page, 'people/add-a-new-employee-4', { rect: { ...r4, x: 0, width: WIDE } });
  await page.setViewportSize({ width: WIDTH, height: 800 });

  // Working pattern.
  await fillPattern(page);
  await blur(page);
  const r5 = await spanRect(page, page.locator('#id_employment'), page.locator('#id_days-6-am_units'), 16);
  await highlightBoth(page, page.locator('#id_days-1-weekday'), page.locator('#id_days-3-pm_units'), '10', { offset: 2 });
  await shot(page, 'people/add-a-new-employee-5', { rect: { ...r5, x: 0, width: WIDTH } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was added successfully')).toBeVisible();

  // What happens next in Shift Central: the next read of Practice HR.
  await runSync();
  const sc = await asPersona('hr', 'sc');
  await sc.goto('/staff/allowances/');
  const toCheck = sc.locator('main table').first();
  const row2027 = toCheck.getByRole('row', { name: /Bethan Lloyd 2027/ });
  await expect(row2027).toContainText('worked out, not yet checked');
  await expect(row2027).toContainText('22 days (no complete years on 1 Jan 2027) × 22.5 h ÷ 5 = 99 h');
  const r6 = await spanRect(sc, sc.getByRole('heading', { name: 'Allowances to check' }), sc.getByRole('button', { name: /Confirm all shown/ }), 12);
  await highlight(sc, row2027.getByText('worked out, not yet checked'), undefined, { offset: 2 });
  await shot(sc, 'people/add-a-new-employee-6', { rect: r6 });
  // She is under Staff > Starting, in Reception: the feed sends a starter's position as of their first day.
  await sc.goto('/staff/?show=starting');
  await expect(sc.locator('main table').getByRole('row', { name: /Bethan Lloyd/ })).toContainText('Reception');
});

test('set-up-a-starter-before-day-one: Bethan, invited at home', async ({ asPersona, phone }) => {
  const page = await jo(asPersona);
  await fillEmployee(page, { personal: true });
  await blur(page);
  const r1 = await spanRect(page, page.locator('#id_work_email'), page.locator('#id_invite_to'), 24);
  await highlightBoth(page, page.getByText('Send the invitation to', { exact: true }), page.locator('#id_invite_to'), '1', { offset: 2 });
  await shot(page, 'people/set-up-a-starter-before-day-one-1', { rect: { ...r1, x: 0, width: WIDTH } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was added successfully')).toBeVisible();
  await fillEmployment(page);
  await adminSaves(page);
  await expect(page.getByText('was added successfully')).toBeVisible();

  // Compliance > Starters and leavers.
  await page.goto('/onboarding/all/');
  const row = page.locator('main table.list').getByRole('row', { name: /Bethan Lloyd/ });
  await expect(row).toContainText('Starts 15 Mar 2027');
  const r2 = await spanRect(page, page.locator('main .page-head'), page.locator('main section.card').first());
  await highlight(page, row, undefined, { offset: 1 });
  await shot(page, 'people/set-up-a-starter-before-day-one-2', { rect: r2 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await row.getByRole('link', { name: 'Bethan Lloyd' }).click();
  await expect(page.getByRole('heading', { name: 'Starter checklist: Bethan Lloyd' })).toBeVisible();
  const items = page.locator('main section.card', { has: page.getByRole('heading', { name: 'Items' }) });
  const r3 = await spanRect(page, page.locator('main .page-head'), items);
  await shot(page, 'people/set-up-a-starter-before-day-one-3', { rect: r3 });

  // What Bethan sees on her phone before her first day.
  const bethan = await phone('starter', 'hr');
  await bethan.addInitScript(() => localStorage.setItem('rota-passkey-snooze', '99999999999999'));
  await bethan.goto('/people/me/');
  await expect(bethan).toHaveURL(/\/onboarding\/$/);
  await expect(bethan.getByText('Welcome. You start on Monday 15 March.')).toBeVisible();
  await shot(bethan, 'people/set-up-a-starter-before-day-one-4');

  // Rosa's To do: her jobs for the starter, before Bethan is on her team.
  const rosa = await asPersona('allteams', 'hr');
  await rosa.addInitScript(() => localStorage.setItem('rota-passkey-snooze', '99999999999999'));
  await rosa.goto('/people/team/');
  const todo = rosa.locator('main section.card', { has: rosa.getByRole('heading', { name: 'To do', exact: true }) });
  await expect(todo).toContainText('Bethan Lloyd (starter)');
});

test('change-hours-or-working-pattern: Liam to 37.5 hours from 1 April', async ({ asPersona }) => {
  const page = await jo(asPersona, WIDE);
  await openEmployment(page, 'Liam Doyle');
  await hideMenu(page);
  await page.locator('#id_contracts-0-to_date').fill('31/03/2027');
  await page.getByRole('link', { name: 'Add another Contract' }).click();
  await page.locator('#id_contracts-1-contract_type').selectOption({ label: 'Reception' });
  await page.locator('#id_contracts-1-basis').selectOption({ label: 'Permanent' });
  await page.locator('#id_contracts-1-from_date').fill('01/04/2027');
  await page.locator('#id_contracts-1-weekly_amount').fill('37.5');
  await blur(page);
  const r1 = await spanRect(page, page.locator('th', { hasText: 'Contract type' }).first(), page.getByRole('link', { name: 'Add another Contract' }), 16);
  await highlight(page, page.locator('#id_contracts-0-to_date'), '2', { offset: 2 });
  await highlight(page, contractRow(page, 1), '3', { offset: 2 });
  await shot(page, 'people/change-hours-or-working-pattern-1', { rect: { ...r1, x: 0, width: WIDE } });
  await page.setViewportSize({ width: WIDE, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was changed successfully')).toBeVisible();

  await openEmployment(page, 'Liam Doyle');
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await fillPattern(page, '01/04/2027', [0, 1, 2, 3, 4]);
  await blur(page);
  const r2 = await spanRect(page, page.locator('#id_employment'), page.locator('#id_days-6-am_units'), 16);
  await highlight(page, page.locator('#id_effective_from'), '5', { offset: 2 });
  await shot(page, 'people/change-hours-or-working-pattern-2', { rect: { ...r2, x: 0, width: WIDTH } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was added successfully')).toBeVisible();

  await runSync();
  const sc = await asPersona('hr', 'sc');
  await sc.goto('/staff/allowances/');
  // Liam's allowances were typed in, so Shift Central asks for the hours change rather than working one out.
  const liam = sc.locator('main table').first().getByRole('row', { name: /Liam Doyle 2027/ });
  await expect(liam).toContainText('hours changed on 1 April; add the hours change');
  const r3 = await spanRect(sc, sc.getByRole('heading', { name: 'Allowances to check' }), sc.locator('main table').first(), 12);
  await highlight(sc, liam.getByRole('link', { name: /Add hours change/ }), undefined, { offset: 2 });
  await shot(sc, 'people/change-hours-or-working-pattern-3', { rect: r3 });
});

test('change-someones-line-manager: Marcus to Dev from 1 April', async ({ asPersona }) => {
  const page = await jo(asPersona, WIDE);
  await openEmployment(page, 'Marcus Bell');
  await hideMenu(page);
  await page.locator('#id_positions-0-to_date').fill('31/03/2027');
  await blur(page);
  const r0 = await spanRect(page, page.locator('th', { hasText: 'Title' }).first(), page.getByRole('link', { name: 'Add another Position' }), 16);
  await highlight(page, page.locator('#id_positions-0-to_date'), '2', { offset: 2 });
  await shot(page, 'people/change-someones-line-manager-1', { rect: { ...r0, x: 0, width: WIDE } });
  await page.setViewportSize({ width: WIDE, height: 800 });
  // The old position must be saved as ended before the new primary one is added.
  await reloads(page, () => page.locator('button[name="_continue"]').click());
  await expect(page.getByText('was changed successfully')).toBeVisible();
  await page.getByRole('link', { name: 'Add another Position' }).click();
  await page.locator('#id_positions-1-title').selectOption({ label: 'Medical Secretary' });
  await page.locator('#id_positions-1-team').selectOption({ label: 'Admin/Secretarial' });
  await page.locator('#id_positions-1-line_manager').selectOption({ label: 'Dev Anand' });
  await page.locator('#id_positions-1-primary').check();
  await page.locator('#id_positions-1-from_date').fill('01/04/2027');
  await blur(page);
  const r1 = await spanRect(page, page.locator('th', { hasText: 'Title' }).first(), page.getByRole('link', { name: 'Add another Position' }), 16);
  await highlight(page, positionRow(page, 1), '4', { offset: 2 });
  await shot(page, 'people/change-someones-line-manager-2', { rect: { ...r1, x: 0, width: WIDE } });
  await page.setViewportSize({ width: WIDE, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was changed successfully')).toBeVisible();
  await openEmployment(page, 'Marcus Bell');
  const r2 = await spanRect(page, page.locator('th', { hasText: 'Title' }).first(), page.getByRole('link', { name: 'Add another Position' }), 16);
  await shot(page, 'people/change-someones-line-manager-3', { rect: { ...r2, x: 0, width: WIDE } });
});

test('enter-a-sick-pay-scheme: Sophie Brennan', async ({ asPersona }) => {
  const page = await jo(asPersona, WIDE);
  await openEmployment(page, 'Sophie Brennan');
  await hideMenu(page);
  const change = contractRow(page).getByRole('link', { name: 'Change sick pay' });
  const r1 = await spanRect(page, page.locator('th', { hasText: 'Contract type' }).first(), contractRow(page), 16);
  await highlight(page, change.locator('xpath=ancestor::td[1]'), '2', { offset: 0 });
  await shot(page, 'people/enter-a-sick-pay-scheme-1', { rect: { ...r1, x: 0, width: WIDE } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await change.click();
  const add = page.getByRole('link', { name: 'Add another Step' }).last();
  for (const [n, [years, full, half]] of [[0, 1, 1], [1, 2, 2], [5, 6, 6]].entries()) {
    await add.click();
    await page.locator(`#id_sick_pay_steps-${n}-after_years`).fill(String(years));
    await page.locator(`#id_sick_pay_steps-${n}-full_months`).fill(String(full));
    await page.locator(`#id_sick_pay_steps-${n}-half_months`).fill(String(half));
  }
  await blur(page);
  const r2 = await spanRect(page, page.getByText('Sick pay: months on full pay', { exact: false }), add, 16);
  // The first row's three boxes: an outline round the whole row would leave no room for the badge.
  await highlightBoth(page, page.locator('#id_sick_pay_steps-0-after_years'), page.locator('#id_sick_pay_steps-0-half_months'), '3', { offset: 2 });
  await shot(page, 'people/enter-a-sick-pay-scheme-2', { rect: { ...r2, x: 0, width: WIDTH } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await adminSaves(page);
  await page.setViewportSize({ width: WIDE, height: 800 });
  await expect(contractRow(page)).toContainText('From 0 years: 1 month full pay');
  const r3 = await spanRect(page, page.locator('th', { hasText: 'Contract type' }).first(), contractRow(page), 16);
  await highlight(page, change.locator('xpath=ancestor::td[1]'), undefined, { offset: 0 });
  await shot(page, 'people/enter-a-sick-pay-scheme-3', { rect: { ...r3, x: 0, width: WIDE } });
});

test('correct-a-mistake: Bethan entered in the wrong team', async ({ asPersona }) => {
  await setUpStarter(asPersona, { team: 'Admin/Secretarial', recordOnly: true });
  const page = await jo(asPersona, WIDE);
  await openEmployment(page, STARTER.name);
  await hideMenu(page);
  const fix = positionRow(page).getByRole('link', { name: 'Correct a mistake' });
  const r1 = await spanRect(page, page.locator('th', { hasText: 'Title' }).first(), positionRow(page), 16);
  // The badge at the right: at the left it would sit on the link's first letter.
  await highlight(page, fix, '2', { offset: 2, side: 'right' });
  await shot(page, 'people/correct-a-mistake-1', { rect: { ...r1, x: 0, width: WIDE } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await fix.click();
  await page.getByLabel('Team').selectOption({ label: 'Reception' });
  await page.locator('#id_confirm').check();
  await blur(page);
  const r2 = await spanRect(page, page.getByText(/^Use this only where/), page.getByRole('button', { name: 'Save the correction' }), 16);
  await highlightBoth(page, page.locator('#id_confirm'), page.getByText('This corrects a mistake in what was entered'), '4', { offset: 2, side: 'right' });
  await shot(page, 'people/correct-a-mistake-2', { rect: { ...r2, x: 0, width: WIDTH } });
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await reloads(page, () => page.getByRole('button', { name: 'Save the correction' }).click());
  const done = page.getByText('Bethan Lloyd: Team corrected from Admin/Secretarial to Reception.');
  await expect(done).toBeVisible();
  await page.setViewportSize({ width: WIDE, height: 800 });
  const r3 = await spanRect(page, done, positionRow(page), 16);
  await highlight(page, done, undefined, { offset: 2 });
  await shot(page, 'people/correct-a-mistake-3', { rect: { ...r3, x: 0, width: WIDE } });
});

test('record-a-leaver-and-work-the-checklist: Owen Pryce leaves on 5 March', async ({ asPersona }) => {
  const page = await jo(asPersona, WIDE);
  await openEmployment(page, 'Owen Pryce');
  await hideMenu(page);
  await page.locator('#id_end_date').fill('05/03/2027');
  await page.locator('#id_leaving_reason').selectOption({ label: 'Resigned' });
  await page.locator('#id_positions-0-to_date').fill('05/03/2027');
  await page.locator('#id_contracts-0-to_date').fill('05/03/2027');
  await blur(page);
  const r1 = await spanRect(page, page.locator('#id_start_date'), contractRow(page), 16);
  await highlightBoth(page, page.locator('#id_end_date'), page.locator('#id_leaving_reason'), '2', { offset: 2 });
  await highlight(page, page.locator('#id_positions-0-to_date'), '3', { offset: 2 });
  await highlight(page, page.locator('#id_contracts-0-to_date'), '3', { offset: 2 });
  await shot(page, 'people/record-a-leaver-and-work-the-checklist-1', { rect: { ...r1, x: 0, width: WIDE } });
  await page.setViewportSize({ width: WIDE, height: 800 });
  await adminSaves(page);
  await expect(page.getByText('was changed successfully')).toBeVisible();

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await page.goto('/onboarding/all/');
  const row = page.locator('main table.list').getByRole('row', { name: /Owen Pryce/ });
  await expect(row).toContainText('Leaves 5 Mar 2027');
  const r2 = await spanRect(page, page.locator('main .page-head'), page.locator('main section.card').first());
  await highlight(page, row.getByRole('link', { name: 'Owen Pryce' }), '5', { offset: 2, side: 'right' });
  await shot(page, 'people/record-a-leaver-and-work-the-checklist-2', { rect: r2 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await row.getByRole('link', { name: 'Owen Pryce' }).click();
  const items = page.locator('main section.card', { has: page.getByRole('heading', { name: 'Items' }) });
  const handover = items.getByRole('row', { name: /Handover completed/ });
  await handover.getByPlaceholder('Note (optional)').fill('Handed over to Grace on 4 March');
  const equipment = items.getByRole('row', { name: /Equipment returned/ });
  await equipment.getByPlaceholder('Why not').fill('No practice equipment issued');
  await blur(page);
  const r3 = await spanRect(page, page.locator('main .page-head'), items);
  await highlight(page, handover.getByRole('button', { name: 'Done' }), '6', { offset: 2 });
  await highlight(page, equipment.getByRole('button', { name: 'Not needed' }), '7', { offset: 2 });
  await shot(page, 'people/record-a-leaver-and-work-the-checklist-3', { rect: r3 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await reloads(page, () => handover.getByRole('button', { name: 'Done' }).click());
  await expect(page.locator('.flashes .flash').first()).toHaveText('Handover completed: done.');
  await equipment.getByPlaceholder('Why not').fill('No practice equipment issued'); // the page reloaded
  await reloads(page, () => equipment.getByRole('button', { name: 'Not needed' }).click());
  await expect(page.locator('.flashes .flash').first()).toHaveText('Equipment returned: not needed.');
  // From the heading down: the offer to add a passkey sits between the message and the checklist.
  const r4 = await spanRect(page, page.locator('main .page-head'), items);
  await highlight(page, items.getByRole('row', { name: /Equipment returned/ }), undefined, { offset: 1 });
  await shot(page, 'people/record-a-leaver-and-work-the-checklist-4', { rect: r4 });

  // Shift Central, after its next read of Practice HR.
  await runSync();
  const sc = await asPersona('hr', 'sc');
  await sc.goto('/staff/');
  const leaving = sc.locator('.health-item', { hasText: 'Leaving in the next 30 days' });
  await expect(leaving).toContainText('Owen Pryce (5 Mar');
  const r5 = await spanRect(sc, sc.locator('section.health'), sc.locator('section.health'), 8);
  await highlight(sc, leaving, undefined, { offset: 2 });
  await shot(sc, 'people/record-a-leaver-and-work-the-checklist-5', { rect: r5 });
});
