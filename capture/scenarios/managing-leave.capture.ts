import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { highlight, highlightBoth, shot, spanRect } from '../helpers';
import { appShell, resetApps, runSync, stopApps } from '../apps';
import { PERSONAS } from '../personas';

// Fiona Marsh (linemanager) is the team manager of Nursing: Grace Tanaka
// (30 h, Monday to Thursday) and Owen Pryce (22.5 h, Monday, Tuesday, Thursday).
// The seed gives Nursing no waiting request, so Grace (nurse) asks in each test
// that needs one. Every test starts from the snapshot and makes its own state.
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

/** Runs an action that makes the page load again, and waits for the new page. */
async function reloads(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), action()]);
}

/** Grace asks for whole days of Holiday on the request page, as staff do. */
async function graceRequests(page: Page, first: string, last: string, note: string): Promise<void> {
  await page.goto('/time-off/request/');
  await page.getByLabel('Type of time off').selectOption({ label: 'Holiday' });
  await page.getByLabel('First day off').fill(first);
  await reloads(page, () => page.getByLabel('Last day off').fill(last));
  await expect(page.locator('.preview-table')).toBeVisible();
  await page.getByLabel('Note for your manager').fill(note);
  await reloads(page, () => page.getByRole('button', { name: 'Send request' }).click());
  await expect(page).toHaveURL(/\/time-off\/mine\/$/);
}

type Booking = { person: string; type: string; first: string; last: string };

/** Opens Add time off + on the Time off list and fills it in; returns the dialog
 *  once its preview is drawn for these dates. */
async function fillAddTimeOff(page: Page, b: Booking, expectText?: string): Promise<Locator> {
  await page.setViewportSize(TALL);
  await page.goto('/time-off/');
  await page.getByRole('link', { name: 'Add time off +' }).click();
  const dialog = page.locator('.dialog');
  await dialog.getByLabel('Staff member').selectOption({ label: b.person });
  await dialog.getByLabel('Type of time off').selectOption({ label: b.type });
  await dialog.getByLabel('First day off').fill(b.first);
  await dialog.getByLabel('Last day off').fill(b.last);
  await dialog.getByLabel('Last day off').blur();
  await expect(dialog.locator('.preview-table')).toBeVisible();
  if (expectText) await expect(dialog).toContainText(expectText);
  return dialog;
}

/** A manager's booking through the dialog, saved. */
async function addTimeOff(page: Page, b: Booking, expectText?: string): Promise<void> {
  const dialog = await fillAddTimeOff(page, b, expectText);
  await reloads(page, () => dialog.getByRole('button', { name: /^(Add time off|Extend the existing entry)$/ }).click());
  await page.setViewportSize(DESKTOP);
}

/** Grace's contract gets a sick pay scheme in Practice HR (the People guide's
 *  example), then Shift Central reads it, as the 15-minute sync does. */
async function giveGraceSickPay(): Promise<void> {
  appShell(
    'practice-hr',
    [
      'import os',
      'from decimal import Decimal',
      'from people.models import Contract, ContractSickPayStep',
      'c = Contract.objects.get(employment__employee__work_email__iexact=os.environ["SCHEME_EMAIL"], to_date__isnull=True)',
      'for years, full, half in [(0, 1, 1), (1, 2, 2), (5, 6, 6)]:',
      '    ContractSickPayStep.objects.update_or_create(contract=c, after_years=years, defaults={"full_months": Decimal(full), "half_months": Decimal(half)})',
      'print(c.sick_pay_steps.count())',
    ].join('\n'),
    { SCHEME_EMAIL: PERSONAS.nurse.email },
  );
  await runSync();
}

/** Grace's shifts for the week of 22 February (Monday to Thursday, 8:30 to 17:00).
 *  The seed writes a rota only from this week on; a real practice has last
 *  week's too, so her sick day there is costed from the rota. */
