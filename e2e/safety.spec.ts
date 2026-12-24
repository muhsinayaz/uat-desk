import { expect, test, type Page } from '@playwright/test';

const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
const result = (page: Page, name: string) => page.getByRole('group', { name: 'Result' }).getByRole('button', { name });

async function loadSample(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample cases' }).click();
  await page.getByRole('button', { name: 'Import 12 cases' }).click();
}

test('a result goes to the case the filter shows', async ({ page }) => {
  await loadSample(page);
  await page.getByLabel('Search cases').fill('TR-09');
  await expect(page.getByRole('heading', { name: 'Request above 2,000 goes to learning team' })).toBeVisible();
  await page.getByLabel('Search cases').fill('nothing like this');
  await expect(result(page, 'Passed')).toHaveCount(0);
  await page.getByLabel('Search cases').fill('');
  // With "Not run" as filter, a failed case leaves the list but stays open for its details.
  await page.getByLabel('Filter by status').selectOption('not-run');
  await result(page, 'Failed').click();
  await expect(page.getByLabel('Actual result')).toBeFocused();
  await expect(page.getByLabel('Severity')).toBeVisible();
});

test('importing again asks before it deletes results, and "Add to them" survives a mapping change', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Paste from a spreadsheet').fill('Id\tTitle\nA\tLogin');
  await page.getByRole('button', { name: 'Read pasted rows' }).click();
  await page.getByRole('button', { name: 'Import 1 cases' }).click();
  await result(page, 'Passed').click();

  await nav(page, 'Cases');
  await page.getByLabel('Paste from a spreadsheet').fill('Id\tTitle\tNote\nB\tLogout\tx');
  await page.getByRole('button', { name: 'Read pasted rows' }).click();
  await page.getByRole('button', { name: 'Import 1 cases' }).click();
  await expect(page.getByRole('status')).toContainText('1 recorded results');
  await expect(page.getByRole('button', { name: 'Import and delete 1 results' })).toBeVisible();
  await page.getByLabel('Add to them').check();
  await page.getByLabel('Steps').selectOption({ label: 'Note' });
  await expect(page.getByLabel('Add to them')).toBeChecked();
  await page.getByRole('button', { name: 'Import 1 cases' }).click();
  await expect(page.getByText('1 of 2 run')).toBeVisible();
});

test('a new result after signing sets the decision aside', async ({ page }) => {
  await loadSample(page);
  await nav(page, 'Sign-off');
  await page.getByLabel('Go with conditions').check();
  await page.getByLabel('Signed by').fill('Robin');
  await nav(page, 'Run');
  await result(page, 'Failed').click();
  await nav(page, 'Sign-off');
  await expect(page.getByText('The results changed after an earlier decision (Go with conditions, Robin)')).toBeVisible();
  await expect(page.getByLabel('Go with conditions')).not.toBeChecked();
  await expect(page.getByLabel('Signed by')).toHaveValue('');
});

test('a session deleted in one tab does not come back from another', async ({ page, context }) => {
  await loadSample(page);
  const other = await context.newPage();
  await other.goto('/#/sessions');
  await other.getByRole('button', { name: 'Delete' }).click();
  await other.getByRole('button', { name: /Click again/ }).click();
  await expect(page.getByRole('status')).toHaveText('This session was deleted in another tab.');
  await page.getByLabel('Tester').fill('Dana');
  await other.reload();
  await expect(other.getByText('Training requests 1.0 UAT')).toHaveCount(0);
});

test('when the storage is full, an import leaves the open session as it was', async ({ page }) => {
  await loadSample(page);
  await result(page, 'Passed').click();
  await page.evaluate(() => {
    let size = 1024 * 1024;
    let n = 0;
    while (size > 100) {
      try {
        localStorage.setItem(`fill-${n++}`, 'x'.repeat(size));
      } catch {
        size = Math.floor(size / 2);
      }
    }
  });
  const big = { cases: [{ id: 'A', title: 'Big', steps: 'y'.repeat(200000) }], results: {} };
  await nav(page, 'Sign-off');
  await page.locator('#import-json').setInputFiles({ name: 'big.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(big)) });
  await expect(page.getByRole('status')).toContainText('storage is full');
  await expect(page.locator('#session-title')).toHaveText('Training requests 1.0 UAT');
  await page.reload();
  await expect(page.locator('.report-head .facts')).toContainText('Passed1');
});

test('a signature from the previous version does not cover the first change made now', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('uat-desk:v1', JSON.stringify({
      version: 1, session: { name: 'Signed', system: '', build: '' }, tester: '',
      cases: [{ id: 'A', title: 'Login', steps: '', expected: '', group: '', criteria: '', priority: '', tester: '' }],
      results: { A: { status: 'passed' } }, signoff: { decision: 'go', conditions: '', name: 'Robin', role: '', date: '' },
    }));
  });
  await page.reload();
  await result(page, 'Failed').click();
  await nav(page, 'Sign-off');
  await expect(page.getByText('The results changed after an earlier decision (Go, Robin)')).toBeVisible();
});

test('in round 2 a passed case is read-only until it is tested again', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Paste from a spreadsheet').fill('Id\tTitle\nA\tDesktop\nB\tPhone');
  await page.getByRole('button', { name: 'Read pasted rows' }).click();
  await page.getByRole('button', { name: 'Import 2 cases' }).click();
  await result(page, 'Passed').click();
  await page.getByLabel('Actual result').fill('Works on desktop');
  await page.getByRole('button', { name: 'Next case' }).click();
  await result(page, 'Failed').click();
  await page.getByRole('button', { name: 'Start round 2' }).click();
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByLabel('Actual result')).toBeDisabled();
  await page.getByRole('button', { name: 'Test again in round 2' }).click();
  await expect(page.getByLabel('Actual result')).toHaveValue('');
  await expect(page.getByText('Round 1: Passed - Works on desktop')).toBeVisible();
});

test('unsaved work is not left behind when the storage is full', async ({ page }) => {
  await loadSample(page);
  await page.evaluate(() => {
    let size = 1024 * 1024;
    let n = 0;
    while (size > 100) {
      try {
        localStorage.setItem(`fill-${n++}`, 'x'.repeat(size));
      } catch {
        size = Math.floor(size / 2);
      }
    }
  });
  await page.getByLabel('Actual result').fill('z'.repeat(5000));
  await expect(page.getByRole('status')).toContainText('storage is full');
  await page.locator('#session-title').click();
  await page.getByRole('button', { name: 'Start a new session' }).click();
  await expect(page.getByRole('status')).toContainText('this session stays open');
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('fill-')).forEach((k) => localStorage.removeItem(k)));
  await page.getByRole('button', { name: 'Start a new session' }).click();
  await page.locator('#session-title').click();
  await page.getByRole('row', { name: /Training requests/ }).getByRole('button', { name: 'Open session' }).click();
  await nav(page, 'Run');
  await expect(page.getByLabel('Actual result')).toHaveValue('z'.repeat(5000));
});
