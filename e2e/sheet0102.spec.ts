import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { newBlock } from '../src/domain/blocks';
import { newPublicSheet } from '../src/domain/sheet';
import type { Block, PublicSheet } from '../src/domain/types';
import { accountsOf, readDoc, signUp, uniqueCode, uniqueId, waitForServiceWorker, writeDoc, type Plain } from './emulator';
import { settledBoxes } from './settle';

// 0.10.2, part B (docs/tasks/0.10.2-break-ui-fixes.md): the blocks of the sheet
// in narrow columns, the cards of the home screen, the press.
// `SHOTS=<folder>` makes screenshots.

test.skip(({ isMobile, viewport }) => !isMobile || viewport!.width > 600, 'sets its own widths');

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const WIDTHS = [320, 360, 390, 768, 1024, 1280];
const LONG_CLASS = 'Чаклунка-паладинка Присяги Відплати';
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, Plain>;

type Who = { name?: string; className?: string; level?: number; race?: string };

/** A character with these blocks in «Основна», owned by `ownerUid`. */
async function character(request: APIRequestContext, ownerUid: string, campaignId: string | null, blocks: Record<string, Block>, who: Who = {}, speed = 10.5) {
  const id = uniqueId('ch');
  const now = new Date();
  await writeDoc(request, `characters/${id}`, {
    ownerUid,
    characterCode: uniqueCode(),
    campaignId,
    unlinkReason: null,
    name: 'Нір',
    className: 'Бард',
    level: 5,
    race: '',
    ...who,
    summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2, speed },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  const pub: PublicSheet = newPublicSheet();
  pub.system.speed!.data.value = speed;
  pub.system.conditions.data = { items: ['Отруєний'], exhaustion: 0 };
  pub.tabs = { combat: { ...pub.tabs.combat!, blocks }, other: { title: 'Інше', order: 9, blocks: {} } };
  await writeDoc(request, `characters/${id}/sheet/public`, json(pub));
  return id;
}

async function newUser(page: Page, request: APIRequestContext, baseURL: string) {
  return (await accountsOf(request, await signUp(page, request, baseURL, 'Олег')))[0]!.uid;
}

const block = (type: Parameters<typeof newBlock>[0], title: string, order: number, over: Partial<Block> = {}): Block => ({ ...newBlock(type, title, order), ...over });
const region = (page: Page, name: string) => page.getByRole('region', { name });
const cut = (l: Locator) => l.evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2).map((e) => e.textContent));
const pageWide = (page: Page, width: number) => page.evaluate((w) => document.documentElement.scrollWidth <= w, width);
const slotsOf = async (request: APIRequestContext, id: string) => JSON.stringify((await readDoc(request, `characters/${id}/sheet/public`))?.fields.tabs);

test('RES-01, RES-02: «Ресурс ±» in a narrow block: the name over the row, buttons one under another, the open field moves nothing', async ({ page, request, baseURL }) => {
  const uid = await newUser(page, request, baseURL!);
  const rows = [
    { name: 'Досвід', current: 6500, max: 14000 },
    { name: 'Кубики хітів', current: 3, max: 5 },
    { name: 'Дуже довга назва припасу у рюк', current: 1, max: 0 },
  ];
  const id = await character(request, uid, null, { r: block('resource', 'Ресурси', 0, { data: { rows } }) });
  await page.goto(`/characters/${id}`);
  const box = region(page, 'Ресурси');
  await expect(box.getByText('Кубики хітів')).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 1000 });
    const names = box.locator('[class*="_rowName_"]');
    const minus = box.getByRole('button', { name: /мінус 1$/ });
    const plus = box.getByRole('button', { name: /плюс 1$/ });
    const numbers = box.locator('[class*="_resourceNumber_"]'); // also while the field lies over it
    const measure = () => settledBoxes(page, [box, ...[0, 1, 2].flatMap((i) => [names.nth(i), minus.nth(i), numbers.nth(i), plus.nth(i)])]);
    const at = await measure();
    const [frame, ...cells] = at;
    const narrow = frame!.width < 310;
    expect(narrow, `narrow at ${width}`).toBe(width === 320 || width === 768);
    for (const i of [0, 1, 2]) {
      const [n, m, v, p] = cells.slice(i * 4, i * 4 + 4) as [typeof frame, typeof frame, typeof frame, typeof frame];
      expect(Math.min(m!.width, m!.height, p!.width, p!.height)).toBeGreaterThanOrEqual(44);
      expect([m!.x, p!.x]).toEqual([cells[1]!.x, cells[3]!.x]);
      expect(v!.x).toBeGreaterThanOrEqual(m!.x + m!.width);
      expect(v!.x + v!.width).toBeLessThanOrEqual(p!.x + 0.5);
      if (narrow) expect(n!.y + n!.height).toBeLessThanOrEqual(m!.y + 0.5);
      else expect(n!.x + n!.width).toBeLessThanOrEqual(m!.x);
    }
    expect(await cut(numbers), `numbers at ${width}`).toEqual([]);
    if (narrow) expect(await cut(names), `names at ${width}`).toEqual([]);
    expect(await pageWide(page, width)).toBe(true);
    await shot(page, `res-${width}`);
    if (width === 768) {
      await numbers.first().click();
      await expect(box.getByRole('textbox', { name: 'Досвід, число' })).toBeFocused();
      expect(await measure()).toEqual(at);
      await shot(page, 'res-edit-768');
      await page.keyboard.type('6600');
      await page.keyboard.press('Enter');
      await expect(box.getByText('6600')).toBeVisible();
    }
  }
});

