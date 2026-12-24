import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();

async function save(page: Page, button: string) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  return (await (await download).path())!;
}

test('the lead hands out files, a tester returns one, the report has the results', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample cases' }).click();
  await page.getByRole('button', { name: 'Import 12 cases' }).click();
  await nav(page, 'Cases');
  await page.getByLabel('Budget limit').fill('Kim');
  await page.getByLabel('Withdrawing').fill('Dana');
  await page.getByLabel('Withdrawing').blur();
  await expect(page.getByRole('button', { name: 'File for Dana (1)' })).toBeVisible();
  const part = await save(page, 'File for Kim (2)');

  // Kim works in another browser.
  const kim = await (await browser.newContext()).newPage();
  await kim.goto('/#/sessions');
  await kim.locator('#import-json').setInputFiles(part);
  await expect(kim.getByRole('status')).toHaveText('Session imported: 2 cases.');
  await expect(kim.getByLabel('Tester')).toHaveValue('Kim');
  await nav(kim, 'Run');
  await kim.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Failed' }).click();
  await kim.getByLabel('Severity').selectOption('minor');
  await kim.locator('#evidence-file').setInputFiles({ name: 'kim.png', mimeType: 'image/png', buffer: await kim.screenshot() });
  await expect(kim.getByRole('img', { name: 'kim.png' })).toBeVisible();
  await nav(kim, 'Sign-off');
  const returned = await save(kim, 'Export session');

  await page.locator('#merge-files').setInputFiles([{ name: 'kim.json', mimeType: 'application/json', buffer: await readFile(returned) }, { name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('nope') }]);
  await expect(page.getByRole('status')).toContainText('kim.json: results added: 1, points added: 0.');
  await expect(page.getByRole('status')).toContainText('broken.json: This file is not a UAT Desk session export.');
  await nav(page, 'Run');
  await page.getByRole('button', { name: /UAT-09/ }).click();
  await expect(page.getByText('Recorded by Kim')).toBeVisible();
  await expect(page.getByRole('img', { name: 'kim.png' })).toBeVisible();
});

test('opens an Excel file: the right sheet, Turkish headers, line breaks and formatted text', async ({ page }) => {
  await page.goto('/');
  await page.locator('#file').setInputFiles('e2e/fixtures/cases.xlsx');
  await expect(page.getByText('3 rows found')).toBeVisible();
  await page.getByRole('button', { name: 'Import 3 cases' }).click();
  await expect(page.getByRole('heading', { name: 'Şifre sıfırlama & <giriş>' })).toBeVisible();
  await expect(page.locator('.box').first()).toHaveText('1. Aç\n2. Sıfırla', { useInnerText: true });
  await page.getByRole('button', { name: 'Next case' }).click();
  await expect(page.getByRole('heading', { name: 'Kalın ve düz' })).toBeVisible();
  await expect(page.getByText('No steps given')).toBeVisible();
});

test('says what to do with a file it cannot read', async ({ page }) => {
  await page.goto('/');
  await page.locator('#file').setInputFiles({ name: 'old.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0]) });
  await expect(page.getByRole('status')).toContainText('old Excel format');
  await page.locator('#file').setInputFiles({ name: 'broken.xlsx', mimeType: 'application/zip', buffer: Buffer.from([0x50, 0x4b, 3, 4, 0, 0]) });
  await expect(page.getByRole('status')).toContainText('could not be read');
});

test('copies a failed case as a bug report', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample cases' }).click();
  await page.getByRole('button', { name: 'Import 12 cases' }).click();
  await page.locator('body').press('f');
  await page.getByLabel('Actual result').fill('Nothing happens');
  await page.getByRole('button', { name: 'Copy as bug report' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text.replace(/\r/g, '')).toContain('[UAT-01] Submit a complete request\n\nSteps:\n1. Sign in as Alex');
  expect(text).toContain('Nothing happens');
});
