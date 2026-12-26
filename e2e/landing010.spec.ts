import { expect, test, type Page } from '@playwright/test';
import { PASSWORD, signIn, signUp, uniqueEmail, waitForServiceWorker } from './emulator';

// 0.10 landing and «Як користуватися» (decisions 206, 208, 262–264, 268;
// spec/landing.md). `SHOTS=<folder>` makes screenshots.

const heading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Лист персонажа, який ви складаєте самі' });
const part = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** Looks at every frame of the page: was the landing ever drawn? */
async function watchLanding(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { landingSeen: boolean };
    w.landingSeen = false;
    const look = () => {
      const node = document.getElementById('landing');
      if (node && getComputedStyle(node).display !== 'none') w.landingSeen = true;
      requestAnimationFrame(look);
    };
    look();
  });
}
const landingSeen = (page: Page) => page.evaluate(() => (window as unknown as { landingSeen: boolean }).landingSeen);

/** Opened from the home screen, as iOS says it; before any script of the page. */
const installed = (page: Page) =>
  page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true }));

async function signOut(page: Page) {
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Вийти' }).click();
  const reloaded = page.waitForEvent('load');
  await page.getByRole('dialog', { name: 'Вийти з акаунта?' }).getByRole('button', { name: 'Вийти' }).click();
  await reloaded;
}

test('LP-01, LP-14: a browser, signed out: the landing, «Увійти» opens the sign-in; /characters asks to sign in', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await watchLanding(page);
  await page.goto('/');
  await expect(heading(page)).toBeVisible();
  await expect(page).toHaveTitle('Лист персонажа для НРІ онлайн — Поклик Підземелля');
  await page.getByRole('link', { name: 'Як почати' }).click();
  await expect(part(page, 'Як почати')).toBeInViewport();
  await page.getByRole('link', { name: 'Увійти', exact: true }).last().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page).toHaveTitle('Поклик Підземелля');
  await expect(page.getByLabel('Пошта')).toBeInViewport();
  await expect(heading(page)).toBeHidden();
  await page.goBack();
  await expect(heading(page)).toBeVisible();
  // Google's button script is out of reach on some machines; everything else must be silent.
  expect(problems.filter((p) => !/Failed to load resource|net::ERR/.test(p))).toEqual([]);

  await page.goto('/characters');
  await expect(page).toHaveURL(/\/login$/);
  expect(await landingSeen(page)).toBe(false);
  // Its HTML is in the file of every address, but not left in the page.
  await expect(page.locator('#landing > *')).toHaveCount(0);
});

test('LP-02, LP-03, LP-05: signed in: «Персонажі» and never the landing, also offline; signed out: the landing', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Марта');
  await waitForServiceWorker(page);
  await watchLanding(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  expect(await landingSeen(page)).toBe(false);

  await context.setOffline(true);
  await page.goto('/');
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
  expect(await landingSeen(page)).toBe(false);
  await context.setOffline(false);

  await signOut(page);
  await expect(page).toHaveURL(/\/$/);
  await expect(heading(page)).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cod.')))).toEqual([]);
});

test('LP-04, LP-05: an installed app: the sign-in screen, also after «Вийти»; never the landing', async ({ page, request, baseURL }) => {
  await installed(page);
  await watchLanding(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Пошта')).toBeVisible();
  expect(await landingSeen(page)).toBe(false);
  await signUp(page, request, baseURL!, 'Марта');
  await signOut(page);
  await expect(page).toHaveURL(/\/login$/);
  expect(await landingSeen(page)).toBe(false);
});

test('signed in before 0.10 (no marker): «Персонажі» at once, and the marker is there next time', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Марта');
  await page.evaluate(() => localStorage.removeItem('cod.signedIn'));
  await page.goto('/');
  await expect(page).toHaveURL(/\/characters$/);
  await watchLanding(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/characters$/);
  expect(await landingSeen(page)).toBe(false);
});

