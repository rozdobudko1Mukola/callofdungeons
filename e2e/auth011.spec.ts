import { expect, test, type Page } from '@playwright/test';
import { fakeGoogle, signInLink, uniqueEmail, waitForServiceWorker } from './emulator';

// 0.1.1 sign-in (spec/login.md «Зміни 0.1.1», task 0.1.1-auth).

const SEND = 'Надіслати посилання для входу';

async function requestLink(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Пошта').fill(email);
  await page.getByRole('button', { name: SEND }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Перевірте пошту' })).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByRole('link', { name: 'Профіль' }).click();
  await page.getByRole('button', { name: 'Вийти' }).click();
  const reloaded = page.waitForEvent('load');
  await page.getByRole('dialog', { name: 'Вийти з акаунта?' }).getByRole('button', { name: 'Вийти' }).click();
  await reloaded;
  await page.waitForURL(/\/login$/);
}

test('A-01: Google → sign-out → email link with the same address opens the same account', async ({
  page,
  request,
  baseURL,
}) => {
  const email = uniqueEmail('a01');
  await fakeGoogle(page, email);
  await page.goto('/login');
  await page.getByRole('button', { name: 'Google (тест)' }).click();
  await page.waitForURL(/\/characters$/);

  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  await page.goto('/characters');

  await signOut(page);
  await requestLink(page, email);
  await page.goto(await signInLink(request, baseURL!, email));
  await page.waitForURL(/\/characters$/);
  await expect(page.getByRole('link', { name: /^Арін/ })).toBeVisible();
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await expect(page.getByRole('link', { name: /Загублені копальні/ })).toBeVisible();
});

test('A-02, A-03: link opened in another browser signs in without typing; opened again → error and «Надіслати ще раз»', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const email = uniqueEmail('a03');
  await requestLink(page, email);
  const link = await signInLink(request, baseURL!, email);

  // Another browser (Safari after the installed app): nothing stored there.
  const safari = await browser.newContext();
  const other = await safari.newPage();
  await other.goto(link);
  await expect(other).toHaveURL(/\/login\/name$/);
  await safari.close();

  // The same link again in the first browser: used up.
  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1, name: 'Посилання не спрацювало' })).toBeVisible();
  await expect(
    page.getByText('Посилання вже використано або застаріло. Можливо, його відкрила ваша поштова служба. Надішліть нове'),
  ).toBeVisible();
  // The link was sent from this browser moments ago: the 60 s timer still runs.
  await expect(page.getByRole('button', { name: /^Надіслати ще раз · 0:\d\d$/ })).toBeDisabled();
});

test('A-03: used link opened where no timer runs: «Надіслати ще раз» sends a new link that works', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const email = uniqueEmail('a03b');
  const asker = await browser.newContext();
  await requestLink(await asker.newPage(), email);
  await asker.close();
  const link = await signInLink(request, baseURL!, email);
  const first = await browser.newContext();
  const used = await first.newPage();
  await used.goto(link);
  await expect(used).toHaveURL(/\/login\/name$/);
  await first.close();

  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1, name: 'Посилання не спрацювало' })).toBeVisible();
  await page.getByRole('button', { name: 'Надіслати ще раз' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Перевірте пошту' })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);

  // The new link (a different code) signs in.
  await expect.poll(async () => (await signInLink(request, baseURL!, email)) !== link).toBe(true);
  await page.goto(await signInLink(request, baseURL!, email));
  await expect(page).toHaveURL(/\/login\/name$/);
});

test('A-04: a different email gets a new account and is asked for a name', async ({ page, request, baseURL }) => {
  const google = uniqueEmail('a04g');
  await fakeGoogle(page, google);
  await page.goto('/login');
  await page.getByRole('button', { name: 'Google (тест)' }).click();
  await page.waitForURL(/\/characters$/);
  await signOut(page);

  const other = uniqueEmail('a04e');
  await requestLink(page, other);
  await page.goto(await signInLink(request, baseURL!, other));
  await expect(page).toHaveURL(/\/login\/name$/);
  await expect(page.getByRole('textbox', { name: 'Як вас звати?' })).toBeVisible();
});

test('A-06: offline, opening a link: «Вхід потребує інтернету», the screen works', async ({ page, context, request, baseURL }) => {
  const email = uniqueEmail('a06');
  await requestLink(page, email);
  const link = await signInLink(request, baseURL!, email);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.goto(link).catch(() => undefined);
  await expect(page.getByText('Вхід потребує інтернету. Підключіться й спробуйте ще раз')).toBeVisible();
  await context.setOffline(false);
  // Online again, the same link still signs in.
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\/name$/);
});
