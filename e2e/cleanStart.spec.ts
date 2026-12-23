// Clean start (0.10, decision 258), CS-08…CS-12: what the devices of before do
// after the wipe. CS-01…CS-07 are in tests/cleanStart.test.js.
//
// The wipe empties the whole emulator, so these tests are a Playwright project
// of their own (playwright.config.ts): it starts after all the others.

import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { accountsOf, createAccount, PASSWORD, readDoc, signIn, uniqueEmail, waitForServiceWorker } from './emulator';

// One after another: a wipe takes everybody's data.
test.describe.configure({ mode: 'default' });

const PROJECT = 'http://localhost:8080/v1/projects/demo-callofdungeons/databases/(default)/documents';

/**
 * Both steps of the real script, as the workflow runs them. The 70 minutes
 * between them are only said, so nobody may have the app open online here: its
 * token still works and it makes its empty profile again. For this the pause is.
 */
async function wipe() {
  const step = (STEP: string) =>
    promisify(execFile)(process.execPath, ['scripts/clean-start.mjs'], {
      env: {
        ...process.env,
        FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099',
        FIRESTORE_EMULATOR_HOST: 'localhost:8080',
        LAST_ACCOUNTS_RUN: new Date(Date.now() - 71 * 60_000).toISOString(),
        STEP,
        CONFIRM: 'ВИДАЛИТИ ВСЕ',
      },
    });
  await step('accounts');
  expect((await step('data')).stdout).toContain('Готово: проєкт порожній');
}

/** Names of all documents of the database. */
async function documents(request: APIRequestContext) {
  const res = await request.post(`${PROJECT}:runQuery`, {
    headers: { Authorization: 'Bearer owner' },
    data: { structuredQuery: { from: [{ allDescendants: true }], select: { fields: [{ fieldPath: '__name__' }] } } },
  });
  const rows = (await res.json()) as { document?: { name: string } }[];
  return rows.flatMap((r) => (r.document ? [r.document.name.split('/documents/')[1]!] : []));
}

const landing = (page: Page) => page.getByRole('heading', { level: 1, name: /Лист персонажа/ });
const loginForm = (page: Page) => page.getByRole('button', { name: 'Увійти', exact: true });

async function createCharacter(page: Page, name: string) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await page.getByRole('textbox', { name: /Клас/ }).fill('Паладин');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

/** Another device of the account, on «Персонажі». */
async function device(browser: Browser, baseURL: string, email: string) {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await signIn(page, email);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  return page;
}

async function newPerson(page: Page, request: APIRequestContext) {
  const email = uniqueEmail('cs');
  await createAccount(request, email);
  await signIn(page, email);
  return email;
}

test('CS-08: a device signed in before the wipe, online: signed out; `/` is the landing, other addresses and the installed app ask to sign in; nothing is written', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const email = await newPerson(page, request);
  const id = await createCharacter(page, 'Арін');
  await expect.poll(() => readDoc(request, `characters/${id}`)).not.toBeNull();
  const inner = await device(browser, baseURL!, email);
  const installed = await device(browser, baseURL!, email);
  await installed.addInitScript(() => Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true }));
  for (const p of [page, inner, installed]) await p.goto('about:blank');

  await wipe();
  await Promise.all([page.goto('/'), inner.goto(`/characters/${id}`), installed.goto('/')]);
  await expect(landing(page)).toBeVisible();
  await expect(loginForm(inner)).toBeVisible();
  await expect(loginForm(installed)).toBeVisible();
  await expect(installed).toHaveURL(/\/login$/);
  // Time for a late write, if there were one.
  await page.waitForTimeout(3000);
  expect(await documents(request)).toEqual([]);
  await inner.context().close();
  await installed.context().close();
});

