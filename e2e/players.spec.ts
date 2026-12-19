import { expect, test } from '@playwright/test';
import { readDoc, signUp, writeDoc, uniqueId, uniqueCode } from './emulator';

// Ids and codes of this run (phone and tablet share the emulator).
const PLAYER = uniqueId('playerP');
const CH = uniqueId('chP');
const CODE = uniqueCode();

// The player's device is played by admin writes on the emulator (as in DASH-E1).
test('PLR-E1 (схема 10): offline add and remove are disabled; «Прибрати» unlinks the character in one batch', async ({
  page,
  context,
  request,
  baseURL,
}, info) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Загублені копальні' })).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;

  const now = new Date();
  await writeDoc(request, `characters/${CH}`, {
    ownerUid: PLAYER,
    characterCode: CODE,
    campaignId,
    unlinkReason: null,
    name: 'Тарн',
    className: 'Жрець',
    level: 2,
    race: '',
    summary: { hp: 12, hpMax: 14, ac: 15, passivePerception: 12, initiativeBonus: 0 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `characterCodes/${CODE}`, {
    characterId: CH,
    ownerUid: PLAYER,
    ownerDisplayName: 'Ігор',
    preview: { name: 'Тарн', className: 'Жрець', level: 2 },
    campaignId,
  });
  await writeDoc(request, `memberships/${campaignId}_${PLAYER}`, {
    campaignId,
    uid: PLAYER,
    role: 'player',
    displayName: 'Ігор',
    characterId: CH,
    joinedAt: now,
    lastSeenAt: now,
  });
  await expect(page.getByRole('link', { name: /^Тарн/ })).toBeVisible();

  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Кампанія' }).click();
  await page.getByRole('link', { name: 'Гравці, 1' }).click();
  await expect(page.getByRole('heading', { name: 'Гравці кампанії' })).toBeVisible();
  const row = page.getByRole('listitem', { name: /^Тарн, Жрець рів\. 2, гравець Ігор, онлайн$/ });
  await expect(row).toBeVisible();

  // Offline: nothing can be added or removed.
  await context.setOffline(true);
  await expect(page.getByText('Додавання й прибирання потребують інтернету')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Прибрати Тарн з кампанії' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Додати персонажа за кодом' })).toBeDisabled();
  await context.setOffline(false);

  // Remove: «Скасувати» first, then «Прибрати».
  await page.getByRole('button', { name: 'Прибрати Тарн з кампанії' }).click();
  const sheet = page.getByRole('dialog', { name: 'Прибрати Тарн з кампанії?' });
  await sheet.getByRole('button', { name: 'Скасувати' }).click();
  await expect(sheet).toHaveCount(0);
  expect(await readDoc(request, `memberships/${campaignId}_${PLAYER}`)).not.toBeNull();
  await page.getByRole('button', { name: 'Прибрати Тарн з кампанії' }).click();
  await sheet.getByRole('button', { name: 'Прибрати' }).click();
  await expect(page.getByRole('heading', { name: 'Гравців ще немає' })).toBeVisible();
  await expect(page.getByText('0 гравців')).toBeVisible();

  await expect.poll(() => readDoc(request, `memberships/${campaignId}_${PLAYER}`)).toBeNull();
  const character = await readDoc(request, `characters/${CH}`);
  expect(character!.fields.campaignId).toEqual({ nullValue: null });
  expect(character!.fields.unlinkReason).toEqual({ stringValue: 'removed' });
  expect((await readDoc(request, `characterCodes/${CODE}`))!.fields.campaignId).toEqual({ nullValue: null });

  // The dashboard has no card either. On a landscape tablet the settings are already on the left (147).
  if (info.project.name !== 'tablet') await page.getByRole('link', { name: 'До налаштувань' }).click();
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Гравці' }).click();
  await expect(page.getByText('Гравців ще немає')).toBeVisible();
});
