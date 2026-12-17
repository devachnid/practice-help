import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { HIGHLIGHT_COLOUR, highlight, highlightBoth, shot, spanRect } from '../helpers';
import { appShell, resetApps, runSync, stopApps } from '../apps';
import { recordLeaver, setUpStarter, type AsPersona } from '../hr-admin';
import {
  DESKTOP, TALL, aroundDialog, blur, dialogRect, giveGraceSickPay, morgan, openProfile, reloads, setUsualTerms, typeAllowance,
} from '../leave-helpers';

// "How the rules work" for leave. Each test reproduces a worked example, or
// the rule behind one, in the demo apps through their own screens, and the
// picture is the page's "Where you'll see this". Every test starts from the
// snapshot and makes the state it shows; none depends on another. The rota is
// laid out from 8 February to 16 April 2027; everyone has a working pattern
// from Practice HR.
test.beforeEach(async () => {
  test.setTimeout(300_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

/** A numbered badge in the margin left of a row (or of rows `first` to `last`,
 *  joined by a bar), drawn as the highlight overlay is, so shot() clears it. */
async function gutterBadge(page: Page, first: Locator, last: Locator | undefined, label: string): Promise<void> {
  const a = (await first.boundingBox())!;
  const b = last ? (await last.boundingBox())! : a;
  await page.evaluate(
    ({ a, b, label, colour }) => {
      const mk = (css: string, text?: string) => {
        const d = document.createElement('div');
        d.setAttribute('data-capture-highlight', '');
        d.setAttribute('aria-hidden', 'true');
        d.style.cssText = `position:absolute;z-index:2147483647;pointer-events:none;${css}`;
        if (text) d.textContent = text;
        document.body.appendChild(d);
      };
      const top = a.y + window.scrollY + 4;
      const bottom = b.y + b.height + window.scrollY - 4;
      const x = a.x + window.scrollX - 36;
      if (bottom - top > 30) mk(`left:${x + 11}px;top:${top}px;width:4px;height:${bottom - top}px;border-radius:2px;background:${colour};`);
      mk(
        `left:${x}px;top:${(top + bottom) / 2 - 13}px;width:26px;height:26px;border-radius:50%;background:${colour};` +
          'color:#06283D;font:700 15px/26px system-ui,sans-serif;text-align:center;',
        label,
      );
    },
    { a, b, label, colour: HIGHLIGHT_COLOUR },
  );
}

/** A request on the staff request page, whole days, not sent. */
async function requestDays(page: Page, first: string, last: string, type = 'Holiday'): Promise<void> {
  await page.goto('/time-off/request/');
  await page.getByLabel('Type of time off').selectOption({ label: type });
  await page.getByLabel('First day off').fill(first);
  await reloads(page, () => page.getByLabel('Last day off').fill(last));
  await expect(page.locator('.preview-table')).toBeVisible();
}

/** Morgan's Time off > Add time off + dialog, filled in for whole days and
 *  costed, not saved. Returns the dialog. */
async function addTimeOffDialog(page: Page, person: string, type: string, first: string, last: string) {
  await page.setViewportSize(TALL);
  await page.goto('/time-off/');
  await page.getByRole('link', { name: 'Add time off +' }).click();
  const dialog = page.locator('.dialog');
  await dialog.getByLabel('Staff member').selectOption({ label: person });
  await dialog.getByLabel('Type of time off').selectOption({ label: type });
  await dialog.getByLabel('First day off').fill(first);
  await dialog.getByLabel('Last day off').fill(last);
  await dialog.getByLabel('Last day off').blur();
  await expect(dialog.locator('.preview-table')).toBeVisible();
  return dialog;
}

test('leave-in-hours: a GP week in sessions, and leave beyond the rota', async ({ asPersona }) => {
  // LV-19 in the demo: Callum Ross, salaried GP, works Monday, Tuesday and
  // Thursday mornings and afternoons on his Practice HR working pattern
  // (6 sessions). Morgan types the example's 150 h for 2027, then books him
  // Monday to Friday of a week.
  const page = await morgan(asPersona);
  const profile = await openProfile(page, 'Callum Ross', 'Pay & time off');
  await typeAllowance(profile, 2027, '150', '0', 'LV-19: 150 h for the year');
  const dialog = await addTimeOffDialog(page, 'Callum Ross', 'Holiday', '2027-03-15', '2027-03-19');
  const table = dialog.locator('.preview-table');
  await expect(table.locator('tfoot')).toContainText('25 h');
  const balance = dialog.getByText(/^Balance before/);
  await expect(balance).toContainText('150 h');
  await expect(balance).toContainText('125 h');
  await blur(page);
  await highlight(page, table.locator('tfoot tr'), undefined, { offset: 1 });
  await highlight(page, balance, undefined, { offset: 2 });
  await shot(page, 'rules/leave-in-hours-1', { rect: await dialogRect(dialog, dialog.locator('label', { hasText: 'Staff member' }), balance, 14) });

  // Beyond the rota: Liam Doyle (30 h, Monday to Thursday) asks for a week in
  // August, which has no rota yet. Each day costs his working pattern, flagged.
  const liam = await asPersona('parttime', 'sc');
  await liam.setViewportSize({ width: 900, height: 800 });
  await requestDays(liam, '2027-08-16', '2027-08-20');
  const preview = liam.locator('.preview-table');
  await expect(preview).toContainText('working pattern — no rota yet');
  await expect(preview).toContainText('not worked on the working pattern');
  const r2 = await spanRect(liam, preview, liam.getByText(/^Balance before/), 12);
  await highlight(liam, preview.getByRole('row', { name: /Mon 16 Aug/ }), undefined, { offset: 1 });
  await shot(liam, 'rules/leave-in-hours-2', { rect: r2 });
});

test('starters-and-leavers: Bethan Lloyd starts in March, Owen Pryce leaves', async ({ asPersona }) => {
  // Bethan Lloyd (22.5 h, Tuesday to Thursday) starts on Monday 15 March:
  // Jo adds her in Practice HR with the Reception type's usual terms, and
  // Shift Central's next read works out her full-year figures.
  await setUpStarter(asPersona);
  // Owen Pryce (22.5 h, typed 112.5 h and 36 h) gives notice: his last day is
  // Wednesday 31 March.
  await recordLeaver(asPersona, 'Owen Pryce', '31/03/2027');
  await runSync();

  const page = await morgan(asPersona);
  const bethan = await openProfile(page, 'Bethan Lloyd', 'Pay & time off');
  const lines = bethan.locator('section.statement table').first();
  const annual = lines.getByRole('row').filter({ hasText: /^Annual leave allowance 15 Mar–31 Dec/ });
  await expect(annual).toContainText('42 weeks of 52');
  const r1 = await dialogRect(bethan, lines.getByRole('row').first(), lines.getByRole('row').filter({ hasText: /^Bank holiday allowance/ }).last());
  await highlight(page, annual, undefined, { offset: 1 });
  await shot(page, 'rules/starters-and-leavers-1', { rect: r1 });

  const owen = await openProfile(page, 'Owen Pryce', 'Pay & time off');
  const statement = owen.locator('section.statement');
  const leaves = statement.getByText(/^Leaves on 31 Mar 2027:/);
  await expect(leaves).toContainText('37 h of annual leave remaining');
  const owenLines = statement.locator('table').first();
  const last = owenLines.locator('tr.statement-remaining');
  await expect(last).toBeVisible();
  await expect(leaves).toBeVisible();
  // The flag above the summary says the same figure: "Leaves on 31 Mar 2027:
  // 37 h of annual leave remaining." The picture keeps the lines behind it.
  const r2 = await dialogRect(owen, owenLines.getByRole('row').first(), last);
  await highlight(page, owenLines.getByRole('row').filter({ hasText: /^Annual leave allowance 1 Jan–31 Mar/ }), undefined, { offset: 1 });
  await shot(page, 'rules/starters-and-leavers-2', { rect: r2 });
});

test('hours-change-mid-year: LV-08a for Liam Doyle, 138 h to 172.5 h from 1 July', async ({ asPersona }) => {
  // LV-08a in the demo, in 2027: Liam's full-year allowance is set to the
  // example's 138 h (30 h a week), then an hours change from Thursday 1 July
  // to 37.5 h, 172.5 h a year. His figures are typed, as the demo's contract
  // types carry no leave terms, so the change is added by hand.
  const page = await morgan(asPersona);
  let profile = await openProfile(page, 'Liam Doyle', 'Pay & time off');
  await typeAllowance(profile, 2027, '138', '48', 'LV-08a: 138 h on 30 h a week');
  await page.setViewportSize(TALL);
  await profile.getByRole('link', { name: 'Add hours change…' }).click();
  const dialog = page.locator('.dialog', { hasText: 'Add hours change — Liam Doyle' });
  await dialog.getByLabel('From').fill('2027-07-01');
  await dialog.getByLabel('Weekly hours').fill('37.5');
  await dialog.getByLabel('Days per week').fill('5');
  await dialog.getByLabel('New annual leave allowance (full year, hours)').fill('172.5');
  await dialog.getByLabel('New bank holiday allowance (full year, hours)').fill('60');
  await dialog.getByLabel('Reason').fill('Full time from 1 July');
  await reloads(page, () => dialog.getByRole('button', { name: 'Add hours change' }).click());

  profile = await openProfile(page, 'Liam Doyle', 'Pay & time off');
  const lines = profile.locator('section.statement table').first();
  const shares = lines.getByRole('row').filter({ hasText: /^Annual leave allowance \d/ });
  await expect(shares.first()).toContainText('1 Jan–30 Jun: 26 weeks of 52 at 138.00 h');
  await expect(shares.last()).toContainText('1 Jul–31 Dec: 26 weeks of 52 at 172.50 h');
  const rounded = lines.getByRole('row').filter({ hasText: /^Annual leave allowance rounded/ });
  await expect(rounded).toContainText('155 h 30 min');
  const r1 = await dialogRect(profile, lines.getByRole('row').first(), rounded);
  await highlightBoth(page, shares.first(), rounded, undefined, { offset: 1 });
  await shot(page, 'rules/hours-change-mid-year-1', { rect: r1 });
});

test('service-step-mid-year: Ines Costa completes a year on 2 March', async ({ asPersona }) => {
  // Ines Costa (Pharmacy, 30 h, Monday to Thursday) started on 2 March 2026.
  // Jo gives the Pharmacy type the standard terms: 22 days, 23 after 1 year.
  await setUsualTerms(asPersona, 'Pharmacy', '22', [['1', '23'], ['3', '25'], ['5', '27']]);
  await runSync();

  // Her 2027 figure was typed (150 h): Morgan takes the contract's instead.
  const page = await morgan(asPersona);
  await page.goto('/staff/allowances/');
  const differ = page.locator('main table').nth(1);
  const ines = differ.getByRole('row', { name: /Ines Costa 2027 1 Jan 2027/ });
  await reloads(page, () => ines.getByRole('button', { name: /Use the worked-out figure/ }).click());

  const profile = await openProfile(page, 'Ines Costa', 'Pay & time off');
  const rows = profile.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'How it was worked out' }) });
  const step = rows.getByRole('row', { name: /2 Mar 2027/ });
  await expect(step).toContainText('23 days (1 complete year on 2 Mar 2027)');
  // To the 2027 rows: 2028's typed row below is left out.
  const r1 = await dialogRect(profile, profile.getByRole('heading', { name: 'Where the allowances come from' }), step, 8);
  await highlight(page, step, undefined, { offset: 1 });
  await shot(page, 'rules/service-step-mid-year-1', { rect: r1 });

  const lines = profile.locator('section.statement table').first();
  const rounded = lines.getByRole('row').filter({ hasText: /^Annual leave allowance rounded/ });
  await expect(rounded).toBeVisible();
  const shares = lines.getByRole('row').filter({ hasText: /^Annual leave allowance \d/ });
  const r2 = await dialogRect(profile, lines.getByRole('row').first(), rounded);
  await highlightBoth(page, shares.first(), rounded, undefined, { offset: 1 });
  await shot(page, 'rules/service-step-mid-year-2', { rect: r2 });
});

