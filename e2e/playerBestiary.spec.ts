import { readFile } from 'node:fs/promises';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { readDoc, signUp, waitForServiceWorker, writeDoc } from './emulator';

// 0.9: «Показати гравцям» and the player's bestiary, two devices
// (docs/tasks/0.9-player-bestiary.md).

async function newCharacter(page: Page, name: string) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await page.getByRole('textbox', { name: /Клас/ }).fill('Чарівниця');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

const field = (d: { fields: Record<string, unknown> } | null, key: string) =>
  (d?.fields[key] as { stringValue?: string } | undefined)?.stringValue;

/** The master's own device: a campaign with this character in it (the adding itself is ADD-E1). */
async function masterWith(browser: Browser, player: Page, characterId: string, baseURL: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const { request } = player;
  await signUp(page, request, baseURL, 'Майстер');
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const character = await readDoc(request, `characters/${characterId}`);
  const uid = field(character, 'ownerUid')!;
  const now = new Date();
  await writeDoc(request, `memberships/${campaignId}_${uid}`, {
    campaignId, uid, role: 'player', displayName: 'Оля', characterId, joinedAt: now, lastSeenAt: now,
  });
  await writeDoc(request, `characterCodes/${field(character, 'characterCode')!}`, { campaignId }, ['campaignId']);
  await writeDoc(request, `characters/${characterId}`, { campaignId }, ['campaignId']);
  await expect(page.getByText('Майстер · 1 гравець')).toBeVisible();
  return { page, context, campaignId };
}

const openMenu = (page: Page, name = 'Меню листа') => page.getByRole('button', { name, exact: true }).click();
const menuRow = (page: Page, name: RegExp) => page.getByRole('dialog').getByRole('button', { name });
/** The list is beside the card on a landscape tablet; on a phone «До бестіарію» leads to it. */
async function toList(page: Page) {
  const back = page.getByRole('link', { name: 'До бестіарію' });
  if (await back.isVisible()) await back.click();
}

