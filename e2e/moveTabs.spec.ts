import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { newPublicSheet } from '../src/domain/sheet';
import { readDoc, signIn, signUp, uniqueCode, uniqueId, waitForServiceWorker, writeDoc } from './emulator';

// 0.10.7 moving tabs (tasks/0.10.7-move-tabs.md, spec/tabs.md «Порядок вкладок»,
// design/layout.md «Перетягування вкладок», decision 300).

const isTablet = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const tabletOnly = (page: Page) => test.skip(!isTablet(page), 'tablet and desktop only');
const phoneOnly = (page: Page) => test.skip(isTablet(page), 'phone only');

async function newCharacter(page: Page) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Нір');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Нір' })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

const build = (page: Page) => page.getByRole('button', { name: 'Збірка', exact: true }).click();
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const box = async (l: Locator) => (await l.boundingBox())!;
const scrolled = (page: Page) => page.locator('[data-tab-row]').evaluate((e) => e.scrollLeft);

type Value = { integerValue?: string; mapValue?: { fields?: Record<string, Value> } };
/** Ids of the stored tabs by `order`. */
async function stored(request: APIRequestContext, id: string) {
  const fields = (await readDoc(request, `characters/${id}/sheet/public`))!.fields as Record<string, Value>;
  const order = (v: Value) => Number(v.mapValue!.fields!.order!.integerValue);
  return Object.entries(fields.tabs!.mapValue!.fields!).toSorted(([, a], [, b]) => order(a) - order(b)).map(([id]) => id);
}
const updated = async (request: APIRequestContext, id: string) =>
  ((await readDoc(request, `characters/${id}/sheet/public`)) as unknown as { updateTime: string }).updateTime;

async function tenTabs(request: APIRequestContext, id: string) {
  const pub = newPublicSheet();
  for (let i = 4; i < 10; i++) pub.tabs[`t${i}`] = { title: `Вкладка номер ${i}`, order: i, blocks: {} };
  await writeDoc(request, `characters/${id}/sheet/public`, JSON.parse(JSON.stringify(pub)), ['tabs']);
}

/** Lifts a tab with the mouse and takes it over another one. */
async function lift(page: Page, from: Locator, to: Locator) {
  const a = await box(from);
  const b = await box(to);
  const y = a.y + a.height / 2;
  await page.mouse.move(a.x + a.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 - 8, y, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, y + 10, { steps: 15 });
}

test('MT-01, MT-10: phone, offline: «Лівіше» twice, the menu stays; kept after a restart, then sent', async ({ page, context, request, baseURL }) => {
  phoneOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page);
  await waitForServiceWorker(page);
  await build(page);
  await expect.poll(async () => (await readDoc(request, `characters/${id}/sheet/public`)) !== null).toBe(true);
  await context.setOffline(true);
  await tab(page, 'Нотатки').click();
  await page.getByRole('button', { name: 'Дії: Нотатки' }).click();
  const menu = page.getByRole('dialog', { name: 'Нотатки' });
  await expect(menu.getByRole('button', { name: 'Правіше' })).toBeDisabled();
  await menu.getByRole('button', { name: 'Лівіше' }).click();
  await expect(menu.getByText('Місце 2 з 3', { exact: true })).toBeVisible();
  await menu.getByRole('button', { name: 'Лівіше' }).click();
  await expect(menu.getByText('Місце 1 з 3', { exact: true })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Лівіше' })).toBeDisabled();
  await expect(page.getByRole('tab')).toHaveText(['Основна', 'Нотатки', 'Навички', 'Закляття']);

  await page.close();
  expect(await stored(request, id)).toEqual(['combat', 'skills', 'spells', 'notes']);
  const again = await context.newPage();
  await again.goto(`/characters/${id}`);
  await expect(again.getByRole('tab')).toHaveText(['Основна', 'Нотатки', 'Навички', 'Закляття']);
  await context.setOffline(false);
  await expect.poll(() => stored(request, id), { timeout: 20_000 }).toEqual(['combat', 'notes', 'skills', 'spells']);
});

test('MT-07: phone in «Збірка»: a tab held and pulled does not move', async ({ page, request, baseURL }) => {
  phoneOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  await newCharacter(page);
  await build(page);
  await lift(page, tab(page, 'Нотатки'), tab(page, 'Навички'));
  await page.mouse.up();
  await expect(page.getByRole('tab')).toHaveText(['Основна', 'Навички', 'Закляття', 'Нотатки']);
});

