import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { highlight, highlightBoth, shot, spanRect } from '../helpers';
import { appShell, resetApps, runSync, stopApps } from '../apps';
import { recordLeaver, type AsPersona } from '../hr-admin';
import { PERSONAS } from '../personas';

// Payroll and reports, as Morgan Ellis (pm), the practice manager and an
// all-teams manager in Shift Central; use-the-reports also as Priya Nair
// (partner), a staff member there. Every test starts from the snapshot and
// makes the state it shows; none depends on another. Mark as sent emails
// nobody, and the captures run with outside network blocked.
test.beforeEach(async () => {
  test.setTimeout(300_000);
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

/** Moves focus out of the form, so no box shows a focus ring or a selection. */
const blur = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

/** Morgan in Shift Central. */
async function morgan(asPersona: AsPersona): Promise<Page> {
  const page = await asPersona('pm', 'sc');
  await page.setViewportSize(DESKTOP);
  return page;
}

type Booking = { person: string; type: string; first: string; last: string };

/** A manager's booking through Time off > Add time off +, saved. */
async function addTimeOff(page: Page, b: Booking): Promise<void> {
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

/** Tomasz Kowal covers Wednesday morning, 8:00 to 13:00, as paid overtime: the
 *  rota cell's own text, as "Mark overtime" types it. */
function tomaszOvertime(): void {
  appShell(
    'shift-central',
    [
      'from datetime import date',
      'from accounts.models import User',
      'from people.models import Person',
      'from shifts.services import entries',
      'actor = User.objects.get(email="seed-demo@shift-central.invalid")',
      'p = Person.objects.get(first_name="Tomasz", last_name="Kowal")',
      'entries.set_cell_text(actor, p, date(2027, 3, 3), "8-1 Reception PMC OT")',
      'print(p.entries.filter(day=date(2027, 3, 3)).values_list("overtime", flat=True)[0])',
    ].join('\n'),
  );
}

/** Jo records Owen Pryce's last day in Practice HR, and Shift Central reads it. */
async function owenLeaves(asPersona: AsPersona, day: string): Promise<void> {
  await recordLeaver(asPersona, 'Owen Pryce', day);
  await runSync();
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

/** Tables with many columns: wide enough that no figure wraps. */
const WIDE = { width: 1600, height: 800 };

/** The month's payroll report. */
async function payroll(page: Page, month: string): Promise<void> {
  await page.setViewportSize(DESKTOP);
  await page.goto(`/reports/payroll/?month=${month}`);
  await expect(page.locator('form.filters')).toBeVisible();
}

const block = (page: Page, heading: string) =>
  page.locator('section.report-block', { has: page.getByRole('heading', { name: heading, exact: true }) });
const topbar = (page: Page) => page.locator('header.topbar');

/** Mark as sent to the bureau, confirmed in its dialog. */
async function markSent(page: Page, label: string): Promise<void> {
  await page.getByRole('link', { name: 'Mark as sent to the bureau' }).click();
  const dialog = page.locator('.dialog');
  await reloads(page, () => dialog.getByRole('button', { name: `Mark ${label} as sent` }).click());
}

test('run-the-monthly-payroll-report: March 2027, then Mark as sent', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  await giveGraceSickPay();
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-03-01', last: '2027-03-02' });
  tomaszOvertime();
  await owenLeaves(asPersona, '31/03/2027');

  await payroll(page, '2027-03');
  const nursing = block(page, 'Nursing');
  await expect(nursing).toContainText('full pay 15 h');
  await expect(nursing).toContainText('Leaves 31 Mar');
  await blur(page);
  const r1 = await spanRect(page, topbar(page), page.locator('main p.field-help').first(), 10);
  await highlight(page, page.locator('form.filters label', { hasText: 'Month' }), '2', { offset: 10 });
  // The top bar has no room above for a number: its two links are outlined only.
  await highlight(page, page.getByRole('link', { name: 'Download Excel' }), undefined, { offset: 2 });
  await highlight(page, page.getByRole('link', { name: 'Mark as sent to the bureau' }), undefined, { offset: 2 });
  await shot(page, 'payroll/run-the-monthly-payroll-report-1', { rect: { ...r1, x: 0, width: DESKTOP.width } });

  await page.setViewportSize(WIDE);
  const grace = nursing.getByRole('row', { name: /Grace Tanaka/ });
  const owen = nursing.getByRole('row', { name: /Owen Pryce/ });
  const r2 = await spanRect(page, nursing.getByRole('heading'), nursing.locator('table'), 10);
  await highlight(page, grace.locator('td').nth(6), undefined, { offset: 2 });
  await highlight(page, owen.locator('td').last(), undefined, { offset: 2 });
  await shot(page, 'payroll/run-the-monthly-payroll-report-2', { rect: r2 });

  await page.setViewportSize(TALL);
  await page.getByRole('link', { name: 'Mark as sent to the bureau' }).click();
  const dialog = page.locator('.dialog');
  const confirm = dialog.getByRole('button', { name: 'Mark March 2027 as sent' });
  await expect(confirm).toBeVisible();
  await expect(dialog).toContainText('(19 people)');
  await highlight(page, confirm, undefined, { offset: 2 });
  await shot(page, 'payroll/run-the-monthly-payroll-report-3', { rect: await aroundDialog(dialog) });

  await reloads(page, () => confirm.click());
  await page.setViewportSize(DESKTOP);
  const sent = page.locator('form.filters .muted');
  await expect(sent).toHaveText('Sent to the bureau on 3 Mar 2027 by Morgan Ellis');
  const r4 = await spanRect(page, topbar(page), page.locator('form.filters'), 10);
  await highlight(page, sent, undefined, { offset: 4 });
  await shot(page, 'payroll/run-the-monthly-payroll-report-4', { rect: { ...r4, x: 0, width: DESKTOP.width } });
});

test('correct-a-month-already-sent: a late sickness in February', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  // February went to the bureau; then Grace's sick day on Thursday 25 February
  // is recorded late.
  await payroll(page, '2027-02');
  await markSent(page, 'February 2027');
  await expect(page.locator('form.filters .muted')).toHaveText(/^Sent to the bureau on 3 Mar 2027/);
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-02-25', last: '2027-02-25' });

  await payroll(page, '2027-03');
  const corrections = block(page, 'Corrections to months already sent');
  await expect(corrections.locator('tbody tr')).toHaveCount(2);
  const r1 = await spanRect(page, corrections.getByRole('heading'), corrections.locator('table'), 10);
  await highlight(page, corrections.locator('table'), undefined, { offset: 2 });
  await shot(page, 'payroll/correct-a-month-already-sent-1', { rect: r1 });

  // March goes to the bureau, with February's corrections in its Excel.
  await markSent(page, 'March 2027');
  await expect(corrections).toHaveCount(0);
  await page.goto('/activity/');
  await page.getByLabel('Field').fill('sent');
  await reloads(page, () => page.getByRole('button', { name: 'Filter' }).click());
  const table = page.locator('main table').first();
  // The seed's welcome message is "sent" too: only the two Payroll lines stay in the picture.
  await expect(table.locator('tbody tr', { hasText: 'Payroll' })).toHaveCount(2);
  await table.locator('tbody tr').filter({ hasNotText: 'Payroll' }).evaluateAll((rows) => rows.forEach((r) => ((r as HTMLElement).style.display = 'none')));
  const line = table.locator('tbody tr', { hasText: 'with corrections to February 2027' });
  await blur(page);
  const r2 = await spanRect(page, page.locator('form.filters'), table, 10);
  await highlight(page, page.locator('form.filters label', { hasText: 'Field' }), undefined, { offset: 2 });
  await highlight(page, line, undefined, { offset: 1 });
  await shot(page, 'payroll/correct-a-month-already-sent-2', { rect: r2 });
});

/** Grace Tanaka's three sicknesses in the last six months: Trigger 1. */
async function graceAtTrigger1(page: Page): Promise<void> {
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-01-12', last: '2027-01-12' });
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-02-09', last: '2027-02-10' });
  await addTimeOff(page, { person: 'Grace Tanaka', type: 'Sick leave', first: '2027-03-03', last: '2027-03-03' });
}

test('sickness-and-leave-summaries: the two summaries for the practice', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  await giveGraceSickPay();
  await graceAtTrigger1(page);

  await page.setViewportSize(DESKTOP);
  await page.goto('/reports/sickness/');
  await page.getByLabel('Team').selectOption({ label: 'Nursing' });
  await reloads(page, () => page.getByRole('button', { name: 'Refresh' }).click());
  const people = block(page, 'People');
  await expect(people.getByRole('row', { name: /Grace Tanaka/ })).toContainText('Trigger 1');
  await blur(page);
  const r1 = await spanRect(page, topbar(page), people, 10);
  await highlight(page, page.locator('form.filters label', { hasText: 'Team' }), undefined, { offset: 2 });
  await highlight(page, people.getByRole('row', { name: /Grace Tanaka/ }), undefined, { offset: 1 });
  await shot(page, 'payroll/sickness-and-leave-summaries-1', { rect: { ...r1, x: 0, width: DESKTOP.width } });

  await page.setViewportSize(DESKTOP);
  await page.goto('/reports/leave-summary/');
  const teams = block(page, 'Teams');
  await expect(teams).toContainText('Nursing');
  await blur(page);
  const r2 = await spanRect(page, topbar(page), teams, 10);
  await highlight(page, page.locator('form.filters'), undefined, { offset: 2 });
  await shot(page, 'payroll/sickness-and-leave-summaries-2', { rect: { ...r2, x: 0, width: DESKTOP.width } });
});

/** Hamid Qureshi's leave year runs from 1 March, so his 2026/27 year has just
 *  ended with 22 h 30 min left, and the year-end flag opens for it. Capture-only:
 *  no screen can make a year end on the capture date. His leave year cannot move
 *  while he has allowances, so the seed's are replaced with the same figures
 *  for his March years; the leave he took before Shift Central is one adjustment.
 *  The flag is opened as the 8:25 daily run does it, without its email. */
function hamidYearEnd(): void {
  appShell(
    'shift-central',
    [
      'from datetime import date',
      'from decimal import Decimal',
      'from django.utils import timezone',
      'from accounts.models import User',
      'from leave.models import Adjustment',
      'from leave.services import yearend',
      'from people.models import Person',
      'from people.services import profiles',
      'actor = User.objects.get(email="seed-demo@shift-central.invalid")',
      'p = Person.objects.get(first_name="Hamid", last_name="Qureshi")',
      'p.allowances.all().delete()',
      'profiles.update_leave_year_start(actor, p, "03-01")',
      'p.refresh_from_db()',
      'for y in (2026, 2027, 2028):',
      '    profiles.set_allowance(actor, p, date(y, 3, 1), Decimal("187.5"), Decimal("60"), note="demo data")',
      'Adjustment.objects.create(person=p, leave_year=date(2026, 3, 1), account="annual", seconds=-225 * 3600, reason="taken before Shift Central", actor=actor)',
      'row = yearend._open_one(p, timezone.localdate())',
      'print(row.annual_remaining)',
    ].join('\n'),
  );
}

test('act-on-leaver-return-and-year-end-flags: Owen leaving, Hamid’s year end', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  // Owen Pryce has holiday on 15 and 16 March, then gives notice: his last day is Friday 5 March.
  await addTimeOff(page, { person: 'Owen Pryce', type: 'Holiday', first: '2027-03-15', last: '2027-03-16' });
  await owenLeaves(asPersona, '05/03/2027');
  hamidYearEnd();

  await page.setViewportSize(DESKTOP);
  await page.goto('/staff/');
  const leaving = page.locator('section.health .health-item', { hasText: 'Leaving in the next 30 days' });
  await expect(leaving).toContainText('1 booking after');
  const r1 = await spanRect(page, leaving, page.locator('section.health .health-item', { hasText: 'Year-end decisions waiting' }), 10);
  await highlight(page, leaving, undefined, { offset: 2 });
  await shot(page, 'payroll/act-on-leaver-return-and-year-end-flags-1', { rect: r1 });

  await page.setViewportSize(DESKTOP);
  await page.goto('/time-off/?team=Nursing');
  const table = page.locator('main table').last();
  const owen = table.getByRole('row', { name: /Owen Pryce 15 Mar 2027/ });
  await expect(owen).toContainText('after leaving date');
  const r2 = await spanRect(page, table, table, 10);
  await highlight(page, owen, undefined, { offset: 1 });
  await shot(page, 'payroll/act-on-leaver-return-and-year-end-flags-2', { rect: r2 });

  await page.setViewportSize(DESKTOP);
  await page.goto('/time-off/year-end/');
  const waiting = page.locator('main table').first();
  const hamid = waiting.getByRole('row', { name: /Hamid Qureshi/ });
  await expect(hamid).toContainText('22 h 30 min');
  const r3 = await spanRect(page, page.locator('main p.field-help').first(), waiting, 10);
  await highlight(page, hamid.getByRole('link', { name: 'Decide…' }), '2', { offset: 10 });
  await shot(page, 'payroll/act-on-leaver-return-and-year-end-flags-3', { rect: r3 });

  await page.setViewportSize(TALL);
  await hamid.getByRole('link', { name: 'Decide…' }).click();
  const dialog = page.locator('.dialog');
  await dialog.getByRole('radio', { name: 'Carry part' }).check();
  await dialog.getByLabel('Hours to carry (for Carry part)').fill('15:00');
  await dialog.getByLabel('Note').fill('Agreed with Hamid: 2 days carried.');
  await blur(page);
  await highlight(page, dialog.locator('fieldset').first(), '3', { offset: 10 });
  await highlight(page, dialog.getByRole('button', { name: 'Save decision' }), '4', { offset: 10 });
  await shot(page, 'payroll/act-on-leaver-return-and-year-end-flags-4', { rect: await aroundDialog(dialog, 30) });
});