/** Morgan books a listed bank holiday for everyone ticked, with the suggested hours. */
async function bankHolidayForEveryone(page: Page, name: string, picture?: string): Promise<void> {
  await page.setViewportSize(DESKTOP);
  await page.goto('/time-off/bank-holidays/');
  await page.locator('main table tbody tr', { hasText: name }).getByRole('link', { name: 'Add for everyone' }).click();
  const everyone = page.locator('.dialog');
  const add = everyone.getByRole('button', { name: 'Add bank holiday for everyone ticked' });
  await expect(add).toBeVisible();
  if (picture) {
    await page.setViewportSize({ width: 1280, height: 2400 });
    await blur(page);
    const row = (who: string) => everyone.getByRole('row', { name: new RegExp(who) });
    await expect(row('Liam Doyle').getByRole('textbox')).toHaveValue('0:00');
    await expect(row('Sophie Brennan').getByRole('textbox')).toHaveValue('7:30');
    await highlight(page, row('Sophie Brennan'), undefined, { offset: 1 });
    await highlight(page, row('Liam Doyle'), undefined, { offset: 1 });
    await shot(page, picture, { rect: await aroundDialog(everyone) });
  }
  // The dialog answers in place: "Added for 15 people."
  await add.click();
  await expect(everyone.getByText(/^Added for \d+ people/)).toBeVisible();
  await page.setViewportSize(DESKTOP);
}

