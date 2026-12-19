import { expect, test, type Page } from '@playwright/test';
import { deleteDoc, signUp } from './emulator';

// Home screen on tablet and desktop (0.4, decisions 171, 176, 177; tasks/0.4-home-layout.md).
// Run on the tablet project with set window sizes.

async function newCharacter(page: Page, name: string) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await page.goto('/characters');
}

/** Distinct card columns (left edges) and rows (top edges). */
const grid = (page: Page) =>
  page.getByRole('main').evaluate((main) => {
    const boxes = [...main.querySelectorAll('a')].map((a) => a.getBoundingClientRect());
    return { cols: new Set(boxes.map((b) => Math.round(b.left))).size, rows: new Set(boxes.map((b) => Math.round(b.top))).size };
  });

test('HL-E1 (HL-02, HL-03, HL-06, HL-07): grid of 3 / 2 columns, order kept on rotation, deletion closes the gap, typed name survives a rotation', async ({
  page,
  request,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'tablet', 'wide windows');
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, request, baseURL!, 'Олег');
  await page.goto('/characters');
  for (const name of ['Арін', 'Борін', 'Віра', 'Гліб']) await newCharacter(page, name);
  const names = () => page.getByRole('main').getByRole('link').allTextContents();
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(4);
  const order = await names();

  // HL-03: desktop — 3 columns in the 1280 px frame, the free card dashed.
  await expect.poll(() => grid(page)).toEqual({ cols: 3, rows: 2 });
  const header = page.getByRole('banner');
  await expect(header.getByRole('button', { name: 'Відновити з файлу' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Створити персонажа' })).toBeVisible();

  // HL-02: portrait tablet — 2 columns, same order, buttons bottom right.
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect.poll(() => grid(page)).toEqual({ cols: 2, rows: 2 });
  expect(await names()).toEqual(order);
  await expect(header.getByRole('button')).toHaveCount(0);
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect.poll(() => grid(page)).toEqual({ cols: 3, rows: 2 });
  expect(await names()).toEqual(order);

  // HL-06: a character deleted elsewhere disappears without a gap.
  const firstHref = await page.getByRole('main').getByRole('link').first().getAttribute('href');
  await deleteDoc(request, `characters/${firstHref!.split('/').at(-1)}`);
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(3);
  await expect.poll(() => grid(page)).toEqual({ cols: 3, rows: 1 });

  // HL-07: the form keeps the typed name when the tablet turns.
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Дана');
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.getByRole('textbox', { name: /Ім'я/ })).toHaveValue('Дана');
});