function graceRotaLastWeek(): void {
  appShell(
    'shift-central',
    [
      'import os',
      'from datetime import date, time, timedelta',
      'from accounts.models import User',
      'from people.models import Department, Person',
      'from shifts.services import entries',
      'actor = User.objects.get(email="seed-demo@shift-central.invalid")',
      'p = Person.objects.get(email__iexact=os.environ["ROTA_EMAIL"])',
      'dept = Department.objects.get(name="Nursing").pk',
      'for i in range(4):',
      '    entries.set_cell(actor, p, date(2027, 2, 22) + timedelta(days=i), [{"kind": "shift", "start": time(8, 30), "finish": time(17, 0), "break_minutes": 60, "department": dept}])',
      'print("ok")',
    ].join('\n'),
    { ROTA_EMAIL: PERSONAS.nurse.email },
  );
}

/** Nothing focused, so no date box shows a selected part. */
const blur = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

/** The Time off list for Nursing only, whole table in the picture. */
async function nursingList(page: Page) {
  await page.setViewportSize(DESKTOP);
  await page.goto('/time-off/?team=Nursing');
  const table = timeOffTable(page);
  return { table, rect: await spanRect(page, table, table) };
}

const timeOffTable = (page: Page) => page.locator('main table').last();
const row = (page: Page, name: RegExp) => timeOffTable(page).getByRole('row', { name });

test('approve-or-decline-leave: the waiting list and the Decide dialog', async ({ asPersona }) => {
  // Owen is off on Thursday 25 March already, so the dialog lists him as also off.
  const fiona = await asPersona('linemanager', 'sc');
  await addTimeOff(fiona, { person: 'Owen Pryce', type: 'Holiday', first: '2027-03-25', last: '2027-03-25' });
  const grace = await asPersona('nurse', 'sc');
  await graceRequests(grace, '2027-03-22', '2027-03-25', 'My sister’s wedding.');

  await fiona.goto('/time-off/approve/');
  const list = fiona.locator('main table');
  const decide = list.getByRole('link', { name: 'Decide' });
  const rect1 = await spanRect(fiona, list, list);
  await highlight(fiona, decide, '2', { side: 'right' });
  await shot(fiona, 'managing-leave/approve-or-decline-leave-1', { rect: rect1 });

  await fiona.setViewportSize(TALL);
  await decide.click();
  const dialog = fiona.locator('.dialog');
  await expect(dialog.getByText('Also off in Nursing on those days:')).toBeVisible();
  await dialog.getByLabel('Note').fill('Enjoy the wedding.');
  await blur(fiona);
  await highlight(fiona, dialog.getByRole('button', { name: 'Approve', exact: true }), '4', { inside: true });
  await shot(fiona, 'managing-leave/approve-or-decline-leave-2', { clip: dialog });

  await reloads(fiona, () => dialog.getByRole('button', { name: 'Approve', exact: true }).click());
  await expect(fiona.locator('main')).toContainText('Nothing is waiting for approval.');
});

test('book-leave-for-someone: Add time off for Owen', async ({ asPersona }) => {
  const page = await asPersona('linemanager', 'sc');
  // Owen works Monday, Tuesday and Thursday: his Wednesday costs nothing.
  const dialog = await fillAddTimeOff(page, { person: 'Owen Pryce', type: 'Holiday', first: '2027-03-15', last: '2027-03-18' });
  await dialog.locator('details.advanced summary').click();
  await dialog.getByLabel('Manager notes').fill('Asked for at his review.');
  await blur(page);
  await highlight(page, dialog.getByRole('button', { name: 'Add time off' }), '6', { inside: true, offset: 1 });
  await shot(page, 'managing-leave/book-leave-for-someone-1', { clip: dialog });

  await reloads(page, () => dialog.getByRole('button', { name: 'Add time off' }).click());
  const { rect } = await nursingList(page);
  const owen = row(page, /Owen Pryce 15 Mar 2027/);
  await expect(owen).toContainText('Approved');
  await highlight(page, owen, undefined, { offset: 1 });
  await shot(page, 'managing-leave/book-leave-for-someone-2', { rect });
});

