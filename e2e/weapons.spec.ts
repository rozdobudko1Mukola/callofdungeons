import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { newPublicSheet } from '../src/domain/sheet';
import { longestWeapon, weapon, weaponsBlock } from '../src/test/weapons';
import { openSignInLink, readDoc, signInLink, signUp, uniqueCode, uniqueId, waitForServiceWorker, writeDoc, type Plain } from './emulator';
import { settledBoxes } from './settle';

// 0.8 «Зброя» (tasks/0.8-weapons.md, spec/weapons.md, decisions 247, 248, 254). SHOTS=<dir> saves screenshots.

const LIST = {
  a: weapon('Довгий меч', { attack: '+7', damage: '1к8+4', damageType: 'slashing', twoHanded: '1к10+4', properties: ['versatile'], description: 'Батьків меч.' }),
  b: weapon('Важкий арбалет стародавніх гномів', { attack: '+10', damage: '1к10+2 та 2к6 вогнем', damageType: 'piercing', range: '30/120 м', properties: ['ammunition', 'heavy', 'loading', 'twoHanded'], order: 1 }),
  c: weapon('Факел', { order: 2 }),
};

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const build = (page: Page) => button(page, 'Збірка').click();
const row = (page: Page, name: string) => page.locator('[data-weapon]').filter({ hasText: name });
const block = (page: Page) => page.getByRole('region', { name: 'Зброя' });
const sheetPath = (id: string) => `characters/${id}/sheet/public`;

async function newCharacter(page: Page, name = 'Нір') {
  await button(page, 'Створити персонажа').first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await button(page, 'Створити персонажа').click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return page.url().split('/').at(-1)!;
}
/** The sheet of a new character with these weapons instead of the empty block. */
function sheetWith(items: Record<string, unknown>) {
  const pub = newPublicSheet();
  const { blocks } = pub.tabs.combat!;
  for (const [id, b] of Object.entries(blocks)) if (b.type === 'weapons') delete blocks[id];
  blocks.wpn = weaponsBlock(items);
  return JSON.parse(JSON.stringify(pub)) as { tabs: { combat: { blocks: Record<string, Plain> } } };
}
async function characterWith(page: Page, request: APIRequestContext, items: Record<string, unknown>) {
  const id = await newCharacter(page);
  await expect.poll(() => readDoc(request, sheetPath(id))).not.toBeNull();
  await writeDoc(request, sheetPath(id), sheetWith(items), ['tabs']);
  await expect(page.locator('[data-weapon]')).toHaveCount(Object.keys(items).length);
  return id;
}
async function addWeapon(page: Page, name: string) {
  await button(page, 'Додати зброю').click();
  await page.getByRole('textbox', { name: /Назва/ }).fill(name);
  await button(page, 'Зберегти').click();
  await expect(row(page, name)).toBeVisible();
}
async function change(page: Page, name: string, field: string, value: string) {
  await row(page, name).click();
  await button(page, 'Змінити').click();
  await page.getByRole('textbox', { name: field, exact: true }).fill(value);
  await button(page, 'Зберегти').click();
}
async function remove(page: Page, name: string) {
  await row(page, name).click();
  await button(page, 'Видалити').click();
}

type Value = { stringValue?: string; integerValue?: string; mapValue?: { fields?: Record<string, Value> } };
/** Stored weapons by place: «Меч +7 9 м»; a leftover of a deleted one has no name. */
async function stored(request: APIRequestContext, id: string) {
  const doc = await readDoc(request, sheetPath(id));
  const blocks = (doc!.fields.tabs as Value).mapValue!.fields!.combat!.mapValue!.fields!.blocks!.mapValue!.fields!;
  const found = Object.values(blocks).find((b) => b.mapValue!.fields!.type!.stringValue === 'weapons')!;
  const items = found.mapValue!.fields!.data!.mapValue!.fields!.items!.mapValue!.fields ?? {};
  return Object.values(items)
    .map((w) => w.mapValue!.fields!)
    .sort((x, y) => Number(x.order?.integerValue ?? -1) - Number(y.order?.integerValue ?? -1))
    .map((f) => [f.name, f.attack, f.range].map((v) => v?.stringValue).filter(Boolean).join(' '));
}