test('SPD-01, CHP-01: the speed in one line inside its tile; 12 px before a condition', async ({ page, request, baseURL }) => {
  const uid = await newUser(page, request, baseURL!);
  for (const speed of [10.5, 37.5, 120, 187.5]) {
    const id = await character(request, uid, null, {}, {}, speed);
    await page.goto(`/characters/${id}`);
    const tile = region(page, 'Швидкість');
    await expect(tile).toContainText(`${String(speed).replace('.', ',')} м`);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 1000 });
      const look = () => tile.evaluate((e) => {
        const r = document.createRange();
        r.selectNodeContents(e.querySelector('p')!);
        const [t, p] = [r.getBoundingClientRect(), e.getBoundingClientRect()];
        return { oneLine: e.querySelector('p')!.getBoundingClientRect().height < 40, inside: t.left >= p.left + 1 && t.right <= p.right - 1 };
      });
      // Polled: another width may be another layout, drawn anew.
      await expect.poll(look, { message: `${speed} at ${width}` }).toEqual({ oneLine: true, inside: true });
      const label = (await settledBoxes(page, [region(page, 'Пас. уваж.').getByRole('heading')]))[0]!;
      expect(label.height, `«Пас. ув.» in one line at ${width}`).toBeLessThan(24);
      if (speed === 10.5) await shot(page, `speed-${width}`);
    }
  }
  const chip = page.getByRole('listitem').filter({ hasText: 'Отруєний' });
  const before = await chip.evaluate((e) => {
    const r = document.createRange();
    r.selectNodeContents([...e.querySelectorAll('*')].findLast((x) => x.textContent === 'Отруєний')!);
    return r.getBoundingClientRect().left - e.getBoundingClientRect().left;
  });
  expect(before).toBeGreaterThanOrEqual(12);
  expect(before).toBeLessThanOrEqual(14);
  const x = (await page.getByRole('button', { name: 'Зняти стан «Отруєний»' }).boundingBox())!;
  expect(Math.min(x.width, x.height)).toBeGreaterThanOrEqual(43.5);
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.getByRole('button', { name: 'Збірка', exact: true }).click();
  const palette = page.getByRole('button', { name: /^Додати блок/ }).first();
  expect(await palette.evaluate((e) => [getComputedStyle(e).paddingLeft, e.querySelector('svg')!.clientWidth])).toEqual(['12px', 20]);
  await palette.scrollIntoViewIfNeeded();
  await shot(page, 'palette-390');
});