test('bank-holidays: Easter for everyone, Liam Doyle’s Friday, and a GP’s sessions', async ({ asPersona }) => {
  const page = await morgan(asPersona);
  // Good Friday: Liam works Monday to Thursday, so his suggestion is 0:00.
  await bankHolidayForEveryone(page, 'Good Friday', 'rules/bank-holidays-1');
  await bankHolidayForEveryone(page, 'Easter Monday');

  // On Liam's statement: two bank holidays, and what is left of his bank
  // holiday allowance moving into annual leave.
  const liam = await asPersona('parttime', 'sc');
  await liam.setViewportSize({ width: 900, height: 800 });
  await liam.goto('/time-off/mine/');
  const lines = liam.locator('section.statement table').first();
  const friday = lines.getByRole('row', { name: /Fri 26 Mar/ });
  const monday = lines.getByRole('row', { name: /Mon 29 Mar/ });
  const moves = lines.getByRole('row', { name: /moves into annual leave/ });
  await expect(moves).toContainText('40 h 30 min');
  const r2 = await spanRect(liam, lines.getByRole('row').first(), lines.locator('tr.statement-remaining'), 4);
  await highlightBoth(liam, friday, monday, undefined, { offset: 1 });
  await highlight(liam, moves, undefined, { offset: 1 });
  await shot(liam, 'rules/bank-holidays-2', { rect: r2 });

  // A GP's bank holidays are sessions. Helen Okafor, salaried GP on 5
  // sessions: Jo gives the Salaried GP type its usual 6 weeks, and Morgan
  // lists an extra one-off bank holiday (LV-14's Friday 7 May), so 2027 has 9.
  await setUsualTerms(asPersona, 'Salaried GP', '6');
  await page.goto('/time-off/bank-holidays/');
  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Add a bank holiday' }) });
  await form.getByLabel('Day').fill('2027-05-07');
  await form.getByLabel('Name').fill('Extra bank holiday');
  await reloads(page, () => form.getByRole('button', { name: 'Add bank holiday' }).click());
  await runSync();

  const helen = await openProfile(page, 'Helen Okafor', 'Pay & time off');
  const rows = helen.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'How it was worked out' }) });
  const year = rows.getByRole('row', { name: /^2027/ });
  await expect(year).toContainText('9 bank holidays × 2 sessions × 5 ÷ 8 = 11.25 sessions, rounded to 11 sessions = 45 h 50 min');
  // To the 2027 row: 2028, with no bank holidays listed yet, is left out.
  const r3 = await dialogRect(helen, helen.getByRole('heading', { name: 'Where the allowances come from' }), year, 8);
  await highlight(page, year, undefined, { offset: 1 });
  await shot(page, 'rules/bank-holidays-3', { rect: r3 });
});