async function secondDevice(browser: Browser, request: APIRequestContext, baseURL: string, email: string, path: string) {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Пошта').fill(email);
  await button(page, 'Надіслати посилання для входу').click();
  await page.getByRole('heading', { level: 1, name: 'Перевірте пошту' }).waitFor();
  await openSignInLink(page, await signInLink(request, baseURL, email));
  await page.waitForURL(/\/characters$/);
  await page.goto(path);
  return { context, page };
}

test('WP-01, WP-09: offline: a new character has «Зброя»; add, change, order, delete, restart; sent with the network', async ({ page, context, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();
  await waitForServiceWorker(page);
  await context.setOffline(true);
  const id = await newCharacter(page);
  await build(page);
  await expect(block(page).getByText('Додайте зброю, з якою ходить персонаж')).toBeVisible();
  for (const name of ['Меч', 'Лук', 'Спис']) await addWeapon(page, name);
  await change(page, 'Лук', 'Дистанція', '24/96 м');
  await row(page, 'Спис').click();
  await button(page, 'Вище').click();
  await button(page, 'Вище').click();
  await expect(page.getByText('Місце 1 з 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await remove(page, 'Меч');
  await expect(page.getByText('«Меч» видалено')).toBeVisible();
  // The list follows the offline cache: now the write is in it and outlives the page.
  await expect(page.locator('[data-weapon]')).toHaveCount(2);
  await page.close();

  const again = await context.newPage();
  await again.goto(`/characters/${id}`);
  await expect(again.locator('[data-weapon]')).toHaveText([/^Спис/, /^Лук/]);
  await context.setOffline(false);
  await expect.poll(() => stored(request, id).catch(() => []), { timeout: 20_000 }).toEqual(['Спис', 'Лук 24/96 м']);
});

test('WP-10, WP-11, WP-18: two devices offline change different weapons; a deleted one does not come back from a form, a late change or a late move', async ({
  page,
  context,
  request,
  baseURL,
  browser,
}) => {
  const email = await signUp(page, request, baseURL!, 'Олег');
  const id = await characterWith(page, request, { a: weapon('Меч'), b: weapon('Лук', { order: 1 }), c: weapon('Спис', { order: 2 }) });
  await build(page);
  const b = await secondDevice(browser, request, baseURL!, email, `/characters/${id}`);
  await build(b.page);
  await expect(b.page.locator('[data-weapon]')).toHaveCount(3);

  await context.setOffline(true);
  await b.context.setOffline(true);
  await change(page, 'Меч', 'Попадання', '+7');
  await change(b.page, 'Лук', 'Дистанція', '24 м');
  await context.setOffline(false);
  await b.context.setOffline(false);
  await expect.poll(() => stored(request, id), { timeout: 20_000 }).toEqual(['Меч +7', 'Лук 24 м', 'Спис']);

  // WP-11: the form is open on B, A deletes the weapon.
  await row(b.page, 'Меч').click();
  await button(b.page, 'Змінити').click();
  await b.page.getByRole('textbox', { name: 'Попадання' }).fill('+8');
  await remove(page, 'Меч');
  await expect(b.page.locator('[data-weapon]')).toHaveCount(2);
  await button(b.page, 'Зберегти').click();
  await expect(b.page.getByRole('alertdialog', { name: 'Цієї зброї вже немає' })).toBeVisible();
  await button(b.page, 'Гаразд').click();
  await expect.poll(() => stored(request, id)).toEqual(['Лук 24 м', 'Спис']);

  // WP-18: the card is open on B, A deletes the weapon: the card closes.
  await row(b.page, 'Спис').click();
  await expect(b.page.getByRole('dialog', { name: 'Спис' })).toBeVisible();
  await remove(page, 'Спис');
  await expect(b.page.getByRole('dialog')).toHaveCount(0);

  // Deleted while B is offline: its change arrives late and shows nowhere.
  await b.context.setOffline(true);
  await change(b.page, 'Лук', 'Дистанція', '30 м');
  await remove(page, 'Лук');
  await expect.poll(() => stored(request, id)).toEqual([]);
  await b.context.setOffline(false);
  await expect.poll(() => stored(request, id), { timeout: 20_000 }).toEqual(['30 м']);
  for (const p of [page, b.page]) await expect(p.getByText('Додайте зброю, з якою ходить персонаж')).toBeVisible();
  await b.context.close();
});

test('WP-06, WP-12: the master: no empty block; the live list in the same order, read-only; hidden from the master it goes', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await button(page, 'Створити кампанію').click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await button(page, 'Створити кампанію').click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const player = uniqueId('playerW');
  const ch = uniqueId('chW');
  const now = new Date();
  const write = (items: Record<string, unknown>) => writeDoc(request, sheetPath(ch), sheetWith(items));
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: player, characterCode: uniqueCode(), campaignId, unlinkReason: null, name: 'Лія', className: '', level: 3, race: '',
    summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 0, initiativeBonus: 0 }, lastChangedAt: now, createdAt: now, schemaVersion: 1,
  });
  await write({});
  await writeDoc(request, `memberships/${campaignId}_${player}`, { campaignId, uid: player, role: 'player', displayName: 'Оля', characterId: ch, joinedAt: now, lastSeenAt: now });
  await page.getByRole('link', { name: /^Лія/ }).click();
  await expect(page.getByText('лише читання')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Характеристики' })).toBeVisible();
  await expect(block(page)).toHaveCount(0);

  await write(LIST);
  await expect(page.locator('[data-weapon]')).toHaveText([/^Довгий меч/, /^Важкий арбалет/, /^Факел/]);
  await write({ ...LIST, a: { ...LIST.a, order: 2 }, c: { ...LIST.c, order: 0 } });
  await expect(page.locator('[data-weapon]')).toHaveText([/^Факел/, /^Важкий арбалет/, /^Довгий меч/]);
  await row(page, 'Довгий меч').click();
  const card = page.getByRole('dialog', { name: 'Довгий меч' });
  await expect(card).toContainText('Батьків меч.');
  await expect(card.getByRole('button')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Додати зброю')).toHaveCount(0);

  const hidden = sheetWith({});
  delete hidden.tabs.combat.blocks.wpn;
  await writeDoc(request, sheetPath(ch), hidden);
  await expect(block(page)).toHaveCount(0);
});

test('WP-05, WP-14: 30 of the longest weapons: saved, no sideways scroll, «Зберегти копію» and a restore give the same', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  const id = await characterWith(page, request, Object.fromEntries(Array.from({ length: 29 }, (_, i) => [`w${i}`, longestWeapon(i)])));
  await build(page);
  await addWeapon(page, 'Меч');
  await expect(button(page, 'Додати зброю')).toBeDisabled();
  await expect(block(page).getByText('Не більше 30')).toBeVisible();
  await expect.poll(() => stored(request, id)).toHaveLength(30);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

  await button(page, 'Меню листа').click();
  const download = page.waitForEvent('download');
  await page.getByRole('dialog', { name: 'Нір' }).getByRole('button', { name: /Зберегти копію/ }).click();
  const buffer = await readFile((await (await download).path())!);
  await button(page, 'На головний екран').click();
  await button(page, 'Відновити з файлу').click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Обрати файл .json').click();
  await (await chooser).setFiles({ name: 'copy.json', mimeType: 'application/json', buffer });
  await page.getByRole('dialog', { name: 'Створити персонажа з копії?' }).getByRole('button', { name: 'Створити' }).click();
  await expect(page.getByRole('link', { name: /^Нір/ })).toHaveCount(2);
  const other = await page.getByRole('link', { name: /^Нір/ }).evaluateAll((l, own) => l.map((a) => a.getAttribute('href')!).find((h) => !h.includes(own))!, id);
  await expect.poll(() => stored(request, other.split('/').at(-1)!).catch(() => [])).toHaveLength(30);
  expect(await stored(request, other.split('/').at(-1)!)).toEqual(await stored(request, id));
});

