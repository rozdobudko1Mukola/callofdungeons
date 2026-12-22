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
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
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

test('BST-E2: «З бестіарію» ×3 offline, the card under an NPC, the creature deleted, sync', async ({ page, request, baseURL, context }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await newCampaign(page, 'Копальні');
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await page.getByRole('button', { name: 'Додати істоту' }).last().click();
  await page.getByRole('textbox', { name: /^Назва/ }).fill('Мій гоблін');
  await page.getByRole('textbox', { name: 'ХП макс.' }).fill('7');
  await page.getByRole('textbox', { name: 'КЗ', exact: true }).fill('15');
  await page.getByRole('textbox', { name: 'Швидкість' }).fill('6 м');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  await expect(page.getByRole('heading', { name: 'Мій гоблін' })).toBeVisible();
  await nav(page).getByRole('link', { name: /^Бій/ }).click();
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();

  // BC-01, BC-08.
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Додати в бій' }).click();
  await page.getByRole('button', { name: 'З бестіарію' }).click();
  await page.getByRole('dialog', { name: 'З бестіарію' }).getByRole('button', { name: /^Мій гоблін/ }).click();
  const form = page.getByRole('dialog', { name: 'Додати НПС' });
  await expect(form.getByRole('textbox', { name: 'Швидкість' })).toHaveValue('6 м');
  await form.getByRole('button', { name: 'Більше' }).click();
  await form.getByRole('button', { name: 'Більше' }).click();
  await form.getByRole('button', { name: 'Додати 3' }).click();
  await expect(page.getByTestId('queue-card')).toHaveCount(3);

  // BC-02.
  await page.getByTestId('queue-card').nth(1).getByText('Мій гоблін 2').click();
  await expect(page.getByRole('region', { name: 'Картка з бестіарію' })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('Зміни збережуться на пристрої й надішлються пізніше.')).toHaveCount(0);

  // BC-04, after a full reload.
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await row(page, /^Мій гоблін/).click();
  await page.getByRole('button', { name: 'Меню істоти' }).click();
  await page.getByRole('button', { name: 'Видалити' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await expect(page.getByText('Істоту «Мій гоблін» видалено')).toBeVisible();
  // The empty list = the delete is stored on this device; only then reload.
  await expect(page.getByRole('heading', { name: 'Істот ще немає' })).toBeVisible();
  await page.reload();
  await nav(page).getByRole('link', { name: /^Бій/ }).click();
  await expect(page.getByTestId('queue-card')).toHaveCount(3);
  await page.getByTestId('queue-card').nth(1).getByText('Мій гоблін 2').click();
  await expect(page.getByText('Картку видалено з бестіарію')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Швидкість' })).toHaveValue('6 м');
});
