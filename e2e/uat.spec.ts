import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A 1x1 PNG, enough to exercise the screenshot pipeline.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

async function loadSample(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample cases' }).click();
  await page.getByRole('button', { name: 'Import 12 cases' }).click();
  await expect(page.getByRole('status')).toHaveText('12 cases imported.');
}

const caseList = (page: Page) => page.getByRole('list', { name: 'Test cases' });
const result = (page: Page, name: string) => page.getByRole('group', { name: 'Result' }).getByRole('button', { name });

test('imports pasted spreadsheet rows and lets the user fix the column mapping', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Paste from a spreadsheet').fill('Ref\tWhat to test\tExpected\nX-1\tLogin works\tHome page opens\nX-2\tLogout works\tLogin page opens');
  await page.getByRole('button', { name: 'Read pasted rows' }).click();

  // "Ref" is not a known id header, so the id is unmapped and the first free column becomes the title.
  await expect(page.getByText('2 rows found')).toBeVisible();
  await page.getByLabel('Id').selectOption({ label: 'Ref' });
  await page.getByLabel('Title').selectOption({ label: 'What to test' });
  await page.getByRole('button', { name: 'Import 2 cases' }).click();

  await expect(caseList(page).getByRole('button')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Login works' })).toBeVisible();
  await expect(page.getByText('Home page opens')).toBeVisible();
});

test('records results with buttons and keyboard, keeps them after reload', async ({ page }) => {
  await loadSample(page);
  await page.getByLabel('Tester').fill('Dana');

  await result(page, 'Passed').click();
  await expect(result(page, 'Passed')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Recorded by Dana')).toBeVisible();

  await page.getByRole('button', { name: 'Next case' }).click();
  await expect(page.getByRole('heading', { name: 'Submit with required fields empty' })).toBeVisible();
  await page.locator('body').press('f');
  await page.getByLabel('Actual result').fill('Form was saved without a course name');
  await page.getByLabel('Severity').selectOption('critical');
  await page.getByLabel('Defect or blocker').fill('BUG-17');

  await page.reload();
  await caseList(page).getByRole('button', { name: /UAT-02/ }).click();
  await expect(page.getByLabel('Actual result')).toHaveValue('Form was saved without a course name');
  await expect(page.getByLabel('Severity')).toHaveValue('critical');

  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByText('run (2 of 12)')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'BUG-17' })).toBeVisible();
});

test('filters cases by status and search text', async ({ page }) => {
  await loadSample(page);
  await result(page, 'Passed').click();
  await page.getByLabel('Filter by status').selectOption('passed');
  await expect(caseList(page).getByRole('button')).toHaveCount(1);
  await page.getByLabel('Filter by status').selectOption('');
  await page.getByLabel('Search cases').fill('TR-09');
  await expect(caseList(page).getByRole('button')).toHaveCount(1);
  await expect(caseList(page)).toContainText('UAT-09');
});

test('attaches screenshots as evidence', async ({ page }) => {
  await loadSample(page);
  await page.locator('#evidence-file').setInputFiles({ name: 'error.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('img', { name: 'error.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('img', { name: 'error.png' })).toHaveCount(0);
});

test('sign-off suggests a decision and exports results for Excel', async ({ page }) => {
  await loadSample(page);
  await result(page, 'Failed').click();
  await page.getByLabel('Severity').selectOption('minor');

  await page.getByRole('link', { name: 'Sign-off' }).click();
  await expect(page.getByText('Suggested from the results: No-go. 11 cases have not been run.')).toBeVisible();
  await page.getByLabel('Go with conditions').check();
  await page.getByLabel('Signed by').fill('Robin');

  await page.getByLabel('CSV for').selectOption(';');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export results as CSV' }).click();
  const file = await (await download).path();
  const csv = await readFile(file, 'utf8');
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain('UAT-01;Submit a complete request;Submitting a request;TR-01, TR-05;Failed');

  await page.reload();
  await expect(page.getByLabel('Go with conditions')).toBeChecked();
  await expect(page.getByLabel('Signed by')).toHaveValue('Robin');
});

test('exports a session, starts over and imports it back', async ({ page }) => {
  await loadSample(page);
  await result(page, 'Blocked').click();
  await page.getByRole('link', { name: 'Sign-off' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export session' }).click();
  const path = await (await download).path();

  // Erasing needs a second click, so one stray click cannot lose a session.
  await page.getByRole('button', { name: 'Start a new session' }).click();
  await page.getByRole('button', { name: 'Click again to erase this session' }).click();
  await expect(page.getByRole('status')).toHaveText('Started a new, empty session.');
  await page.getByRole('button', { name: 'Try with sample cases' }).click();
  await page.getByRole('button', { name: 'Import 12 cases' }).click();
  await page.getByRole('link', { name: 'Sign-off' }).click();
  await page.locator('#import-json').setInputFiles(path);
  await expect(page.getByRole('status')).toHaveText('Session imported: 12 cases.');
  await expect(page.locator('.facts')).toContainText('Blocked1');
});