test('MT-04, MT-06, MT-07: the mouse drags a tab; Esc and its own place write nothing and open nothing; «Гра» does not drag', async ({
  page,
  request,
  baseURL,
}) => {
  tabletOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page);
  await expect.poll(async () => (await readDoc(request, `characters/${id}/sheet/public`)) !== null).toBe(true);
  const before = await updated(request, id);
  const open = page.getByRole('tab', { selected: true });

  // «Гра»: a new character opens in «Збірка».
  await page.getByRole('button', { name: 'Гра', exact: true }).click();
  await lift(page, tab(page, 'Нотатки'), tab(page, 'Навички'));
  await page.mouse.up();
  await expect(page.getByRole('tab')).toHaveText(['Навички', 'Закляття', 'Нотатки']);

  await build(page);
  await tab(page, 'Навички').click();
  // Esc, then the button is released over the same tab.
  await lift(page, tab(page, 'Нотатки'), tab(page, 'Навички'));
  await expect(page.getByRole('button', { name: 'Дії: Навички' })).toBeHidden();
  await expect(page.locator('[id^="DndLiveRegion"]').first()).toHaveText('Нотатки: місце 1 з 3');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Дії: Навички' })).toBeVisible();
  await page.waitForTimeout(300);
  const notes = await box(tab(page, 'Нотатки'));
  await page.mouse.move(notes.x + notes.width / 2, notes.y + notes.height / 2);
  await page.mouse.up();
  await expect(open).toHaveText('Навички');

  // Away and back to its own place.
  await lift(page, tab(page, 'Нотатки'), tab(page, 'Навички'));
  await page.mouse.move(notes.x + notes.width / 2, notes.y + notes.height / 2, { steps: 15 });
  await page.mouse.up();
  await expect(open).toHaveText('Навички');
  await expect(page.getByRole('tab')).toHaveText(['Навички', 'Закляття', 'Нотатки']);
  expect(await updated(request, id)).toBe(before);

  await lift(page, tab(page, 'Нотатки'), tab(page, 'Навички'));
  await page.mouse.up();
  await expect(page.getByRole('tab')).toHaveText(['Нотатки', 'Навички', 'Закляття']);
  await expect(open).toHaveText('Навички');
  await expect.poll(() => stored(request, id)).toEqual(['combat', 'notes', 'skills', 'spells']);
  // The next click opens a tab as before.
  await page.waitForTimeout(300);
  await tab(page, 'Нотатки').click();
  await expect(open).toHaveText('Нотатки');
});

test('MT-05, MT-18: the finger scrolls ten tabs; held 250 ms it lifts one, the row scrolls at the edge; reduced motion', async ({ page, request, baseURL }) => {
  tabletOnly(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page);
  await tenTabs(request, id);
  await build(page);
  await expect(page.getByRole('tab')).toHaveCount(9);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const row = await box(page.locator('[data-tab-row]'));
  const y = row.y + row.height / 2;
  const live = page.locator('[id^="DndLiveRegion"]').first();

  // A quick swipe: the row scrolls, nothing is lifted.
  await touch('touchStart', row.x + row.width - 60, y);
  for (let i = 1; i <= 10; i++) await touch('touchMove', row.x + row.width - 60 - i * 20, y);
  await touch('touchEnd');
  await expect.poll(() => scrolled(page)).toBeGreaterThan(50);
  await expect(live).toBeEmpty();
  await page.locator('[data-tab-row]').evaluate((e) => (e.scrollLeft = 0));

  // Held, then pulled to the edge.
  const first = await box(tab(page, 'Навички'));
  await touch('touchStart', first.x + 30, y);
  await expect(live).toHaveText('Піднято «Навички»');
  for (let x = first.x + 30; x < row.x + row.width - 10; x += 25) await touch('touchMove', x, y);
  await touch('touchMove', row.x + row.width - 6, y);
  await expect
    .poll(() => page.locator('[data-tab-row]').evaluate((e) => e.scrollWidth - e.clientWidth - e.scrollLeft), { timeout: 10_000 })
    .toBeLessThanOrEqual(1);
  await expect(live).toHaveText('Навички: місце 9 з 9');
  await touch('touchEnd');
  await expect(page.getByRole('tab').last()).toHaveText('Навички');
  await expect.poll(async () => (await stored(request, id)).at(-1)).toBe('skills');
});

