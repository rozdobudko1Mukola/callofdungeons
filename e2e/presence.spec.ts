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
