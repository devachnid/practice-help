import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { highlight, highlightBoth, shot, spanRect } from '../helpers';
import { resetApps, stopApps } from '../apps';
import { pdfUpload } from '../example-file';
import { PERSONAS } from '../personas';
import { backdateLookups, fixtureLookup } from '../register-lookups';
import { fillIssue, needFor, recordCheck, recordTraining, reloads, type AsPersona } from '../hr-admin';

// Practice HR's admin, as Jo Whitaker (HR admin). The demo seed records no
// checks, training, policies or registrations, and needs none for any title, so
// each test sets up what it shows through Practice HR's own screens. Every test
// starts from the snapshot and none depends on another.
//
// Register lookups: no picture comes from the real GMC, NMC or GPhC. The final
// Check now is never pressed (and any outside request would fail before leaving
// the machine: NO_OUTSIDE_NETWORK in apps.ts). The rows after a lookup are
// written by capture/register-lookups.ts with fixed, fictional results.
test.beforeEach(async () => {
  test.setTimeout(240_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

const WIDTH = 1280;
// The admin's own small forms (Ask for evidence, Record the result, Issue new
// version) are at most this wide: the picture stops at the form's edge.
const FORM = 760;
const SOPHIE = 'Sophie Brennan';
const GRACE = 'Grace Tanaka';
const NURSES = ['Lead Nurse', 'Practice Nurse'];
// A fictional NMC PIN: the right shape, but X is not a letter the NMC uses there.
const PIN = '00X0000X';

/** Jo in Practice HR's admin, the menu closed so the forms get the width. */
async function jo(asPersona: AsPersona, width = WIDTH): Promise<Page> {
  const page = await asPersona('hr', 'hr');
  await page.setViewportSize({ width, height: 800 });
  return page;
}

/** Moves focus out of the form, so no box shows a focus ring or a selection. */
const blur = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
const resetViewport = (page: Page, width = WIDTH) => page.setViewportSize({ width, height: 800 });

/** Opens someone's record under People > Employees. */
async function openEmployee(page: Page, name: string): Promise<void> {
  const last = name.split(' ').pop()!;
  await page.goto(`/admin/people/employee/?q=${last}`);
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.locator('#id_first_name')).toBeVisible();
}

/** The Compliance tab of a person's record (a link with no address). */
const tab = (page: Page, name: 'Details' | 'Compliance') =>
  page.locator('a[x-on\\:click]').getByText(name, { exact: true }).first();
async function openCompliance(page: Page, name: string): Promise<void> {
  await openEmployee(page, name);
  await tab(page, 'Compliance').click();
  await expect(page.getByText('Registrations', { exact: true })).toBeVisible();
}

/** The table that follows a heading on the Compliance tab ("Checks", "Policies"). */
const tabTable = (page: Page, heading: string) =>
  page.locator('h3', { hasText: new RegExp(`^${heading}$`) }).locator('xpath=following-sibling::*[1]');
/** A filter_horizontal box's chosen list, as the admin draws it. */
const chosen = (page: Page) => page.locator('#id_positions_to');
/** The two boxes of the Positions field, with their titles and buttons. */
const positionsField = (page: Page) =>
  page.locator('#id_positions_from').locator('xpath=ancestor::*[.//*[@id="id_positions_to"]][1]');

async function movePositions(page: Page, titles: string[]): Promise<void> {
  await page.locator('#id_positions_from').selectOption(titles.map((label) => ({ label })));
  await page.locator('#id_positions_add').click();
  await expect(chosen(page).locator('option')).toHaveCount(titles.length);
}

const flash = (page: Page) => page.locator('.flashes .flash').first();

// ---- record-a-check --------------------------------------------------------

test('record-a-check: a DBS check for Sophie from her Compliance tab', async ({ asPersona }) => {
  await needFor(asPersona, 'checks/checktype', 'DBS', ['Receptionist', 'Reception Manager']);
  const page = await jo(asPersona);
  await openCompliance(page, SOPHIE);
  const checks = tabTable(page, 'Checks');
  const dbs = checks.getByRole('row', { name: /DBS/ });
  await expect(dbs).toContainText('Missing');
  const r1 = await spanRect(page, page.locator('h3', { hasText: /^Checks$/ }), checks, 16);
  await highlight(page, dbs.getByRole('link', { name: 'Record' }), '2');
  await shot(page, 'compliance/record-a-check-1', { rect: r1 });
  await resetViewport(page);

  await dbs.getByRole('link', { name: 'Record' }).click();
  await expect(page.locator('#id_employee')).toHaveValue(/\d+/);
  await page.getByLabel('Done on').fill('20/11/2026');
  await page.getByLabel('Outcome').selectOption({ label: 'Clear' });
  await page.getByLabel('Reference').fill('000000000001');
  await page.getByLabel('DBS disclosure level').selectOption({ label: 'Enhanced' });
  await blur(page);
  const r2 = await spanRect(page, page.locator('#id_employee'), page.locator('#id_dbs_update_service'), 24);
  await highlightBoth(page, page.locator('label[for="id_done_on"]'), page.locator('#id_outcome'), '3', { offset: 2, side: 'right' });
  await highlightBoth(page, page.locator('label[for="id_reference"]'), page.locator('#id_reference'), '5', { offset: 2, side: 'right' });
  await highlightBoth(page, page.locator('label[for="id_dbs_level"]'), page.locator('#id_dbs_level'), undefined, { offset: 2 });
  await shot(page, 'compliance/record-a-check-2', { rect: { ...r2, x: 0, width: WIDTH } });
  await resetViewport(page);
  await reloads(page, () => page.locator('button[name="_save"]').click());
  await expect(page.getByText('was added successfully')).toBeVisible();

  await openCompliance(page, SOPHIE);
  const after = tabTable(page, 'Checks').getByRole('row', { name: /DBS/ });
  await expect(after).toContainText('Current');
  await expect(after).toContainText('20 Nov 2029');
  const r3 = await spanRect(page, page.locator('h3', { hasText: /^Checks$/ }), tabTable(page, 'Checks'), 16);
  await shot(page, 'compliance/record-a-check-3', { rect: r3 });
});

// ---- ask-someone-for-evidence ---------------------------------------------

test('ask-someone-for-evidence: right to work from Sophie, then the result', async ({ asPersona }) => {
  await needFor(asPersona, 'checks/checktype', 'Right to work', ['Receptionist']);
  await needFor(asPersona, 'checks/checktype', 'References', ['Receptionist']);
  for (const who of ['Liam Doyle', 'Aisha Rahman', SOPHIE]) await recordCheck(asPersona, who, 'References', '2024-02-12');

  const page = await jo(asPersona);
  await page.goto('/admin/checks/check/');
  const ask = page.getByRole('link', { name: 'Ask for evidence' });
  // No badge: there is no room above the button, and inside it would cover the label.
  await highlight(page, ask);
  await shot(page, 'compliance/ask-someone-for-evidence-1', { rect: { x: 0, y: 0, width: WIDTH, height: 340 } });

  await ask.click();
  await page.getByLabel('Person').selectOption({ label: SOPHIE });
  await page.getByLabel('Check').selectOption({ label: 'Right to work' });
  await blur(page);
  const button = page.getByRole('button', { name: 'Ask for evidence' });
  const r2 = await spanRect(page, page.locator('main label, #content label').first(), button, 24);
  await highlight(page, button, '2', { side: 'right' });
  await shot(page, 'compliance/ask-someone-for-evidence-2', { rect: { ...r2, x: 0, width: FORM } });
  await resetViewport(page);
  await reloads(page, () => button.click());
  const message = page.getByText(`${SOPHIE} has been asked for their Right to work evidence. They see it on My record.`);
  await expect(message).toBeVisible();
  await highlight(page, message);
  await shot(page, 'compliance/ask-someone-for-evidence-3', { rect: { x: 0, y: 0, width: WIDTH, height: 300 } });

  // Sophie uploads her evidence from My record (as in upload-evidence-hr-asked-for).
  const sophie = await asPersona('employee', 'hr');
  await sophie.addInitScript(() => localStorage.setItem('rota-passkey-snooze', '99999999999999'));
  await sophie.goto('/people/me/');
  const row = sophie.getByRole('row', { name: /Right to work/ });
  await row.getByLabel('Upload your right to work evidence').setInputFiles(
    pdfUpload('example-evidence.pdf', 'Example document', ['Not a real document: for the help site pictures.']),
  );
  await reloads(sophie, () => row.getByRole('button', { name: 'Upload', exact: true }).click());
  await expect(flash(sophie)).toHaveText('Uploaded. HR will record your Right to work check.');
  await sophie.close();

  // Jo records the result from the waiting check.
  await page.goto('/admin/checks/check/?awaiting__exact=1');
  await page.getByRole('link', { name: SOPHIE }).click();
  await page.getByRole('link', { name: 'Record the result' }).click();
  await expect(page.getByRole('link', { name: 'example-evidence.pdf' })).toBeVisible();
  await page.getByLabel('Done on').fill('2027-03-03');
  await page.getByLabel('Outcome').selectOption({ label: 'Clear' });
  await blur(page);
  const record = page.getByRole('button', { name: 'Record the result' });
  const r4 = await spanRect(page, page.getByRole('link', { name: 'example-evidence.pdf' }), record, 24);
  await highlight(page, page.getByRole('link', { name: 'example-evidence.pdf' }), undefined, { offset: 2 });
  await highlight(page, record, '3', { side: 'right' });
  await shot(page, 'compliance/ask-someone-for-evidence-4', { rect: { ...r4, x: 0, width: FORM } });
  await resetViewport(page);
  await reloads(page, () => record.click());
  await expect(page.getByText(`Right to work for ${SOPHIE}: recorded.`)).toBeVisible();
});

// ---- record-a-professional-registration -----------------------------------

test('record-a-professional-registration: Grace Tanaka on the NMC', async ({ asPersona }) => {
  const page = await jo(asPersona);
  await page.goto('/admin/registers/registerbody/');
  await page.getByRole('link', { name: 'NMC', exact: true }).click();
  await movePositions(page, NURSES);
  await blur(page);
  const field = positionsField(page);
  const r1 = await spanRect(page, page.locator('#id_name, .field-name').first(), field, 24);
  await highlight(page, chosen(page), '2');
  await shot(page, 'compliance/record-a-professional-registration-1', { rect: { ...r1, x: 0, width: WIDTH } });
  await resetViewport(page);
  await reloads(page, () => page.locator('button[name="_save"]').click());
  await expect(page.getByText('was changed successfully')).toBeVisible();

  await openEmployee(page, GRACE);
  const box = page.getByLabel('NMC PIN number');
  await box.fill(PIN);
  await blur(page);
  const r2 = await spanRect(page, page.getByText('NI number', { exact: true }), page.getByText('NMC; checked on the register'), 20);
  await highlightBoth(page, page.getByText('NMC PIN number', { exact: true }), box, '2', { offset: 2 });
  await shot(page, 'compliance/record-a-professional-registration-2', { rect: { ...r2, x: 0, width: WIDTH } });
  await resetViewport(page);
  await reloads(page, () => page.locator('button[name="_continue"]').click());
  await expect(page.getByText('was changed successfully')).toBeVisible();

  await tab(page, 'Compliance').click();
  const regs = tabTable(page, 'Registrations');
  const nmc = regs.getByRole('row', { name: /NMC/ });
  await expect(nmc).toContainText('Not checked yet (not verified)');
  const r3 = await spanRect(page, tab(page, 'Details'), regs, 16);
  await highlight(page, nmc.locator('td').last(), '2');
  await shot(page, 'compliance/record-a-professional-registration-3', { rect: { ...r3, x: 0, width: WIDTH } });
  await resetViewport(page);

  // The confirmation page. Its Check now would fetch the NMC's register: never pressed.
  await nmc.getByRole('link', { name: 'Check now' }).click();
  await expect(page.getByRole('heading', { name: `Check ${GRACE}'s NMC registration now?` })).toBeVisible();
  const confirm = page.getByRole('button', { name: 'Check now' });
  const r4 = await spanRect(page, page.locator('main h1'), page.locator('main section.card'), 16);
  await highlight(page, confirm, '3');
  await shot(page, 'compliance/record-a-professional-registration-4', { rect: r4 });
  await resetViewport(page);

  // After a lookup: a fixed, clear result written by Practice HR's lookup service.
  fixtureLookup({ person: GRACE, body: 'nmc', by: PERSONAS.hr.email, outcome: 'clear', status: 'Effective registration', name: GRACE });
  await openCompliance(page, GRACE);
  const clear = tabTable(page, 'Registrations').getByRole('row', { name: /NMC/ });
  await expect(clear).toContainText('Effective registration (not verified)');
  const r5 = await spanRect(page, tab(page, 'Details'), tabTable(page, 'Registrations'), 16);
  await shot(page, 'compliance/record-a-professional-registration-5', { rect: { ...r5, x: 0, width: WIDTH } });
  await resetViewport(page);

  // When a lookup fails: the clear result a week ago, then a page that could not be read.
  backdateLookups(GRACE, 'nmc', 7);
  fixtureLookup({ person: GRACE, body: 'nmc', by: PERSONAS.hr.email, outcome: 'unreadable', status: 'FetchError', name: '' });
  await openCompliance(page, GRACE);
  const failed = tabTable(page, 'Registrations').getByRole('row', { name: /NMC/ });
  await expect(failed).toContainText('Could not be read on 3 Mar 2027; last result: Effective registration (not verified)');
  const r6 = await spanRect(page, tab(page, 'Details'), tabTable(page, 'Registrations'), 16);
  await shot(page, 'compliance/record-a-professional-registration-6', { rect: { ...r6, x: 0, width: WIDTH } });
});

// ---- set-who-needs-a-course -------------------------------------------------

test('set-who-needs-a-course: fire safety for Reception', async ({ asPersona }) => {
  // Sophie's certificate is recorded first, as the guide advises.
  await recordTraining(asPersona, SOPHIE, 'Fire safety', '2026-10-05');

  const page = await jo(asPersona);
  await page.goto('/admin/training/course/');
  await page.getByRole('link', { name: 'Fire safety', exact: true }).click();
  await movePositions(page, ['Reception Manager', 'Receptionist']);
  await blur(page);
  const r1 = await spanRect(page, page.locator('#id_name'), page.locator('#id_delivery'), 24);
  await highlight(page, chosen(page), '3');
  await shot(page, 'compliance/set-who-needs-a-course-1', { rect: { ...r1, x: 0, width: WIDTH } });
  await resetViewport(page);
  await reloads(page, () => page.locator('button[name="_save"]').click());
  await expect(page.getByText('was changed successfully')).toBeVisible();

  // At once: the matrix shows who is missing it.
  await page.goto('/training/matrix/?show=all');
  const team = page.getByLabel('Team');
  await team.selectOption({ label: 'Reception' });
  await reloads(page, () => page.getByRole('button', { name: /Show|Filter|Apply/ }).first().click());
  const grid = page.locator('main table').first();
  await expect(grid.getByRole('row', { name: /Liam Doyle/ })).toContainText('Missing');
  await expect(grid.getByRole('row', { name: /Sophie Brennan/ })).toContainText('Current');
  const r2 = await spanRect(page, grid, grid, 16);
  await highlightBoth(page, grid.locator('th').nth(1), grid.getByRole('row', { name: /Aisha Rahman/ }).locator('td, th').last());
  await shot(page, 'compliance/set-who-needs-a-course-2', { rect: r2 });
});

// ---- issue-a-policy-for-signing --------------------------------------------

test('issue-a-policy-for-signing: a chaperone policy for the nurses', async ({ asPersona }) => {
  const page = await jo(asPersona);
  await page.goto('/admin/documents/policy/add/');
  await page.getByLabel('Title').fill('Chaperone policy');
  await movePositions(page, [...NURSES, 'Healthcare Assistant']);
  await blur(page);
  const r1 = await spanRect(page, page.locator('#id_title'), positionsField(page), 24);
  await highlight(page, chosen(page), '3');
  await shot(page, 'compliance/issue-a-policy-for-signing-1', { rect: { ...r1, x: 0, width: WIDTH } });
  await resetViewport(page);
  await reloads(page, () => page.getByRole('button', { name: 'Save and continue editing' }).click());

  await page.getByRole('link', { name: 'Issue new version' }).click();
  await fillIssue(page, 'Chaperone policy', 'v1', 28);
  await blur(page);
  const issue = page.getByRole('button', { name: 'Issue this version' });
  const r2 = await spanRect(page, page.locator('label[for="id_label"]'), issue, 24);
  await highlight(page, issue, '9', { side: 'right' });
  await shot(page, 'compliance/issue-a-policy-for-signing-2', { rect: { ...r2, x: 0, width: FORM } });
  await resetViewport(page);
  await reloads(page, () => issue.click());
  const issued = page.getByText('Chaperone policy (v1) issued. Everyone it applies to is asked to sign it.');
  await expect(issued).toBeVisible();

  await openCompliance(page, GRACE);
  const policies = tabTable(page, 'Policies');
  const row = policies.getByRole('row', { name: /Chaperone policy/ });
  await expect(row).toContainText('Awaiting signature');
  await expect(row).toContainText('31 Mar 2027');
  const r3 = await spanRect(page, page.locator('h3', { hasText: /^Policies$/ }), policies, 16);
  await shot(page, 'compliance/issue-a-policy-for-signing-3', { rect: r3 });
});

