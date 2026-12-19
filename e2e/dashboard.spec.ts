import { expect, test } from '@playwright/test';
import { readDoc, signUp, writeDoc, uniqueId, uniqueCode } from './emulator';

// Ids and codes of this run (phone and tablet share the emulator).
const PLAYER = uniqueId('playerE');
const CH = uniqueId('chE');
const CODE = uniqueCode();

// The player's device is played by admin writes on the emulator: adding by
// code (схема 30) comes in a later PR of п. 5.
test('DASH-E1 (схема 3, 20B): empty dashboard; a player card appears live; a change lights it, the card opens the read-only sheet', async ({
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
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const masterUid = (
    (await readDoc(request, `campaigns/${campaignId}`))!.fields.masterUid as { stringValue: string }
  ).stringValue;
  expect(masterUid).toBeTruthy();

  // A player's character joins (as after «Додати» by code).
  const now = new Date();
  await writeDoc(request, `characters/${CH}`, {
    ownerUid: PLAYER,
    characterCode: CODE,
    campaignId,
    unlinkReason: null,
    name: 'Арін',
    className: 'Паладин',
    level: 3,
    race: 'людина',
    summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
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

  const card = page.getByRole('link', { name: /^Арін, Паладин рів\. 3, онлайн, ХП 24 \/ 31, КЗ 16, Пас\. уваж\. 13/ });
  await expect(card).toBeVisible();
  await expect(page.getByText('Майстер · 1 гравець, 1 онлайн')).toBeVisible();
  await expect(card.getByText('· щойно змінилось')).toHaveCount(0);

  // The player loses HP.
  await writeDoc(
    request,
    `characters/${CH}`,
    { summary: { hp: 9, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2 }, lastChangedAt: new Date() },
    ['summary', 'lastChangedAt'],
  );
  const lit = page.getByRole('link', { name: /^Арін, .*ХП 9 \/ 31/ });
  await expect(lit.getByText('· щойно змінилось')).toBeVisible();
  await expect(lit.getByText('· щойно змінилось')).toHaveCount(0, { timeout: 8_000 });

  // Later features do nothing; the card opens the read-only sheet.
  await page.getByRole('link', { name: 'Бестіарій, буде у версії 0.5' }).click({ force: true });
  await expect(page).toHaveURL(new RegExp(`/campaigns/${campaignId}$`));
  await lit.click();
  await expect(page).toHaveURL(new RegExp(`/campaigns/${campaignId}/characters/${CH}$`));
});
