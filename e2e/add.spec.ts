import { expect, test, type APIRequestContext } from '@playwright/test';
import { appliedStateId } from '../src/domain/combat';
import { readDoc, signUp, writeDoc, uniqueId, uniqueCode, shownCode } from './emulator';

// Ids and codes of this run (phone and tablet share the emulator).
const PLAYER = uniqueId('playerA');
const CH1 = uniqueId('chA');
const CH2 = uniqueId('chA');
const CH3 = uniqueId('chA');
const CODE1 = uniqueCode();
const CODE2 = uniqueCode();
const CODE3 = uniqueCode();

/** A player's character without a campaign, as their device would create it. */
async function playerCharacter(request: APIRequestContext, id: string, code: string, name: string, campaignId: string | null = null) {
  const now = new Date();
  await writeDoc(request, `characters/${id}`, {
    ownerUid: PLAYER,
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
    ownerUid: PLAYER,
    ownerDisplayName: 'Олег',
    preview: { name, className: 'Розбійниця', level: 1 },
    campaignId,
  });
}

/** A state applied earlier, left from a previous participation (0.2.1, decision 78). */
async function staleState(request: APIRequestContext, campaignId: string, characterId: string, state: string) {
  const path = `campaigns/${campaignId}/appliedStates/${appliedStateId(characterId, state)}`;
  await writeDoc(request, path, {
    characterId,
    ownerUid: PLAYER,
    state,
    appliedByUid: 'someMaster',
    appliedAt: new Date(),
    rounds: null,
    note: null,
    schemaVersion: 1,
  });
  return path;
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

  await playerCharacter(request, CH1, CODE1, 'Нір');
  await playerCharacter(request, CH2, CODE2, 'Торвін');
  await playerCharacter(request, CH3, CODE3, 'Лія', 'otherCampaign');
  // FIX-06, FIX-07: stale ⚑ of Нір and Торвін here; Нір's ⚑ in another campaign stays.
  const staleCh1 = await staleState(request, campaignId, CH1, 'Отруєний');
  const staleCh2 = await staleState(request, campaignId, CH2, 'Позначений');
  const otherCampaign = await staleState(request, 'otherCampaign', CH1, 'Отруєний');

  // From the empty dashboard.
  await page.getByRole('button', { name: 'Додати персонажа' }).click();
  const code = page.getByRole('textbox', { name: /Код персонажа/ });
  await code.fill('z9z9 z9z9');
  await expect(page.getByText('Код не знайдено. Перевірте код у гравця')).toBeVisible();
  await code.fill(shownCode(CODE3).toLowerCase());
  await expect(page.getByText('Персонаж уже в іншій кампанії. Його має прибрати майстер тієї кампанії')).toBeVisible();
  await code.fill(`${CODE1.slice(0, 4)} ${CODE1.slice(4)}`.toLowerCase());
  await expect(code).toHaveValue(shownCode(CODE1));
  await expect(page.getByRole('group', { name: 'Знайдено: Нір, Розбійниця рів. 1, гравець Олег, без кампанії' })).toBeVisible();
  await page.getByRole('button', { name: 'Додати в кампанію' }).click();
  // Back on the dashboard with the new card.
  await expect(page).toHaveURL(new RegExp(`/campaigns/${campaignId}$`));
  await expect(page.getByRole('link', { name: /^Нір, Розбійниця рів\. 1/ })).toBeVisible();
  expect(field(await readDoc(request, `characters/${CH1}`), 'campaignId')).toEqual({ stringValue: campaignId });
  expect(field(await readDoc(request, `characterCodes/${CODE1}`), 'campaignId')).toEqual({ stringValue: campaignId });
  expect(field(await readDoc(request, `memberships/${campaignId}_${PLAYER}`), 'characterId')).toEqual({ stringValue: CH1 });
  // FIX-06: Нір's stale ⚑ deleted in the same batch; others untouched.
  expect(await readDoc(request, staleCh1)).toBeNull();
  expect(await readDoc(request, staleCh2)).not.toBeNull();
  expect(await readDoc(request, otherCampaign)).not.toBeNull();
  const ch1Applied = await staleState(request, campaignId, CH1, 'Наляканий');

  // Already here.
  await page.goto(`/campaigns/${campaignId}/players`);
  await page.getByRole('button', { name: 'Додати персонажа за кодом' }).click();
  await code.fill(CODE1);
  await expect(page.getByText('Цей персонаж уже в цій кампанії')).toBeVisible();

  // 3a: the same player's other character replaces Нір.
  await code.fill(CODE2);
  await expect(page.getByRole('group', { name: /^Знайдено: Торвін/ })).toBeVisible();
  await page.getByRole('button', { name: 'Додати в кампанію' }).click();
  const sheet = page.getByRole('dialog', { name: 'Замінити персонажа гравця Олег?' });
  await expect(sheet).toContainText('У цій кампанії вже є його персонаж Нір');
  await sheet.getByRole('button', { name: 'Замінити' }).click();
  await expect(page).toHaveURL(new RegExp(`/campaigns/${campaignId}/players$`));
  await expect(page.getByRole('listitem', { name: /^Торвін, Розбійниця рів\. 1, гравець Олег/ })).toBeVisible();
  await expect(page.getByText('1 гравець')).toBeVisible();

  const old = await readDoc(request, `characters/${CH1}`);
  expect(field(old, 'campaignId')).toEqual({ nullValue: null });
  expect(field(old, 'unlinkReason')).toEqual({ stringValue: 'replaced' });
  expect(field(await readDoc(request, `characterCodes/${CODE1}`), 'campaignId')).toEqual({ nullValue: null });
  expect(field(await readDoc(request, `characters/${CH2}`), 'campaignId')).toEqual({ stringValue: campaignId });
  expect(field(await readDoc(request, `memberships/${campaignId}_${PLAYER}`), 'characterId')).toEqual({ stringValue: CH2 });
  // FIX-07: the old character's ⚑ and the new one's stale ⚑ deleted.
  expect(await readDoc(request, ch1Applied)).toBeNull();
  expect(await readDoc(request, staleCh2)).toBeNull();
  expect(await readDoc(request, otherCampaign)).not.toBeNull();
});
