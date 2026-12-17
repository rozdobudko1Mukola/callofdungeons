import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { deleteDoc, readDoc, signUp, writeDoc } from './emulator';

// The master's device is played by admin writes on the emulator.
async function link(request: APIRequestContext, uid: string, id: string, code: string) {
  const now = new Date();
  await writeDoc(request, 'campaigns/kU1', {
    name: 'Тіні Ейрдейлу',
    masterUid: 'masterU1',
    settings: { distanceUnit: 'm', weightUnit: 'kg', abilityNames: [], conditions: [] },
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `memberships/kU1_${uid}`, {
    campaignId: 'kU1',
    uid,
    role: 'player',
    displayName: 'Олег',
    characterId: id,
    joinedAt: now,
    lastSeenAt: null,
  });
  await writeDoc(request, `characters/${id}`, { campaignId: 'kU1', unlinkReason: null }, ['campaignId', 'unlinkReason']);
  await writeDoc(request, `characterCodes/${code}`, { campaignId: 'kU1' }, ['campaignId']);
}

async function unlink(request: APIRequestContext, uid: string, id: string, code: string, reason: string) {
  await deleteDoc(request, `memberships/kU1_${uid}`);
  await writeDoc(request, `characters/${id}`, { campaignId: null, unlinkReason: reason }, ['campaignId', 'unlinkReason']);
  await writeDoc(request, `characterCodes/${code}`, { campaignId: null }, ['campaignId']);
}

async function seesCampaign(page: Page) {
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Персонажі' }).click();
  await expect(page.getByRole('link', { name: /^Арін, .*Тіні Ейрдейлу/ })).toBeVisible();
}

test('UNL-E1 (схема 27, сценарій 14): removed online; removed and returned offline: nothing; deleted offline: after the network', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Олег');
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const id = page.url().split('/').at(-1)!;
  const character = await readDoc(request, `characters/${id}`);
  const code = (character?.fields.characterCode as { stringValue: string }).stringValue;
  const uid = (character?.fields.ownerUid as { stringValue: string }).stringValue;
  await page.getByRole('button', { name: 'На головний екран' }).click();

  // 27A online, then 27B.
  await link(request, uid, id, code);
  await seesCampaign(page);
  await unlink(request, uid, id, code, 'removed');
  const removed = page.getByRole('alertdialog', { name: 'Вас прибрано з кампанії «Тіні Ейрдейлу»' });
  await expect(removed).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(removed).toBeVisible();
  await removed.getByRole('button', { name: 'Гаразд' }).click();
  await expect(removed).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Арін, .*Без кампанії/ })).toBeVisible();

  // Removed and returned while the player was offline: no notice.
  await link(request, uid, id, code);
  await seesCampaign(page);
  await context.setOffline(true);
  await unlink(request, uid, id, code, 'removed');
  await link(request, uid, id, code);
  await context.setOffline(false);
  await page.reload();
  await seesCampaign(page);
  await page.waitForTimeout(1500);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  // 27C + 27D: the campaign deleted while offline; the notice after the network returns.
  await context.setOffline(true);
  await unlink(request, uid, id, code, 'campaignDeleted');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await context.setOffline(false);
  await page.reload();
  const deleted = page.getByRole('alertdialog', { name: 'Кампанію «Тіні Ейрдейлу» видалено' });
  await expect(deleted).toBeVisible();
  await deleted.getByRole('button', { name: 'Гаразд' }).click();
  await page.reload();
  await expect(page.getByRole('link', { name: /^Арін, .*Без кампанії/ })).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