test('a marker without a session: the landing after a moment', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cod.signedIn', '1'));
  await page.goto('/');
  await expect(heading(page)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('LP-07, LP-17, LP-21: offline after the first visit: the text and the demos; the database is not touched', async ({ page, context }) => {
  const database: string[] = [];
  page.on('request', (r) => /:8080|firestore\.googleapis/.test(r.url()) && database.push(r.url()));
  await page.goto('/');
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await expect(heading(page)).toBeVisible();

  const fight = part(page, 'Скільки залишилося ХП?');
  for (let i = 0; i < 7; i++) await fight.getByRole('button', { name: 'Гоблін 1: мінус 1 ХП' }).click();
  await expect(fight.getByText('0 / 7')).toBeVisible();
  const next = fight.getByRole('button', { name: 'Наступний хід' });
  for (let i = 0; i < 5; i++) await next.click();
  await expect(fight.getByRole('heading', { name: 'Раунд 2' })).toBeVisible();
  await expect(fight.getByRole('listitem').first()).toContainText('Мірко');

  const card = part(page, 'А як він виглядає?');
  await card.getByRole('button', { name: 'Показати гравцям' }).click();
  await expect(part(page, 'У гравця').getByRole('heading', { name: 'Гоблін' })).toBeVisible();
  expect(database).toEqual([]);

  await page.getByRole('link', { name: 'Увійти', exact: true }).first().click();
  await expect(page.getByText('Вхід потребує інтернету. Підключіться й спробуйте ще раз')).toBeVisible();
});

test('LP-15: the built page without scripts: the text, noindex, the tags for messengers and the picture', async ({ browser, request, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expect(page).toHaveTitle('Лист персонажа для НРІ онлайн — Поклик Підземелля');
  const text = await page.locator('body').innerText();
  for (const words of ['Лист персонажа, який ви складаєте самі', 'Оберіть героя', 'Знайомо?', 'Скажіть код майстрові', 'System Reference Document 5.1']) {
    expect(text).toContain(words);
  }
  const content = (property: string) => page.locator(`meta[property="${property}"]`).getAttribute('content');
  expect(await content('og:title')).toBe('Лист персонажа для НРІ онлайн — Поклик Підземелля');
  expect((await content('og:description'))!.length).toBeGreaterThan(40);
  expect(await content('og:image')).toBe('https://callofdungeons.web.app/preview.png');
  const image = await request.get('/preview.png');
  expect(image.headers()['content-type']).toBe('image/png');
  // 1200 × 630, from the header of the file.
  const bytes = await image.body();
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
  // Not in the offline cache; the page itself is.
  const worker = await (await request.get('/sw.js')).text();
  expect(worker).not.toContain('preview.png');
  expect(worker).toContain('index.html');
  expect((await request.get('/robots.txt')).headers()['content-type']).toContain('text/html'); // no such file: the page is not blocked
  await context.close();
});

test('LP-16: «Увійти й узяти: Аелірія», a new account: she is marked, nobody is created without a press', async ({ page }) => {
  await page.goto('/');
  const heroes = part(page, 'Оберіть героя');
  await heroes.getByRole('button', { name: 'Чарівниця' }).click();
  await heroes.getByRole('link', { name: 'Увійти й узяти: Аелірія' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: 'Створити акаунт' }).click();
  // The old form stays for a few ms: a password typed into it would be lost.
  await expect(page.getByRole('heading', { level: 1, name: 'Створити акаунт' })).toBeVisible();
  await page.getByLabel('Пошта').fill(uniqueEmail('landing'));
  await page.getByLabel('Пароль', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Створити акаунт' }).click();
  await expect(page).toHaveURL(/\/characters\/ready\?hero=aeliria$/);
  await expect(page.getByRole('radio', { name: /Аелірія/ })).toBeChecked();
  await page.goto('/characters');
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();
});

test('LP-12: the profile, offline: «Як користуватися», both tabs and the attribution', async ({ page, context, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Марта');
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.goto('/profile');
  await page.getByRole('link', { name: 'Як користуватися' }).click();
  await expect(page.getByRole('list', { name: 'Гравець' }).getByRole('listitem')).toHaveCount(5);
  await page.getByRole('button', { name: 'Майстер' }).click();
  await expect(page.getByRole('list', { name: 'Майстер' }).getByRole('listitem')).toHaveCount(6);
  await expect(page.getByText(/System Reference Document 5\.1/)).toBeVisible();
  if (process.env.SHOTS) {
    for (const [width, height] of [[390, 844], [1280, 800]] as const) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: `${process.env.SHOTS}/how-${width}.png`, fullPage: true });
    }
  }
  await page.getByRole('link', { name: 'До профілю' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Профіль' })).toBeVisible();
  if (process.env.SHOTS) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${process.env.SHOTS}/profile-390.png`, fullPage: true });
  }
});

test('LP-18, LP-20: every width: nothing over the edge, targets ≥ 44 px, every control has a name', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'the sizes are set here');
  await page.goto('/');
  // Everything open, the longest hero.
  await part(page, 'Оберіть героя').getByRole('button', { name: 'Жрець' }).click();
  for (const name of ['Список', 'Текст']) await part(page, 'Лишіть те, чим граєте').getByRole('button', { name }).click();
  await part(page, 'А як він виглядає?').getByRole('button', { name: 'Показати гравцям' }).click();
  await part(page, 'Як звали того корчмаря?').getByRole('button', { name: 'Дії: Сесія 7' }).click();
  await part(page, 'Ще одну вогняну кулю?').getByRole('button', { name: 'Вогняна куля' }).click();
  await part(page, 'Ще одну вогняну кулю?').getByRole('button', { name: 'Додати закляття' }).click();
  await part(page, 'А як він виглядає?').getByRole('button', { name: '1/4', exact: true }).click();
  for (const [width, height] of [[360, 740], [390, 844], [820, 1180], [1180, 820], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    const bad = await page.evaluate(() => {
      const wide = document.documentElement.clientWidth;
      // Not the hidden side of «Нотатки» on a phone.
      const all = [...document.querySelectorAll<HTMLElement>('#landing button, #landing a')].filter((e) => e.getClientRects().length > 0);
      return {
        over: document.documentElement.scrollWidth - wide,
        outside: [...document.querySelectorAll<HTMLElement>('#landing main *, #landing header *, #landing footer *')]
          .filter((e) => !e.closest('svg') && e.getAttribute('aria-hidden') !== 'true' && !e.classList.contains('visually-hidden'))
          .filter((e) => e.getBoundingClientRect().right > wide + 0.5 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')
          .map((e) => `${e.tagName} ${e.textContent!.slice(0, 40)}`),
        small: all
          .map((e) => ({ e, r: e.getBoundingClientRect() }))
          .filter(({ r }) => r.width < 44 || r.height < 44)
          .map(({ e, r }) => `${e.textContent} ${r.width}×${r.height}`),
        unnamed: all.filter((e) => !(e.getAttribute('aria-label') ?? e.textContent)?.trim()).length,
      };
    });
    expect(bad, `${width}×${height}`).toEqual({ over: 0, outside: [], small: [], unnamed: 0 });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/landing-${width}.png`, fullPage: true });
  }
});

test('NT-05: a phone shows the list or the note, a wide screen both; the focus follows', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'the sizes are set here');
  await page.goto('/');
  const notes = part(page, 'Як звали того корчмаря?');
  const list = notes.getByRole('group', { name: 'Список нотаток' });
  const note = notes.getByRole('group', { name: 'Нотатка', exact: true });
  await expect(list).toBeVisible();
  await expect(note).toBeHidden();
  await notes.getByRole('button', { name: /^Сесія 7/ }).click();
  await expect(list).toBeHidden();
  await expect(note.getByRole('button', { name: 'До нотаток' })).toBeFocused();
  await note.getByLabel('ТЕКСТ').fill('Міст зруйновано');
  await expect(note.getByText('Збережено', { exact: true })).toBeVisible();
  if (process.env.SHOTS) await notes.screenshot({ path: `${process.env.SHOTS}/note-phone.png` });
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(list).toBeVisible();
  await expect(note.getByLabel('ТЕКСТ')).toHaveValue('Міст зруйновано');
  await expect(note.getByRole('button', { name: 'До нотаток' })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await note.getByRole('button', { name: 'До нотаток' }).click();
  await expect(notes.getByRole('button', { name: /^Сесія 7/ })).toBeFocused();
});

