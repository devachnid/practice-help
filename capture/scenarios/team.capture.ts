import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { highlight, highlightBoth, shot, spanRect } from '../helpers';
import { resetApps, stopApps } from '../apps';
import { pdfUpload } from '../example-file';
import { askForEvidence, needFor, recordCheck, recordTraining, reloads, type AsPersona } from '../hr-admin';

// Practice HR, as Fiona Marsh (Lead Nurse), the line manager of Grace Tanaka
// (Practice Nurse) and Owen Pryce (Healthcare Assistant). The demo seed records
// no checks or training and needs none for any title, so each test first has
// Jo Whitaker (HR admin) set up what it shows, through Practice HR's own
// screens; every test starts from the snapshot and none depends on another.
test.beforeEach(async () => {
  test.setTimeout(300_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

const GRACE = 'Grace Tanaka';
const OWEN = 'Owen Pryce';
const NURSING = ['Practice Nurse', 'Healthcare Assistant'];
// The desktop width; the app's content is capped narrower than this anyway.
const WIDTH = 1280;

/** Checks: three for both titles, indemnity for the nurse. Grace's are all in,
 *  her indemnity due for renewal in April; Owen has been asked for his Hep B evidence. */
async function teamChecks(asPersona: AsPersona) {
  for (const type of ['Right to work', 'References', 'Hep B immunity']) await needFor(asPersona, 'checks/checktype', type, NURSING);
  await needFor(asPersona, 'checks/checktype', 'Indemnity', ['Practice Nurse']);
  await recordCheck(asPersona, GRACE, 'Right to work', '2020-05-11', { evidence: true });
  await recordCheck(asPersona, GRACE, 'References', '2020-05-11');
  await recordCheck(asPersona, GRACE, 'Hep B immunity', '2020-05-20', { evidence: true });
  await recordCheck(asPersona, GRACE, 'Indemnity', '2026-04-21', { evidence: true });
  await recordCheck(asPersona, OWEN, 'Right to work', '2024-01-22', { evidence: true });
  await recordCheck(asPersona, OWEN, 'References', '2024-01-22');
  await askForEvidence(asPersona, OWEN, 'Hep B immunity');
}

/** Training: four courses for both titles. Grace's basic life support is due in
 *  March and she has no safeguarding record; Owen's basic life support has lapsed
 *  and he has no infection control record. */
async function teamTraining(asPersona: AsPersona) {
  for (const course of ['Basic life support', 'Fire safety', 'Infection prevention and control', 'Safeguarding adults']) {
    await needFor(asPersona, 'training/course', course, NURSING);
  }
  await recordTraining(asPersona, GRACE, 'Basic life support', '2026-03-18');
  await recordTraining(asPersona, GRACE, 'Fire safety', '2026-09-14');
  await recordTraining(asPersona, GRACE, 'Infection prevention and control', '2026-09-14');
  await recordTraining(asPersona, OWEN, 'Basic life support', '2026-02-09');
  await recordTraining(asPersona, OWEN, 'Fire safety', '2026-05-11');
  await recordTraining(asPersona, OWEN, 'Safeguarding adults', '2025-02-19');
}

/** Fiona in Practice HR, without the passkey offer (the snooze its Not now button sets). */
async function fiona(asPersona: AsPersona, width = WIDTH): Promise<Page> {
  const page = await asPersona('linemanager', 'hr');
  await page.addInitScript(() => localStorage.setItem('rota-passkey-snooze', '99999999999999'));
  await page.setViewportSize({ width, height: 800 });
  return page;
}

const flash = (page: Page) => page.locator('.flashes .flash').first();
const teamTable = (page: Page) => page.locator('main table.list').first();
const teamRow = (page: Page, name: string) => teamTable(page).getByRole('row', { name: new RegExp(name) });
const card = (page: Page, heading: string) =>
  page.locator('section.card', { has: page.getByRole('heading', { name: heading, exact: true }) });
const pageHead = (page: Page) => page.locator('main .page-head');
const cell = (row: Locator, n: number) => row.locator('td').nth(n);

test('see-your-teams-checks: the Checks column on My team', async ({ asPersona }) => {
  await teamChecks(asPersona);
  await teamTraining(asPersona);

  const page = await fiona(asPersona);
  await page.goto('/people/team/');
  const grace = teamRow(page, GRACE);
  const owen = teamRow(page, OWEN);
  await expect(cell(grace, 4)).toHaveText('3 current, 1 due soon, 0 lapsed, 0 missing; next expiry 21 Apr 2027');
  await expect(cell(owen, 4)).toContainText('1 awaiting');
  const rect = await spanRect(page, pageHead(page), teamTable(page));
  await highlightBoth(page, teamTable(page).locator('th').nth(4), cell(owen, 4), '2');
  await shot(page, 'team/see-your-teams-checks-1', { rect });
});

test('record-training-for-someone: Owen, from My team', async ({ asPersona }) => {
  await teamTraining(asPersona);

  const page = await fiona(asPersona);
  await page.goto('/people/team/');
  const owenTraining = teamRow(page, OWEN).getByRole('link', { name: /current/ });
  const rect1 = await spanRect(page, pageHead(page), teamTable(page));
  // The whole cell (a semicolon follows the link), with no badge: it would touch the row above.
  await highlight(page, cell(teamRow(page, OWEN), 5));
  await shot(page, 'team/record-training-for-someone-1', { rect: rect1 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await owenTraining.click();
  await expect(page.getByRole('heading', { name: `${OWEN}: training` })).toBeVisible();
  const form = card(page, `Record training for ${OWEN}`);
  await form.getByLabel('Course').selectOption({ label: 'Infection prevention and control' });
  await form.getByLabel('Date done').fill('2027-02-26');
  await form.getByLabel('Certificate').setInputFiles(
    pdfUpload('example-certificate.pdf', 'Example certificate', ['Infection prevention and control', 'Not a real certificate: for the help site pictures.']),
  );
  await page.locator('main h1').click(); // out of the date box, so no part of it is selected
  const rect2 = await spanRect(page, pageHead(page), form);
  await highlight(page, form.getByRole('button', { name: 'Record' }), '5');
  await shot(page, 'team/record-training-for-someone-2', { rect: rect2 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await reloads(page, () => form.getByRole('button', { name: 'Record' }).click());
  await expect(flash(page)).toHaveText(`Infection prevention and control recorded for ${OWEN}.`);
  const row = page.locator('main table.list').getByRole('row', { name: /Infection prevention and control/ });
  await expect(row).toContainText('Current');
  const table = page.locator('main section.card').first();
  const rect3 = await spanRect(page, flash(page), table);
  await highlight(page, row, undefined, { offset: 1 });
  await shot(page, 'team/record-training-for-someone-3', { rect: rect3 });
});

test('verify-an-upload: Grace uploads safeguarding, Fiona checks it', async ({ asPersona }) => {
  await teamTraining(asPersona);

  // Grace records her course on My record, as in record-your-own-training.
  const grace = await asPersona('nurse', 'hr');
  await grace.addInitScript(() => localStorage.setItem('rota-passkey-snooze', '99999999999999'));
  await grace.goto('/people/me/');
  const mine = card(grace, 'Training');
  await mine.getByLabel('Course').selectOption({ label: 'Safeguarding adults' });
  await mine.getByLabel('Date done').fill('2027-03-01');
  await mine.getByLabel('Certificate').setInputFiles(
    pdfUpload('example-certificate.pdf', 'Example certificate', ['Safeguarding adults', 'Not a real certificate: for the help site pictures.']),
  );
  await reloads(grace, () => mine.getByRole('button', { name: 'Record' }).click());
  await expect(flash(grace)).toHaveText('Recorded. HR or your manager will verify your Safeguarding adults training.');

  const page = await fiona(asPersona);
  await page.goto('/people/team/');
  await expect(teamRow(page, GRACE)).toContainText('1 to verify');
  await teamRow(page, GRACE).getByRole('link', { name: /to verify/ }).click();
  await expect(page.getByRole('heading', { name: `${GRACE}: training` })).toBeVisible();
  const table = page.locator('main section.card').first();
  const pending = table.locator('tr.pending');
  await expect(pending).toContainText('Uploaded 3 Mar 2027 (done 1 Mar 2027)');
  const rect1 = await spanRect(page, pageHead(page), table);
  await highlight(page, pending.locator('td').nth(1), '2', { offset: 2 });
  await highlight(page, pending.getByRole('button', { name: 'Verify' }), '3');
  await shot(page, 'team/verify-an-upload-1', { rect: rect1 });

  // What Reject asks, without sending it.
  await page.setViewportSize({ width: WIDTH, height: 800 });
  await pending.getByRole('link', { name: 'Reject' }).click();
  await expect(page.getByRole('heading', { name: `Turn down ${GRACE}'s Safeguarding adults record?` })).toBeVisible();
  await page.getByLabel('Why it is turned down').fill('This is the children course certificate. Please upload the one for adults.');
  await page.locator('main h1').click(); // out of the box, so it shows no focus ring
  const rect2 = await spanRect(page, pageHead(page), page.locator('main section.card'));
  await highlight(page, page.getByRole('button', { name: 'Turn it down' }));
  await shot(page, 'team/verify-an-upload-2', { rect: rect2 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await page.getByRole('link', { name: 'Back' }).last().click();
  await reloads(page, () => page.locator('tr.pending').getByRole('button', { name: 'Verify' }).click());
  await expect(flash(page)).toHaveText(`Safeguarding adults verified for ${GRACE}.`);
  const row = page.locator('main table.list').getByRole('row', { name: /Safeguarding adults/ });
  await expect(row).toContainText('Current');
  const rect3 = await spanRect(page, flash(page), page.locator('main section.card').first());
  await highlight(page, row, undefined, { offset: 1 });
  await shot(page, 'team/verify-an-upload-3', { rect: rect3 });
});

test('record-a-training-session: basic life support for both', async ({ asPersona }) => {
  await teamTraining(asPersona);

  const page = await fiona(asPersona);
  await page.goto('/people/team/');
  const rect1 = await spanRect(page, pageHead(page), teamTable(page));
  // No badge: there is no room beside the link within the picture.
  await highlight(page, page.getByRole('link', { name: 'Record a training session' }), undefined, { offset: 2 });
  await shot(page, 'team/record-a-training-session-1', { rect: rect1 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await page.getByRole('link', { name: 'Record a training session' }).click();
  await page.getByLabel('Course').selectOption({ label: 'Basic life support' });
  await page.getByLabel('Date held').fill('2027-03-02');
  await page.getByLabel('Trainer').fill('Fiona Marsh');
  await page.getByLabel('Attendance sheet').setInputFiles(
    pdfUpload('example-attendance-sheet.pdf', 'Example attendance sheet', ['Basic life support, 2 March 2027', 'Not a real attendance sheet: for the help site pictures.']),
  );
  await page.getByLabel(GRACE).check();
  await page.getByLabel(OWEN).check();
  await page.locator('main h1').click(); // out of the date box, so no part of it is selected
  const form = page.locator('main section.card');
  const rect2 = await spanRect(page, pageHead(page), form);
  await highlight(page, page.getByRole('button', { name: 'Record the session' }), '6');
  await shot(page, 'team/record-a-training-session-2', { rect: rect2 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await reloads(page, () => page.getByRole('button', { name: 'Record the session' }).click());
  await expect(flash(page)).toHaveText('Basic life support on 2 Mar 2027 recorded for 2 people.');
  const rect3 = await spanRect(page, flash(page), teamTable(page));
  await highlight(page, flash(page));
  await shot(page, 'team/record-a-training-session-3', { rect: rect3 });
});

test('work-your-to-do-list: Owen is leaving', async ({ asPersona }) => {
  // Jo sets Owen's leaving date, which makes his leaver checklist: four jobs for Fiona.
  const jo = await asPersona('hr', 'hr');
  await jo.goto('/admin/people/employment/?q=Pryce');
  await jo.getByRole('link', { name: OWEN }).click();
  await jo.locator('#id_end_date').fill('2027-03-05');
  await jo.locator('#id_leaving_reason').selectOption({ label: 'Resigned' });
  await reloads(jo, () => jo.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(jo.getByText('was changed successfully')).toBeVisible();
  await jo.close();

  const page = await fiona(asPersona);
  await page.goto('/people/team/');
  const todo = card(page, 'To do');
  const handover = todo.getByRole('row', { name: /Handover completed/ });
  await expect(handover).toContainText('Overdue');
  const rect1 = await spanRect(page, todo, todo, 2); // the team table ends just above the card
  await highlight(page, handover.getByRole('button', { name: 'Done' }), '3');
  await shot(page, 'team/work-your-to-do-list-1', { rect: rect1 });

  await page.setViewportSize({ width: WIDTH, height: 800 });
  await reloads(page, () => handover.getByRole('button', { name: 'Done' }).click());
  await expect(flash(page)).toHaveText('Handover completed: done.');
  const after = card(page, 'To do');
  await expect(after.getByRole('row', { name: /Handover completed/ })).toHaveCount(0);
  const rect2 = await spanRect(page, flash(page), after);
  await highlight(page, flash(page));
  await shot(page, 'team/work-your-to-do-list-2', { rect: rect2 });
});
