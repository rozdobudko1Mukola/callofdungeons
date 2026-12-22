import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { newPublicSheet } from '../src/domain/sheet';
import { longestSpell, spell, spellsBlock } from '../src/test/spells';
import { openSignInLink, readDoc, signInLink, signUp, uniqueCode, uniqueId, waitForServiceWorker, writeDoc } from './emulator';

// 0.7 «Закляття» (tasks/0.7-spells.md, spec/spells.md, decisions 234, 235, 237).

async function newCharacter(page: Page, name: string) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return page.url().split('/').at(-1)!;
}
const build = (page: Page) => page.getByRole('button', { name: 'Збірка', exact: true }).click();
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const row = (page: Page, name: string) => page.locator('[data-spell]').filter({ hasText: name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const openSpells = async (page: Page) => {
  await tab(page, 'Закляття').click();
  await build(page);
};

async function addSpell(page: Page, name: string) {
  await button(page, 'Додати закляття').click();
  await page.getByRole('textbox', { name: /Назва/ }).fill(name);
  await button(page, 'Зберегти').click();
  await expect(row(page, name)).toBeVisible();
}
async function changeRange(page: Page, name: string, range: string) {
  await row(page, name).click();
  await button(page, 'Змінити').click();
  await page.getByRole('textbox', { name: 'Дистанція' }).fill(range);
  await button(page, 'Зберегти').click();
}

type Value = { stringValue?: string; mapValue?: { fields?: Record<string, Value> } };
/** Names and ranges of the stored spells: «Щит 24 м». */
async function stored(request: APIRequestContext, id: string) {
  const doc = await readDoc(request, `characters/${id}/sheet/public`);
  const blocks = (doc!.fields.tabs as Value).mapValue!.fields!.spells!.mapValue!.fields!.blocks!.mapValue!.fields!;
  const items = Object.values(blocks)[0]!.mapValue!.fields!.data!.mapValue!.fields!.items!.mapValue!.fields ?? {};
  return Object.values(items)
    .map((s) => [s.mapValue!.fields!.name?.stringValue, s.mapValue!.fields!.range?.stringValue].filter(Boolean).join(' '))
    .sort();
}

/** The same account on a second device. */
async function secondDevice(browser: Browser, request: APIRequestContext, baseURL: string, email: string, path: string) {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Пошта').fill(email);
  await page.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await page.getByRole('heading', { level: 1, name: 'Перевірте пошту' }).waitFor();
  await openSignInLink(page, await signInLink(request, baseURL, email));
  await page.waitForURL(/\/characters$/);
  await page.goto(path);
  return { context, page };
}

test('SP-01, SP-03, SP-12: offline: a new character, examples tapped twice, add, change, delete, restart; sent with the network', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Олег');
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();
  await waitForServiceWorker(page);
  await context.setOffline(true);
  const id = await newCharacter(page, 'Нір');
  await build(page);
  await expect(page.getByRole('tab')).toHaveText(page.viewportSize()!.width >= 768 ? ['Навички', 'Закляття', 'Нотатки'] : ['Основна', 'Навички', 'Закляття', 'Нотатки']);
  await tab(page, 'Закляття').click();
  await expect(page.getByText('Додайте закляття, які знає персонаж')).toBeVisible();
  await button(page, 'Додати приклади').dblclick();
  await expect(page.locator('[data-spell]')).toHaveCount(5);
  await expect(button(page, 'Додати приклади')).toHaveCount(0);
  await addSpell(page, 'Єдність');
  await changeRange(page, 'Щит', '1 м');
  await row(page, 'Магічний постріл').click();
  await button(page, 'Видалити').click();
  await expect(page.getByText('«Магічний постріл» видалено')).toBeVisible();
  await expect(page.locator('[data-spell]')).toHaveCount(5);
  await page.close();

  const again = await context.newPage();
  await again.goto(`/characters/${id}`);
  await tab(again, 'Закляття').click();
  await expect(again.locator('[data-spell]')).toHaveCount(5);
  await context.setOffline(false);
  // The queue is sent write by write: wait for the last one, not for the number.
  await expect
    .poll(() => stored(request, id).catch(() => []), { timeout: 20_000 })
    .toEqual(['Єдність', 'Виявлення магії На себе', 'Вогняний заряд 24 м', 'Лікування ран Дотик', 'Щит 1 м']);
});

test('SP-13, SP-14, SP-20: two devices offline change different spells; a spell deleted while its form is open does not come back', async ({
  page,
  context,
  request,
  baseURL,
  browser,
}) => {
  const email = await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await openSpells(page);
  await addSpell(page, 'Аура');
  await addSpell(page, 'Буря');
  await expect.poll(() => stored(request, id).catch(() => [])).toEqual(['Аура', 'Буря']);
  const b = await secondDevice(browser, request, baseURL!, email, `/characters/${id}`);
  await openSpells(b.page);
  await expect(row(b.page, 'Буря')).toBeVisible();

  await context.setOffline(true);
  await b.context.setOffline(true);
  await changeRange(page, 'Аура', '9 м');
  await changeRange(b.page, 'Буря', '24 м');
  await context.setOffline(false);
  await b.context.setOffline(false);
  await expect.poll(() => stored(request, id), { timeout: 20_000 }).toEqual(['Аура 9 м', 'Буря 24 м']);

  // The form is open on B, A deletes the spell.
  await row(b.page, 'Аура').click();
  await button(b.page, 'Змінити').click();
  await b.page.getByRole('textbox', { name: 'Дистанція' }).fill('18 м');
  await row(page, 'Аура').click();
  await button(page, 'Видалити').click();
  await expect.poll(() => stored(request, id)).toEqual(['Буря 24 м']);
  await expect(b.page.locator('[data-spell]')).toHaveCount(1);
  await button(b.page, 'Зберегти').click();
  await expect(b.page.getByRole('alertdialog', { name: 'Цього закляття вже немає' })).toBeVisible();
  await button(b.page, 'Гаразд').click();
  await expect(b.page.locator('[data-spell]')).toHaveCount(1);

  // Deleted while B is offline: its change arrives late and shows nowhere.
  await b.context.setOffline(true);
  await changeRange(b.page, 'Буря', '30 м');
  await row(page, 'Буря').click();
  await button(page, 'Видалити').click();
  await expect.poll(() => stored(request, id)).toEqual([]);
  await b.context.setOffline(false);
  await expect.poll(() => stored(request, id), { timeout: 20_000 }).toEqual(['30 м']);
  for (const p of [page, b.page]) await expect(p.getByText('Додайте закляття, які знає персонаж')).toBeVisible();
  await b.context.close();
});

test('SP-23: «Назад» of the phone asks about the changed form and closes the unchanged one; the sheet stays', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  await newCharacter(page, 'Нір');
  const url = page.url();
  await openSpells(page);
  await button(page, 'Додати закляття').click();
  await expect(page.getByRole('heading', { name: 'Нове закляття' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Нове закляття' })).toHaveCount(0);
  await expect(page).toHaveURL(url);
  await button(page, 'Додати закляття').click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Щит');
  await page.goBack();
  await page.getByRole('dialog', { name: 'Вийти без збереження?' }).getByRole('button', { name: 'Лишитися' }).click();
  await expect(page.getByRole('textbox', { name: /Назва/ })).toHaveValue('Щит');
  await page.goBack();
  await button(page, 'Вийти').click();
  await expect(page).toHaveURL(url);
  await expect(page.locator('[data-spell]')).toHaveCount(0);
  // The guard goes with the form: «Назад» leaves the sheet again.
  await page.goBack();
  await expect(page).not.toHaveURL(url);
});

/** A campaign of this user and a player's character in it. */
async function masterOf(page: Page, request: APIRequestContext, pub: ReturnType<typeof newPublicSheet>) {
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const player = uniqueId('playerS');
  const ch = uniqueId('chS');
  const now = new Date();
  const write = () => writeDoc(request, `characters/${ch}/sheet/public`, JSON.parse(JSON.stringify(pub)));
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: player, characterCode: uniqueCode(), campaignId, unlinkReason: null, name: 'Лія', className: '', level: 3, race: '',
    summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 0, initiativeBonus: 0 }, lastChangedAt: now, createdAt: now, schemaVersion: 1,
  });
  await write();
  await writeDoc(request, `memberships/${campaignId}_${player}`, { campaignId, uid: player, role: 'player', displayName: 'Оля', characterId: ch, joinedAt: now, lastSeenAt: now });
  await page.getByRole('link', { name: /^Лія/ }).click();
  await expect(page.getByText('лише читання')).toBeVisible();
  return write;
}

