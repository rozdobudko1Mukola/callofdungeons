import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { newBlock } from '../src/domain/blocks';
import { newPublicSheet } from '../src/domain/sheet';
import { readDoc, signUp, waitForServiceWorker, writeDoc } from './emulator';
import { settledBoxes } from './settle';

// 0.8 «Ресурс ±» in «Гра» (tasks/0.8-resource-play.md, decisions 249, 255). SHOTS=<dir> saves screenshots.

const ROWS = [
  { name: 'Стріли', current: 3, max: 100 },
  { name: 'Дуже довга назва припасу', current: 1, max: 25 },
  { name: 'Смолоскипи', current: 1, max: 10000 },
  { name: '', current: 0, max: 0 },
];
const SIZES = {
  phone: [
    { width: 360, height: 740 },
    { width: 390, height: 844 },
  ],
  tablet: [
    { width: 768, height: 1024 },
    { width: 1280, height: 800 },
  ],
} as const;

/** A new character with «Припаси» in «Навички», opened in «Гра». */
async function openSupplies(page: Page, request: APIRequestContext, baseURL: string) {
  await signUp(page, request, baseURL, 'Олег');
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Нір');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Нір' })).toBeVisible();
  const id = page.url().split('/').at(-1)!;
  const path = `characters/${id}/sheet/public`;
  await expect.poll(() => readDoc(request, path)).not.toBeNull();
  const pub = newPublicSheet();
  pub.tabs.skills!.blocks = { r: { ...newBlock('resource', 'Припаси', 0), data: { rows: ROWS } } };
  await writeDoc(request, path, JSON.parse(JSON.stringify(pub)), ['tabs']);
  await page.getByRole('button', { name: 'Гра', exact: true }).click();
  await page.getByRole('tab', { name: 'Навички' }).click();
  await expect(supplies(page).getByText('Рядок 4')).toBeVisible();
  return path;
}
const supplies = (page: Page) => page.getByRole('region', { name: 'Припаси' });
const all = async (l: Locator) => l.all();

test('RP-01, RP-02, RP-13, RP-14: even columns, space round the buttons, whole numbers; the open field moves nothing', async ({ page, request, baseURL }, info) => {
  await openSupplies(page, request, baseURL!);
  for (const size of SIZES[info.project.name as keyof typeof SIZES]) {
    await page.setViewportSize(size);
    if (!(await supplies(page).isVisible())) await page.getByRole('tab', { name: 'Навички' }).click();
    const minus = supplies(page).getByRole('button', { name: /мінус 1$/ });
    const plus = supplies(page).getByRole('button', { name: /плюс 1$/ });
    const number = supplies(page).getByRole('button', { name: /Змінити$/ });
    await expect(minus).toHaveCount(4);
    const measure = async () => {
      const boxes = await settledBoxes(page, [...(await all(minus)), ...(await all(plus)), ...(await all(supplies(page).getByRole('listitem')))]);
      return { minus: boxes.slice(0, 4), plus: boxes.slice(4, 8), rows: boxes.slice(8) };
    };
    const at = await measure();
    expect(new Set(at.minus.map((b) => b.x)).size).toBe(1);
    expect(new Set(at.plus.map((b) => b.x)).size).toBe(1);
    for (const [i, b] of [...at.minus, ...at.plus].entries()) {
      const r = at.rows[i % 4]!;
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
      expect(b.y - r.y).toBeGreaterThanOrEqual(4);
      expect(r.y + r.height - (b.y + b.height)).toBeGreaterThanOrEqual(4);
    }
    // Numbers are whole: nothing is cut, nothing lies over the buttons.
    for (const [i, n] of (await all(number)).entries()) {
      const b = (await n.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(at.minus[i]!.x + 44);
      expect(b.x + b.width).toBeLessThanOrEqual(at.plus[i]!.x);
      expect(await n.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/res-${size.width}.png` });

    // The longest number: its field must not narrow the column.
    await number.nth(2).click();
    const field = supplies(page).getByRole('textbox', { name: 'Смолоскипи, число' });
    await expect(field).toBeFocused();
    expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(supplies(page).getByText('/ 10000')).toBeHidden();
    expect(await measure()).toEqual(at);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/res-edit-${size.width}.png` });
    await page.keyboard.press('Escape');
    await expect(supplies(page).getByText('/ 10000')).toBeVisible();
    expect(await measure()).toEqual(at);
  }
});

test('RP-09, RP-11: offline: a typed number is kept over a restart and sent; the app killed with the field open keeps the old one', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const path = await openSupplies(page, request, baseURL!);
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await supplies(page).getByRole('button', { name: /^Стріли, число/ }).click();
  await page.keyboard.type('95');
  await page.keyboard.press('Enter');
  await expect(supplies(page).getByText('95')).toBeVisible();
  await supplies(page).getByRole('button', { name: /^Смолоскипи, число/ }).click();
  await page.keyboard.type('777');
  await page.close();

  const again = await context.newPage();
  await again.goto(`/characters/${path.split('/')[1]}`);
  await again.getByRole('tab', { name: 'Навички' }).click();
  await expect(again.getByRole('button', { name: 'Стріли, число: 95 з 100. Змінити' })).toBeVisible();
  await expect(again.getByRole('button', { name: 'Смолоскипи, число: 1 з 10000. Змінити' })).toBeVisible();
  await context.setOffline(false);
  await expect.poll(async () => JSON.stringify(await readDoc(request, path)), { timeout: 20_000 }).toContain('{"integerValue":"95"}');
  expect(JSON.stringify(await readDoc(request, path))).not.toContain('"777"');
});
