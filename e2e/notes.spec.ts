import { readFile } from 'node:fs/promises';
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { deleteDoc, openSignInLink, readDoc, signInLink, signUp, waitForServiceWorker, writeDoc } from './emulator';

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${SHOTS}/notes-${name}.png` });
};

async function openNotes(page: Page, name = 'Загублені копальні') {
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill(name);
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const id = page.url().split('/').at(-1)!;
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Нотатки' }).click();
  await expect(page.getByRole('heading', { name: 'Нотаток ще немає' })).toBeVisible();
  return id;
}
const add = (page: Page) => page.getByRole('button', { name: 'Нотатка', exact: true });
const nameField = (page: Page) => page.getByRole('textbox', { name: 'НАЗВА' });
const textField = (page: Page) => page.getByRole('textbox', { name: 'ТЕКСТ' });
const row = (page: Page, name: RegExp) => page.getByRole('list', { name: 'Нотатки' }).getByRole('link', { name });
const rows = (page: Page) => page.getByRole('list', { name: 'Нотатки' }).getByRole('listitem');
const more = (page: Page, name: string) => page.getByRole('button', { name: `Дії: ${name}` });
const saved = (page: Page) => expect(page.getByText(/^Збережено/)).toBeVisible();
const back = (page: Page) => page.getByRole('link', { name: 'До нотаток' }).click();
const noteId = (page: Page) => page.url().split('/').at(-1)!;
const str = async (page: Page, path: string, field: string) =>
  ((await readDoc(page.request, path))?.fields[field] as { stringValue?: string } | undefined)?.stringValue;
const seed = (page: Page, campaignId: string, id: string, name: string, day: number, more: { pinned?: boolean; text?: string; created?: Date } = {}) =>
  writeDoc(page.request, `campaigns/${campaignId}/notes/${id}`, {
    name,
    text: more.text ?? 'Коротко про головне.',
    pinned: more.pinned ?? false,
    createdAt: more.created ?? new Date(Date.now() - day * 86_400_000),
    updatedAt: new Date(Date.now() - day * 86_400_000),
    schemaVersion: 1,
  });
/** 360, 390, 768, 1024, 1280 px are set by the tests themselves: one project is enough. */
const onePhone = () => test.skip(test.info().project.name !== 'phone', 'sizes are set by the test');

/** The same account on another device. */
async function secondDevice(browser: Browser, request: APIRequestContext, baseURL: string, email: string) {
  const other = await browser.newContext({ baseURL });
  const second = await other.newPage();
  await second.goto('/login');
  await second.getByLabel('Пошта').fill(email);
  await second.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await second.getByRole('heading', { level: 1, name: 'Перевірте пошту' }).waitFor();
  await openSignInLink(second, await signInLink(request, baseURL, email));
  await second.waitForURL(/\/characters$/);
  return { other, second };
}

test('NT-01, NT-13, NT-36: written, read on a second device, deleted there', async ({ page, request, baseURL, browser }) => {
  onePhone();
  test.slow();
  const email = await signUp(page, request, baseURL!, 'Мукола');
  const cid = await openNotes(page);
  await add(page).click();
  await expect(page.getByRole('heading', { name: 'Нотатка' })).toBeFocused();
  await nameField(page).click();
  await page.keyboard.type('Барон ');
  await saved(page);
  const path = `campaigns/${cid}/notes/${noteId(page)}`;
  await expect.poll(() => str(page, path, 'name')).toBe('Барон');
  await expect(nameField(page)).toHaveValue('Барон ');
  await page.keyboard.type('фон Штрад');
  await expect(nameField(page)).toHaveValue('Барон фон Штрад');
  await textField(page).fill('Знав про шахту.\n\nЛист у сейфі.');
  await expect.poll(() => str(page, path, 'text')).toBe('Знав про шахту.\n\nЛист у сейфі.');

  const { other, second } = await secondDevice(browser, request, baseURL!, email);
  await second.goto(`/campaigns/${cid}/notes`);
  await row(second, /^Барон фон Штрад Змінено сьогодні/).click();
  await expect(textField(second)).toHaveValue('Знав про шахту.\n\nЛист у сейфі.');

  // The other device changes the text: it comes to the open note.
  await textField(second).fill('Змінено деінде');
  await saved(second);
  await nameField(page).click();
  await expect(textField(page)).toHaveValue('Змінено деінде');

  await second.getByRole('link', { name: 'До нотаток' }).or(second.getByRole('link', { name: 'До гравців' })).first().click();
  await second.goto(`/campaigns/${cid}/notes`);
  await more(second, 'Барон фон Штрад').click();
  await page.keyboard.type('!');
  await second.getByRole('button', { name: 'Видалити' }).click();
  await expect(page.getByRole('alert')).toContainText('Цієї нотатки вже немає');
  await page.waitForTimeout(1_200); // past the autosave pause
  expect(await readDoc(request, path)).toBeNull();
  await page.getByRole('button', { name: 'До нотаток' }).click();
  await expect(page.getByRole('heading', { name: 'Нотаток ще немає' })).toBeVisible();
  await other.close();
});

test('NT-12: two devices offline change different notes: both changes are kept', async ({ page, request, baseURL, browser, context }) => {
  onePhone();
  test.slow();
  const email = await signUp(page, request, baseURL!, 'Мукола');
  const cid = await openNotes(page);
  await seed(page, cid, 'a', 'Барон', 1);
  await seed(page, cid, 'b', 'Шахта', 2);
  const { other, second } = await secondDevice(browser, request, baseURL!, email);
  await second.goto(`/campaigns/${cid}/notes`);
  for (const [p, c, name, text] of [
    [page, context, /^Барон/, 'З першого'],
    [second, other, /^Шахта/, 'З другого'],
  ] as const) {
    await expect(rows(p)).toHaveCount(2);
    await c.setOffline(true);
    await row(p, name).click();
    await textField(p).fill(text);
    await expect(p.getByText('Збережено на пристрої')).toBeVisible();
  }
  await context.setOffline(false);
  await other.setOffline(false);
  await expect.poll(() => str(page, `campaigns/${cid}/notes/a`, 'text'), { timeout: 20_000 }).toBe('З першого');
  await expect.poll(() => str(page, `campaigns/${cid}/notes/b`, 'text'), { timeout: 20_000 }).toBe('З другого');
  await other.close();
});

test('NT-07, NT-11, NT-14: offline create, change, pin, delete and «Повернути»; kept after a restart and sent later', async ({ page, request, baseURL, context }) => {
  test.slow();
  await signUp(page, request, baseURL!, 'Мукола');
  const cid = await openNotes(page);
  await seed(page, cid, 'plan', 'План', 2);
  await seed(page, cid, 'old', 'Старе', 3);
  await expect(rows(page)).toHaveCount(2);
  await waitForServiceWorker(page);
  await page.goto(`/campaigns/${cid}/notes`);
  await expect(rows(page)).toHaveCount(2);

  await context.setOffline(true);
  await expect(page.getByText('Немає мережі.')).toBeVisible();
  await add(page).click();
  await textField(page).click();
  await page.keyboard.type('Міст упав');
  await expect(page.getByText('Збережено на пристрої')).toBeVisible();
  const created = noteId(page);
  // Typed right before the app is closed: hiding saves it.
  await page.keyboard.type('!');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  await page.goto(`/campaigns/${cid}/notes`);
  await expect(rows(page)).toHaveCount(3);
  await more(page, 'План').click();
  await page.getByRole('button', { name: 'Закріпити' }).click();
  await expect(rows(page).first()).toContainText('План');
  await more(page, 'Старе').click();
  await page.getByRole('button', { name: 'Видалити' }).click();
  await expect(rows(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Повернути' }).click();
  await expect(rows(page)).toHaveCount(3);
  await more(page, 'Старе').click();
  await page.getByRole('button', { name: 'Видалити' }).click();
  await page.waitForTimeout(300);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);

  await context.setOffline(false);
  await expect.poll(() => str(page, `campaigns/${cid}/notes/${created}`, 'text')).toBe('Міст упав!');
  await expect.poll(() => readDoc(request, `campaigns/${cid}/notes/old`)).toBeNull();
  await expect
    .poll(async () => (await readDoc(request, `campaigns/${cid}/notes/plan`))?.fields.pinned)
    .toEqual({ booleanValue: true });
});

test('NT-11: a campaign made offline takes notes at once; all is sent when the network is back', async ({ page, request, baseURL, context }) => {
  onePhone();
  await signUp(page, request, baseURL!, 'Мукола');
  await waitForServiceWorker(page);
  await page.goto('/campaigns/new');
  await context.setOffline(true);
  await page.getByRole('textbox', { name: /Назва/ }).fill('Острів');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Нотатки' }).click();
  await add(page).click();
  await nameField(page).fill('Перша');
  await expect(page.getByText('Збережено на пристрої')).toBeVisible();
  await textField(page).click();
  const url = page.url().split('/');
  await context.setOffline(false);
  await expect.poll(() => str(page, `campaigns/${url.at(-3)}/notes/${url.at(-1)}`, 'name'), { timeout: 20_000 }).toBe('Перша');
  // The open note stayed open with its cursor.
  await page.keyboard.type('Далі');
  await expect.poll(() => str(page, `campaigns/${url.at(-3)}/notes/${url.at(-1)}`, 'text')).toBe('Далі');
});

test('NT-09, NT-10, NT-34: long name and text, 200 notes', async ({ page, request, baseURL }) => {
  onePhone();
  test.slow();
  await signUp(page, request, baseURL!, 'Мукола');
  const cid = await openNotes(page);
  const long = 'Що барон приховав від гільдії рудокопів про затоплену шахту!!';
  await add(page).click();
  await nameField(page).click();
  await page.evaluate((v) => document.execCommand('insertText', false, v), long);
  await expect(nameField(page)).toHaveValue(long.slice(0, 60));
  await textField(page).click();
  await page.evaluate(() => document.execCommand('insertText', false, 'ї'.repeat(10_001)));
  await expect(page.getByText(/^10\s000 \/ 10\s000$/)).toBeVisible();
  await saved(page);
  await expect.poll(async () => (await str(page, `campaigns/${cid}/notes/${noteId(page)}`, 'text'))?.length).toBe(10_000);
  // The rest is there before the list opens, as on a real start: not 199 changes one by one.
  await page.goto('/characters');
  await Promise.all(Array.from({ length: 199 }, (_, i) => seed(page, cid, `n${i}`, `Сесія ${199 - i}`, i + 1)));
  await page.goto(`/campaigns/${cid}/notes`);
  await expect(page.getByText('Загублені копальні · 200 нотаток')).toBeVisible();
  await expect(add(page)).toBeDisabled();
  await shot(page, '390-limit');
  await more(page, long.slice(0, 60)).click();
  await shot(page, '390-long-menu');
  await page.getByRole('button', { name: 'Видалити' }).click();
  await expect(add(page)).toBeEnabled();
  await shot(page, '390-long-toast');
  await page.getByRole('button', { name: 'Повернути' }).click();
  await expect(add(page)).toBeDisabled();
});

/** Nothing sticks out sideways and every control is at least 44 px high. */
async function fits(page: Page) {
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth) out.push('page scrolls sideways');
    const all = [...document.querySelectorAll<HTMLElement>('main a, main button, main input, main textarea, header button, header a')];
    if (all.length === 0) out.push('nothing to check');
    for (const e of all) {
      const r = e.getBoundingClientRect();
      if (r.height < 44 || r.width < 44) out.push(`${e.tagName} ${e.textContent} ${r.width}×${r.height}`);
      if (r.right > window.innerWidth + 0.5 || r.left < -0.5) out.push(`${e.tagName} ${e.textContent} is outside`);
    }
    return out;
  });
  expect(bad).toEqual([]);
}

for (const [width, height] of [
  [360, 740],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1280, 800],
] as const) {
  test(`${width} px: empty, list, menu, note, nothing found, deleted, offline`, async ({ page, request, baseURL, context }) => {
    onePhone();
    test.slow();
    await page.setViewportSize({ width, height });
    const split = width >= 1024;
    await signUp(page, request, baseURL!, 'Мукола');
    const cid = await openNotes(page);
    await fits(page);
    await shot(page, `${width}-empty`);
    await Promise.all([
      seed(page, cid, 'plan', 'План наступної сесії', 0, { pinned: true, text: 'Почати з табору біля входу.\n\n1. Розмова з Ормом.\n2. Нижній рівень.' }),
      seed(page, cid, 'bar', 'Таємниці барона', 3, { pinned: true }),
      seed(page, cid, 's12', 'Сесія 12: затоплена шахта', 1),
      seed(page, cid, 'none', '', 7),
      seed(page, cid, 'long', 'Що барон приховав від гільдії рудокопів про затоплену шахту', 10),
    ]);
    await expect(rows(page)).toHaveCount(5);
    if (split) await expect(page.getByText('Виберіть нотатку зі списку')).toBeVisible();
    await fits(page);
    await shot(page, `${width}-list`);
    await more(page, 'Таємниці барона').click();
    await expect(page.getByRole('dialog', { name: 'Таємниці барона' })).toBeVisible();
    await shot(page, `${width}-menu`);
    await page.keyboard.press('Escape');
    await expect(more(page, 'Таємниці барона')).toBeFocused();

    await row(page, /^План/).click();
    await expect(textField(page)).toHaveValue(/Розмова з Ормом/);
    // NT-38: no cursor in a field.
    expect(await page.evaluate(() => document.activeElement?.tagName)).toMatch(/^H[12]$/);
    await expect(page.getByRole('navigation', { name: 'Меню кампанії' })).toHaveCount(width < 768 ? 0 : 1);
    const field = (await textField(page).boundingBox())!;
    const status = (await page.getByText('Зберігається автоматично').boundingBox())!;
    expect(status.y).toBeLessThan(field.y);
    if (!split) expect(field.width).toBeLessThanOrEqual(560);
    expect(field.height).toBeGreaterThan(200);
    await fits(page);
    await shot(page, `${width}-note`);

    if (split) {
      // NT-25: the row rises, the cursor stays.
      await row(page, /^Сесія 12/).click();
      await row(page, /^Таємниці/).click();
      await textField(page).click();
      await page.keyboard.type('Раз');
      await saved(page);
      await expect(rows(page).first()).toContainText('Таємниці барона');
      await page.keyboard.type(' два');
      await expect(textField(page)).toHaveValue(/Раз два/);
      // NT-28.
      await page.setViewportSize({ width: 800, height: 1100 });
      await expect(page.getByRole('list', { name: 'Нотатки' })).toHaveCount(0);
      await page.keyboard.type(' три');
      await page.setViewportSize({ width, height });
      await expect(textField(page)).toHaveValue(/Раз два три/);
      await expect(textField(page)).toBeFocused();
      // NT-35.
      await saved(page);
      await deleteDoc(request, `campaigns/${cid}/notes/bar`);
      await expect(page.getByRole('alert')).toContainText('Цієї нотатки вже немає');
      await shot(page, `${width}-gone`);
      await page.getByRole('button', { name: 'Гаразд' }).click();
    } else {
      await back(page);
    }
    await page.getByRole('textbox', { name: 'Пошук за назвою' }).fill('дракон');
    await expect(page.getByText('Нічого не знайдено')).toBeVisible();
    await fits(page);
    await shot(page, `${width}-none`);
    await page.getByRole('button', { name: 'Очистити пошук' }).last().click();

    await more(page, 'Сесія 12: затоплена шахта').click();
    await page.getByRole('button', { name: 'Видалити' }).click();
    const undo = page.getByRole('button', { name: 'Повернути' });
    const toast = (await undo.boundingBox())!;
    const under = await (width < 768 ? add(page) : page.getByRole('navigation', { name: 'Меню кампанії' })).boundingBox();
    expect(toast.y + toast.height).toBeLessThanOrEqual(under!.y);
    await shot(page, `${width}-toast`);
    await undo.click();
    await context.setOffline(true);
    await expect(page.getByText('Немає мережі.')).toBeVisible();
    await fits(page);
    await shot(page, `${width}-offline`);
    await context.setOffline(false);
  });
}

test('NT-16, NT-21: the copy holds the notes; restored in a new campaign; deleted with the old one', async ({ page, request, baseURL }) => {
  test.slow();
  await signUp(page, request, baseURL!, 'Мукола');
  const cid = await openNotes(page);
  await seed(page, cid, 'bar', 'Таємниці барона', 3, { pinned: true, text: 'Лист у сейфі.\n\nКлюч у сестри.' });
  await seed(page, cid, 's12', 'Сесія 12', 1);
  await seed(page, cid, 'none', '', 7);
  await expect(rows(page)).toHaveCount(3);
  const before = await rows(page).allInnerTexts();
  const nav = page.getByRole('navigation', { name: 'Меню кампанії' });
  await nav.getByRole('link', { name: 'Кампанія' }).click();
  await expect(page.getByText(/усі нотатки сесії.*Не надсилайте файл гравцям/)).toBeVisible();
  await shot(page, `copy-${test.info().project.name}`);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Зберегти копію кампанії' }).click();
  const buffer = await readFile(await (await download).path());

  await page.goto('/campaigns/restore');
  await page.getByTestId('restore-campaign-file').setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer });
  // The bestiary is compared first; until it is here «Створити» asks to try again.
  await expect(page.getByText('Усі істоти з копії вже є у вашому бестіарії')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Створити' }).click();
  await expect(page.getByText('Кампанію створено з копії')).toBeVisible();
  const links = page.getByRole('link', { name: /Загублені копальні/ });
  await expect(links).toHaveCount(2);
  const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
  await page.goto(`${hrefs.find((h) => !h.includes(cid))!}/notes`);
  await expect(rows(page)).toHaveCount(3);
  expect(await rows(page).allInnerTexts()).toEqual(before);
  await row(page, /^Таємниці/).click();
  await expect(textField(page)).toHaveValue('Лист у сейфі.\n\nКлюч у сестри.');

  await page.goto(`/campaigns/${cid}/settings`);
  await page.getByRole('button', { name: 'Видалити кампанію' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('Загублені копальні');
  await dialog.getByRole('button', { name: 'Видалити' }).click();
  await page.waitForURL(/\/campaigns$/);
  await expect(links).toHaveCount(1);
  // The screen goes away with the campaign in the cache, a moment before the server answers.
  for (const id of ['bar', 's12', 'none']) await expect.poll(() => readDoc(request, `campaigns/${cid}/notes/${id}`)).toBeNull();
  await expect.poll(() => readDoc(request, `campaigns/${cid}`)).toBeNull();
});
