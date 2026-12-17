import type { Page } from '@playwright/test';
import { expect } from './fixtures';
import { pdfUpload } from './example-file';
import type { AppKey } from './login';
import type { PersonaKey } from './personas';

// Practice HR set-up steps for the scenarios, each done by Jo Whitaker (HR admin)
// through Practice HR's own screens. The demo seed records no checks, training,
// policies or documents, and needs none for any title, so a scenario adds what
// it shows. Each step opens its own page and closes it.

export type AsPersona = (persona: PersonaKey, app: AppKey) => Promise<Page>;

/** Runs an action that makes the page submit itself, and waits for the new page. */
export async function reloads(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), action()]);
}

/** Jo opens a check type or course in the admin and adds position titles to its Positions. */
export async function needFor(
  asPersona: AsPersona,
  list: 'checks/checktype' | 'training/course',
  name: string,
  titles: string[],
): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto(`/admin/${list}/`);
  await page.getByRole('link', { name, exact: true }).click();
  await page.locator('#id_positions_from').selectOption(titles.map((label) => ({ label })));
  await page.locator('#id_positions_add').click();
  await reloads(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(page.getByText('was changed successfully')).toBeVisible();
  await page.close();
}

/** Jo asks someone for evidence of a check (Checks > Ask for evidence). */
export async function askForEvidence(asPersona: AsPersona, person: string, check: string): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/checks/check/');
  await page.getByRole('link', { name: 'Ask for evidence' }).click();
  await page.getByLabel('Person').selectOption({ label: person });
  await page.getByLabel('Check').selectOption({ label: check });
  await reloads(page, () => page.getByRole('button', { name: 'Ask for evidence' }).click());
  await expect(page.getByText(`${person} has been asked for their ${check} evidence.`)).toBeVisible();
  await page.close();
}

/** Jo records a clear check for someone in the admin (Checks > Add). `evidence`
 *  attaches an example PDF, for a type whose evidence is a file. */
export async function recordCheck(
  asPersona: AsPersona,
  person: string,
  check: string,
  doneOn: string,
  opts: { evidence?: boolean } = {},
): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/checks/check/add/');
  await page.getByLabel('Employee').selectOption({ label: person });
  await page.getByLabel('Check type').selectOption({ label: check });
  await page.getByLabel('Done on').fill(doneOn);
  await page.getByLabel('Outcome').selectOption({ label: 'Clear' });
  if (opts.evidence) {
    await page
      .locator('#id_upload')
      .setInputFiles(pdfUpload('example-evidence.pdf', 'Example document', ['Not a real document: for the help site pictures.']));
  }
  await reloads(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(page.getByText('was added successfully')).toBeVisible();
  await page.close();
}

/** Jo records a course someone has done, on their training page (Training matrix > their name). */
export async function recordTraining(asPersona: AsPersona, person: string, course: string, doneOn: string): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto('/training/matrix/');
  await page.getByRole('link', { name: person }).click();
  await page.getByLabel('Course').selectOption({ label: course });
  await page.getByLabel('Date done').fill(doneOn);
  await reloads(page, () => page.getByRole('button', { name: 'Record' }).click());
  await expect(page.getByText(`${course} recorded for ${person}.`)).toBeVisible();
  await page.close();
}
