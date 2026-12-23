import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  accountsOf,
  createAccount,
  fakeGoogle,
  fillSignIn,
  PASSWORD,
  readDoc,
  resetLetters,
  resetPassword,
  signIn,
  signUp,
  uniqueEmail,
  waitForServiceWorker,
  writeDoc,
} from './emulator';

const OFFLINE = 'Вхід потребує інтернету. Підключіться й спробуйте ще раз';
const WRONG = 'Пошта або пароль не підходять. Якщо ви входили через Google, скористайтеся кнопкою вище';

const email = (page: Page) => page.getByLabel('Пошта');
const password = (page: Page) => page.getByLabel('Пароль', { exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });

async function openSignUp(page: Page) {
  await page.goto('/login');
  await button(page, 'Створити акаунт').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Створити акаунт' })).toBeVisible();
}

async function nameOf(request: APIRequestContext, address: string) {
  const [account] = await accountsOf(request, address);
  const doc = account && (await readDoc(request, `users/${account.uid}`));
  return (doc?.fields.displayName as { stringValue?: string } | undefined)?.stringValue ?? null;
}

async function profileShows(page: Page, name: string) {
  await page.goto('/profile');
  await expect(page.getByRole('textbox', { name: /Ім'я/ })).toHaveValue(name);
}

test('PW-01, AU-10: a new account: only email and password, «Персонажі» at once, «Гравець»; the next launch works offline', async ({
  page,
  context,
  request,
}) => {
  const address = uniqueEmail('pw01');
  await openSignUp(page);
  await email(page).fill(address);
  await password(page).fill(PASSWORD);
  await button(page, 'Створити акаунт').click();
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  await expect.poll(() => nameOf(request, address)).toBe('Гравець');
  await profileShows(page, 'Гравець');
  await expect(page.getByText('Пошта й пароль')).toBeVisible();

  // The password stays with Firebase: not in the address, not in the app's keys, not in the profile.
  expect(page.url()).not.toContain(encodeURIComponent(PASSWORD));
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(kept).not.toContain(PASSWORD);
  const [account] = await accountsOf(request, address);
  expect(Object.keys((await readDoc(request, `users/${account!.uid}`))!.fields).sort()).toEqual([
    'createdAt',
    'displayName',
    'email',
    'schemaVersion',
  ]);

  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.goto('/');
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  await context.setOffline(false);
});

test('PW-02: a password account, then Google with the same email: the same account and character; a new password works', async ({
  page,
  browser,
  baseURL,
  request,
}) => {
  const address = uniqueEmail('pw02');
  const uid = await createAccount(request, address);
  await signIn(page, address);
  await button(page, 'Створити персонажа').first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await button(page, 'Створити персонажа').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const id = page.url().split('/').at(-1)!;
  await expect.poll(async () => (await readDoc(request, `characters/${id}`)) !== null).toBe(true);

  const other = await browser.newContext({ baseURL });
  const second = await other.newPage();
  await fakeGoogle(second, address);
  await second.goto('/login');
  await button(second, 'Google (тест)').click();
  await expect(second).toHaveURL(/\/characters$/);
  await expect(second.getByRole('link', { name: /^Арін/ })).toBeVisible();
  const accounts = await accountsOf(request, address);
  expect(accounts.map((a) => a.uid)).toEqual([uid]);
  expect(accounts[0]!.providers).toContain('google.com');
  await other.close();

  // «Забули пароль?» brings the password back.
  const third = await browser.newContext({ baseURL });
  const again = await third.newPage();
  await again.goto('/login');
  await email(again).fill(address);
  await button(again, 'Забули пароль?').click();
  await button(again, 'Надіслати лист').click();
  await expect(again.getByText(/Якщо акаунт із цією поштою є/)).toBeVisible();
  await expect.poll(async () => (await resetLetters(request, address)).length).toBe(1);
  await resetPassword(request, (await resetLetters(request, address))[0]!.oobCode, 'Новий-пароль-1');
  await button(again, 'Повернутися до входу').click();
  await signIn(again, address, 'Новий-пароль-1');
  await expect(again.getByRole('link', { name: /^Арін/ })).toBeVisible();
  await third.close();
});

test('PW-03: a Google account, then sign-up with the same email: no second account', async ({ page, browser, baseURL, request }) => {
  const address = uniqueEmail('pw03');
  await fakeGoogle(page, address, 'Марта');
  await page.goto('/login');
  await button(page, 'Google (тест)').click();
  await expect(page).toHaveURL(/\/characters$/);
  await expect.poll(() => nameOf(request, address)).toBe('Марта');

  const other = await browser.newContext({ baseURL });
  const second = await other.newPage();
  await openSignUp(second);
  await email(second).fill(address);
  await password(second).fill(PASSWORD);
  await button(second, 'Створити акаунт').click();
  await expect(second.getByRole('alert')).toHaveText('Акаунт із цією поштою вже є. Увійдіть паролем або через Google');
  await expect(email(second)).toHaveValue(address);
  expect(await accountsOf(request, address)).toHaveLength(1);
  await other.close();
});

test('PW-04, AU-1: offline: buttons off, fields on, the typed email stays on all three screens', async ({ page, context }) => {
  await page.goto('/login');
  await context.setOffline(true);
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await expect(button(page, 'Увійти')).toBeDisabled();
  await expect(page.getByText('Вхід через Google потребує мережі')).toBeVisible();
  await email(page).fill('name@example.com');
  await button(page, 'Створити акаунт').click();
  await expect(page.getByText(OFFLINE)).toBeVisible();
  await expect(email(page)).toHaveValue('name@example.com');
  await expect(button(page, 'Створити акаунт')).toBeDisabled();
  // «Back» of the phone returns to the sign-in form.
  await page.goBack();
  await button(page, 'Забули пароль?').click();
  await expect(email(page)).toHaveValue('name@example.com');
  await expect(button(page, 'Надіслати лист')).toBeDisabled();
  await button(page, 'Повернутися до входу').click();
  await context.setOffline(false);
  await expect(button(page, 'Увійти')).toBeEnabled();
  await expect(email(page)).toHaveValue('name@example.com');
});

test('PW-05: sign-up stopped before the profile: the next sign-in creates one, «Гравець», no questions', async ({ page, request }) => {
  const address = uniqueEmail('pw05');
  const uid = await createAccount(request, address);
  expect(await readDoc(request, `users/${uid}`)).toBeNull();
  await signIn(page, address);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  await expect.poll(() => nameOf(request, address)).toBe('Гравець');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  await profileShows(page, 'Гравець');
});

test('PW-06, PW-10: «Забули пароль?»: the same answer with and without an account; the letter again after 60 s', async ({ page, request }) => {
  const known = uniqueEmail('pw06');
  const unknown = uniqueEmail('pw06-none');
  await createAccount(request, known);
  for (const address of [known, unknown]) {
    await fillSignIn(page, address, 'хибний-пароль');
    await expect(page.getByRole('alert')).toHaveText(WRONG);
    await button(page, 'Забули пароль?').click();
    await expect(email(page)).toHaveValue(address);
    await button(page, 'Надіслати лист').click();
    await expect(page.getByText('Якщо акаунт із цією поштою є, ми надіслали лист. Перевірте також «Спам»')).toBeVisible();
    await expect(page.getByText(`Лист на ${address}.`)).toBeVisible();
    await expect(button(page, /^Надіслати ще раз · (1:00|0:5\d)$/)).toBeDisabled();
    await button(page, 'Повернутися до входу').click();
  }
  expect(await resetLetters(request, known)).toHaveLength(1);
  expect(await resetLetters(request, unknown)).toHaveLength(0);
});

test('PW-08: a wrong password and an unknown email: the same text, the email stays', async ({ page, request }) => {
  const known = uniqueEmail('pw08');
  await createAccount(request, known);
  for (const address of [known, uniqueEmail('pw08-none')]) {
    await fillSignIn(page, address, 'хибний-пароль');
    await expect(page.getByRole('alert')).toHaveText(WRONG);
    await expect(email(page)).toHaveValue(address);
  }
});

test('PW-09, AU-2: 7 characters, no «@»: errors under the fields, no request', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => r.url().includes('identitytoolkit') && asked.push(r.url()));
  await openSignUp(page);
  await email(page).fill('name.example.com');
  await password(page).fill('1234567');
  await button(page, 'Створити акаунт').click();
  await expect(page.getByText('Перевірте адресу: бракує знака @')).toBeVisible();
  await expect(email(page)).toBeFocused();
  await expect(password(page)).toHaveAttribute('aria-invalid', 'true');
  await email(page).fill('name@example.com');
  await button(page, 'Створити акаунт').click();
  await expect(password(page)).toBeFocused();
  expect(asked.filter((u) => /signUp|signInWithPassword/.test(u))).toEqual([]);
});

test('PW-11: the name changed in the profile stays after sign-out and sign-in', async ({ page, request }) => {
  const address = uniqueEmail('pw11');
  await createAccount(request, address);
  await signIn(page, address);
  await profileShows(page, 'Гравець');
  const name = page.getByRole('textbox', { name: /Ім'я/ });
  await name.fill('Олена');
  await name.press('Enter');
  await expect.poll(() => nameOf(request, address)).toBe('Олена');
  await signOut(page);
  await signIn(page, address);
  await profileShows(page, 'Олена');
  expect(await nameOf(request, address)).toBe('Олена');
});

test('PW-12: an old email link and /login/name open the sign-in screen', async ({ page }) => {
  await page.goto('/login?email=name%40example.com&apiKey=demo-api-key&oobCode=old&mode=signIn&lang=uk');
  await expect(button(page, 'Увійти')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/login/name');
  await expect(page).toHaveURL(/\/login$/);
  await expect(button(page, 'Увійти')).toBeVisible();
});

test('PW-13: A signs out, B signs in on the same device: nothing of A, also offline', async ({ page, context, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Аліна');
  await button(page, 'Створити персонажа').first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Таємний');
  await button(page, 'Створити персонажа').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Таємний' })).toBeVisible();
  const path = new URL(page.url()).pathname;
  await expect.poll(async () => (await readDoc(request, path.slice(1))) !== null).toBe(true);
  await page.goto('/profile');
  await signOut(page);

  const b = uniqueEmail('pw13b');
  const uid = await createAccount(request, b);
  await writeDoc(request, `users/${uid}`, { displayName: 'Богдан', email: b, createdAt: new Date(), schemaVersion: 1 });
  await signIn(page, b);
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();
  await expect(page.getByText('Таємний')).toHaveCount(0);
  await page.goto(path);
  await expect(page.getByText('Таємний')).toHaveCount(0);
  await profileShows(page, 'Богдан');
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.goto('/characters');
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  await expect(page.getByText('Таємний')).toHaveCount(0);
  await context.setOffline(false);
});

test('AU-11: without sign-in a deep link opens the login screen', async ({ page }) => {
  await page.goto('/campaigns/abc/players/add');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Поклик Підземелля' })).toBeVisible();
});

/** From the open profile. */
async function signOut(page: Page) {
  await button(page, 'Вийти').click();
  const reloaded = page.waitForEvent('load');
  await page.getByRole('dialog', { name: 'Вийти з акаунта?' }).getByRole('button', { name: 'Вийти' }).click();
  await reloaded;
  // In a browser `/` is the landing (LP-05).
  await page.waitForURL(/\/$/);
}