test('SP-17, SP-09, SP-10: the master: no tab for an empty block; it appears with a spell; 100 of the longest spells open', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  const pub = newPublicSheet();
  const write = await masterOf(page, request, pub);
  await expect(tab(page, 'Навички')).toBeVisible();
  await expect(tab(page, 'Закляття')).toHaveCount(0);

  pub.tabs.spells!.blocks = { b: spellsBlock({ a: spell('Щит', { level: 1, ritual: true }) }) };
  await write();
  await tab(page, 'Закляття').click();
  await row(page, 'Щит').click();
  const card = page.getByRole('dialog', { name: 'Щит' });
  await expect(card).toContainText('1 рівень');
  await expect(card.getByRole('button')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Додати закляття')).toHaveCount(0);

  pub.tabs.spells!.blocks = { b: spellsBlock(Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`s${i}`, longestSpell(i)]))) };
  await write();
  await expect(page.locator('[data-spell]')).toHaveCount(100);
  await page.locator('[data-spell]').first().click();
  await expect(page.getByRole('dialog').getByText('На вищих рівнях')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('SP-09, SP-18: 100 of the longest spells: saved, no sideways scroll, «Зберегти копію» and a restore give the same', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  const pub = newPublicSheet();
  pub.tabs.spells!.blocks = { b: spellsBlock(Object.fromEntries(Array.from({ length: 99 }, (_, i) => [`s${i}`, longestSpell(i)]))) };
  await expect.poll(() => stored(request, id).catch(() => null)).not.toBeNull();
  await writeDoc(request, `characters/${id}/sheet/public`, JSON.parse(JSON.stringify(pub)), ['tabs']);
  await openSpells(page);
  await expect(page.getByText('Закляття · 99')).toBeVisible();
  await addSpell(page, 'Щит');
  await expect(button(page, 'Додати закляття')).toBeDisabled();
  await expect(page.getByText('Не більше 100 заклять')).toBeVisible();
  await expect.poll(() => stored(request, id)).toHaveLength(100);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

  await page.getByRole('button', { name: 'Меню листа' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('dialog', { name: 'Нір' }).getByRole('button', { name: /Зберегти копію/ }).click();
  const buffer = await readFile((await (await download).path())!);
  await page.getByRole('button', { name: 'На головний екран' }).click();
  await page.getByRole('button', { name: 'Відновити з файлу' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Обрати файл .json' }).click();
  await (await chooser).setFiles({ name: 'copy.json', mimeType: 'application/json', buffer });
  await page.getByRole('dialog', { name: 'Створити персонажа з копії?' }).getByRole('button', { name: 'Створити' }).click();
  await expect(page.getByRole('link', { name: /^Нір/ })).toHaveCount(2);
  const other = await page.getByRole('link', { name: /^Нір/ }).evaluateAll((l, own) => l.map((a) => a.getAttribute('href')!).find((h) => !h.includes(own))!, id);
  await expect.poll(() => stored(request, other.split('/').at(-1)!).catch(() => [])).toHaveLength(100);
  expect(await stored(request, other.split('/').at(-1)!)).toEqual(await stored(request, id));
});

test('SP-07, SP-08: at 360 px: targets ≥ 44 px, the keyboard, no sideways scroll in the list, card and form', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  await newCharacter(page, 'Нір');
  await page.setViewportSize({ width: 360, height: 740 });
  await openSpells(page);
  await button(page, 'Додати приклади').click();
  const check = async (scope: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    const small = await page.locator(scope).evaluateAll((all) =>
      all.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && (r.height < 44 || r.width < 44)).map((r) => `${r.width}×${r.height}`),
    );
    expect(small).toEqual([]);
  };
  await check('[data-spell], [data-record-add]');
  await page.locator('[data-spell]').first().focus();
  await page.keyboard.press('Enter');
  await check('[role=dialog] button');
  await button(page, 'Змінити').click();
  await check('form button, form input, form select, form textarea');
  // «Зберегти» is pinned: seen without scrolling.
  await expect(button(page, 'Зберегти')).toBeInViewport();
});
