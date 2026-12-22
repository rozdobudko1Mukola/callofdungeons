import { expect, test, type APIRequestContext, type Browser, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { newPublicSheet } from '../src/domain/sheet';
import { openSignInLink, readDoc, signInLink, signUp, uniqueCode, uniqueId, waitForServiceWorker, writeDoc } from './emulator';

// 0.7 own tabs (tasks/0.7-tabs.md, spec/tabs.md, decisions 236, 244, 245).

async function newCharacter(page: Page, name: string) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

const build = (page: Page) => page.getByRole('button', { name: 'Збірка', exact: true }).click();
const plus = (page: Page) => page.getByRole('button', { name: 'Нова вкладка' }).first();
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

async function addTab(page: Page, title: string) {
  await plus(page).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill(title);
  await page.getByRole('button', { name: 'Додати', exact: true }).click();
  await expect(tab(page, title)).toHaveAttribute('aria-selected', 'true');
}

type Value = { stringValue?: string; mapValue?: { fields?: Record<string, Value> } };
/** Stored tabs of the public sheet: id → title (undefined for leftovers). */
async function storedTabs(request: APIRequestContext, id: string) {
  const doc = await readDoc(request, `characters/${id}/sheet/public`);
  const tabs = (doc!.fields.tabs as Value).mapValue!.fields!;
  return Object.values(tabs).map((t) => t.mapValue?.fields?.title?.stringValue);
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

test('TB-01, TB-04, TB-12: two devices: a new tab and a rename arrive; a late edit of a deleted tab leaves nothing on the screen', async ({
  page,
  request,
  baseURL,
  browser,
}) => {
  const email = await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await build(page);
  const b = await secondDevice(browser, request, baseURL!, email, `/characters/${id}`);
  await expect(tab(b.page, 'Навички')).toBeVisible();

  await addTab(page, 'Інвентар');
  await expect(page.getByRole('heading', { name: 'У вкладці «Інвентар» ще порожньо' })).toBeVisible();
  await expect(b.page.getByRole('tab').last()).toHaveText('Інвентар');

  await tab(page, 'Навички').click();
  await page.getByRole('button', { name: 'Дії: Навички' }).click();
  await page.getByRole('button', { name: 'Перейменувати' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Уміння');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  await expect(tab(b.page, 'Уміння')).toBeVisible();

  // Device B goes offline and renames a block of the tab; device A deletes the tab.
  await tab(b.page, 'Уміння').click();
  await build(b.page);
  await b.context.setOffline(true);
  await b.page.getByRole('button', { name: /^Налаштування блока «Навички й рятунки»/ }).click();
  const settings = b.page.getByRole('dialog');
  await settings.getByRole('textbox', { name: 'Назва' }).fill('Пізня назва');
  await settings.getByRole('textbox', { name: 'Назва' }).press('Enter');
  await settings.getByRole('button', { name: 'Готово' }).click();

  await page.getByRole('button', { name: 'Дії: Уміння' }).click();
  await page.getByRole('button', { name: 'Видалити', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('блоків — 1');
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await expect(tab(page, 'Уміння')).toHaveCount(0);
  await expect.poll(() => storedTabs(request, id)).toHaveLength(4);

  await b.context.setOffline(false);
  // The late write leaves a nameless leftover on the server; no device shows it.
  await expect.poll(async () => (await storedTabs(request, id)).filter((t) => t === undefined).length, { timeout: 20_000 }).toBe(1);
  for (const p of [page, b.page]) {
    await expect(tab(p, 'Уміння')).toHaveCount(0);
    await expect(tab(p, 'Інвентар')).toBeVisible();
    await expect(p.getByRole('heading', { level: 1, name: 'Нір' })).toBeVisible();
  }
  await page.reload();
  await expect(tab(page, 'Інвентар')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Пізня назва' })).toHaveCount(0);
  await b.context.close();
});

test('TB-10, TB-11: offline create, rename, delete; restart; network on: everything kept, then sent', async ({ page, context, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await waitForServiceWorker(page);
  await build(page);
  await expect.poll(async () => (await readDoc(request, `characters/${id}/sheet/public`)) !== null).toBe(true);
  await context.setOffline(true);

  await addTab(page, 'Інвентар');
  await page.getByRole('button', { name: 'Дії: Інвентар' }).click();
  await page.getByRole('button', { name: 'Перейменувати' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Речі');
  await page.getByRole('button', { name: 'Зберегти' }).click();
  await tab(page, 'Навички').click();
  await page.getByRole('button', { name: 'Дії: Навички' }).click();
  await page.getByRole('button', { name: 'Видалити', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Видалити' }).click();
  await expect(tab(page, 'Навички')).toHaveCount(0);

  // Killed before sending: the server still has the whole tab.
  await page.close();
  expect((await storedTabs(request, id)).sort()).toEqual(['Закляття', 'Навички', 'Нотатки', 'Основна']);

  const again = await context.newPage();
  await again.goto(`/characters/${id}`);
  await expect(tab(again, 'Речі')).toBeVisible();
  await expect(tab(again, 'Навички')).toHaveCount(0);
  await context.setOffline(false);
  await expect.poll(async () => (await storedTabs(request, id)).sort(), { timeout: 20_000 }).toEqual(['Закляття', 'Нотатки', 'Основна', 'Речі']);
});

const box = async (l: Locator) => (await l.boundingBox())!;

test('TB-03, TB-18, TB-21: 10 tabs at 360 and 390 px: the row scrolls, «+» stays, targets ≥ 44 px, «Дії: …», keyboard', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  const pub = newPublicSheet();
  for (let i = 4; i < 10; i++) pub.tabs[`t${i}`] = { title: i === 9 ? 'Щоденник подорожі на північ 77' : `Вкладка ${i}`, order: i, blocks: {} };
  await writeDoc(request, `characters/${id}/sheet/public`, JSON.parse(JSON.stringify(pub)), ['tabs']);
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await build(page);
    await expect(page.getByRole('tab')).toHaveCount(10);
    await expect(plus(page)).toBeDisabled();
    await expect(page.getByText('Не більше 10 вкладок')).toBeVisible();
    await tab(page, 'Основна').click();
    await expect(page.getByRole('button', { name: /^Дії: (Основна|Навички|Закляття|Нотатки|Вкладка)/ })).toHaveCount(0);
    const start = await box(plus(page));

    // The keyboard goes through all ten tabs (each is a button), Enter opens; the row scrolls after it.
    const last = page.getByRole('tab').last();
    await tab(page, 'Основна').focus();
    for (let i = 1; i < 10; i++) await page.keyboard.press('Tab');
    await expect(last).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(last).toHaveAttribute('aria-selected', 'true');
    const menu = page.getByRole('button', { name: 'Дії: Щоденник подорожі на північ 77' });
    await expect(menu).toBeInViewport();
    await expect.poll(async () => (await box(menu)).x + (await box(menu)).width).toBeLessThanOrEqual(start.x + 1);
    expect(await box(plus(page))).toEqual(start);
    for (const l of [plus(page), menu, last, tab(page, 'Основна')]) {
      const b = await box(l);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
    }
    // The page itself never scrolls sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    await menu.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Перейменувати' }).click();
    await expect(page.getByRole('textbox', { name: /Назва/ })).toHaveValue('Щоденник подорожі на північ 77');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('TB-13, TB-16: the master reads a tab with «Список»; the player deletes it: another tab opens', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const player = uniqueId('playerT');
  const ch = uniqueId('chT');
  const now = new Date();
  const pub = newPublicSheet();
  pub.tabs.notes!.blocks.l = { type: 'list', title: 'Спорядження', order: 0, mode: 'interactive', locked: false, data: { items: {} } } as never;
  pub.tabs.notes!.blocks.n = { type: 'text', title: 'Щоденник', order: 1, mode: 'static', locked: false, data: { text: 'Йдемо на північ.' } };
  const sheet = () => JSON.parse(JSON.stringify(pub));
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: player, characterCode: uniqueCode(), campaignId, unlinkReason: null, name: 'Лія', className: '', level: 3, race: '',
    summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 0, initiativeBonus: 0 }, lastChangedAt: now, createdAt: now, schemaVersion: 1,
  });
  await writeDoc(request, `characters/${ch}/sheet/public`, sheet());
  await writeDoc(request, `memberships/${campaignId}_${player}`, { campaignId, uid: player, role: 'player', displayName: 'Оля', characterId: ch, joinedAt: now, lastSeenAt: now });

  await page.getByRole('link', { name: /^Лія/ }).click();
  await tab(page, 'Нотатки').click();
  await expect(page.getByText('Йдемо на північ.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Дії: Нотатки/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Нова вкладка' })).toHaveCount(0);
  delete pub.tabs.notes;
  await writeDoc(request, `characters/${ch}/sheet/public`, sheet(), ['tabs']);
  await expect(tab(page, 'Нотатки')).toHaveCount(0);
  await expect(page.getByText('Йдемо на північ.')).toHaveCount(0);
  await expect(page.getByRole('tab', { selected: true })).toBeVisible();
});

test('TB-15: own tabs survive «Зберегти копію» and a restore', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await build(page);
  await addTab(page, 'Інвентар');
  await page.getByRole('button', { name: /^Додати блок «Текст»/ }).last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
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
  const restored = await page.getByRole('link', { name: /^Нір/ }).evaluateAll((l, id) => l.map((a) => a.getAttribute('href')!).find((h) => !h.includes(id))!, id);
  await page.goto(restored);
  await expect(page.getByRole('tab').last()).toHaveText('Інвентар');
  await tab(page, 'Інвентар').click();
  await build(page);
  await expect(page.getByRole('region', { name: 'Текст' })).toBeVisible();
});

test('TB-20: tablet, offline: a system block dragged and a grid sent by the menu to «Нотатки»; sent with the network', async ({ page, context, request, baseURL }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, 'landscape tablet and desktop only');
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await build(page);
  await tab(page, 'Нотатки').click();
  await context.setOffline(true);
  const right = page.getByRole('tabpanel');
  await page.getByRole('button', { name: 'Перемістити блок «Характеристики»' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'В іншу вкладку…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Нотатки' }).click();
  await expect(right.getByRole('region', { name: 'Характеристики' })).toBeVisible();

  await page.getByRole('button', { name: 'Перемістити блок «Стани»' }).scrollIntoViewIfNeeded();
  const a = await box(page.getByRole('button', { name: 'Перемістити блок «Стани»' }));
  const b = await box(right.getByRole('region', { name: 'Характеристики' }));
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + 4, { steps: 20 });
  await page.mouse.move(b.x + b.width / 2, b.y + 2, { steps: 2 });
  await page.mouse.up();
  await expect(right.getByRole('region', { name: 'Стани' })).toBeVisible();
  await context.setOffline(false);
  await expect
    .poll(async () => {
      const doc = await readDoc(request, `characters/${id}/sheet/public`);
      const f = doc!.fields as Record<string, Value>;
      return [
        f.system!.mapValue!.fields!.conditions!.mapValue!.fields!.tabId!.stringValue,
        Object.keys(f.tabs!.mapValue!.fields!.notes!.mapValue!.fields!.blocks!.mapValue!.fields ?? {}).length,
      ];
    }, { timeout: 20_000 })
    .toEqual(['notes', 1]);
});
