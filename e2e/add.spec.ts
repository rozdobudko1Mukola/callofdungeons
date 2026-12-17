import { expect, test, type APIRequestContext } from '@playwright/test';
import { readDoc, signUp, writeDoc } from './emulator';

/** A player's character without a campaign, as their device would create it. */
async function playerCharacter(request: APIRequestContext, id: string, code: string, name: string, campaignId: string | null = null) {
  const now = new Date();
  await writeDoc(request, `characters/${id}`, {
    ownerUid: 'playerA1',
    characterCode: code,
    campaignId,
    unlinkReason: null,
    name,
    className: 'Розбійниця',
    level: 1,
    race: 'людина',
    summary: { hp: 9, hpMax: 9, ac: 13, passivePerception: 12, initiativeBonus: 3 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `characterCodes/${code}`, {
    characterId: id,
    ownerUid: 'playerA1',
    ownerDisplayName: 'Олег',
    preview: { name, className: 'Розбійниця', level: 1 },
    campaignId,
  });
}

const field = (v: { fields: Record<string, unknown> } | null, f: string) => v?.fields[f];

// The player's device is played by admin writes on the emulator; the master's
// writes go through the rules.
test('ADD-E1 (схема 30, сценарії 3, 3a): add by code, replace, errors; the rules accept the batches', async ({
  page,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Гравців ще немає')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;

  await playerCharacter(request, 'chA1', 'A4RXK7QM', 'Нір');
  await playerCharacter(request, 'chA2', 'B4RXK7QM', 'Торвін');
  await playerCharacter(request, 'chA3', 'C4RXK7QM', 'Лія', 'otherCampaign');

  // From the empty dashboard.
  await page.getByRole('button', { name: 'Додати персонажа' }).click();
  const code = page.getByRole('textbox', { name: /Код персонажа/ });
  await code.fill('z9z9 z9z9');
  await expect(page.getByText('Код не знайдено. Перевірте код у гравця')).toBeVisible();
  await code.fill('c4rx-k7qm');
  await expect(page.getByText('Персонаж уже в іншій кампанії. Його має прибрати майстер тієї кампанії')).toBeVisible();
  await code.fill('a4rx k7qm');
  await expect(code).toHaveValue('A4RX-K7QM');
  await expect(page.getByRole('group', { name: 'Знайдено: Нір, Розбійниця 1, гравець Олег, без кампанії' })).toBeVisible();
  await page.getByRole('button', { name: 'Додати в кампанію' }).click();
  // Back on the dashboard with the new card.
  await expect(page).toHaveURL(new RegExp(`/campaigns/${campaignId}$`));
  await expect(page.getByRole('link', { name: /^Нір, Розбійниця 1/ })).toBeVisible();
  expect(field(await readDoc(request, 'characters/chA1'), 'campaignId')).toEqual({ stringValue: campaignId });
  expect(field(await readDoc(request, 'characterCodes/A4RXK7QM'), 'campaignId')).toEqual({ stringValue: campaignId });
  expect(field(await readDoc(request, `memberships/${campaignId}_playerA1`), 'characterId')).toEqual({ stringValue: 'chA1' });

  // Already here.
  await page.goto(`/campaigns/${campaignId}/players`);
  await page.getByRole('button', { name: 'Додати персонажа за кодом' }).click();
  await code.fill('A4RXK7QM');
  await expect(page.getByText('Цей персонаж уже в цій кампанії')).toBeVisible();

  // 3a: the same player's other character replaces Нір.
  await code.fill('B4RXK7QM');
  await expect(page.getByRole('group', { name: /^Знайдено: Торвін/ })).toBeVisible();
  await page.getByRole('button', { name: 'Додати в кампанію' }).click();
  const sheet = page.getByRole('dialog', { name: 'Замінити персонажа гравця Олег?' });
  await expect(sheet).toContainText('У цій кампанії вже є його персонаж Нір');
  await sheet.getByRole('button', { name: 'Замінити' }).click();
  await expect(page).toHaveURL(new RegExp(`/campaigns/${campaignId}/players$`));
  await expect(page.getByRole('listitem', { name: /^Торвін, Розбійниця 1, гравець Олег/ })).toBeVisible();
  await expect(page.getByText('1 гравець')).toBeVisible();

  const old = await readDoc(request, 'characters/chA1');
  expect(field(old, 'campaignId')).toEqual({ nullValue: null });
  expect(field(old, 'unlinkReason')).toEqual({ stringValue: 'replaced' });
  expect(field(await readDoc(request, 'characterCodes/A4RXK7QM'), 'campaignId')).toEqual({ nullValue: null });
  expect(field(await readDoc(request, 'characters/chA2'), 'campaignId')).toEqual({ stringValue: campaignId });
  expect(field(await readDoc(request, `memberships/${campaignId}_playerA1`), 'characterId')).toEqual({ stringValue: 'chA2' });
});
