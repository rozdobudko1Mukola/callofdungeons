import { expect, test } from '@playwright/test';
import { waitForServiceWorker } from './emulator';

// Spec розд. 15 п. 8 and розд. 8 «Встановлення»: installed from the browser,
// icon «Брама», full screen, works without the network.

test('PWA-E1: the browser can install the app: manifest, icons «Брама», service worker', async ({ page, browserName }) => {
  await page.goto('/login');
  await waitForServiceWorker(page);

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await page.request.get(manifestHref!)).json();
  expect(manifest).toMatchObject({
    name: 'Поклик Підземелля',
    short_name: 'Поклик',
    lang: 'uk',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#14110e',
    theme_color: '#14110e',
  });
  const icons = manifest.icons as { src: string; sizes: string; purpose?: string }[];
  expect(icons.map((i) => `${i.sizes} ${i.purpose ?? 'any'}`)).toEqual(
    expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']),
  );
  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  for (const src of [...icons.map((i) => i.src), appleIcon!]) {
    const res = await page.request.get(src);
    expect(res.status(), src).toBe(200);
    expect(res.headers()['content-type'], src).toBe('image/png');
  }

  // Chrome's own installability check (the same one behind «Встановити застосунок»).
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await expect
      .poll(async () => {
        const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
        return installabilityErrors.map((e) => e.errorId);
      })
      .toEqual([]);
  }
});

test('PWA-E2: after the first visit the app starts without the network, deep links included', async ({ page, context }) => {
  await page.goto('/login');
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Поклик Підземелля' })).toBeVisible();
  await expect(page.getByText('Вхід потребує інтернету. Підключіться й спробуйте ще раз')).toBeVisible();
  const logo = page.locator('img[src="/icons/brama.svg"]');
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  // Bundled fonts come from the service worker cache.
  const loaded = await page.evaluate(async () => {
    const faces = [
      ...(await document.fonts.load('700 20px Alegreya', 'Ґанок')),
      ...(await document.fonts.load('500 15px Manrope', 'Ґанок')),
    ];
    return faces.filter((f) => f.status === 'loaded').map((f) => f.family);
  });
  expect(loaded).toEqual(expect.arrayContaining(['Alegreya', 'Manrope']));

  // A link opened offline (e.g. from the home screen) is served by the app shell.
  await page.goto('/characters');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Поклик Підземелля' })).toBeVisible();
  await context.setOffline(false);
});
