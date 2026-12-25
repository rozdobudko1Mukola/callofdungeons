// 0.10.5, anonymous statistics (spec/analytics.md). Tests run on the emulators,
// where nothing may be sent; what is sent in production: src/data/analytics.test.tsx.
import { expect, test, type Page } from '@playwright/test';
import { signIn, signUp } from './emulator';

function watchRequests(page: Page) {
  const urls: string[] = [];
  page.on('request', (r) => r.url().includes('posthog') && urls.push(r.url()));
  return urls;
}

test('AN-01, AN-11: the label leaves the address; no request from a local run', async ({ page }) => {
  const urls = watchRequests(page);
  await page.goto('/?utm_source=dnd-ua');
  await expect(page.getByRole('heading', { level: 1, name: 'Лист персонажа, який ви складаєте самі' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(/^Ще збираємо анонімну статистику через сервіс PostHog/)).toBeAttached();
  await page.getByRole('button', { name: 'Наступний хід' }).click();
  await page.getByRole('link', { name: 'Увійти', exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  expect(urls).toEqual([]);
});

test('AN-05, AN-06, AN-13, AN-15: the switch: size, no cut text, offline, after a reload and «Вийти»', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const urls = watchRequests(page);
  await signUp(page, request, baseURL!, 'Мукола');
  await page.goto('/profile');
  const toggle = page.getByRole('switch', { name: 'Анонімна статистика' });
  await expect(toggle).toBeChecked();
  const size = page.viewportSize()!;
  for (const width of [size.width, 390, 320]) {
    await page.setViewportSize({ width, height: size.height });
    const fits = await toggle.evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      cut: [el, ...el.querySelectorAll('span')].some((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline'),
      page: document.documentElement.scrollWidth <= window.innerWidth,
    }));
    expect(fits.height).toBeGreaterThanOrEqual(44);
    expect(fits).toMatchObject({ cut: false, page: true });
  }
  await page.setViewportSize(size);

  await context.setOffline(true);
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await context.setOffline(false);
  await page.reload();
  await expect(toggle).not.toBeChecked();

  await page.getByRole('button', { name: 'Вийти' }).click();
  const reloaded = page.waitForEvent('load');
  await page.getByRole('dialog').getByRole('button', { name: 'Вийти' }).click();
  await reloaded;
  await expect(page.getByRole('heading', { level: 1, name: 'Лист персонажа, який ви складаєте самі' })).toBeVisible();

  // Another person on this device: the choice is still off.
  await signIn(page, await newPerson(page, request, baseURL!));
  await page.goto('/profile');
  await expect(toggle).not.toBeChecked();
  expect(urls).toEqual([]);
});

/** Another account, made on another device. */
async function newPerson(page: Page, request: Parameters<typeof signUp>[1], baseURL: string) {
  const other = await page.context().browser()!.newContext({ baseURL });
  const email = await signUp(await other.newPage(), request, baseURL, 'Інша людина');
  await other.close();
  return email;
}