let receptionId: string | undefined;
/** The Reception team's id, for the rota's own team filter in the address. */
function reception(): string {
  receptionId ??= appShell('shift-central', 'from people.models import Team; print(Team.objects.get(name="Reception").pk)');
  return receptionId;
}

test('carry-over-and-toil: LV-16 for Tomasz Kowal, and LV-24 for Liam Doyle', async ({ asPersona }) => {
  // LV-16 in the demo: Rosa adds a 3-hour evening for Tomasz Kowal on Monday
  // 1 March, marked TOIL as she types it.
  const rosa = await asPersona('allteams', 'sc');
  await rosa.goto(`/rota/?from=2027-03-01&team=${reception()}`);
  const cell = rosa.locator('tr[data-person]', { hasText: 'Tomasz Kowal' }).locator('td[data-cell$=":2027-03-01"]');
  await cell.click();
  await rosa.keyboard.type('17:00-20:00 Reception PMC TOIL');
  await rosa.keyboard.press('Enter');
  await expect(cell).toContainText('TOIL');

  // Morgan books him 2 hours of TOIL on Thursday 18 March, 9:00 to 11:00.
  const page = await morgan(asPersona);
  const dialog = await addTimeOffDialog(page, 'Tomasz Kowal', 'TOIL', '2027-03-18', '2027-03-18');
  await dialog.getByLabel('Start').fill('09:00');
  await dialog.getByLabel('Finish').fill('11:00');
  await dialog.getByLabel('Days to include').selectOption({ label: 'Times' });
  await expect(dialog.locator('.preview-table tfoot')).toContainText('2 h');
  await reloads(page, () => dialog.getByRole('button', { name: 'Add time off' }).click());

  const profile = await openProfile(page, 'Tomasz Kowal', 'Pay & time off');
  const lines = profile.locator('section.statement table').first();
  const toil = lines.locator('tr.statement-toil_remaining');
  await expect(toil).toContainText('1 h');
  const earned = lines.getByRole('row', { name: /^TOIL earned/ });
  await expect(earned).toContainText('3 h');
  const r1 = await dialogRect(profile, lines.locator('tr.statement-remaining'), lines.getByRole('row').last(), 2);
  await highlight(page, toil, undefined, { offset: 1 });
  await shot(page, 'rules/carry-over-and-toil-1', { rect: r1 });

  // LV-24 in the demo: Liam (168 h left) asks for seven weeks from 2 August.
  // The request cannot be sent; a manager could still book it.
  const liam = await asPersona('parttime', 'sc');
  await liam.setViewportSize({ width: 900, height: 800 });
  await requestDays(liam, '2027-08-02', '2027-09-17');
  const over = liam.getByText(/more than the 168 h available/);
  await expect(over).toBeVisible();
  await expect(liam.getByRole('button', { name: 'Send request' })).toHaveCount(0);
  const r2 = await spanRect(liam, liam.locator('.preview-table tfoot'), liam.locator('main form').last(), 4);
  await highlight(liam, liam.getByText(/^Balance before/), undefined, { offset: 2 });
  await shot(liam, 'rules/carry-over-and-toil-2', { rect: r2 });
});

