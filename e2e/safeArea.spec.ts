import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './emulator';
import { settledBoxes } from './settle';

// Bottom safe area (the iPhone home indicator). Chromium stands in for the
// phone: the strip is set through DevTools, so env(safe-area-inset-bottom) is real.
const STRIP = 34;

async function strip(page: Page, bottom: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom } });
  await cdp.detach();
}

/** `control` stands `gap` px above the bottom edge without the strip, and as far above the strip with it. */
async function standsAbove(page: Page, name: string, control: Locator, gap: number) {
  const height = page.viewportSize()!.height;
  for (const bottom of [0, STRIP]) {
    await strip(page, bottom);
    await expect
      .poll(async () => {
        const box = (await settledBoxes(page, [control]))[0]!;
        return Math.round(height - box.y - box.height);
      }, `${name}, strip ${bottom}`)
      .toBe(gap + bottom);
  }
  await strip(page, 0);
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('SA-01: the bottom menu, pinned buttons, toasts, sheets and «+» stand above the strip; without it nothing moves', async ({
  page,
  request,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'phone', 'one width, set below');
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await signUp(page, request, baseURL!, 'Оля');

  await standsAbove(page, 'home menu', page.getByRole('navigation').getByRole('link', { name: 'Персонажі' }), 8);

  await page.goto('/characters/restore');
  await standsAbove(page, 'restore', page.locator('[class*="_pinned_"] button').last(), 12);

  await page.goto('/characters/ready');
  await page.getByText('Мірко Тиха Тінь', { exact: true }).click();
  await standsAbove(page, 'ready characters', button(page, 'Взяти Мірка'), 12);
  await button(page, 'Взяти Мірка').click();

  // Sheet: a toast in «Гра», the pinned button and a sheet in «Збірка», a form.
  await expect(page.getByRole('heading', { level: 1, name: 'Мірко Тиха Тінь' })).toBeVisible();
  const sheetUrl = page.url();
  await standsAbove(page, 'toast', page.locator('[class*="_toast_"]'), 24);
  await button(page, 'Збірка').click();
  await standsAbove(page, 'to play', button(page, 'Перейти до гри'), 12);
  await page.getByRole('button', { name: 'Меню листа' }).click();
  await standsAbove(page, 'bottom sheet', page.getByRole('dialog').locator('[class*="_body_"]'), 24);
  await page.keyboard.press('Escape');
  await button(page, 'Додати зброю').first().click();
  await standsAbove(page, 'record form', button(page, 'Зберегти'), 16);

  // Home with a character: the pinned buttons over the menu (72 px + 12 px).
  await page.goto('/characters');
  await standsAbove(page, 'home pinned', page.locator('[class*="_pinned_"] > :last-child'), 84);

  // The player's bestiary: no menu under «+».
  await page.goto(`${sheetUrl}/bestiary`);
  await button(page, 'Додати істоту').first().click();
  await standsAbove(page, 'creature form', button(page, 'Зберегти'), 16);
  await page.getByRole('textbox', { name: /^Назва/ }).fill('Сова');
  await button(page, 'Зберегти').click();
  await page.getByRole('link', { name: 'До бестіарію' }).click();
  await standsAbove(page, '+ without the menu', button(page, 'Додати істоту'), 16);

  // Campaign: the menu and «+» over it.
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await button(page, 'Створити кампанію').click();
  const menu = page.getByRole('navigation', { name: 'Меню кампанії' });
  await menu.getByRole('link', { name: 'Бестіарій' }).click();
  await standsAbove(page, 'campaign menu', menu.getByRole('link', { name: 'Бестіарій' }), 8);
  await standsAbove(page, '+ over the menu', page.getByRole('link', { name: 'Додати істоту' }), 88);

  // Landscape tablet: the form in the right column stands over the menu, which already has the strip.
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.getByRole('link', { name: 'Додати істоту' }).or(button(page, 'Додати істоту')).first().click();
  await standsAbove(page, 'form beside the list', button(page, 'Зберегти'), 88);
  await page.goto(`${sheetUrl}/bestiary`);
  await button(page, 'Додати істоту').first().click();
  await standsAbove(page, 'the same without the menu', button(page, 'Зберегти'), 16);
});
