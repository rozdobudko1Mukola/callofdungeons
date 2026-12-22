import { expect, test, type Page } from '@playwright/test';
import { readDoc, signUp, waitForServiceWorker } from './emulator';

// «Щось зламалося» (0.5, decision 218). Broken data does not crash the sheet (it is
// read defensively), so the code itself is made to fail: on a sheet opened with
// `breakSheets`, the browser call every screen makes for its layout throws.
async function breakSheets(page: Page) {
  await page.addInitScript(() => {
    if (/^\/characters\/(?!new)./.test(location.pathname)) {
      window.matchMedia = () => {
        throw new Error('test: broken screen');
      };
    }
  });
}

const crashed = (page: Page) => page.getByRole('heading', { level: 1, name: 'Щось зламалося' });

test('CR-E1 (CR-01–06, CR-11): a broken screen, reload, offline, home, the unsent change is kept', async ({ page, context, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await waitForServiceWorker(page);
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const id = page.url().split('/').at(-1)!;

  // CR-01, CR-11: the screen instead of a white page; big enough buttons.
  await breakSheets(page);
  await page.reload();
  await expect(crashed(page)).toBeVisible();
  await expect(crashed(page)).toBeFocused();
  for (const name of ['Перезавантажити', 'На головний екран']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // CR-03: the cause stays.
  await page.getByRole('button', { name: 'Перезавантажити' }).click();
  await expect(page.getByText(/^Знову не вийшло\?/)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/characters/${id}$`));

  // CR-04, CR-05: home and a reload work from the device, offline too.
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Перезавантажити' }).click();
  await expect(crashed(page)).toBeVisible();
  await page.getByRole('button', { name: 'На головний екран' }).click();
  await expect(page.getByRole('link', { name: /Арін/ })).toBeVisible();

  // CR-06: a change made offline outlives the crash and is sent later.
  await page.goto('/characters/new');
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Борін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Борін' })).toBeVisible();
  const second = page.url().split('/').at(-1)!;
  await page.goto(`/characters/${id}`);
  await expect(crashed(page)).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'На головний екран' }).click();
  await expect(page.getByRole('link', { name: /Борін/ })).toBeVisible();
  await expect.poll(() => readDoc(request, `characters/${second}`)).not.toBeNull();
});
