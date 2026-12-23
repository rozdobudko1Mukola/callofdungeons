import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { readDoc, signUp, waitForServiceWorker } from './emulator';

// 0.10.1, item 1 (decision 272): the app is open, a new version is released.
// One build here, so the release is played: the file of «Готові персонажі»
// goes from the service worker's cache, and the site answers with index.html
// instead of it, as Firebase Hosting does for a missing file.

const CHUNK = /\/assets\/ReadyCharactersScreen-[^/]+\.js$/;
const crashed = (page: Page) => page.getByRole('heading', { level: 1, name: 'Щось зламалося' });
const screenOpen = (page: Page) => page.getByRole('heading', { level: 1, name: 'Готові персонажі' });

const takeReady = (page: Page) => page.getByRole('button', { name: 'Взяти готового' }).first().click();

/** `fixedByReload`: after a reload the file is there, as in the new version. */
async function release(page: Page, context: BrowserContext, fixedByReload: boolean) {
  let gone = true;
  page.on('request', (r) => {
    if (fixedByReload && r.isNavigationRequest()) gone = false;
  });
  await context.route(CHUNK, (route) => (gone ? route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }) : route.continue()));
  const removed = await page.evaluate(async () => {
    let n = 0;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) if (req.url.includes('/assets/ReadyCharactersScreen-') && (await cache.delete(req))) n++;
    }
    return n;
  });
  expect(removed).toBeGreaterThan(0);
}

/** Full loads of the page from now on. */
function countLoads(page: Page) {
  const loads = { n: 0 };
  page.on('domcontentloaded', () => loads.n++);
  return loads;
}

test('LZ-01, LZ-04: one reload opens the screen; an unsent HP change is kept and reaches the server', async ({ page, context, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await waitForServiceWorker(page);
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const id = page.url().split('/').at(-1)!;
  const hp = async () => JSON.stringify((await readDoc(request, `characters/${id}/sheet/public`))?.fields.system ?? null);
  await expect.poll(hp).not.toBe('null');
  const before = await hp();

  // The server is out of reach, but the device thinks the network is on.
  const firestore = /localhost:8080/;
  await context.route(firestore, (route) => route.abort());
  await page.getByRole('button', { name: 'Гра', exact: true }).click();
  await page.getByRole('button', { name: 'Плюс 1 ХП' }).click();
  await page.getByRole('link', { name: 'На головний екран' }).or(page.getByRole('button', { name: 'На головний екран' })).first().click();
  await expect(page).toHaveURL(/\/characters$/);

  await release(page, context, true);
  const loads = countLoads(page);
  await takeReady(page);
  await expect(screenOpen(page)).toBeVisible();
  expect(loads.n).toBe(1);

  await context.unroute(firestore);
  await expect.poll(hp, { timeout: 30_000 }).not.toBe(before);
});

test('LZ-02: the file is missing after the reload too: «Щось зламалося», no endless reloads', async ({ page, context, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await waitForServiceWorker(page);
  await release(page, context, false);
  const loads = countLoads(page);
  await takeReady(page);
  await expect(crashed(page)).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(crashed(page)).toBeVisible();
  expect(loads.n).toBe(1);
});

test('LZ-03: offline: the screen opens from the device without a reload; without the file: the error, no reload', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await waitForServiceWorker(page);
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible(); // the list has been here once
  await context.setOffline(true);
  const loads = countLoads(page);
  await takeReady(page);
  await expect(screenOpen(page)).toBeVisible();
  expect(loads.n).toBe(0);

  await page.goto('/characters');
  await release(page, context, false);
  loads.n = 0;
  await takeReady(page);
  await expect(crashed(page)).toBeVisible();
  expect(loads.n).toBe(0);
  await context.setOffline(false);
});