test('WP-16: the app is closed at the very moment of saving: after a new start the whole weapon or none', async ({ page, context, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  const id = await characterWith(page, request, { a: weapon('Меч') });
  await waitForServiceWorker(page);
  await context.setOffline(true);
  // Closed at once, then a little later: before, during and after the write to the offline cache.
  for (const [i, wait] of [0, 5, 40].entries()) {
    const p = await context.newPage();
    await p.goto(`/characters/${id}`);
    await build(p);
    await button(p, 'Додати зброю').click();
    await p.getByRole('textbox', { name: /Назва/ }).fill(`Лук ${i}`);
    await p.getByRole('textbox', { name: 'Попадання' }).fill('+5');
    await p.getByRole('textbox', { name: 'Дистанція' }).fill('24 м');
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Зберегти')!.click());
    if (wait) await p.waitForTimeout(wait);
    await p.close();
  }
  await page.close();
  await context.setOffline(false);
  const again = await context.newPage();
  await again.goto(`/characters/${id}`);
  await build(again);
  await addWeapon(again, 'Останній'); // sent after everything that waited in the queue
  await expect.poll(async () => (await stored(request, id)).at(-1), { timeout: 20_000 }).toBe('Останній');
  for (const w of await stored(request, id)) expect(w).toMatch(/^(Меч|Лук \d \+5 24 м|Останній)$/);
});

test('«Назад» of the phone asks about the changed form and closes the unchanged one; the sheet stays', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  await newCharacter(page);
  const url = page.url();
  await build(page);
  await button(page, 'Додати зброю').click();
  await expect(page.getByRole('heading', { name: 'Нова зброя' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Нова зброя' })).toHaveCount(0);
  await expect(page).toHaveURL(url);
  await button(page, 'Додати зброю').click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Меч');
  await page.goBack();
  await page.getByRole('dialog', { name: 'Вийти без збереження?' }).getByRole('button', { name: 'Лишитися' }).click();
  await expect(page.getByRole('textbox', { name: /Назва/ })).toHaveValue('Меч');
  await page.goBack();
  await button(page, 'Вийти').click();
  await expect(page).toHaveURL(url);
  await expect(page.locator('[data-weapon]')).toHaveCount(0);
});

test('WP-17, WP-19: even columns with texts of any length, targets ≥ 44 px, the keyboard, no sideways scroll', async ({ page, request, baseURL }, info) => {
  await signUp(page, request, baseURL!, 'Олег');
  await characterWith(page, request, LIST);
  await build(page);
  const shot = async (name: string) => {
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/weapons-${name}.png`, animations: 'disabled' });
  };
  const sizes = info.project.name === 'phone' ? [{ width: 360, height: 740 }] : [{ width: 768, height: 1024 }, { width: 1280, height: 800 }];
  const check = async (scope: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    const small = await page.locator(scope).evaluateAll((all) =>
      all.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && (r.height < 44 || r.width < 44)).map((r) => `${r.width}×${r.height}`),
    );
    expect(small).toEqual([]);
  };
  for (const size of sizes) {
    await page.setViewportSize(size);
    const rows = page.locator('[data-weapon]');
    await expect(rows).toHaveCount(3);
    // Name and damage share the left edge, attack the right one.
    const names = await settledBoxes(page, await rows.locator('span:nth-of-type(1)').all());
    const attacks = await settledBoxes(page, await rows.locator('span:nth-of-type(2)').all());
    const damages = await settledBoxes(page, await rows.locator('span:nth-of-type(3)').all());
    expect(new Set(names.map((b) => Math.round(b.x))).size).toBe(1);
    expect(new Set(attacks.map((b) => Math.round(b.x + b.width))).size).toBe(1);
    expect(new Set(damages.map((b) => Math.round(b.x))).size).toBe(1);
    for (const [i, n] of names.entries()) expect(n.x + n.width).toBeLessThanOrEqual(attacks[i]!.x);
    await check('[data-weapon], [data-record-add]');
    await rows.first().scrollIntoViewIfNeeded();
    await shot(`list-${size.width}`);
    await rows.first().focus();
    await page.keyboard.press('Enter');
    await check('[role=dialog] button');
    await shot(`card-${size.width}`);
    await button(page, 'Змінити').click();
    await check('form button, form input, form select, form textarea');
    await expect(button(page, 'Зберегти')).toBeInViewport();
    await shot(`form-${size.width}`);
    await button(page, 'Закрити').click();
  }
});
