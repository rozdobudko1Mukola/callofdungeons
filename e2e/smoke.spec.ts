import { expect, test } from '@playwright/test';

test('SMOKE-1: app opens (landing, then sign-in for a new device) with manifest and fonts', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Лист персонажа, який ви складаєте самі' })).toBeVisible();
  await page.getByRole('link', { name: 'Увійти', exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Поклик Підземелля' })).toBeVisible();

  // Logo «Брама» is served by the app (not a broken image).
  const logo = page.locator('img[src="/icons/brama.svg"]');
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page).toHaveTitle('Поклик Підземелля');

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBeTruthy();
  const manifest = await (await page.request.get(manifestHref!)).json();
  expect(manifest.name).toBe('Поклик Підземелля');
  expect(manifest.lang).toBe('uk');

  // Background comes from token `bg`.
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(20, 17, 14)');

  // Bundled Cyrillic fonts load from the app itself, not from Google Fonts.
  const loaded = await page.evaluate(async () => {
    const faces = [
      ...(await document.fonts.load('700 20px Alegreya', 'Ґанок')),
      ...(await document.fonts.load('500 15px Manrope', 'Ґанок')),
    ];
    return faces.filter((f) => f.status === 'loaded').map((f) => f.family);
  });
  expect(loaded).toEqual(expect.arrayContaining(['Alegreya', 'Manrope']));
});

test('SMOKE-2: unknown deep link is served by the app (SPA fallback)', async ({ page }) => {
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', { level: 1, name: 'Сторінку не знайдено' })).toBeVisible();
});