test('the-leave-statement: Liam Doyle’s statement, line by line', async ({ asPersona }) => {
  // What a practice would have added by March: Liam's carry-over from
  // FindMyShift (typed in January, MIG-04) and the Easter bank holidays.
  const page = await morgan(asPersona);
  const profile = await openProfile(page, 'Liam Doyle', 'Pay & time off');
  await profile.getByRole('link', { name: 'Adjust…' }).click();
  await page.setViewportSize(TALL);
  const adjust = page.locator('.dialog', { hasText: 'Adjust leave — Liam Doyle' });
  await adjust.getByLabel('Leave year').selectOption({ label: 'Starting 1 Jan 2027' });
  await adjust.getByLabel('Account').selectOption({ label: 'Annual leave' });
  await adjust.getByLabel('Hours').fill('7:30');
  await adjust.getByLabel('Reason').fill('carried over from FindMyShift 2026');
  await reloads(page, () => adjust.getByRole('button', { name: 'Add adjustment' }).click());
  await bankHolidayForEveryone(page, 'Good Friday');
  await bankHolidayForEveryone(page, 'Easter Monday');

  // Liam asks for Thursday 20 May, which waits for approval.
  const liam = await asPersona('parttime', 'sc');
  await liam.setViewportSize({ width: 900, height: 800 });
  await requestDays(liam, '2027-05-20', '2027-05-20');
  await reloads(liam, () => liam.getByRole('button', { name: 'Send request' }).click());
  await expect(liam).toHaveURL(/\/time-off\/mine\/$/);

  // The summary at the top.
  const statement = liam.locator('section.statement');
  const summary = statement.locator('dl.defs');
  await expect(summary).toContainText('160 h 30 min');
  const r1 = await spanRect(liam, statement.locator('form.filters'), summary, 12);
  const remaining = summary.locator('dt', { hasText: 'Annual leave remaining' });
  await highlightBoth(liam, remaining, remaining.locator('xpath=following-sibling::dd[1]'), undefined, { offset: 1 });
  await shot(liam, 'rules/the-leave-statement-1', { rect: r1 });

  // How it is worked out, each kind of line numbered. The table is moved
  // right for the picture, so the numbers sit in a margin and cover no text.
  await liam.setViewportSize({ width: 900, height: 800 });
  const lines = statement.locator('table').first();
  await lines.evaluate((t) => { t.style.marginLeft = '44px'; t.style.width = 'calc(100% - 44px)'; });
  const row = (text: RegExp) => lines.getByRole('row').filter({ hasText: text });
  const r2 = await spanRect(liam, lines.getByRole('row').first(), lines.getByRole('row').last(), 6);
  r2.x -= 34;
  r2.width += 34;
  await gutterBadge(liam, row(/^Annual leave allowance 1 Jan/), row(/^Bank holiday allowance 1 Jan/), '1');
  await gutterBadge(liam, row(/carried over from FindMyShift 2026/), undefined, '2');
  await gutterBadge(liam, row(/^Fri 26 Mar/), row(/^Fri 16 Apr/), '3');
  await gutterBadge(liam, row(/^Requested/), undefined, '4');
  await gutterBadge(liam, row(/moves into annual leave/), undefined, '5');
  await gutterBadge(liam, lines.locator('tr.statement-remaining'), undefined, '6');
  await gutterBadge(liam, row(/^Annual leave available to request/), undefined, '7');
  await gutterBadge(liam, row(/^TOIL earned/), lines.getByRole('row').last(), '8');
  await shot(liam, 'rules/the-leave-statement-2', { rect: r2 });
});