test('LP-20: the keyboard: the demos work with Tab and Enter, a moved block keeps the focus', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => Object.keys(document.getElementById('landing')!).some((k) => k.startsWith('__react')))).toBe(true);
  const heroes = part(page, 'Оберіть героя');
  await heroes.getByRole('button', { name: 'Боєць' }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await expect(heroes.getByRole('button', { name: 'Спритник' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heroes.getByRole('status').first()).toContainText('Мірко Тиха Тінь');
  await page.keyboard.press('Tab');
  await expect(heroes.getByRole('button', { name: 'Мінус 1 ХП' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(heroes.getByRole('status').nth(1)).toHaveText('37 / 38');

  const up = page.getByRole('button', { name: 'Запаси: вище' });
  await up.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(up).toBeFocused();
  await expect(part(page, 'Лишіть те, чим граєте').getByRole('region').first()).toHaveAccessibleName('Запаси');
});

test('LP-19, LG-01, LG-02, LG-03: the gate follows native scrolling both ways; «Зменшити рух»: open all the time', async ({ page }) => {
  await page.goto('/');
  const bars = page.getByTestId('gate-bars');
  const lift = () => bars.evaluate((g) => -new DOMMatrix(getComputedStyle(g).transform).f);
  const scroll = (y: number) => page.evaluate((to) => window.scrollTo(0, to), y);
  await expect.poll(lift).toBeCloseTo(120, 0);
  for (let i = 0; i < 2; i++) {
    await scroll(300);
    await expect.poll(lift).toBeCloseTo(400, 0);
    await scroll(100);
    await expect.poll(lift).toBeCloseTo(230, 0);
    await scroll(0);
    await expect.poll(lift).toBeCloseTo(120, 0);
  }

  // LG-02: opened in the middle.
  await page.goto('about:blank');
  await page.goto('/#start');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  await expect.poll(lift).toBeCloseTo(400, 0);
  await scroll(0);
  await expect.poll(lift).toBeCloseTo(120, 0);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(heading(page)).toBeVisible();
  await expect(bars).toBeHidden();
  await scroll(600);
  await expect(bars).toBeHidden();
  await scroll(0);
  await expect(bars).toBeHidden();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  for (const name of ['Оберіть героя', 'Лишіть те, чим граєте', 'Ще одну вогняну кулю?', 'Скільки залишилося ХП?', 'А як він виглядає?', 'Як звали того корчмаря?', 'Знайомо?', 'Як почати']) {
    await expect(part(page, name)).toBeVisible();
  }
});

test('the landing and the app are separate chunks, and the landing has no Firebase', async ({ page, request }) => {
  const html = await (await request.get('/')).text();
  const main = /<script type="module"[^>]*src="([^"]+)"/.exec(html)![1]!;
  const code = await (await request.get(main)).text();
  expect(code).not.toContain('identitytoolkit');
  await page.goto('/login');
  await expect(page.getByLabel('Пошта')).toBeVisible();
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
  // The service worker may have fetched it for offline; the page itself did not.
  expect(loaded.filter((n) => /\/mount-.*\.js/.test(n))).toEqual([]);
});

test('a second account on the device is signed in as usual after the landing', async ({ page, request, baseURL }) => {
  const email = await signUp(page, request, baseURL!, 'Марта');
  await signOut(page);
  await page.getByRole('link', { name: 'Увійти', exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, email);
  await expect(page.getByRole('heading', { level: 1, name: 'Персонажі' })).toBeVisible();
});

test('the steps of «Як користуватися» lead where they say: a player and a master, by the names on the screen', async ({ page, request, baseURL, browser }) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(8000);
  // «Гравець»: take a ready-made one, the code is in the menu ≡.
  await signUp(page, request, baseURL!, 'Марта');
  await page.getByRole('button', { name: 'Взяти готового' }).click();
  await page.getByRole('radio', { name: /Мірко/ }).check({ force: true });
  await page.getByRole('button', { name: 'Взяти Мірка' }).click();
  await page.getByRole('button', { name: 'Меню листа', exact: true }).click();
  const code = /[A-Z2-9]{4}-[A-Z2-9]{4}/.exec(await page.getByRole('dialog').innerText())![0];

  // «Майстер», steps 1–6.
  const context = await browser.newContext({ baseURL, viewport: page.viewportSize()! });
  const master = await context.newPage();
  master.setDefaultTimeout(8000);
  await signUp(master, request, baseURL!, 'Майстер');
  await master.getByRole('link', { name: 'Кампанії' }).click();
  await master.getByRole('button', { name: 'Створити кампанію' }).click();
  await master.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await master.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(master.getByRole('heading', { level: 1, name: 'Копальні' })).toBeVisible();
  const menu = master.getByRole('navigation', { name: 'Меню кампанії' });

  await menu.getByRole('link', { name: 'Кампанія' }).click();
  await master.getByRole('link', { name: 'Гравці, 0' }).click();
  await master.getByRole('button', { name: 'Додати персонажа за кодом' }).click();
  await master.getByRole('textbox', { name: /Код персонажа/ }).fill(code);
  await expect(master.getByRole('group', { name: /^Знайдено: Мірко/ })).toBeVisible();
  await master.getByRole('button', { name: 'Додати в кампанію' }).click();
  await expect(master).toHaveURL(/\/players$/);
  await expect(master.getByText('Мірко Тиха Тінь').first()).toBeVisible();

  // Back to the campaign, where the bottom menu is.
  await master.goto(master.url().replace(/(\/campaigns\/[^/]+).*/, '$1'));
  await menu.getByRole('link', { name: 'Бій' }).click();
  await master.getByRole('button', { name: 'Підготувати бій' }).click();
  await master.getByRole('button', { name: 'Додати в бій' }).click();
  await master.getByRole('button', { name: 'З бестіарію' }).click();
  await master.getByRole('dialog', { name: 'З бестіарію' }).getByRole('button', { name: /^Гоблін/ }).click();
  await master.getByRole('dialog', { name: 'Додати НПС' }).getByRole('button', { name: /^Додати/ }).click();
  await expect(master.getByTestId('who-card')).toHaveCount(2);
  await master.getByRole('textbox', { name: 'Ініціатива Мірко Тиха Тінь' }).fill('19');
  await master.getByRole('textbox', { name: 'Ініціатива Гоблін' }).fill('15');
  await master.keyboard.press('Enter');
  await master.getByRole('button', { name: 'Почати бій' }).click();
  await expect(master.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await expect(master.getByTestId('queue-card').first()).toContainText('Мірко');
  await master.getByRole('button', { name: 'Наступний хід' }).click();

  await master.getByTestId('queue-card').filter({ hasText: 'Гоблін' }).getByText('Гоблін').click();
  await master.getByRole('button', { name: /^Показати гравцям/ }).click();
  await master.getByRole('dialog').getByRole('button', { name: 'Показати', exact: true }).click();
  await expect(master.getByRole('dialog')).toHaveCount(0);

  // The player has the card.
  await page.getByRole('button', { name: 'Закрити меню' }).click();
  await page.getByRole('button', { name: 'Меню листа, нова картка в бестіарії' }).click();
  await page.getByRole('dialog').getByRole('link', { name: /^Бестіарій/ }).or(page.getByRole('dialog').getByRole('button', { name: /^Бестіарій/ })).click();
  await expect(page.getByRole('link', { name: /^Гоблін, нове/ })).toBeVisible();
  await context.close();
});
