import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { readDoc, signUp } from './emulator';

async function newCampaign(page: Page, name: string) {
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill(name);
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Меню кампанії' });
const row = (page: Page, name: RegExp) => page.getByRole('list', { name: 'Істоти' }).getByRole('link', { name });
/** A round button (link) over the list on a phone, a button in the header on a tablet. */
const addButton = (page: Page) => page.getByRole('link', { name: 'Додати істоту' }).or(page.getByRole('button', { name: 'Додати істоту' }));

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
  // EX-01: the first campaign brings the ten examples.
  await expect(page.getByRole('list', { name: 'Істоти' }).getByRole('link')).toHaveCount(10);
  await addButton(page).click();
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
  // EX-02.
  await expect(page.getByRole('list', { name: 'Істоти' }).getByRole('link')).toHaveCount(11);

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
  await addButton(page).click();
  await page.getByRole('textbox', { name: /^Назва/ }).fill('Мій гоблін');
  await page.getByRole('textbox', { name: 'ХП макс.' }).fill('7');
  await page.getByRole('textbox', { name: 'КЗ', exact: true }).fill('15');
  await page.getByRole('textbox', { name: 'Швидкість' }).fill('6 м');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  await expect(page.getByRole('heading', { name: 'Мій гоблін' })).toBeVisible();
  await nav(page).getByRole('link', { name: /^Бій/ }).click();
  // No players yet: a fight starts only with somebody in it (289), so the NPCs are added in preparation.
  await expect(page.getByRole('button', { name: 'Почати бій' })).toBeDisabled();
  await page.getByRole('button', { name: 'Підготувати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Підготовка бою' })).toBeVisible();

  // BC-01, BC-08.
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Додати в бій' }).click();
  await page.getByRole('button', { name: 'З бестіарію' }).click();
  await expect(page.getByRole('dialog', { name: 'З бестіарію' })).toBeFocused(); // AC-04 (240)
  // The numbers of the list are plain ink, not the color of an error.
  const number = page.getByRole('dialog', { name: 'З бестіарію' }).getByRole('button', { name: /^Мій гоблін/ }).locator('b').last();
  await expect(number).toHaveCSS('color', 'rgb(242, 234, 223)');
  await page.getByRole('dialog', { name: 'З бестіарію' }).getByRole('button', { name: /^Мій гоблін/ }).click();
  const form = page.getByRole('dialog', { name: 'Додати НПС' });
  await expect(form.getByRole('textbox', { name: 'Швидкість' })).toHaveValue('6 м');
  await form.getByRole('button', { name: 'Більше' }).click();
  await form.getByRole('button', { name: 'Більше' }).click();
  await form.getByRole('button', { name: 'Додати 3' }).click();
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByTestId('queue-card')).toHaveCount(3);

  // BC-02.
  await page.getByTestId('queue-card').nth(1).getByText('Мій гоблін 2').click();
  await expect(page.getByRole('region', { name: 'КЗ' })).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Картка з бестіарію' })).toHaveCount(0);
  await context.setOffline(false);
  await expect(page.getByText('Зміни збережуться на пристрої й надішлються пізніше.')).toHaveCount(0);

  // BC-04, after a full reload.
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await row(page, /^Мій гоблін/).click();
  await page.getByRole('button', { name: 'Меню істоти' }).click();
  await page.getByRole('button', { name: 'Видалити' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await expect(page.getByText('Істоту «Мій гоблін» видалено')).toBeVisible();
  // Gone from the list = the delete is stored on this device; only then reload.
  await expect(row(page, /^Гоблін/)).toBeVisible();
  await expect(row(page, /^Мій гоблін/)).toHaveCount(0);
  await page.reload();
  await nav(page).getByRole('link', { name: /^Бій/ }).click();
  await expect(page.getByTestId('queue-card')).toHaveCount(3);
  await page.getByTestId('queue-card').nth(1).getByText('Мій гоблін 2').click();
  await expect(page.getByText('Картку видалено з бестіарію')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Швидкість' })).toContainText('6 м');
});

test('BST-E3: first campaign offline brings the examples; «Троль» deleted never returns; «Джерела»', async ({ page, request, baseURL, context }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  // EX-08.
  await page.goto('/campaigns/new');
  await expect(page.getByRole('textbox', { name: /Назва/ })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  const creatures = page.getByRole('list', { name: 'Істоти' }).getByRole('link');
  await expect(creatures).toHaveCount(10);
  const campaign = `campaigns/${/campaigns\/([^/]+)/.exec(page.url())![1]}`;
  await context.setOffline(false);
  // On the server after the sync, with the mark in the profile.
  await expect.poll(() => readDoc(request, campaign), { timeout: 15_000 }).not.toBeNull();
  const { masterUid } = (await readDoc(request, campaign))!.fields as { masterUid: { stringValue: string } };
  const user = `users/${masterUid.stringValue}`;
  expect(await readDoc(request, `${user}/bestiary/srd-troll`)).not.toBeNull();
  expect((await readDoc(request, user))!.fields.examplesAdded).toEqual({ booleanValue: true });

  // EX-03.
  await row(page, /^Троль/).click();
  await page.getByRole('button', { name: 'Меню істоти' }).click();
  await page.getByRole('button', { name: 'Видалити' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await expect(page.getByText('Істоту «Троль» видалено')).toBeVisible();
  await expect(creatures).toHaveCount(9);
  await expect.poll(() => readDoc(request, `${user}/bestiary/srd-troll`)).toBeNull();
  await newCampaign(page, 'Острів');
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await expect(creatures).toHaveCount(9);
  await expect(row(page, /^Троль/)).toHaveCount(0);

  // EX-15.
  await page.goto('/profile');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Джерела' }).click();
  await expect(page.getByRole('dialog', { name: 'Джерела' })).toContainText('System Reference Document 5.1');
});

test('BST-E4 (BB-01, 03, 04, 13): save the copy, delete «Троль», restore: it is back; another account gets all, without the examples again', async ({
  page,
  request,
  baseURL,
  browser,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await newCampaign(page, 'Копальні');
  await nav(page).getByRole('link', { name: 'Кампанія' }).click();
  await expect(page.getByText('Не надсилайте файл гравцям')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Зберегти копію кампанії' }).click();
  const file = await (await download).path();

  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await row(page, /^Троль/).click();
  await page.getByRole('button', { name: 'Меню істоти' }).click();
  await page.getByRole('button', { name: 'Видалити' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await expect(page.getByText('Істоту «Троль» видалено')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Істоти' }).getByRole('link')).toHaveCount(9);

  const restore = async (p: Page, text: RegExp) => {
    await p.goto('/campaigns/restore');
    await p.getByTestId('restore-campaign-file').setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer: await readFile(file) });
    const dialog = p.getByRole('dialog', { name: 'Створити кампанію з копії?' });
    await expect(dialog.getByText(text)).toBeVisible();
    await dialog.getByRole('button', { name: 'Створити' }).click();
    await expect(p.getByText('Кампанію створено з копії')).toBeVisible();
    await p.getByRole('link', { name: /Копальні/ }).first().click();
    await nav(p).getByRole('link', { name: 'Бестіарій' }).click();
    await expect(p.getByRole('list', { name: 'Істоти' }).getByRole('link')).toHaveCount(10);
  };
  await restore(page, /додасться 1 істота/);
  await expect(row(page, /^Троль/)).toBeVisible();

  const other = await (await browser.newContext({ baseURL })).newPage();
  await signUp(other, request, baseURL!, 'Оля');
  await restore(other, /додасться 10 істот/);
  await newCampaign(other, 'Нова');
  await nav(other).getByRole('link', { name: 'Бестіарій' }).click();
  await expect(other.getByRole('list', { name: 'Істоти' }).getByRole('link')).toHaveCount(10);
  await other.context().close();
});

test('CN-E1 (CN-01, 02, 07): a creature made in combat offline is in the bestiary after a reload; an existing name asks', async ({
  page,
  request,
  baseURL,
  context,
}, info) => {
  const shot = async (name: string) => {
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${info.project.name}.png` });
  };
  if (info.project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
  await signUp(page, request, baseURL!, 'Мукола');
  await newCampaign(page, 'Копальні');
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await expect(row(page, /^Гоблін/)).toBeVisible();
  await nav(page).getByRole('link', { name: /^Бій/ }).click();
  // No players yet: a fight starts only with somebody in it (289), so the NPCs are added in preparation.
  await expect(page.getByRole('button', { name: 'Почати бій' })).toBeDisabled();
  await page.getByRole('button', { name: 'Підготувати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Підготовка бою' })).toBeVisible();

  await context.setOffline(true);
  const open = async () => {
    await page.getByRole('button', { name: 'Додати в бій' }).click();
    await shot('add');
    await page.getByRole('button', { name: 'Створити НПС або монстра' }).click();
  };
  await open();
  const form = page.getByRole('dialog', { name: 'Створити НПС або монстра' });
  await expect(form).toBeFocused();
  await shot('create');
  await form.getByRole('textbox', { name: 'Назва' }).fill('Отаман');
  await form.getByRole('textbox', { name: 'ХП макс.' }).fill('30');
  await form.getByRole('button', { name: 'Більше' }).click();
  await form.getByRole('button', { name: 'Додати 2' }).click();
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByTestId('queue-card')).toHaveCount(2);

  await open();
  await form.getByRole('textbox', { name: 'Назва' }).fill('гоблін');
  await form.getByRole('button', { name: 'Додати 1' }).click();
  await expect(form.getByRole('alert')).toBeFocused();
  for (const name of ['Взяти з бестіарію', 'Створити']) {
    const button = form.getByRole('button', { name, exact: true });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  await shot('same');
  await form.getByRole('button', { name: 'Взяти з бестіарію' }).click();
  const npc = page.getByRole('dialog', { name: 'Додати НПС' });
  await expect(npc.getByRole('textbox', { name: 'ХП макс.' })).toHaveValue('7');
  await shot('taken');
  await npc.getByRole('button', { name: 'Картка з бестіарію' }).click();
  await expect(npc.getByRole('heading', { name: 'Вчинки' })).toBeVisible();
  await npc.getByRole('button', { name: 'Картка з бестіарію' }).evaluate((el) => el.scrollIntoView());
  await shot('card');
  await npc.getByRole('button', { name: 'Додати 1' }).click();
  await expect(page.getByTestId('queue-card')).toHaveCount(3);

  await context.setOffline(false);
  await expect(page.getByText('Немає мережі.')).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByTestId('queue-card')).toHaveCount(3);
  await nav(page).getByRole('link', { name: 'Бестіарій' }).click();
  await expect(row(page, /^Отаман/)).toHaveCount(1);
  await expect(row(page, /^Гоблін/)).toHaveCount(1);
});