// Sickness. Fiona Marsh (linemanager) manages Nursing: Grace Tanaka (30 h,
// Monday to Thursday) and Owen Pryce. On 3 March 2027 the rolling six months
// run from 4 September 2026.

/** A dates-only entry on Time off > Past schedule, saved as a separate instance. */
async function addPastSickness(page: Page, person: string, first: string, last: string): Promise<void> {
  await page.setViewportSize(TALL);
  await page.goto('/time-off/past/');
  await page.getByRole('link', { name: 'Add past sickness +' }).click();
  const dialog = page.locator('.dialog');
  await dialog.getByLabel('Staff member').selectOption({ label: person });
  await dialog.getByLabel('Type', { exact: true }).selectOption({ label: 'Sick leave' });
  await dialog.getByLabel('First day', { exact: true }).fill(first);
  await dialog.getByLabel('Last day', { exact: true }).fill(last);
  await dialog.getByLabel('Last day', { exact: true }).blur();
  await expect(dialog.getByText(/^Instances in the last six months after this entry/)).toBeVisible();
  await reloads(page, () => dialog.getByRole('button', { name: 'Add past sickness' }).click());
  await page.setViewportSize(DESKTOP);
}

/** Add time off, filled in and saved. */
async function saveTimeOff(page: Page, person: string, type: string, first: string, last: string, expectText?: string): Promise<void> {
  const dialog = await addTimeOffDialog(page, person, type, first, last);
  if (expectText) await expect(dialog).toContainText(expectText);
  await reloads(page, () => dialog.getByRole('button', { name: 'Add time off' }).click());
  await page.setViewportSize(DESKTOP);
}