test('record-sickness: a sickness, then the join-on warning', async ({ asPersona }) => {
  await giveGraceSickPay();
  graceRotaLastWeek();
  const page = await asPersona('linemanager', 'sc');
  // Thursday 25 February: Grace's last working day that week.
  const first = await fillAddTimeOff(
    page,
    { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-02-25', last: '2027-02-25' },
    'Instances in the last six months after this entry: 1',
  );
  await blur(page);
  const preview = first.locator('p.field-help', { hasText: 'Instances in the last six months' });
  await highlightBoth(page, preview, first.locator('.sick-pay-split'), undefined, { offset: 2 });
  await shot(page, 'managing-leave/record-sickness-1', { clip: first });
  await reloads(page, () => first.getByRole('button', { name: 'Add time off' }).click());

  // Off again from Monday 1 March: only her Friday off and the weekend lie between.
  const second = await fillAddTimeOff(
    page,
    { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-03-01', last: '2027-03-03' },
    'This joins on to Sick leave 25 Feb–25 Feb 2027',
  );
  await blur(page);
  await highlight(page, second.locator('fieldset'), undefined, { offset: 2 });
  await shot(page, 'managing-leave/record-sickness-2', { clip: second });

  await reloads(page, () => second.getByRole('button', { name: 'Extend the existing entry' }).click());
  const { rect } = await nursingList(page);
  const grace = row(page, /Grace Tanaka 25 Feb 2027 3 Mar 2027/);
  await expect(grace).toContainText('Sick leave');
  await highlight(page, grace, undefined, { offset: 1 });
  await shot(page, 'managing-leave/record-sickness-3', { rect });
});

test('convert-holiday-to-sickness: Tuesday and Wednesday of a holiday week', async ({ asPersona }) => {
  const page = await asPersona('linemanager', 'sc');
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Holiday', first: '2027-03-01', last: '2027-03-04' });

  await page.setViewportSize(TALL);
  await page.goto('/time-off/?team=Nursing');
  await row(page, /Grace Tanaka 1 Mar 2027 4 Mar 2027/).getByRole('link', { name: 'View' }).click();
  const view = page.locator('.dialog');
  const link = view.getByRole('link', { name: 'Convert days to sickness…' });
  await expect(link).toBeVisible();
  await highlight(page, link, '2');
  await shot(page, 'managing-leave/convert-holiday-to-sickness-1', { clip: view });

  await link.click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText('Convert days to sickness')).toBeVisible();
  await dialog.getByLabel('First sick day').fill('2027-03-02');
  await dialog.getByLabel('Last sick day').fill('2027-03-03');
  await dialog.getByLabel('Last sick day').blur();
  await expect(dialog).toContainText('15 h goes back to the allowance.');
  await blur(page);
  await highlight(page, dialog.getByRole('button', { name: 'Convert to sickness' }), '4', { inside: true });
  await shot(page, 'managing-leave/convert-holiday-to-sickness-2', { clip: dialog });

  await reloads(page, () => dialog.getByRole('button', { name: 'Convert to sickness' }).click());
  const { rect } = await nursingList(page);
  await expect(row(page, /Grace Tanaka 2 Mar 2027 3 Mar 2027/)).toContainText('Sick leave');
  await highlightBoth(page, row(page, /Grace Tanaka 4 Mar 2027/), row(page, /Grace Tanaka 1 Mar 2027/), undefined, { offset: 1 });
  await shot(page, 'managing-leave/convert-holiday-to-sickness-3', { rect });
});

test('check-someones-balance: Grace’s statement on her profile', async ({ asPersona }) => {
  await giveGraceSickPay();
  const grace = await asPersona('nurse', 'sc');
  await graceRequests(grace, '2027-03-22', '2027-03-25', 'My sister’s wedding.');

  const page = await asPersona('linemanager', 'sc');
  // Tall enough that the profile dialog does not scroll inside itself.
  await page.setViewportSize({ width: 1280, height: 3200 });
  await page.goto('/staff/');
  await page.getByRole('link', { name: 'Grace Tanaka' }).click();
  const dialog = page.locator('.dialog');
  await dialog.getByRole('link', { name: 'Pay & time off' }).click();
  const statement = dialog.locator('section.statement');
  await expect(statement.locator('section.sick-pay')).toBeVisible();
  const summary = statement.locator('dl.defs');
  const remaining = summary.locator('dt', { hasText: 'Annual leave remaining' });
  const available = summary.locator('dt', { hasText: 'Available to request' });
  const d = (await dialog.boundingBox())!;
  const top = (await statement.locator('form.filters').boundingBox())!;
  const bottom = (await statement.locator('section.sick-pay').boundingBox())!;
  const rect1 = { x: d.x, y: top.y - 6, width: d.width, height: bottom.y + bottom.height + 12 - (top.y - 6) };
  await highlightBoth(page, remaining, available.locator('xpath=following-sibling::dd[1]'), undefined, { offset: 0 });
  await shot(page, 'managing-leave/check-someones-balance-1', { rect: rect1 });

  const lines = statement.locator('table').first();
  await highlight(page, lines.getByRole('row', { name: /Requested/ }), undefined, { offset: 1 });
  await shot(page, 'managing-leave/check-someones-balance-2', { clip: lines });
});

test('act-on-a-sickness-trigger: the third instance, and the sickness summary', async ({ asPersona }) => {
  const page = await asPersona('linemanager', 'sc');
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-01-12', last: '2027-01-12' });
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-02-09', last: '2027-02-10' });
  const dialog = await fillAddTimeOff(
    page,
    { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-03-03', last: '2027-03-03' },
    'Instances in the last six months after this entry: 3 (Trigger 1)',
  );
  await blur(page);
  const add = dialog.getByRole('button', { name: 'Add time off' });
  const rect1 = await spanRect(page, dialog.locator('.preview-table'), add);
  await highlight(page, dialog.locator('p.field-help', { hasText: 'Instances in the last six months' }), undefined, { offset: 2 });
  await shot(page, 'managing-leave/act-on-a-sickness-trigger-1', { rect: rect1 });
  await reloads(page, () => add.click());

  await page.setViewportSize(DESKTOP);
  await page.goto('/reports/sickness/');
  await page.getByLabel('Person').selectOption({ label: 'Grace Tanaka' });
  await reloads(page, () => page.getByRole('button', { name: 'Refresh' }).click());
  const entries = page.locator('section.report-block').last();
  await expect(entries.locator('tbody tr')).toHaveCount(3);
  const people = page.locator('section.report-block').nth(2);
  const rect2 = await spanRect(page, people, entries);
  await highlight(page, entries.locator('table'), undefined, { offset: 2 });
  await shot(page, 'managing-leave/act-on-a-sickness-trigger-2', { rect: rect2 });
});

test('see-whos-off: Who’s in today, the Time off list and the year planner', async ({ asPersona }) => {
  const page = await asPersona('linemanager', 'sc');
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-03-03', last: '2027-03-03' });
  const grace = await asPersona('nurse', 'sc');
  await graceRequests(grace, '2027-03-22', '2027-03-25', 'My sister’s wedding.');

  await page.goto('/rota/today/');
  const off = page.locator('section.today-site', { has: page.getByRole('heading', { name: 'Off' }) });
  await expect(off).toContainText('Grace Tanaka');
  const rect1 = await spanRect(page, page.locator('h2.today-date'), page.locator('.today-board'));
  await highlight(page, off);
  await shot(page, 'managing-leave/see-whos-off-1', { rect: rect1 });

  const { table, rect } = await nursingList(page);
  await expect(row(page, /Grace Tanaka 22 Mar 2027/)).toContainText('Waiting for approval');
  const rect2 = await spanRect(page, page.locator('form.filters'), table, 16);
  await highlight(page, page.locator('form.filters label', { hasText: 'Team' }), undefined, { offset: 2 });
  await shot(page, 'managing-leave/see-whos-off-2', { rect: rect2 });
  void rect;

  await page.setViewportSize(DESKTOP);
  await page.goto('/time-off/planner/?year=2027&team=Nursing');
  const months = page.locator('table.planner tbody tr');
  await expect(months.nth(2)).toContainText('GT');
  const full = await spanRect(page, page.locator('form.filters'), months.nth(3), 8);
  // End on April's bottom edge, with none of May.
  const rect3 = { ...full, height: full.height - 7 };
  await shot(page, 'managing-leave/see-whos-off-3', { rect: rect3 });
});
