import { expect, test } from '@playwright/test';
import { readDoc, signUp } from './emulator';

test('HOME-E1: create a character and a campaign online; both appear on the home screen', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();

  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByText("Введіть ім'я персонажа")).toBeVisible();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('  Арін  ');
  await page.getByRole('textbox', { name: /Клас/ }).fill('Паладин');
  await page.getByRole('textbox', { name: /Рівень/ }).fill('3');
  await page.getByRole('textbox', { name: /Раса/ }).fill('людина');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const characterId = page.url().split('/').at(-1)!;
  const stored = await readDoc(request, `characters/${characterId}`);
  expect(stored?.fields.name).toEqual({ stringValue: 'Арін' });

  await page.goto('/characters');
  await expect(page.getByRole('link', { name: 'Арін, Паладин 3 · людина, Без кампанії' })).toBeVisible();

  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await expect(page.getByRole('heading', { name: 'Кампаній ще немає' })).toBeVisible();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Загублені копальні' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Гравців ще немає' })).toBeVisible();

  await page.goto('/campaigns');
  const card = page.getByRole('link', { name: /Загублені копальні, Майстер, 0 гравців/ });
  await expect(card).toBeVisible();
});

test('HOME-E2: offline: create a character, it shows at once and syncs when the network returns', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Олег');
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    }
  });

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByText("Персонажа збережено на пристрої, він синхронізується, коли з'явиться інтернет")).toBeVisible();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Нір');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Нір' })).toBeVisible();
  const characterId = page.url().split('/').at(-1)!;

  // The service worker serves the app shell offline.
  await page.goto('/characters');
  await expect(page.getByText('Немає мережі.')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Нір, Рівень 1, Без кампанії/ })).toBeVisible();
  expect(await readDoc(request, `characters/${characterId}`)).toBeNull();

  await context.setOffline(false);
  await expect.poll(async () => (await readDoc(request, `characters/${characterId}`))?.fields.name, { timeout: 15_000 }).toEqual({
    stringValue: 'Нір',
  });
  await expect(page.getByText('Немає мережі.')).toBeHidden();
});