test('sickness-triggers: Grace Tanaka’s four instances, and Owen Pryce’s long sickness', async ({ asPersona }) => {
  // SICK-01's shape on 3 March 2027: one entry ends before the six months
  // (17-18 Aug), one starts before them and ends inside (1-7 Sep), and three
  // are this year. The 2026 ones are typed on the past schedule.
  const page = await asPersona('linemanager', 'sc');
  await addPastSickness(page, 'Grace Tanaka', '2026-08-17', '2026-08-18');
  await addPastSickness(page, 'Grace Tanaka', '2026-09-01', '2026-09-07');
  await saveTimeOff(page, 'Grace Tanaka', 'Sick leave', '2027-01-12', '2027-01-12');
  await saveTimeOff(page, 'Grace Tanaka', 'Sick leave', '2027-02-09', '2027-02-10');
  await saveTimeOff(page, 'Grace Tanaka', 'Sick leave', '2027-03-03', '2027-03-03',
    'Instances in the last six months after this entry: 4 (Trigger 2)');

  await page.goto('/reports/sickness/');
  await page.getByLabel('From').fill('2026-08-01');
  await page.getByLabel('To', { exact: true }).fill('2027-03-03');
  await page.getByLabel('Person').selectOption({ label: 'Grace Tanaka' });
  await reloads(page, () => page.getByRole('button', { name: 'Refresh' }).click());
  const people = page.locator('section.report-block').nth(2);
  const entries = page.locator('section.report-block').last();
  await expect(people.locator('tbody tr')).toContainText('Trigger 2');
  await expect(entries.locator('tbody tr')).toHaveCount(5);
  const august = entries.getByRole('row', { name: /Mon 17 Aug 2026/ });
  const september = entries.getByRole('row', { name: /Tue 1 Sep 2026/ });
  await expect(september).toContainText('Yes');
  await expect(august.locator('td').nth(6)).toHaveText('');
  const r1 = await spanRect(page, people, entries);
  await highlight(page, people.locator('tbody tr'), undefined, { offset: 1 });
  await highlightBoth(page, august, september, undefined, { offset: 1 });
  await shot(page, 'rules/sickness-triggers-1', { rect: r1 });

  // SICK-02 in the demo: 28 days is not long sickness; 29 days is.
  const four = await addTimeOffDialog(page, 'Owen Pryce', 'Sick leave', '2027-02-01', '2027-02-28');
  // Tall enough that the dialog, with a row for each day, does not scroll.
  await page.setViewportSize({ width: 1280, height: 3400 });
  await expect(four.locator('.preview-table')).toBeVisible();
  await expect(four.getByText(/^This is long sickness/)).toHaveCount(0);
  await four.getByLabel('Last day off').fill('2027-03-01');
  await four.getByLabel('Last day off').blur();
  const note = four.getByText(/^This is long sickness \(29 days or more\)/);
  await expect(note).toBeVisible();
  await blur(page);
  const add = four.getByRole('button', { name: 'Add time off' });
  // From the total down: 4 px above it, clear of the last day's boxes.
  const r2 = await dialogRect(four, four.locator('.preview-table tfoot'), add, 10);
  r2.y += 6;
  r2.height -= 6;
  await highlight(page, note, undefined, { offset: 2 });
  await shot(page, 'rules/sickness-triggers-2', { rect: r2 });
});

