import { expect, test, type Locator, type Page } from '@playwright/test';
import { readDoc, signUp } from './emulator';

// 0.2.1 free layout: columns of the right part and drag in «Збірка»
// (tasks/0.2.1-drag-layout.md, spec/sheet.md «Вільна розкладка»,
// design/layout.md «Перетягування»). Tablet project only: no drag on a phone.

const tabletOnly = (page: Page) => test.skip((page.viewportSize()?.width ?? 0) < 1024, 'landscape tablet and desktop only');

async function newCharacter(page: Page, name: string) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await page.getByRole('textbox', { name: /Клас/ }).fill('Паладин');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

type Fields = Record<string, unknown>;
const at = (v: unknown, path: string[]): unknown => {
  for (const key of path) {
    const next = (v as Record<string, { mapValue?: { fields?: unknown } }>)?.[key];
    v = next?.mapValue ? (next.mapValue.fields ?? {}) : next; // an empty map comes without `fields`
  }
  return v;
};
const num = (v: unknown) => Number((v as { integerValue?: string } | undefined)?.integerValue ?? NaN);

/** Blocks of a tab by title: their `order` and `column` as stored. */
async function places(request: import('@playwright/test').APIRequestContext, id: string, tabId: string) {
  const doc = await readDoc(request, `characters/${id}/sheet/public`);
  const blocks = (at(doc?.fields, ['tabs', tabId, 'blocks']) ?? {}) as Fields;
  const out: Record<string, [number, number]> = {};
  for (const key of Object.keys(blocks)) {
    const title = (at(blocks, [key, 'title']) as { stringValue: string }).stringValue;
    out[title] = [num(at(blocks, [key, 'order'])), num(at(blocks, [key, 'column']))];
  }
  return out;
}

/** «Текст» from the palette of the right part, named at once in ⚙. */
async function addText(page: Page, tab: string, title: string) {
  await page.getByRole('button', { name: `Додати блок «Текст» у «${tab}»` }).click();
  const settings = page.getByRole('dialog');
  await settings.getByRole('textbox', { name: 'Назва' }).fill(title);
  await settings.getByRole('textbox', { name: 'Назва' }).press('Enter');
  await settings.getByRole('button', { name: 'Готово' }).click();
}

const grip = (page: Page, title: string) => page.getByRole('button', { name: `Перемістити блок «${title}»` });
const block = (page: Page, title: string) => page.getByRole('region', { name: title, exact: true });

/** A mouse drag by the grip to the top or the bottom edge of another block. */
async function drag(page: Page, from: Locator, to: Locator, where: 'above' | 'below', release = true) {
  // The mouse does not scroll by itself: a grip below the edge of its column would not be lifted.
  await from.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 4 });
  const y = where === 'below' ? b.y + b.height - 4 : b.y + 4;
  await page.mouse.move(b.x + b.width / 2, y, { steps: 20 });
  await page.mouse.move(b.x + b.width / 2, y + (where === 'below' ? 2 : -2), { steps: 2 });
  if (release) await page.mouse.up();
}

/** Announcements of the blocks' drag area; the row of tabs inside it has its own (0.10.7). */
const announced = (page: Page) => page.locator('[id^="DndLiveRegion"]').last();

const x = async (l: Locator) => (await l.boundingBox())!.x;

test('DL-03, DL-16 (рішення 86–92): new blocks to the shorter column; a drag to the other column writes every column in one batch', async ({
  page,
  request,
  baseURL,
}) => {
  tabletOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  // «Навички» (left by its place) then А → right, Б → left, В → right (fewer blocks, equal → left).
  await addText(page, 'Навички', 'А');
  await addText(page, 'Навички', 'Б');
  await addText(page, 'Навички', 'В');
  await expect.poll(() => places(request, id, 'skills')).toEqual({ 'Навички й рятунки': [0, NaN], А: [1, 2], Б: [2, 1], В: [3, 2] });
  expect(await x(block(page, 'Б'))).toBe(await x(block(page, 'Навички й рятунки')));
  expect(await x(block(page, 'А'))).toBeGreaterThan(await x(block(page, 'Навички й рятунки')));

  // В over «Навички» in the left column: the first move in the tab also writes «Навички»'s column, so nothing jumps.
  await drag(page, grip(page, 'В'), block(page, 'Навички й рятунки'), 'above');
  await expect.poll(() => places(request, id, 'skills')).toEqual({ В: [0, 1], 'Навички й рятунки': [1, 1], А: [2, 2], Б: [3, 1] });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The places survive a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Збірка' }).click();
  const v = (await block(page, 'В').boundingBox())!;
  const nav = (await block(page, 'Навички й рятунки').boundingBox())!;
  expect(v.x).toBe(nav.x);
  expect(v.y).toBeLessThan(nav.y);
});

