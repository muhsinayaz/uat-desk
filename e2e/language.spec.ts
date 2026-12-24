import { expect, test } from '@playwright/test';

test.describe('Turkish browser', () => {
  test.use({ locale: 'tr-TR' });

  test('runs a whole session in Turkish', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    await page.getByRole('button', { name: 'Örnek testlerle dene' }).click();
    await page.getByRole('button', { name: '12 testi aktar' }).click();
    await expect(page.getByRole('status')).toHaveText('12 test aktarıldı.');

    await page.getByRole('group', { name: 'Sonuç' }).getByRole('button', { name: 'Kaldı' }).click();
    await page.getByLabel('Önem').selectOption({ label: 'Kritik' });
    await page.getByRole('link', { name: 'Onay' }).click();
    await expect(page.getByText('Sonuçlara göre öneri: Geçilmesin. 1 kritik hata açık.')).toBeVisible();
    await expect(page.getByLabel('CSV biçimi')).toHaveValue(';');
  });
});

test('switching the language keeps results and translates only the sample', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with sample cases' }).click();
  await page.getByRole('button', { name: 'TR', exact: true }).click();
  await page.getByRole('button', { name: '12 testi aktar' }).click();
  await page.getByRole('group', { name: 'Sonuç' }).getByRole('button', { name: 'Geçti' }).click();
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Submit a complete request' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Passed', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#session-title')).toHaveText('Training requests 1.0 UAT');

  await page.getByRole('button', { name: 'TR', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Eksiksiz talep gönderme' })).toBeVisible();
});

test('own cases stay as pasted when the language changes', async ({ page }) => {
  await page.goto('/?lang=tr');
  await page.getByLabel('Tablodan yapıştır').fill('No\tBaşlık\nX-1\tMy own case');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByLabel('Paste from a spreadsheet')).toHaveValue('No\tBaşlık\nX-1\tMy own case');
  await page.getByRole('button', { name: 'Read pasted rows' }).click();
  await page.getByRole('button', { name: 'Import 1 cases' }).click();
  await page.getByRole('button', { name: 'TR', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My own case' })).toBeVisible();
});
