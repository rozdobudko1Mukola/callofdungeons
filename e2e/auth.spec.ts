import { expect, test, type Page } from '@playwright/test';
import { signInLink, uniqueEmail } from './emulator';

const SEND = 'Надіслати посилання для входу';

async function requestLink(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Пошта').fill(email);
  await page.getByRole('button', { name: SEND }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Перевірте пошту' })).toBeVisible();
}

test('AU-4, AU-5, AU-10: email link → name → home; next launch offline opens home', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const email = uniqueEmail('au4');
  await requestLink(page, email);
  await expect(page.getByRole('button', { name: /Надіслати ще раз · 1:00|Надіслати ще раз · 0:5\d/ })).toBeDisabled();

  await page.goto(await signInLink(request, baseURL!, email));
  await expect(page).toHaveURL(/\/login\/name$/);
  const name = page.getByRole('textbox', { name: 'Як вас звати?' });
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect(page.getByText("Введіть ім'я")).toBeVisible();
  await name.fill('  Мукола  ');
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();

  // The service worker controls the page, so the next launch works offline.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    }
  });
  await context.setOffline(true);
  await page.goto('/');
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  await context.setOffline(false);
});

test('AU-1: offline on the login screen: banner, buttons off, email field on', async ({ page, context }) => {
  await page.goto('/login');
  await context.setOffline(true);
  await expect(page.getByText('Вхід потребує інтернету. Підключіться й спробуйте ще раз')).toBeVisible();
  await expect(page.getByRole('button', { name: SEND })).toBeDisabled();
  await expect(page.getByLabel('Пошта')).toBeEnabled();
  await expect(page.getByText('Вхід через Google потребує мережі')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: SEND })).toBeEnabled();
});

test('AU-2: email without @ is not sent', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Пошта').fill('name.example.com');
  await page.getByRole('button', { name: SEND }).click();
  await expect(page.getByText('Перевірте адресу: бракує знака @')).toBeVisible();
  await expect(page.getByLabel('Пошта')).toBeFocused();
});

test('AU-6, AU-7: link on another device (15E); a used link shows 15D', async ({ page, browser, request, baseURL }) => {
  const email = uniqueEmail('au6');
  await requestLink(page, email);
  const link = await signInLink(request, baseURL!, email);

  // Another device: no stored email.
  const other = await browser.newContext();
  const device = await other.newPage();
  await device.goto(link);
  await expect(device.getByRole('heading', { level: 1, name: 'Підтвердьте пошту' })).toBeVisible();
  await device.getByLabel('Пошта').fill(uniqueEmail('wrong'));
  await device.getByRole('button', { name: 'Увійти' }).click();
  await expect(device.getByText('Ця пошта не збігається з тією, на яку надіслано посилання')).toBeVisible();
  await expect(device).toHaveURL(/\/login\?/);

  await device.getByLabel('Пошта').fill(email);
  await device.getByRole('button', { name: 'Увійти' }).click();
  await expect(device).toHaveURL(/\/login\/name$/);
  await other.close();

  // The same link again: already used.
  const third = await browser.newContext();
  const again = await third.newPage();
  await again.goto(link);
  await again.getByLabel('Пошта').fill(email);
  await again.getByRole('button', { name: 'Увійти' }).click();
  await expect(again.getByRole('heading', { level: 1, name: 'Посилання не спрацювало' })).toBeVisible();
  await again.getByRole('button', { name: 'Повернутися до входу' }).click();
  await expect(again.getByRole('button', { name: SEND })).toBeVisible();
  await third.close();
});

test('AU-11: without sign-in a deep link opens the login screen', async ({ page }) => {
  await page.goto('/campaigns/abc/players/add');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Поклик Підземелля' })).toBeVisible();
});