test('GRD-01, LST-01: long names stay in their cells; «+12 / +17» is seen whole in «Збірка»', async ({ page, request, baseURL }) => {
  const uid = await newUser(page, request, baseURL!);
  const cells = ['Спритність', 'Харизматичність', 'Щ'.repeat(30), 'Сила'].map((name) => ({ name, value: 'Щ'.repeat(10), note: 'Ш'.repeat(30) }));
  cells[0] = { name: 'Спритність', value: '16', note: '+3' };
  const items = [{ kind: 'row', mark: 'proficient', name: 'Догляд за тваринами', value: '+12 / +17' }, { kind: 'row', mark: null, name: 'Дуже довга назва рядка списку', value: 'вільно' }];
  const six = ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР'].map((name) => ({ name, value: '+3', note: '16' }));
  const id = await character(request, uid, null, {
    g: block('grid', 'Сітка', 0, { data: { cells } }),
    h: block('grid', 'Коротка', 1, { data: { cells: six } }),
    l: block('list', 'Список', 2, { data: { items } }),
  });
  await page.goto(`/characters/${id}`);
  const grid = region(page, 'Сітка');
  await expect(grid.getByText('Спритність')).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 1000 });
    const out = await grid.getByRole('listitem').evaluateAll((lis) =>
      lis.flatMap((li) =>
        [...li.children].flatMap((s) => {
          const r = document.createRange();
          r.selectNodeContents(s);
          const [t, c] = [r.getBoundingClientRect(), li.getBoundingClientRect()];
          return t.left < c.left || t.right > c.right ? [`${s.textContent} by ${Math.round(t.right - c.right)}`] : [];
        }),
      ),
    );
    expect(out, `at ${width}`).toEqual([]);
    expect((await settledBoxes(page, [grid.getByText('Спритність')]))[0]!.height < 20, `«Спритність» in one line at ${width}`).toBe(width !== 320 && width !== 768);
    expect(new Set(await region(page, 'Коротка').getByRole('listitem').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().top))).size).toBe(1);
    await shot(page, `grid-${width}`);
  }
  await page.getByRole('button', { name: 'Збірка', exact: true }).click();
  for (const width of [360, 390, 768]) {
    await page.setViewportSize({ width, height: 1000 });
    const fields = region(page, 'Список').getByRole('textbox');
    await expect(fields).toHaveCount(2);
    expect(await fields.evaluateAll((f) => f.map((e) => e.scrollWidth - e.clientWidth)), `at ${width}`).toEqual([0, 0]);
    const more = (await settledBoxes(page, [region(page, 'Список').getByRole('button', { name: 'Дії: Догляд за тваринами' })]))[0]!;
    expect(Math.min(more.width, more.height)).toBeGreaterThanOrEqual(43.5);
    await region(page, 'Список').scrollIntoViewIfNeeded();
    await shot(page, `list-build-${width}`);
  }
});

