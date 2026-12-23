import { expect, test, type Page } from '@playwright/test';
import { deleteDoc, readDoc, signUp, uniqueId, writeDoc } from './emulator';

// 0.1.1 «онлайн» (docs/tasks/0.1.1-presence.md, spec/campaign.md «Онлайн»).
// The master's device is played by admin writes on the emulator. The beat
// runs once a minute and on `online`; the test fires `online` instead of
// waiting a minute.

async function playerWithOpenSheet(page: Page, request: import('@playwright/test').APIRequestContext, baseURL: string) {
  await signUp(page, request, baseURL, 'Ігор');
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Тарн');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Тарн' })).toBeVisible();
  const chId = page.url().split('/').at(-1)!;
  await expect.poll(async () => (await readDoc(request, `characters/${chId}`)) !== null).toBe(true);
  const ch = (await readDoc(request, `characters/${chId}`))!.fields as Record<string, { stringValue: string }>;
  return { chId, uid: ch.ownerUid!.stringValue, code: ch.characterCode!.stringValue };
}

/** The master adds the character (scenario 3): membership + character + code. */
async function masterAdds(request: import('@playwright/test').APIRequestContext, p: { chId: string; uid: string; code: string }) {
  const campaignId = uniqueId('campPr');
  const master = uniqueId('masterPr');
  const now = new Date();
  await writeDoc(request, `campaigns/${campaignId}`, { name: 'Загублені копальні', masterUid: master, createdAt: now, schemaVersion: 1 });
  await writeDoc(request, `memberships/${campaignId}_${p.uid}`, {
    campaignId,
    uid: p.uid,
    role: 'player',
    displayName: 'Ігор',
    characterId: p.chId,
    joinedAt: now,
    lastSeenAt: null,
  });
  await writeDoc(request, `characters/${p.chId}`, { campaignId }, ['campaignId']);
  await writeDoc(request, `characterCodes/${p.code}`, { campaignId }, ['campaignId']);
  return `memberships/${campaignId}_${p.uid}`;
}

const lastSeen = async (request: import('@playwright/test').APIRequestContext, path: string) =>
  ((await readDoc(request, path))?.fields.lastSeenAt as { timestampValue?: string } | undefined)?.timestampValue ?? null;

test('P-01: a player added while the sheet is open gets «онлайн» without a reload', async ({ page, request, baseURL }) => {
  const player = await playerWithOpenSheet(page, request, baseURL!);
  const path = await masterAdds(request, player);
  // The next beat (here fired by `online`, in the app at most a minute later).
  await expect
    .poll(
      async () => {
        await page.evaluate(() => window.dispatchEvent(new Event('online')));
        return lastSeen(request, path);
      },
      { timeout: 10_000 },
    )
    .not.toBeNull();
});

test('P-04: after the player is removed a beat writes nothing and shows no error', async ({ page, request, baseURL }) => {
  const player = await playerWithOpenSheet(page, request, baseURL!);
  const path = await masterAdds(request, player);
  await expect
    .poll(async () => {
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      return lastSeen(request, path);
    })
    .not.toBeNull();
  await deleteDoc(request, path);
  await writeDoc(request, `characters/${player.chId}`, { campaignId: null, unlinkReason: 'removed' }, ['campaignId', 'unlinkReason']);
  await writeDoc(request, `characterCodes/${player.code}`, { campaignId: null }, ['campaignId']);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(500);
  }
  expect(await readDoc(request, path)).toBeNull();
  await expect(page.getByText(/Не вдалося/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

// 0.10.1 (decision 275): «онлайн» at once, without waiting for the next beat and without the `online` event.

test('ON-01, ON-04, ON-05: added: a beat within 5 s; added and removed at once: no write, no error; another character: a beat', async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(60_000); // three campaigns, a slow emulator
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const player = await playerWithOpenSheet(page, request, baseURL!);
  const path = await masterAdds(request, player);
  await expect.poll(() => lastSeen(request, path), { timeout: 5_000 }).not.toBeNull();

  // Another campaign instead of the first one.
  await deleteDoc(request, path);
  const second = await masterAdds(request, player);
  await expect.poll(() => lastSeen(request, second), { timeout: 5_000 }).not.toBeNull();

  // ON-04: removed right away.
  await deleteDoc(request, second);
  await writeDoc(request, `characters/${player.chId}`, { campaignId: null, unlinkReason: 'removed' }, ['campaignId', 'unlinkReason']);
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Гаразд' }).click();
  const third = await masterAdds(request, player);
  await deleteDoc(request, third);
  await writeDoc(request, `characters/${player.chId}`, { campaignId: null, unlinkReason: 'removed' }, ['campaignId', 'unlinkReason']);
  await page.waitForTimeout(2000);
  expect(await readDoc(request, third)).toBeNull();
  expect(errors).toEqual([]);
});

test('ON-02, ON-03: hidden or offline: no beat; opened or back in the network: a beat within 5 s, with the time of the return', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const player = await playerWithOpenSheet(page, request, baseURL!);
  const visibility = (state: 'hidden' | 'visible') =>
    page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await visibility('hidden');
  const path = await masterAdds(request, player);
  await page.waitForTimeout(2000);
  expect(await lastSeen(request, path)).toBeNull();
  await visibility('visible');
  await expect.poll(() => lastSeen(request, path), { timeout: 5_000 }).not.toBeNull();

  await deleteDoc(request, path);
  await context.setOffline(true);
  const second = await masterAdds(request, player);
  await page.waitForTimeout(2000);
  expect(await lastSeen(request, second)).toBeNull();
  const back = Date.now();
  await context.setOffline(false);
  await expect.poll(() => lastSeen(request, second), { timeout: 20_000 }).not.toBeNull();
  expect(Date.parse((await lastSeen(request, second))!)).toBeGreaterThanOrEqual(back - 1000);
});
