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

  await page.getByRole('link', { name: /^Лія, Чарівниця рів\. 3/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Лія' })).toBeVisible();
  await expect(page.getByText('Чарівниця рів. 3 · онлайн')).toBeVisible();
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

// R-HL-01 / R-HL-06 (0.1.2, рішення 36): the player lowers HP with the batch of
// scenario 7 (public sheet + character in one commit). On the master's screen
// only the HP block lights; no skeleton, the header and other blocks keep their
// DOM nodes, the scroll stays.
test('R-HL-01: only the HP block lights; nothing else flashes; scroll stays', async ({ page, request, baseURL }) => {
  const player = uniqueId('playerH');
  const ch = uniqueId('chH');
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;

  const now = new Date();
  const pub = newPublicSheet();
  pub.system.hp.data = { current: 24, max: 31, temp: 0, deathSaves: { successes: 0, failures: 0 } };
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: player,
    characterCode: uniqueCode(),
    campaignId,
    unlinkReason: null,
    name: 'Лія',
    className: 'Чарівниця',
    level: 3,
    race: '',
    summary: { hp: 24, hpMax: 31, ac: 10, passivePerception: 0, initiativeBonus: 0 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `characters/${ch}/sheet/public`, JSON.parse(JSON.stringify(pub)));
  await writeDoc(request, `memberships/${campaignId}_${player}`, {
    campaignId,
    uid: player,
    role: 'player',
    displayName: 'Оля',
    characterId: ch,
    joinedAt: now,
    lastSeenAt: now,
  });

  await page.getByRole('link', { name: /^Лія, Чарівниця рів\. 3/ }).click();
  const hp = page.getByRole('region', { name: 'ХП' });
  await expect(hp).toContainText('24');
  await expect(page.getByText('Чарівниця рів. 3 · онлайн')).toBeVisible();

  // Mark the nodes that must survive and watch for a skeleton or an error screen.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 400 });
  await page.evaluate(() => {
    document.querySelector('h1')!.dataset.probe = 'h1';
    document.querySelector('[role="tablist"]')!.setAttribute('data-probe', 'tabs');
    document.querySelector('section[aria-label="КЗ"]')!.setAttribute('data-probe', 'ac');
    document.querySelector('section[aria-label="ХП"]')!.setAttribute('data-probe', 'hp');
    const w = window as unknown as { flashes: string[] };
    w.flashes = [];
    new MutationObserver(() => {
      if (document.querySelector('[aria-busy="true"], [role="alert"]')) w.flashes.push(document.body.innerText.slice(0, 80));
    }).observe(document.body, { childList: true, subtree: true });
    // The page on a phone, the «Бій» column on a tablet.
    let el: HTMLElement | null = document.querySelector('section[aria-label="ХП"]');
    while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement;
    const scroller = el ?? (document.scrollingElement as HTMLElement);
    scroller.dataset.scroller = '1';
    scroller.scrollTop = 60;
  });
  const scrollTop = () => page.evaluate(() => document.querySelector<HTMLElement>('[data-scroller]')!.scrollTop);
  const scrollBefore = await scrollTop();
  expect(scrollBefore).toBeGreaterThan(0);

  // Scenario 7 batch, as `changeHp` sends it.
  const docs = 'projects/demo-callofdungeons/databases/(default)/documents';
  const int = (n: number) => ({ integerValue: String(n) });
  const map = (fields: Record<string, unknown>) => ({ mapValue: { fields } });
  const res = await request.post(`http://localhost:8080/v1/${docs}:commit`, {
    headers: { Authorization: 'Bearer owner' },
    data: {
      writes: [
        {
          update: {
            name: `${docs}/characters/${ch}/sheet/public`,
            fields: { system: map({ hp: map({ data: map({ current: int(23), max: int(31), temp: int(0), deathSaves: map({ successes: int(0), failures: int(0) }) }) }) }) },
          },
          updateMask: { fieldPaths: ['system.hp.data'] },
        },
        {
          update: { name: `${docs}/characters/${ch}`, fields: { summary: map({ hp: int(23), hpMax: int(31) }) } },
          updateMask: { fieldPaths: ['summary.hp', 'summary.hpMax'] },
          updateTransforms: [{ fieldPath: 'lastChangedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ],
    },
  });
  expect(res.ok()).toBeTruthy();

  await expect(hp).toContainText('23');
  await expect(hp.getByText('щойно змінилось')).toBeVisible();
  await expect(page.getByText('щойно змінилось')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'КЗ' })).not.toHaveClass(/lit/);
  expect(
    await page.evaluate(() => ['h1', 'tabs', 'ac', 'hp', 'scroller'].filter((p) => !document.querySelector(`[data-probe="${p}"], [data-${p}]`))),
  ).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { flashes: string[] }).flashes)).toEqual([]);
  expect(await scrollTop()).toBe(scrollBefore);
  await expect(page.getByRole('heading', { level: 1, name: 'Лія' })).toBeVisible();
  await expect(page.getByText('щойно змінилось')).toHaveCount(0, { timeout: 8_000 });
});
