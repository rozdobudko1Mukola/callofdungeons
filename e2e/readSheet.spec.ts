import { expect, test } from '@playwright/test';
import { newPublicSheet } from '../src/domain/sheet';
import { deleteDoc, readDoc, signUp, writeDoc, uniqueId, uniqueCode } from './emulator';

// Ids and codes of this run (phone and tablet share the emulator).
const PLAYER = uniqueId('playerR');
const CH = uniqueId('chR');
const CODE = uniqueCode();

// The player's device is played by admin writes on the emulator; the master's
// device reads through the access rules.
test('READ-E1 (схема 26, розд. 18): live read-only sheet; hiding a block and a tab; a change lights the block; removal shows «Персонажа немає»', async ({
  page,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;

  // A player's character in the campaign, with its public sheet.
  const now = new Date();
  const pub = newPublicSheet();
  pub.system.hp.data = { current: 24, max: 31, temp: 0, deathSaves: { successes: 0, failures: 0 } };
  pub.system.ac.data.value = 16;
  const sheet = () => JSON.parse(JSON.stringify(pub));
  await writeDoc(request, `characters/${CH}`, {
    ownerUid: PLAYER,
    characterCode: CODE,
    campaignId,
    unlinkReason: null,
    name: 'Лія',
    className: 'Чарівниця',
    level: 3,
    race: '',
    summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 0, initiativeBonus: 0 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `characters/${CH}/sheet/public`, sheet());
  await writeDoc(request, `memberships/${campaignId}_${PLAYER}`, {
    campaignId,
    uid: PLAYER,
    role: 'player',
    displayName: 'Оля',
    characterId: CH,
    joinedAt: now,
    lastSeenAt: now,
  });

  await page.getByRole('link', { name: /^Лія, Чарівниця 3/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Лія' })).toBeVisible();
  await expect(page.getByText('Чарівниця 3 · онлайн')).toBeVisible();
  await expect(page.getByText('лише читання')).toBeVisible();
  const hp = page.getByRole('region', { name: 'ХП' });
  await expect(hp).toContainText('24');
  await expect(hp.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Навички' })).toBeVisible();

  // The player loses HP: the block lights for 5 s.
  pub.system.hp.data.current = 9;
  await writeDoc(request, `characters/${CH}/sheet/public`, sheet(), ['system']);
  await expect(hp).toContainText('9');
  await expect(hp.getByText('щойно змінилось')).toBeVisible();
  await expect(hp.getByText('щойно змінилось')).toHaveCount(0, { timeout: 8_000 });

  // The player hides «Навички» (block to sheet/private, tab out of the public sheet): the tab goes at once.
  const skills = pub.tabs.skills!;
  delete pub.tabs.skills;
  await writeDoc(request, `characters/${CH}/sheet/private`, { schemaVersion: 1, tabs: JSON.parse(JSON.stringify({ skills })) });
  await writeDoc(request, `characters/${CH}/sheet/public`, sheet(), ['tabs']);
  await expect(page.getByRole('tab', { name: 'Навички' })).toHaveCount(0);
  await expect(page.getByText(/прихован/i)).toHaveCount(0);

  // Shown again.
  pub.tabs.skills = skills;
  await writeDoc(request, `characters/${CH}/sheet/public`, sheet(), ['tabs']);
  await deleteDoc(request, `characters/${CH}/sheet/private`);
  await expect(page.getByRole('tab', { name: 'Навички' })).toBeVisible();

  // Another device of the master removes the player while the sheet is open.
  await deleteDoc(request, `memberships/${campaignId}_${PLAYER}`);
  await writeDoc(request, `characters/${CH}`, { campaignId: null, unlinkReason: 'removed' }, ['campaignId', 'unlinkReason']);
  await expect(page.getByRole('heading', { name: 'Цього персонажа вже немає в кампанії' })).toBeVisible();
  await page.getByRole('button', { name: 'До дашборду' }).click();
  await expect(page).toHaveURL(new RegExp(`/campaigns/${campaignId}$`));
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  expect(await readDoc(request, `memberships/${campaignId}_${PLAYER}`)).toBeNull();
});