test('SLT-02, SLT-03, SLT-05, SLT-06: 4444 is 99 in the database; offline 11 → 10 and «−»; the rest reaches the server', async ({ page, context, request, baseURL }) => {
  const uid = await newUser(page, request, baseURL!);
  const id = await character(request, uid, null, { s: block('slots', 'Комірки', 0, { data: { '1': { total: 4, used: 0 }, '2': { total: 11, used: 0 } } }) });
  await page.goto(`/characters/${id}`);
  await waitForServiceWorker(page);
  const slots = region(page, 'Комірки');
  await expect(slots.getByText('11/11')).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 1000 });
    for (const b of await settledBoxes(page, await slots.getByRole('button').all())) expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
    await shot(page, `slots-${width}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Збірка', exact: true }).click();
  await slots.getByRole('textbox', { name: '1 рів.' }).fill('4444');
  await page.keyboard.press('Enter');
  await expect(slots.getByRole('textbox', { name: '1 рів.' })).toHaveValue('99');
  await expect.poll(() => slotsOf(request, id)).toContain('"total":{"integerValue":"99"}');

  await context.setOffline(true);
  await slots.getByRole('textbox', { name: '2 рів.' }).fill('10');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Гра', exact: true }).click();
  await slots.getByRole('button', { name: '2 рівень: витратити комірку' }).click();
  await expect(slots.getByText('9/10')).toBeVisible();
  await expect(slots.locator('i')).toHaveCount(10);
  await expect(slots.getByText('99/99')).toBeVisible();
  expect(await pageWide(page, 390)).toBe(true);
  await context.setOffline(false);
  await expect.poll(async () => /"total":\{"integerValue":"10"\}/.test(await slotsOf(request, id)) && /"used":\{"integerValue":"1"\}/.test(await slotsOf(request, id)), { timeout: 15_000 }).toBe(true);
});

test('EMP-02, EMP-03, EMP-06: «Порожньо» comes and goes with the rows, also offline; the master sees it without buttons', async ({ page, context, request, baseURL }) => {
  const uid = await newUser(page, request, baseURL!);
  const id = await character(request, uid, null, { l: block('list', 'Речі', 0), g: block('grid', 'Сітка', 1), s: block('slots', 'Комірки', 2), t: block('text', 'Текст', 3) });
  await page.goto(`/characters/${id}`);
  await expect(page.getByText('Порожньо', { exact: true })).toHaveCount(4);
  await shot(page, 'empty-390');
  const list = region(page, 'Речі');
  const mode = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await context.setOffline(true);
  await mode('Збірка');
  await list.getByRole('button', { name: /рядок/ }).first().click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Назва' }).fill('Мотузка');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await mode('Гра');
  await expect(list.getByText('Мотузка')).toBeVisible();
  await expect(list.getByText('Порожньо')).toHaveCount(0);
  await mode('Збірка');
  await list.getByRole('button', { name: 'Дії: Мотузка' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await mode('Гра');
  await expect(list.getByText('Порожньо')).toBeVisible();
  await context.setOffline(false);

  // The same person as the master of another player's character.
  const campaignId = uniqueId('c');
  const player = uniqueId('p');
  const now = new Date();
  await writeDoc(request, `campaigns/${campaignId}`, { name: 'Копальні', masterUid: uid, createdAt: now, schemaVersion: 1, settings: { distanceUnit: 'm', weightUnit: 'kg', abilityNames: ['а', 'б', 'в', 'г', 'ґ', 'д'], conditions: [] } });
  const ch = await character(request, player, campaignId, { l: block('list', 'Речі', 0), s: block('slots', 'Комірки', 1, { data: { '1': { total: 44, used: 1 } } }), t: block('text', 'Текст', 2, { mode: 'dynamic' }) }, { name: 'Лія', className: LONG_CLASS, level: 20 });
  for (const [who, role, characterId] of [[uid, 'master', null], [player, 'player', ch]] as const)
    await writeDoc(request, `memberships/${campaignId}_${who}`, { campaignId, uid: who, role, displayName: role, characterId, joinedAt: now, lastSeenAt: new Date(Date.now() - (role === 'player' ? 40 * 86_400_000 : 0)) });
  await page.goto(`/campaigns/${campaignId}/characters/${ch}`);
  await expect(page.getByText('Порожньо', { exact: true })).toHaveCount(2);
  await expect(region(page, 'Речі').getByRole('button')).toHaveCount(0);
  await expect(region(page, 'Комірки').getByText('43/44')).toBeVisible();
  await expect(region(page, 'Комірки').locator('i')).toHaveCount(0);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 1000 });
    // A long class gives way; the level and the time stay.
    await expect(page.getByRole('banner').getByText('рів. 20')).toBeInViewport({ ratio: 1 });
    expect(await pageWide(page, width), `read ${width}`).toBe(true);
    await shot(page, `read-${width}`);
  }
  // «Гравці кампанії»: the player's name gives way before an ordinary class.
  const ordinary = await character(request, uniqueId('p'), campaignId, {}, { name: 'Борін', className: 'Слідопит', level: 7 });
  const second = uniqueId('p');
  await writeDoc(request, `memberships/${campaignId}_${second}`, { campaignId, uid: second, role: 'player', displayName: 'Олександра-Вікторія', characterId: ordinary, joinedAt: now, lastSeenAt: now });
  await page.goto(`/campaigns/${campaignId}/players`);
  const row = page.getByRole('listitem').filter({ hasText: 'Лія' });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(row.getByText('рів. 20')).toBeInViewport({ ratio: 1 });
    const cls = page.getByRole('listitem').filter({ hasText: 'Борін' }).getByText('Слідопит', { exact: true }).last();
    await expect(cls).toBeInViewport({ ratio: 1 });
    // At 320 and 1024 (two columns) the row is too narrow even for the class alone.
    if (width !== 320 && width !== 1024) expect(await cut(cls), `the class at ${width}`).toEqual([]);
    await shot(page, `players-${width}`);
  }
});

test('home cards and the form at 320 px; every button answers a press', async ({ page, request, baseURL }) => {
  const uid = await newUser(page, request, baseURL!);
  await character(request, uid, null, {}, { name: 'Севастіана', className: LONG_CLASS, level: 20, race: 'Високогірний напівельф-дроу' });
  await character(request, uid, null, {}, { name: 'Арін', className: LONG_CLASS, level: 19 });
  await character(request, uid, null, {}, { name: 'Борін', className: '', level: 18, race: 'дварф' });
  await page.goto('/characters');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const level of [18, 19, 20]) {
      const [l, card] = await settledBoxes(page, [page.getByText(`рів. ${level}`), page.getByRole('link').filter({ hasText: `рів. ${level}` })]);
      expect(l!.x + l!.width, `рів. ${level} at ${width}`).toBeLessThanOrEqual(card!.x + card!.width - 24);
    }
    await shot(page, `home-${width}`);
  }
  const opacity = (l: Locator) => l.evaluate((e) => getComputedStyle(e).opacity);
  const card = page.getByRole('link').filter({ hasText: 'рів. 20' });
  await card.hover();
  await page.mouse.down();
  expect(await opacity(card)).toBe('0.7');
  await page.mouse.move(0, 0);
  await page.mouse.up();

  await page.goto('/characters/new');
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByRole('textbox', { name: /Рівень/ })).toBeInViewport({ ratio: 1 });
  expect(await pageWide(page, 320)).toBe(true);
  await shot(page, 'new-character-320');
});
