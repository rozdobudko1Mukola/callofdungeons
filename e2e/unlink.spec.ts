import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { deleteDoc, openSignInLink, readDoc, signInLink, signUp, uniqueId, writeDoc } from './emulator';

// The master's device is played by admin writes on the emulator.
async function link(request: APIRequestContext, uid: string, id: string, code: string, campaignId = 'kU1') {
  const now = new Date();
  await writeDoc(request, `campaigns/${campaignId}`, {
    name: 'Тіні Ейрдейлу',
    masterUid: 'masterU1',
    settings: { distanceUnit: 'm', weightUnit: 'kg', abilityNames: [], conditions: [] },
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `memberships/${campaignId}_${uid}`, {
    campaignId,
    uid,
    role: 'player',
    displayName: 'Олег',
    characterId: id,
    joinedAt: now,
    lastSeenAt: null,
  });
  await writeDoc(request, `characters/${id}`, { campaignId, unlinkReason: null }, ['campaignId', 'unlinkReason']);
  await writeDoc(request, `characterCodes/${code}`, { campaignId }, ['campaignId']);
}

/** A new player with the character «Арін», on «Персонажі». */
async function playerWithCharacter(page: Page, request: APIRequestContext, baseURL: string) {
  const email = await signUp(page, request, baseURL, 'Олег');
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const id = page.url().split('/').at(-1)!;
  const character = await readDoc(request, `characters/${id}`);
  const code = (character?.fields.characterCode as { stringValue: string }).stringValue;
  const uid = (character?.fields.ownerUid as { stringValue: string }).stringValue;
  await page.getByRole('button', { name: 'На головний екран' }).click();
  return { email, uid, id, code };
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
  const { uid, id, code } = await playerWithCharacter(page, request, baseURL!);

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

const deletedNotice = (page: Page) => page.getByRole('alertdialog', { name: 'Кампанію «Тіні Ейрдейлу» видалено' });

/** `campaignId` of the character on the server; null when unlinked. */
async function serverCampaign(request: APIRequestContext, id: string) {
  const f = (await readDoc(request, `characters/${id}`))?.fields as { campaignId?: { stringValue?: string } } | undefined;
  return f?.campaignId?.stringValue ?? null;
}

test('SU-01, SU-02, SU-04: campaign document deleted under a linked player: nothing offline, unlinked after the network, one notice, deletable', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const { uid, id, code } = await playerWithCharacter(page, request, baseURL!);
  const campaignId = uniqueId('kSU');
  await link(request, uid, id, code, campaignId);
  await seesCampaign(page);

  await context.setOffline(true);
  await deleteDoc(request, `campaigns/${campaignId}`);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await serverCampaign(request, id)).toBe(campaignId);

  await context.setOffline(false);
  await expect(deletedNotice(page)).toBeVisible({ timeout: 15_000 });
  expect(await serverCampaign(request, id)).toBeNull();
  expect(await readDoc(request, `memberships/${campaignId}_${uid}`)).toBeNull();
  await deletedNotice(page).getByRole('button', { name: 'Гаразд' }).click();
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await expect(page.getByText('Тіні Ейрдейлу')).toHaveCount(0);

  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Персонажі' }).click();
  await page.reload();
  await page.getByRole('link', { name: /^Арін, .*Без кампанії/ }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Меню листа' }).click();
  await page.getByRole('button', { name: /Видалити персонажа/ }).click();
  await page.getByRole('dialog', { name: 'Видалити «Арін» назавжди?' }).getByRole('button', { name: 'Видалити' }).click();
  await expect.poll(() => readDoc(request, `characters/${id}`)).toBeNull();
});

test('SU-06: two devices of one player: one unlink, the notice on both, no error', async ({ page, browser, request, baseURL }) => {
  const { email, uid, id, code } = await playerWithCharacter(page, request, baseURL!);
  const campaignId = uniqueId('kSU');
  await link(request, uid, id, code, campaignId);
  const second = await browser.newContext({ baseURL });
  const other = await second.newPage();
  await other.goto('/login');
  await other.getByLabel('Пошта').fill(email);
  await other.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await other.getByRole('heading', { level: 1, name: 'Перевірте пошту' }).waitFor();
  await openSignInLink(other, await signInLink(request, baseURL!, email));
  await seesCampaign(page);
  await seesCampaign(other);

  await deleteDoc(request, `campaigns/${campaignId}`);
  for (const p of [page, other]) {
    await expect(deletedNotice(p)).toBeVisible({ timeout: 15_000 });
    await deletedNotice(p).getByRole('button', { name: 'Гаразд' }).click();
    await expect(p.getByRole('alertdialog')).toHaveCount(0);
    await expect(p.getByRole('alert')).toHaveCount(0);
    await expect(p.getByRole('link', { name: /^Арін, .*Без кампанії/ })).toBeVisible();
  }
  expect(await serverCampaign(request, id)).toBeNull();
  await second.close();
});