test('MT-01: tablet, ten tabs: the menu goes after the tab, the row keeps it in sight', async ({ page, request, baseURL }) => {
  tabletOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page);
  await tenTabs(request, id);
  await build(page);
  await expect(page.getByRole('tab')).toHaveCount(9);
  await tab(page, 'Навички').click();
  const more = page.getByRole('button', { name: 'Дії: Навички' });
  await more.click();
  const menu = page.getByRole('dialog', { name: 'Навички' });
  const next = async () => {
    const [m, b] = [await box(menu), await box(more)];
    // Under ⋯, or pushed inside the window at its right edge.
    return Math.abs(m.y - b.y - b.height) <= 1 && (Math.abs(m.x - b.x) <= 1 || Math.abs(m.x + m.width - page.viewportSize()!.width + 8) <= 1);
  };
  for (let n = 2; n <= 9; n++) {
    await menu.getByRole('button', { name: 'Правіше' }).click();
    await expect(menu.getByText(`Місце ${n} з 9`, { exact: true })).toBeVisible();
    await expect.poll(next).toBe(true);
    await expect(more).toBeInViewport({ ratio: 0.95 }); // parts of a pixel at the edge
  }
  await expect(menu.getByRole('button', { name: 'Правіше' })).toBeDisabled();
});

test('MT-12: two devices offline move differently: every tab stays, the same order on both', async ({ page, context, request, baseURL, browser }) => {
  phoneOnly(page);
  const email = await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page);
  await build(page);
  const other = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const b = await other.newPage();
  await signIn(b, email);
  await b.goto(`/characters/${id}`);
  await expect(tab(b, 'Навички')).toBeVisible();
  await build(b);
  await context.setOffline(true);
  await other.setOffline(true);
  const move = async (p: Page, name: string, how: string) => {
    await tab(p, name).click();
    await p.getByRole('button', { name: `Дії: ${name}` }).click();
    await p.getByRole('button', { name: how }).click();
    await p.getByRole('button', { name: 'Закрити' }).click();
  };
  await move(page, 'Нотатки', 'Лівіше');
  await move(b, 'Навички', 'Правіше');
  await expect(b.getByRole('tab')).toHaveText(['Основна', 'Закляття', 'Навички', 'Нотатки']);
  await context.setOffline(false);
  await other.setOffline(false);
  const texts = (p: Page) => p.getByRole('tab').allTextContents();
  await expect
    .poll(async () => {
      const [x, y] = [await texts(page), await texts(b)];
      const orders = (await readDoc(request, `characters/${id}/sheet/public`))!.fields as Record<string, Value>;
      const order = (t: string) => Number(orders.tabs!.mapValue!.fields![t]!.mapValue!.fields!.order!.integerValue);
      // Both writes are on the server: «Закляття» changed on both devices, «Навички» and «Нотатки» on one each.
      return order('skills') === 2 && order('notes') === 2 && x.join() === y.join() && x.length === 4 && x[0] === 'Основна';
    }, { timeout: 20_000 })
    .toBe(true);
  await other.close();
});

test('MT-14: the master sees the new order without a reload and cannot drag', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const player = uniqueId('playerM');
  const ch = uniqueId('chM');
  const now = new Date();
  const pub = newPublicSheet();
  pub.tabs.notes!.blocks.n = { type: 'text', title: 'Щоденник', order: 1, mode: 'static', locked: false, data: { text: 'Йдемо на північ.' } };
  const sheet = () => JSON.parse(JSON.stringify(pub));
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: player, characterCode: uniqueCode(), campaignId, unlinkReason: null, name: 'Лія', className: '', level: 3, race: '',
    summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 0, initiativeBonus: 0 }, lastChangedAt: now, createdAt: now, schemaVersion: 1,
  });
  await writeDoc(request, `characters/${ch}/sheet/public`, sheet());
  await writeDoc(request, `memberships/${campaignId}_${player}`, { campaignId, uid: player, role: 'player', displayName: 'Оля', characterId: ch, joinedAt: now, lastSeenAt: now });
  await page.getByRole('link', { name: /^Лія/ }).click();
  const main = isTablet(page) ? [] : ['Основна'];
  await expect(page.getByRole('tab')).toHaveText([...main, 'Навички', 'Нотатки']);
  Object.assign(pub.tabs.notes!, { order: 1 });
  Object.assign(pub.tabs.skills!, { order: 3 });
  await writeDoc(request, `characters/${ch}/sheet/public`, sheet(), ['tabs']);
  await expect(page.getByRole('tab')).toHaveText([...main, 'Нотатки', 'Навички']);
  await lift(page, tab(page, 'Навички'), tab(page, 'Нотатки'));
  await page.mouse.up();
  await expect(page.getByRole('tab')).toHaveText([...main, 'Нотатки', 'Навички']);
});