test('sick-pay: Grace Tanaka’s scheme after two days off sick', async ({ asPersona }) => {
  // Grace has over 5 years' service (from 1 June 2020): 6 months of each.
  await giveGraceSickPay();
  const page = await asPersona('linemanager', 'sc');
  await saveTimeOff(page, 'Grace Tanaka', 'Sick leave', '2027-03-02', '2027-03-03', 'full pay 2 days');

  const profile = await openProfile(page, 'Grace Tanaka', 'Pay & time off');
  const block = profile.locator('section.sick-pay');
  await expect(block).toContainText('102 days');
  await expect(block).toContainText('of 104 (6 months)');
  const r1 = await dialogRect(profile, block.getByRole('heading', { name: 'Sick pay' }), block.locator('p.field-help'), 10);
  await highlightBoth(page, block.locator('dt').first(), block.locator('dd').first(), undefined, { offset: 1 });
  await highlight(page, block.locator('p.field-help'), undefined, { offset: 1 });
  await shot(page, 'rules/sick-pay-1', { rect: r1 });
});

test('sick-during-leave: SICK-03 for Elena Fischer, ill on Wednesday and Thursday', async ({ asPersona }) => {
  // Elena Fischer works 37.5 h, Monday to Friday. She had last week off
  // (22 to 26 February) and was ill on the Wednesday and Thursday. Back at
  // work, she tells Morgan, who converts those days. (Sick days still to come
  // fall outside the six months to today, so their instance would not show yet.)
  const page = await morgan(asPersona);
  await saveTimeOff(page, 'Elena Fischer', 'Holiday', '2027-02-22', '2027-02-26', '37 h 30 min');

  await page.setViewportSize(TALL);
  await page.goto('/time-off/');
  await page.locator('main table').last().getByRole('row', { name: /Elena Fischer 22 Feb 2027/ })
    .getByRole('link', { name: 'View' }).click();
  await page.locator('.dialog').getByRole('link', { name: 'Convert days to sickness…' }).click();
  const dialog = page.locator('.dialog', { hasText: 'Convert days to sickness' });
  await dialog.getByLabel('First sick day').fill('2027-02-24');
  await dialog.getByLabel('Last sick day').fill('2027-02-25');
  await dialog.getByLabel('Last sick day').blur();
  const back = dialog.getByText(/goes back to the allowance/);
  await expect(back).toHaveText('15 h goes back to the allowance. Instances in the last six months after this: 1 instance.');
  await blur(page);
  await highlight(page, back, undefined, { offset: 2 });
  await shot(page, 'rules/sick-during-leave-1', { clip: dialog });
  await reloads(page, () => dialog.getByRole('button', { name: 'Convert to sickness' }).click());

  const profile = await openProfile(page, 'Elena Fischer', 'Pay & time off');
  const statement = profile.locator('section.statement');
  const lines = statement.locator('table').first();
  const sick = statement.locator('tr.statement-no-allowance', { hasText: 'Sick leave' });
  await expect(sick.first()).toBeVisible();
  const holiday = lines.getByRole('row', { name: /^(Mon 22|Tue 23|Fri 26) Feb/ });
  await expect(holiday).toHaveCount(3);
  // The Adjust… links sit right under the table: hidden for the picture.
  await statement.locator('.dialog-links').evaluate((el) => { (el as HTMLElement).style.visibility = 'hidden'; });
  const r2 = await dialogRect(profile, lines.getByRole('row').first(), statement.locator('table').last(), 5);
  r2.y -= 9;
  r2.height += 9;
  await highlightBoth(page, holiday.first(), holiday.last(), undefined, { offset: 1 });
  await highlightBoth(page, sick.first(), sick.last(), undefined, { offset: 1 });
  await shot(page, 'rules/sick-during-leave-2', { rect: r2 });
});