test('use-the-reports: the dashboard, Shifts and Staff by hour; a partner’s Reports', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  await graceAtTrigger1(page);
  tomaszOvertime();
  await owenLeaves(asPersona, '05/03/2027');

  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto('/reports/dashboard/');
  const dash = page.locator('.dash');
  await expect(dash).toContainText('Grace Tanaka · Trigger 1');
  await expect(dash).toContainText('Owen Pryce · 5 Mar');
  const r1 = await spanRect(page, topbar(page), dash, 10);
  const left = (await topbar(page).boundingBox())!.x;
  await shot(page, 'payroll/use-the-reports-1', { rect: { ...r1, x: left, width: r1.width - (left - r1.x) } });

  await page.setViewportSize(DESKTOP);
  await page.goto('/reports/shifts/');
  await page.getByLabel('Team').selectOption({ label: 'Reception' });
  await page.getByLabel('Person').selectOption({ label: 'Tomasz Kowal' });
  await reloads(page, () => page.getByRole('button', { name: 'Refresh' }).click());
  const tomasz = page.locator('section.report-block', { hasText: 'Tomasz Kowal' });
  await expect(tomasz).toContainText('Overtime – paid');
  await blur(page);
  const r2 = await spanRect(page, page.locator('form.filters'), tomasz, 10);
  await highlight(page, page.locator('form.filters'), undefined, { offset: 2 });
  await highlight(page, tomasz.getByRole('row', { name: /Overtime – paid/ }), undefined, { offset: 1 });
  await shot(page, 'payroll/use-the-reports-2', { rect: r2 });

  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/reports/staff-by-hour/');
  await page.getByLabel('To').fill('2027-03-05');
  await reloads(page, () => page.getByRole('button', { name: 'Refresh' }).click());
  const grid = page.locator('table.staff-by-hour');
  await expect(grid.locator('tbody tr')).toHaveCount(10);
  await blur(page);
  // App issue (reported): inside its scroll box the heading row sticks a top bar's
  // height below the table's top, over Monday's row. The picture shows it in place.
  await grid.locator('th').evaluateAll((ths) => ths.forEach((th) => ((th as HTMLElement).style.position = 'static')));
  const r3 = await spanRect(page, page.locator('form.filters'), grid, 10);
  await highlight(page, grid.locator('thead th').last(), undefined, { offset: 2 });
  await shot(page, 'payroll/use-the-reports-3', { rect: r3 });

  // Priya Nair, a GP partner, is a staff member in Shift Central: Reports holds her own Hours and Leave only.
  const priya = await asPersona('partner', 'sc');
  await priya.setViewportSize({ width: 800, height: 640 });
  await priya.goto('/reports/hours/');
  const reports = priya.locator('.nav-item[data-nav="reports"]');
  await reports.hover();
  const flyout = reports.locator('.nav-flyout');
  await expect(flyout).toBeVisible();
  await expect(flyout.locator('a')).toHaveText(['Hours', 'Leave']);
  await highlight(priya, flyout, undefined, { offset: 2 });
  await shot(priya, 'payroll/use-the-reports-4');
});
