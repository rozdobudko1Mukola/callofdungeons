import { expect, test, type Page } from '@playwright/test';
import { signUp } from './emulator';

// Desktop after playtesting (decisions 108, 112, 113; tasks/0.3-playtest-desktop.md).
// Run on the tablet project with a desktop window; DT-06 on the phone.

async function newCharacter(page: Page, name: string) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await page.getByRole('textbox', { name: /Клас/ }).fill('Паладин');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

const frame = (page: Page) =>
  page.evaluate(() => {
    const root = document.getElementById('root')!.getBoundingClientRect();
    return {
      left: root.left,
      width: root.width,
      body: getComputedStyle(document.body).backgroundColor,
      root: getComputedStyle(document.getElementById('root')!).backgroundColor,
    };
  });

/** The page itself does not scroll: no overflow at the document level. */
const pageScrolls = (page: Page) =>
  page.evaluate(() => {
    const el = document.scrollingElement!;
    const style = getComputedStyle(document.documentElement);
    return style.overflowY !== 'hidden' && el.scrollHeight > el.clientHeight + 1;
  });

test('DT-01 (112): 1920 px — work area 1280 px centered, darker ground outside; 1100 px — no side ground', async ({ page, request, baseURL }, info) => {
  test.skip(info.project.name !== 'tablet', 'desktop window');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signUp(page, request, baseURL!, 'Олег');
  const wide = await frame(page);
  expect(wide.width).toBe(1280);
  expect(wide.left).toBe(320);
  expect(wide.body).not.toBe(wide.root);

  await page.setViewportSize({ width: 1100, height: 900 });
  const narrow = await frame(page);
  expect(narrow.left).toBe(0);
  expect(narrow.width).toBe(1100);
  expect(narrow.body).not.toBe(wide.body);
});

test('DT-02 (113): desktop sheet in «Збірка» with long tabs — no page scroll, «Перейти до гри» fully visible, columns scroll', async ({
  page,
  request,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'tablet', 'desktop window');
  await page.setViewportSize({ width: 1280, height: 720 });
  await signUp(page, request, baseURL!, 'Олег');
  await newCharacter(page, 'Нір');
  // «Навички» is long: the right part has to scroll inside.
  await page.getByRole('tab', { name: 'Навички' }).click();
  expect(await pageScrolls(page)).toBe(false);
  const button = page.getByRole('button', { name: 'Перейти до гри' });
  await expect(button).toBeInViewport({ ratio: 1 });
  const panel = page.getByRole('tabpanel');
  const scrolls = await panel.evaluate((el) => {
    const s = el.closest('main') ?? el;
    return s.scrollHeight > s.clientHeight;
  });
  expect(scrolls).toBe(true);

  // «Гра»: still no page scroll.
  await button.click();
  expect(await pageScrolls(page)).toBe(false);
});

test('DT-03 / DT-04 (108): hover on the «Видно майстру» mark shows its text; hover on «−» shows none', async ({ browser, request, baseURL }, info) => {
  test.skip(info.project.name !== 'tablet', 'desktop window with a mouse');
  // A desktop browser: a mouse, no touch (the tablet profile reports no hover).
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  const page = await context.newPage();
  await signUp(page, request, baseURL!, 'Олег');
  await newCharacter(page, 'Нір');
  await page.getByRole('button', { name: 'Перейти до гри' }).click();
  expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(true);
  await page.getByRole('img', { name: 'Видно майстру' }).hover();
  await expect(page.getByTestId('tooltip')).toHaveText('Видно майстру');
  await page.getByRole('button', { name: 'Мінус 1 ХП' }).hover();
  await expect(page.getByTestId('tooltip')).toHaveCount(0);
  await context.close();
});

test('DT-06: phone 390 px — the page scrolls as before, no frame, no tooltip', async ({ page, request, baseURL }, info) => {
  test.skip(info.project.name !== 'phone', 'phone');
  await signUp(page, request, baseURL!, 'Олег');
  await newCharacter(page, 'Нір');
  await page.getByRole('tab', { name: 'Навички' }).click();
  expect(await pageScrolls(page)).toBe(true);
  const f = await frame(page);
  expect(f.left).toBe(0);
  await page.getByRole('button', { name: 'Перейти до гри' }).click();
  await page.getByRole('tab', { name: 'Основна' }).click();
  await page.getByRole('img', { name: 'Видно майстру' }).tap();
  await expect(page.getByTestId('tooltip')).toHaveCount(0);
});

// 0.3 tablet and desktop for all screens (decision 132, tasks/0.3-desktop-all.md).
const box = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), width: Math.round(r.width) };
  });

test('DA-01, DT-10, DT-11, DT-13 (147): 1920 px — forms in the 560 px column; settings in two columns, sheets over the right one; narrow — separate screens', async ({
  page,
  request,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'tablet', 'desktop window');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signUp(page, request, baseURL!, 'Олег');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).first().click();
  // DA-01: the form field sits in the centered column (560 px minus the side padding).
  const field = await box(page, 'input');
  expect(field.width).toBeLessThanOrEqual(560);
  expect(Math.abs(field.left + field.width / 2 - 960)).toBeLessThanOrEqual(1);
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Меню кампанії' });
  const dashboardNav = await nav.boundingBox();
  await nav.getByRole('link', { name: 'Кампанія' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Налаштування' })).toBeVisible();
  // The menu does not jump between its tabs: the frame width on both.
  expect(await nav.boundingBox()).toEqual(dashboardNav);
  // The frame's thin line takes 1 px on each side.
  expect(dashboardNav!.width).toBeGreaterThanOrEqual(1278);
  // DT-10 (147): settings in the left column (400 px), «Гравці кампанії» on the right, its row lit.
  await expect(page.getByRole('textbox', { name: /^Назва/ })).toBeVisible();
  const left = await box(page, 'main section[aria-labelledby="cs-general"]');
  expect(left.width).toBeLessThanOrEqual(400);
  expect(left.left).toBeGreaterThanOrEqual(320);
  expect(left.left).toBeLessThan(400);
  await expect(page.getByRole('heading', { level: 2, name: 'Гравці кампанії' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Гравці, / })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'До налаштувань' })).toHaveCount(0);
  expect(await pageScrolls(page)).toBe(false);
  // DT-11: «Стани» swaps the right column; ✎ opens the sheet centered over it, not the full width.
  await page.getByRole('link', { name: /^Стани/ }).click();
  await expect(page).toHaveURL(/\/settings\/conditions$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Стани' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Стани/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: 'Налаштування' })).toBeVisible();
  const addState = await page.getByRole('button', { name: 'Додати стан' }).boundingBox();
  expect(addState!.x + addState!.width).toBeGreaterThan(1500);
  await page.getByRole('button', { name: /^Змінити/ }).first().click();
  const sheet = await page.getByRole('dialog').boundingBox();
  expect(sheet!.width).toBeLessThanOrEqual(560);
  // Right column: from 320 + 400 to 1600, centre 1160.
  expect(Math.abs(sheet!.x + sheet!.width / 2 - 1160)).toBeLessThanOrEqual(2);
  await page.keyboard.press('Escape');
  // DT-13: narrower than the tablet — the open sub-screen alone, as on a phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { level: 1, name: 'Стани' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'До налаштувань' })).toBeVisible();
});
