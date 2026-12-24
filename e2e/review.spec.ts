import { expect, test, type Page } from '@playwright/test';

async function loadSample(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample cases' }).click();
  await page.getByRole('button', { name: 'Import 12 cases' }).click();
}

const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();

test('review: agree on a case, raise a question, answer it and agree', async ({ page }) => {
  await loadSample(page);
  await nav(page, 'Review');
  await page.getByRole('button', { name: 'Yes, agreed' }).click();
  await expect(page.getByText('1 of 12 agreed')).toBeVisible();

  await page.getByRole('button', { name: 'Next case' }).click();
  await page.getByRole('button', { name: 'What happens if the person who decides is away?' }).click();
  await expect(page.getByLabel('Point', { exact: true })).toBeFocused();
  await page.getByLabel('Who should answer').fill('HR');
  await page.getByRole('button', { name: 'Add point' }).click();
  await expect(page.getByRole('button', { name: 'Yes, agreed' })).toBeDisabled();

  await page.reload();
  await nav(page, 'Open points');
  await expect(page.getByRole('heading', { name: 'HR (1)' })).toBeVisible();
  await page.getByLabel('Answer or decision').fill('The deputy decides');
  await page.getByRole('button', { name: 'Close point' }).click();
  await expect(page.getByRole('heading', { name: 'Closed points (1)' })).toBeVisible();

  await page.getByRole('link', { name: 'UAT-02' }).click();
  await expect(page.getByRole('heading', { name: 'Submit with required fields empty' })).toBeVisible();
  await page.getByRole('button', { name: 'Yes, agreed' }).click();
  await expect(page.getByText('2 of 12 agreed')).toBeVisible();
});

test('something new during testing does not fail the case but shows on the sign-off page', async ({ page }) => {
  await loadSample(page);
  const list = page.getByRole('list', { name: 'Test cases' }).getByRole('button');
  for (let i = 0; i < 12; i++) {
    await list.nth(i).click();
    await page.locator('body').press('p');
  }
  await page.getByLabel('Type').selectOption('requirement');
  await page.getByLabel('Point', { exact: true }).fill('Email also goes to the assistant <b>');
  await page.getByRole('button', { name: 'Add point' }).click();

  await nav(page, 'Sign-off');
  await expect(page.getByText('Go with conditions. 1 question or missing requirement is still open.')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Email also goes to the assistant <b>' })).toBeVisible();
  await expect(page.locator('.findings')).toContainText('Missing requirements1');
});

test('open points copy as text and need two clicks to delete', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await loadSample(page);
  await nav(page, 'Open points');
  await page.getByRole('button', { name: 'Add point' }).click();
  await expect(page.getByRole('status')).toHaveText('Write the point first.');
  await page.getByLabel('Point', { exact: true }).fill('Who owns the training budget?');
  await page.getByRole('button', { name: 'Add point' }).click();
  await page.getByRole('button', { name: 'Copy as text' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('- Question: Who owns the training budget?');
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Click again to delete' }).click();
  await expect(page.getByText('Who owns the training budget?')).toHaveCount(0);
});

test('importing corrected cases again keeps the points and the agreement on unchanged cases', async ({ page }) => {
  await page.goto('/');
  const importRows = async (rows: string) => {
    await page.getByLabel('Paste from a spreadsheet').fill(rows);
    await page.getByRole('button', { name: 'Read pasted rows' }).click();
    await page.getByRole('button', { name: 'Import 2 cases' }).click();
  };
  await importRows('Id\tTitle\nX-1\tLogin\nX-2\tLogout');
  await nav(page, 'Review');
  await page.getByRole('button', { name: 'Yes, agreed' }).click();
  await page.getByRole('button', { name: 'Next case' }).click();
  await page.getByRole('button', { name: 'Yes, agreed' }).click();
  await nav(page, 'Open points');
  await page.getByLabel('Point', { exact: true }).fill('Single sign-on?');
  await page.getByRole('button', { name: 'Add point' }).click();
  await nav(page, 'Cases');
  await importRows('Id\tTitle\nX-1\tLogin\nX-2\tLogout from every device');
  await nav(page, 'Review');
  await expect(page.getByText('1 of 2 agreed')).toBeVisible();
  await nav(page, 'Open points');
  await expect(page.getByText('Single sign-on?')).toBeVisible();
});