test('PB-E1 (PB-01, 03, 04, 07, 17, 19, 20): shown while the player is offline, the dot, no notes, changed, hidden', async ({
  page,
  context,
  request,
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await signUp(page, request, baseURL!, 'Оля');
  const characterId = await newCharacter(page, 'Лілея');
  await expect.poll(() => readDoc(request, `characters/${characterId}`)).not.toBeNull();
  const master = await masterWith(browser, page, characterId, baseURL!);

  // PB-01, 03: a creature with notes.
  await master.page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бестіарій' }).click();
  await master.page.getByRole('link', { name: 'Додати істоту' }).or(master.page.getByRole('button', { name: 'Додати істоту' })).click();
  await master.page.getByRole('textbox', { name: /^Назва/ }).fill('Мій гоблін');
  await master.page.getByRole('textbox', { name: 'КЗ', exact: true }).fill('15');
  await master.page.getByRole('button', { name: /^Нотатки/ }).click();
  await master.page.getByRole('textbox', { name: /^Про вид загалом/ }).fill('Знає, де ключ');
  await master.page.getByRole('button', { name: 'Зберегти' }).click();

  // PB-07: the player's sheet is open without the network.
  await openMenu(page);
  await expect(menuRow(page, /^Бестіарій/)).toContainText('Ваші істоти й картки від майстра');
  await page.getByRole('button', { name: 'Закрити меню' }).click();
  await context.setOffline(true);
  const show = async (button: string | RegExp, submit: string) => {
    await master.page.getByRole('button', { name: button }).click();
    await master.page.getByRole('dialog').getByRole('button', { name: submit }).click();
    await expect(master.page.getByRole('dialog')).toHaveCount(0);
  };
  await show('Показати гравцям', 'Показати');
  await expect(master.page.getByRole('region', { name: 'Кому показано' })).toContainText('Лілея');
  await context.setOffline(false);

  await openMenu(page, 'Меню листа, нова картка в бестіарії');
  await menuRow(page, /^Бестіарій/).click();
  const row = page.getByRole('link', { name: /^Мій гоблін/ });
  await expect(row).toHaveAccessibleName(/^Мій гоблін, нове, від майстра/);
  await row.click();
  await expect(page.getByText('Від майстра · лише читання')).toBeVisible();
  await expect(page.getByRole('region', { name: 'КЗ' })).toContainText('15');
  await expect(page.getByText('Знає, де ключ')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Змінити' })).toHaveCount(0);

  // PB-04, 17: a change reaches the player only when shown again; it is not «нове».
  await master.page.getByRole('link', { name: 'Змінити' }).click();
  await master.page.getByRole('textbox', { name: 'КЗ', exact: true }).fill('17');
  await master.page.getByRole('button', { name: 'Зберегти' }).click();
  await expect(master.page.getByRole('region', { name: 'КЗ' })).toContainText('17');
  await expect(page.getByRole('region', { name: 'КЗ' })).toContainText('15');
  const shared = master.page.getByRole('region', { name: 'Кому показано' });
  await shared.getByRole('button').first().click();
  await master.page.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('region', { name: 'КЗ' })).toContainText('17');
  await toList(page);
  await page.getByRole('link', { name: 'До листа' }).click();
  await expect(page.getByRole('button', { name: 'Меню листа', exact: true })).toBeVisible();

  // PB-19: hidden while the card is open.
  await openMenu(page);
  await menuRow(page, /^Бестіарій/).click();
  await expect(row).not.toHaveAccessibleName(/нове/);
  await row.click();
  await shared.getByRole('button').first().click();
  const sheet = master.page.getByRole('dialog');
  await sheet.getByRole('checkbox', { name: /Лілея/ }).click();
  await sheet.getByRole('button', { name: 'Сховати від усіх' }).click();
  await expect(page.getByRole('heading', { name: 'Картки вже немає' })).toBeVisible();
  await page.getByRole('button', { name: 'До бестіарію' }).click();
  await expect(page.getByRole('heading', { name: 'Майстер ще не показав жодної істоти' })).toBeVisible();

  // PB-20: shown again, new again.
  await show('Показати гравцям', 'Показати');
  await expect(row).toHaveAccessibleName(/^Мій гоблін, нове/);
  await master.context.close();
});

test('PB-E2 (PB-09, 12, 13): own creatures offline with a restart, in the copy, gone with the character', async ({
  page,
  context,
  request,
  baseURL,
}, testInfo) => {
  test.setTimeout(60_000);
  await signUp(page, request, baseURL!, 'Оля');
  await waitForServiceWorker(page);

  // The character too is made without the network: the server does not know it yet.
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();
  await context.setOffline(true);
  const characterId = await newCharacter(page, 'Лілея');
  await openMenu(page);
  await menuRow(page, /^Бестіарій/).click();
  await expect(page.getByRole('heading', { name: 'Істот ще немає' })).toBeVisible();
  await page.getByRole('button', { name: 'Додати істоту' }).last().click();
  await page.getByRole('textbox', { name: /^Назва/ }).fill('Сова');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  await expect(page.getByText('Поки лише назва. Решту можна дописати будь-коли.')).toBeVisible();
  // The card is drawn at the press; the list has the creature once it is written on the device.
  await toList(page);
  await page.getByRole('link', { name: /^Сова/ }).click();
  await page.reload();
  await page.getByRole('link', { name: 'Змінити' }).click();
  await page.getByRole('textbox', { name: 'ХП макс.' }).fill('1');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  const creatureId = page.url().split('/').at(-1)!;
  const path = `characters/${characterId}/bestiary/${creatureId}`;
  await context.setOffline(false);
  await expect.poll(async () => (await readDoc(request, path))?.fields.hpMax, { timeout: 20_000 }).toEqual({ integerValue: '1' });

  // PB-12.
  await toList(page);
  await page.getByRole('link', { name: 'До листа' }).click();
  await openMenu(page);
  const download = page.waitForEvent('download');
  await menuRow(page, /^Зберегти копію/).click();
  const file = testInfo.outputPath('copy.json');
  await (await download).saveAs(file);
  expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ formatVersion: 6, bestiary: [{ name: 'Сова', hpMax: 1 }] });

  // PB-13.
  await openMenu(page).catch(() => undefined);
  await menuRow(page, /^Видалити персонажа/).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити', exact: true }).click();
  await expect(page).toHaveURL(/\/characters$/);
  await expect.poll(() => readDoc(request, path)).toBeNull();
  expect(await readDoc(request, `characters/${characterId}`)).toBeNull();

  await page.getByRole('button', { name: 'Відновити з файлу' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Обрати файл .json' }).click();
  await (await chooser).setFiles({ name: 'copy.json', mimeType: 'application/json', buffer: await readFile(file) });
  await page.getByRole('dialog').getByRole('button', { name: 'Створити' }).click();
  await page.getByRole('link', { name: /^Лілея,/ }).click();
  await openMenu(page);
  await menuRow(page, /^Бестіарій/).click();
  await expect(page.getByRole('link', { name: /^Сова, .*ХП 1/ })).toBeVisible();
});

test('PB-10: 50 longest own creatures open, no sideways scroll, the 51st is not added', async ({ page, request, baseURL }) => {
  test.setTimeout(60_000);
  await signUp(page, request, baseURL!, 'Оля');
  const characterId = await newCharacter(page, 'Лілея');
  await expect.poll(() => readDoc(request, `characters/${characterId}`)).not.toBeNull();
  const long = Object.fromEntries(['traits', 'actions', 'reactions', 'legendaryActions', 'lair'].map((k) => [k, 'ї'.repeat(3000)]));
  const now = new Date();
  await Promise.all(
    Array.from({ length: 50 }, (_, i) =>
      writeDoc(request, `characters/${characterId}/bestiary/z${i}`, {
        name: `${'Щ'.repeat(37)} ${i}`, type: 'т'.repeat(100), ...long, hpMax: 999, ac: 99, createdAt: now, updatedAt: now, schemaVersion: 1,
      }),
    ),
  );
  await openMenu(page);
  await menuRow(page, /^Бестіарій/).click();
  await expect(page.getByRole('heading', { name: 'Мої · 50' })).toBeVisible();
  await expect(page.getByText('Не більше 50 на персонажа. Щоб додати нову, видаліть якусь.')).toBeVisible();
  const add = page.getByRole('button', { name: 'Додати істоту' });
  await expect(add).toHaveAttribute('aria-disabled', 'true');
  await add.click({ force: true });
  await expect(page).toHaveURL(/\/bestiary$/);
  await page.getByRole('link', { name: /^Щ/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Лігво' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
