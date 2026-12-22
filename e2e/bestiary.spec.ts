import { expect, test, type Page } from '@playwright/test';
import { signUp } from './emulator';

async function newCampaign(page: Page, name: string) {
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill(name);
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Меню кампанії' });
const row = (page: Page, name: RegExp) => page.getByRole('list', { name: 'Істоти' }).getByRole('link', { name });

test('BST-E1: create, change, the same bestiary in another campaign, offline create and delete, sync', async ({
  page,
  request,
  baseURL,
  context,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await newCampaign(page, 'Копальні');

  // BST-01, 02.
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await expect(page.getByRole('heading', { name: 'Істот ще немає' })).toBeVisible();
  await page.getByRole('button', { name: 'Додати істоту' }).last().click();
  await page.getByRole('textbox', { name: /^Назва/ }).fill('Мій гоблін');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  await expect(page.getByText('Поки лише назва. Решту можна дописати будь-коли.')).toBeVisible();

  await page.getByRole('link', { name: 'Змінити' }).click();
  await page.getByRole('textbox', { name: 'ХП макс.' }).fill('7');
  await page.getByRole('button', { name: /^Бій/ }).click();
  await page.getByRole('textbox', { name: 'Вчинки', exact: true }).fill('Шабля.\n\nЛук.');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  await expect(page.getByRole('heading', { name: 'Вчинки', exact: true })).toBeVisible();

  // BST-04: another campaign, after a full reload (from the server).
  await newCampaign(page, 'Острів');
  await page.reload();
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await expect(row(page, /^Мій гоблін.*ХП 7/)).toBeVisible();

  // BST-10: offline.
  await context.setOffline(true);
  await expect(page.getByText('Зміни збережуться на пристрої й надішлються пізніше.')).toBeVisible();
  await row(page, /^Мій гоблін/).click();
  await page.getByRole('button', { name: 'Меню істоти' }).click();
  await page.getByRole('button', { name: 'Дублювати' }).click();
  await page.getByRole('textbox', { name: /^Назва/ }).fill('Ватажок');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  await expect(page.getByRole('heading', { name: 'Ватажок' })).toBeVisible();
  await page.goBack();
  await page.goto(page.url().replace(/\/bestiary.*/, '/bestiary')).catch(() => undefined);
  await expect(row(page, /^Ватажок/)).toBeVisible();
  await row(page, /^Мій гоблін/).click();
  await page.getByRole('button', { name: 'Меню істоти' }).click();
  await page.getByRole('button', { name: 'Видалити' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await expect(page.getByText('Істоту «Мій гоблін» видалено')).toBeVisible();
  await expect(row(page, /^Мій гоблін/)).toHaveCount(0);

  await context.setOffline(false);
  await expect(page.getByText('Зміни збережуться на пристрої й надішлються пізніше.')).toHaveCount(0);
  await page.reload();
  await expect(row(page, /^Ватажок/)).toBeVisible();
  await expect(row(page, /^Мій гоблін/)).toHaveCount(0);
});
