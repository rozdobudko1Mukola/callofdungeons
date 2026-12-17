import { expect, test } from '@playwright/test';
import { readDoc, signUp, writeDoc, uniqueId, uniqueCode } from './emulator';

// Ids and codes of this run (phone and tablet share the emulator).
const PLAYER = uniqueId('playerS');
const CH = uniqueId('chS');
const CODE = uniqueCode();

const str = (doc: { fields: Record<string, unknown> } | null, field: string) =>
  (doc?.fields[field] as { stringValue?: string } | undefined)?.stringValue;

// The player's device is played by admin writes on the emulator (as in DASH-E1).
test('SET-E1 (схеми 4, 28C): rename on blur, units, delete the campaign: the player keeps the character without a campaign', async ({
  page,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Загублені копальні' })).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;

  // A player's character is in the campaign.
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
    ownerDisplayName: 'Олег',
    preview: { name: 'Тарн', className: 'Жрець', level: 2 },
    campaignId,
  });
  await writeDoc(request, `memberships/${campaignId}_${PLAYER}`, {
    campaignId,
    uid: PLAYER,
    role: 'player',
    displayName: 'Олег',
    characterId: CH,
    joinedAt: now,
    lastSeenAt: now,
  });
  await expect(page.getByRole('link', { name: /^Тарн/ })).toBeVisible();

  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Кампанія' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Налаштування' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Гравці, 1' })).toBeVisible();

  // The name is saved on blur, trimmed, and stays after a reload.
  const name = page.getByRole('textbox', { name: /^Назва/ });
  await name.fill('  Копальні  ');
  await name.blur();
  await expect(name).toHaveValue('Копальні');
  await expect.poll(async () => str(await readDoc(request, `campaigns/${campaignId}`), 'name')).toBe('Копальні');
  // Empty is not saved.
  await name.fill('   ');
  await name.blur();
  await expect(page.getByText('Введіть назву кампанії. Збережено попередню: «Копальні»')).toBeVisible();

  // Units: only the setting changes.
  await page.getByRole('button', { name: 'фути' }).click();
  await expect
    .poll(async () => {
      const settings = (await readDoc(request, `campaigns/${campaignId}`))!.fields.settings as {
        mapValue: { fields: Record<string, { stringValue: string }> };
      };
      return settings.mapValue.fields.distanceUnit!.stringValue;
    })
    .toBe('ft');
  await page.reload();
  await expect(page.getByRole('textbox', { name: /^Назва/ })).toHaveValue('Копальні');
  await expect(page.getByRole('button', { name: 'фути' })).toHaveAttribute('aria-pressed', 'true');

  // 28C: the exact name enables «Видалити».
  await page.getByRole('button', { name: 'Видалити кампанію' }).click();
  const sheet = page.getByRole('dialog', { name: 'Видалити «Копальні»?' });
  const confirm = sheet.getByRole('button', { name: 'Видалити' });
  await expect(confirm).toBeDisabled();
  await sheet.getByRole('textbox').fill('копальні');
  await expect(confirm).toBeDisabled();
  await sheet.getByRole('textbox').fill('Копальні');
  await confirm.click();
  await expect(page).toHaveURL(/\/campaigns$/);
  await expect(page.getByText('Копальні')).toHaveCount(0);

  // Scenario 6 on the server: the player keeps the character without a campaign.
  // The screen follows the local cache, so the server may confirm a moment later.
  await expect.poll(() => readDoc(request, `campaigns/${campaignId}`)).toBeNull();
  expect(await readDoc(request, `memberships/${campaignId}_${PLAYER}`)).toBeNull();
  const character = await readDoc(request, `characters/${CH}`);
  expect(character!.fields.campaignId).toEqual({ nullValue: null });
  expect(str(character, 'unlinkReason')).toBe('campaignDeleted');
  expect((await readDoc(request, `characterCodes/${CODE}`))!.fields.campaignId).toEqual({ nullValue: null });
});