test('CS-09, CS-10: a device offline with an unsent change and a new character: nothing comes back; a new account with the same email is empty', async ({
  page,
  context,
  request,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const email = await newPerson(page, request);
  const [before] = await accountsOf(request, email);
  const id = await createCharacter(page, 'Арін');
  await expect.poll(() => readDoc(request, `characters/${id}`)).not.toBeNull();
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await page.goto('/characters');
  const offlineId = await createCharacter(page, 'Нір');
  await page.goto('/characters');
  await expect(page.getByRole('link', { name: /^Нір,/ })).toBeVisible();
  // Notices of before stay on the device: «відв'язано», a creation that waits.
  await page.evaluate(
    ([uid, ch]) => {
      localStorage.setItem(`cod.linked.${uid}`, JSON.stringify({ [ch!]: 'g1' }));
    },
    [before!.uid, id],
  );
  await page.goto('about:blank');

  await wipe();
  await context.setOffline(false);
  await page.goto('/');
  await expect(landing(page)).toBeVisible();
  await page.goto('/characters');
  await expect(loginForm(page)).toBeVisible();
  await page.waitForTimeout(3000);
  expect(await documents(request)).toEqual([]);

  // CS-10: the same email, a new account made in the app.
  await page.goto('/login');
  await page.getByRole('button', { name: 'Створити акаунт', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Створити акаунт' })).toBeVisible();
  await page.getByLabel('Пошта').fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Створити акаунт', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  await expect(page.getByText('Персонажів ще немає')).toBeVisible();
  const [after] = await accountsOf(request, email);
  expect(after!.uid).not.toBe(before!.uid);
  await expect.poll(() => documents(request)).toEqual([`users/${after!.uid}`]);
  // The screens still open, and the old character is not there.
  await page.getByRole('link', { name: 'Кампанії' }).click();
  await expect(page.getByText(/Кампаній ще немає/)).toBeVisible();
  await page.goto(`/characters/${offlineId}`);
  await expect(page.getByText('Нір')).toHaveCount(0);
  await page.waitForTimeout(2000);
  expect(await documents(request)).toEqual([`users/${after!.uid}`]);
  expect(errors).toEqual([]);
});

test('CS-09: the app left open offline for more than an hour: signed out when the network returns, nothing is written', async ({
  page,
  context,
  request,
}) => {
  await page.clock.install();
  const email = await newPerson(page, request);
  const id = await createCharacter(page, 'Арін');
  await expect.poll(() => readDoc(request, `characters/${id}`)).not.toBeNull();
  await waitForServiceWorker(page);
  await page.goto('/characters');
  await expect(page.getByRole('link', { name: /^Арін,/ })).toBeVisible();
  await context.setOffline(true);
  await createCharacter(page, 'Нір');
  await wipe();
  // The token of the deleted account ends; only its renewal could write.
  await page.clock.fastForward('01:11:00');
  await context.setOffline(false);
  await page.waitForTimeout(6000);
  expect(await documents(request)).toEqual([]);
  expect(await accountsOf(request, email)).toEqual([]);

  // The emulator answers INVALID_REFRESH_TOKEN, which the SDK does not take for
  // a sign-out. Firebase itself ends the token of a deleted account: this answer.
  await page.route('**/securetoken.googleapis.com/**', (route) =>
    route.fulfill({ status: 400, json: { error: { code: 400, message: 'USER_NOT_FOUND', status: 'INVALID_ARGUMENT' } } }),
  );
  await page.reload();
  await expect(loginForm(page)).toBeVisible();
  expect(await documents(request)).toEqual([]);
});

test('CS-11: a character file and a campaign file from before the wipe open in the new account', async ({ page, request }) => {
  const email = await newPerson(page, request);
  await createCharacter(page, 'Арін');
  await page.getByRole('button', { name: 'Меню листа' }).click();
  let download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Зберегти копію/ }).click();
  const character = await readFile(await (await download).path());
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Копальні' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Кампанія' }).click();
  download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Зберегти копію кампанії' }).click();
  const campaign = await readFile(await (await download).path());

  await page.goto('about:blank');
  await wipe();
  await page.goto('/characters');
  await expect(loginForm(page)).toBeVisible();
  await createAccount(request, email);
  await signIn(page, email);

  await page.getByRole('button', { name: 'Відновити з файлу' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Обрати файл .json' }).click();
  await (await chooser).setFiles({ name: 'arin.json', mimeType: 'application/json', buffer: character });
  await page.getByRole('dialog', { name: 'Створити персонажа з копії?' }).getByRole('button', { name: 'Створити' }).click();
  await page.getByRole('link', { name: /^Арін,/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();

  await page.goto('/campaigns/restore');
  await page.getByTestId('restore-campaign-file').setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer: campaign });
  const confirm = page.getByRole('dialog', { name: 'Створити кампанію з копії?' });
  // Until the bestiary is known «Створити» writes nothing (199).
  await expect(confirm.getByText(/додасться 10 істот/)).toBeVisible();
  await confirm.getByRole('button', { name: 'Створити' }).click();
  await expect(page.getByText('Кампанію створено з копії')).toBeVisible();
  await page.goto('/campaigns');
  await page.getByRole('link', { name: /^Копальні/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Копальні' })).toBeVisible();
});

test('CS-12: a stranger signed in after the wipe reads any old document by its address: nothing is there', async ({ page, request }) => {
  await newPerson(page, request);
  const id = await createCharacter(page, 'Арін');
  await expect.poll(() => readDoc(request, `characters/${id}`)).not.toBeNull();
  const old = await documents(request);
  expect(old.length).toBeGreaterThan(3);
  await page.goto('about:blank');
  await wipe();

  const res = await request.post('http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key', {
    data: { email: uniqueEmail('stranger'), password: PASSWORD, returnSecureToken: true },
  });
  const { idToken } = (await res.json()) as { idToken: string };
  for (const path of old) {
    // As the stranger, by the rules: refused or not found, never a document.
    const asStranger = await request.get(`${PROJECT}/${path}`, { headers: { Authorization: `Bearer ${idToken}` } });
    expect([403, 404], path).toContain(asStranger.status());
    // And as the admin: it does not exist.
    expect(await readDoc(request, path), path).toBeNull();
  }
});