test('DL-06, DL-07, DL-08 (рішення 88): the menu on a landscape tablet moves within the column and to the other column', async ({
  page,
  request,
  baseURL,
}) => {
  tabletOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await addText(page, 'Навички', 'А');
  await addText(page, 'Навички', 'Б');
  // Left: Навички, Б; right: А.
  await grip(page, 'Б').click();
  const menu = page.getByRole('dialog', { name: 'Б' });
  await expect(menu.getByText('Ліва колонка, місце 2 з 2 у вкладці «Навички»')).toBeVisible();
  await expect(menu.getByRole('button', { name: 'У ліву колонку' })).toBeDisabled();
  await menu.getByRole('button', { name: 'Вище' }).click();
  await expect(menu.getByText('Ліва колонка, місце 1 з 2 у вкладці «Навички»')).toBeVisible();
  await expect.poll(() => places(request, id, 'skills')).toEqual({ Б: [0, 1], 'Навички й рятунки': [1, 1], А: [2, 2] });
  await menu.getByRole('button', { name: 'У праву колонку' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => places(request, id, 'skills')).toEqual({ 'Навички й рятунки': [0, 1], А: [1, 2], Б: [2, 2] });
});

test('DL-09, DL-12, TB-20 (рішення 90, 245): drag between «Бій» and the right part; «Нотатки» take a grid and a system block; an interrupted drag writes nothing', async ({
  page,
  request,
  baseURL,
}) => {
  tabletOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  const left = page.getByRole('region', { name: 'Колонка «Основна»' });

  await addText(page, 'Навички', 'А');
  // А into «Бій», above «Характеристики».
  await drag(page, grip(page, 'А'), left.getByRole('region', { name: 'Характеристики' }), 'above');
  await expect.poll(async () => Object.keys(await places(request, id, 'combat')).sort()).toEqual(['А', 'Зброя', 'Характеристики']);
  await expect(left.getByRole('region', { name: 'А', exact: true })).toBeVisible();
  const combat = await places(request, id, 'combat');
  expect(combat['А']![0]).toBeLessThan(combat['Характеристики']![0]);

  // App hidden mid-drag (call, switch): the card returns, nothing written.
  const before = await readDoc(request, `characters/${id}/sheet/public`);
  await drag(page, grip(page, 'Характеристики'), page.getByRole('tabpanel'), 'above', false);
  await expect(announced(page)).not.toBeEmpty(); // lifted indeed
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
  await page.mouse.up();
  await expect(left.getByRole('region', { name: 'Характеристики' })).toBeVisible();
  const after = await readDoc(request, `characters/${id}/sheet/public`);
  expect(at(after?.fields, ['tabs'])).toEqual(at(before?.fields, ['tabs']));

  // «Характеристики» (grid) and «Стани» (system) go to «Нотатки», an ordinary tab.
  // For 50 ms after a drag dnd-kit swallows clicks: a tap that quick opens no tab, so tap until it does.
  const notes = page.getByRole('tab', { name: 'Нотатки' });
  await expect(async () => {
    await notes.click();
    await expect(notes).toHaveAttribute('aria-selected', 'true', { timeout: 500 });
  }).toPass();
  const right = page.getByRole('tabpanel');
  await drag(page, grip(page, 'Характеристики'), right.getByRole('heading', { name: 'У вкладці «Нотатки» ще порожньо' }), 'above');
  await expect(right.getByRole('region', { name: 'Характеристики' })).toBeVisible();
  await expect.poll(async () => Object.keys(await places(request, id, 'notes'))).toEqual(['Характеристики']);
  await drag(page, grip(page, 'Стани'), right.getByRole('region', { name: 'Характеристики' }), 'above');
  await expect(right.getByRole('region', { name: 'Стани' })).toBeVisible();
  await expect
    .poll(async () => at((await readDoc(request, `characters/${id}/sheet/public`))?.fields, ['system', 'conditions', 'tabId']))
    .toEqual({ stringValue: 'notes' });
});

test('DL-15 (design/layout.md «Доступність»): keyboard: Space lifts, arrows move, Space drops; announcements', async ({ page, request, baseURL }) => {
  tabletOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await addText(page, 'Навички', 'А');
  await addText(page, 'Навички', 'Б');
  // Left: Навички, Б; right: А. Б → right column, under А.
  const live = announced(page);
  await grip(page, 'Б').focus();
  await page.keyboard.press('Space');
  await expect(live).toHaveText('Піднято «Б»');
  // The arrows are listened to from the next tick after the lift.
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowRight');
  await expect(live).toHaveText(/^Права колонка, місце \d$/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(live).toHaveText('Покладено');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => places(request, id, 'skills')).toEqual({ 'Навички й рятунки': [0, 1], А: [1, 2], Б: [2, 2] });
});

test('DL-11, DL-14 (design/layout.md «Перетягування»): offline and with reduced motion the drop shows at once and syncs later', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  tabletOnly(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await addText(page, 'Навички', 'А');
  // The new block and its name are two writes: wait until the server has both,
  // or the offline check below reads a block still called by its default name.
  await expect.poll(() => places(request, id, 'skills')).toEqual({ 'Навички й рятунки': [0, NaN], А: [1, 2] });
  await context.setOffline(true);
  await drag(page, grip(page, 'А'), block(page, 'Навички й рятунки'), 'above');
  // Shown at once from the device copy: А above «Навички» in the left column.
  await expect.poll(async () => (await block(page, 'А').boundingBox())!.y).toBeLessThan((await block(page, 'Навички й рятунки').boundingBox())!.y);
  expect(await x(block(page, 'А'))).toBe(await x(block(page, 'Навички й рятунки')));
  expect((await places(request, id, 'skills'))['А']).toEqual([1, 2]);
  await context.setOffline(false);
  await expect.poll(() => places(request, id, 'skills')).toEqual({ А: [0, 1], 'Навички й рятунки': [1, 1] });
});
