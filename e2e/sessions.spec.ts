import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function loadSample(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample cases' }).click();
  await page.getByRole('button', { name: 'Import 12 cases' }).click();
}

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const loaded = (page: Page, name: string) => expect.poll(() => page.getByRole('img', { name }).evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

test('second round: only the failed case is tested again and its history stays', async ({ page }) => {
  await loadSample(page);
  const list = page.getByRole('list', { name: 'Test cases' }).getByRole('button');
  for (let i = 0; i < 12; i++) {
    await list.nth(i).click();
    await page.locator('body').press(i === 3 ? 'f' : 'p');
  }
  await list.nth(3).click();
  await page.getByLabel('Defect or blocker').fill('BUG-4');
  await page.getByRole('button', { name: 'Start round 2' }).click();
  await expect(page.getByText('11 of 12 run')).toBeVisible();
  await expect(page.getByText('Round 1: Failed - BUG-4')).toBeVisible();

  await page.getByRole('link', { name: 'Progress' }).click();
  await page.getByRole('button', { name: 'Go back to round 1' }).click();
  await page.getByRole('button', { name: 'Start round 2' }).click();
  await page.locator('body').press('p');
  await page.getByRole('link', { name: 'Sign-off' }).click();
  await expect(page.getByText('Suggested from the results: Go.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Rounds' })).toBeVisible();
});

test('several sessions: start another, go back, delete one', async ({ page }) => {
  await loadSample(page);
  await page.locator('#session-title').click();
  await page.getByRole('button', { name: 'Start a new session' }).click();
  await page.getByLabel('Session name').fill('Second project');
  await page.locator('#session-title').click();
  await expect(page.getByRole('row')).toHaveCount(3);

  await page.getByRole('row', { name: /Training requests/ }).getByRole('button', { name: 'Open session' }).click();
  await expect(page.locator('#session-title')).toHaveText('Training requests 1.0 UAT');
  await page.reload();
  await expect(page.locator('#session-title')).toHaveText('Training requests 1.0 UAT');

  await page.locator('#session-title').click();
  const second = page.getByRole('row', { name: /Second project/ });
  await second.getByRole('button', { name: 'Delete' }).click();
  await second.getByRole('button', { name: /Click again/ }).click();
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.locator('#session-title')).toHaveText('Training requests 1.0 UAT');
});

test('a session saved by the previous version opens with its results and screenshots', async ({ page }) => {
  await page.goto('/');
  await page.evaluate((pixel) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('uat-desk:v1', JSON.stringify({
      version: 1, session: { name: 'Old session', system: '', build: '' }, tester: 'Dana',
      cases: [{ id: 'X-1', title: 'Old case', steps: '', expected: '', group: '', criteria: '', priority: '', tester: '' }],
      results: { 'X-1': { status: 'failed', severity: 'minor', defect: 'BUG-9', evidence: [{ name: 'old.png', dataUrl: pixel }] } },
      signoff: { decision: '', conditions: 'Keep me', name: '', role: '', date: '' },
    }));
  }, PIXEL);
  await page.reload();
  await expect(page.locator('#session-title')).toHaveText('Old session');
  await expect(page.getByLabel('Defect or blocker')).toHaveValue('BUG-9');
  await loaded(page, 'old.png');
  // The picture moved out of localStorage and still shows after a reload.
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some((v) => v.includes('data:image')))).toBe(false);
  await page.reload();
  await loaded(page, 'old.png');
  await page.getByRole('link', { name: 'Sign-off' }).click();
  await expect(page.getByLabel('Conditions and notes')).toHaveValue('Keep me');
});

test('screenshots beyond the old 5 MB limit survive a reload and travel with the export', async ({ page }) => {
  await loadSample(page);
  // A file the browser cannot decode is kept as it is, so its size is known: 3 x 4 MB.
  const big = Buffer.alloc(4 * 1024 * 1024, 7);
  const real = Buffer.from(PIXEL.split(',')[1], 'base64');
  await page.locator('#evidence-file').setInputFiles([
    ...[1, 2, 3].map((n) => ({ name: `big-${n}.png`, mimeType: 'image/png', buffer: big })),
    { name: 'real.png', mimeType: 'image/png', buffer: real },
  ]);
  await expect(page.locator('.evidence figure')).toHaveCount(4);
  await page.reload();
  await expect(page.locator('.evidence figure')).toHaveCount(4);
  await loaded(page, 'real.png');

  await page.getByRole('link', { name: 'Sign-off' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export session' }).click();
  const path = (await (await download).path())!;
  expect((await readFile(path)).length).toBeGreaterThan(12 * 1024 * 1024);

  await page.locator('#import-json').setInputFiles(path);
  await expect(page.getByRole('status')).toHaveText('Session imported: 12 cases.');
  await page.getByRole('link', { name: 'Run', exact: true }).click();
  await loaded(page, 'real.png');
});
