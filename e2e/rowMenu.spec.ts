import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { readDoc, signUp } from './emulator';

// Row menu ⋯ in «Список» and «Ресурс ±» (decision 225, tasks/0.6-row-menu.md)
// and the text of «Бою немає» (239). SHOTS=<dir> saves screenshots.

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.png` });
};

/** The two widths of the task for each project. */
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
const sizes = (project: string) => SIZES[project as keyof typeof SIZES];

async function newCharacter(page: Page, request: APIRequestContext, baseURL: string) {
  await signUp(page, request, baseURL, 'Олег');
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Нір');
  await page.getByRole('textbox', { name: /Клас/ }).fill('Паладин');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Нір' })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

/** A turned tablet draws the sheet anew: the element may be replaced on the way. */
const scrollTo = (target: Locator) => expect(() => target.scrollIntoViewIfNeeded({ timeout: 1_000 })).toPass({ timeout: 10_000 });

const settings = (page: Page) => page.getByRole('dialog', { name: 'Ресурс' });
const skills = (page: Page) => page.getByRole('region', { name: 'Навички й рятунки' });
const openMenu = async (page: Page, name: string) => {
  await page.getByRole('button', { name: `Дії: ${name}`, exact: true }).click();
  return page.getByRole('dialog', { name, exact: true });
};
const closeMenu = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
};

type Value = { stringValue?: string; mapValue?: { fields: Record<string, Value> }; arrayValue?: { values?: Value[] } };
/** Rows of the block called `title`, read from the server: `name mark value`. */
const storedRows = async (request: APIRequestContext, id: string, title: string) => {
  const doc = (await readDoc(request, `characters/${id}/sheet/public`)) as { fields: Record<string, Value> } | null;
  for (const tab of Object.values(doc?.fields.tabs?.mapValue?.fields ?? {})) {
    for (const block of Object.values(tab.mapValue?.fields.blocks?.mapValue?.fields ?? {})) {
      const f = block.mapValue!.fields;
      if (f.title?.stringValue !== title) continue;
      return (f.data!.mapValue!.fields.items?.arrayValue?.values ?? []).map((v) => {
        const r = v.mapValue!.fields;
        return [r.name ?? r.text, r.mark, r.value].map((x) => x?.stringValue ?? '').join(' ').trim();
      });
    }
  }
  return null;
};

/** Buttons and fields that are smaller than 44 px or cut by the window. */
const badTargets = (scope: Locator) =>
  scope.locator('button, input').evaluateAll((els) => {
    if (els.length === 0) return ['nothing to check'];
    const bad: string[] = [];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      // Hit area grown by ::before / ::after does not show in the box: take the larger one.
      const grown = ['::before', '::after'].map((p) => {
        const s = getComputedStyle(el, p);
        return s.content === 'none' || s.position !== 'absolute' ? [0, 0] : [parseFloat(s.width) || 0, parseFloat(s.height) || 0];
      });
      const w = Math.max(r.width, ...grown.map((g) => g[0]!));
      const h = Math.max(r.height, ...grown.map((g) => g[1]!));
      if (w < 43.5 || h < 43.5 || r.left < 0 || r.right > window.innerWidth) {
        bad.push(`${el.getAttribute('aria-label') ?? el.textContent}: ${Math.round(w)}×${Math.round(h)} at ${Math.round(r.left)}`);
      }
    }
    return bad;
  });

test('RM-01, RM-20, RM-24: rows on one line, targets from 44 px; the menu opens without a cursor and inside the window', async ({
  page,
  request,
  baseURL,
}, info) => {
  await newCharacter(page, request, baseURL!);
  await page.getByRole('tab', { name: 'Навички' }).click();
  for (const size of sizes(info.project.name)) {
    await page.setViewportSize(size);
    const name = skills(page).getByText('Догляд за тваринами', { exact: true });
    await scrollTo(name);
    // Fully visible, in one or two lines.
    const text = await name.evaluate((el) => ({
      cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
      lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)),
    }));
    expect(text.cut).toBe(false);
    expect(text.lines).toBeLessThanOrEqual(2);
    expect(await badTargets(skills(page).getByRole('list'))).toEqual([]);
    // Mark, name, number and ⋯ of a row stand on one line.
    const row = skills(page).getByRole('listitem').filter({ hasText: 'Догляд за тваринами' });
    expect((await row.boundingBox())!.height).toBeLessThan(64);
    await shot(page, 'list');

    for (const opened of ['Догляд за тваринами', 'СПР']) {
      const menu = await openMenu(page, opened);
      await expect(menu).toBeVisible();
      await expect(page.locator('input:focus, textarea:focus')).toHaveCount(0);
      await expect
        .poll(async () => {
          const b = (await menu.boundingBox())!;
          return b.x >= 0 && b.y >= 0 && b.x + b.width <= size.width && b.y + b.height <= size.height + 0.5;
        })
        .toBe(true);
      expect(await badTargets(menu)).toEqual([]);
      await shot(page, opened === 'СПР' ? 'menu-header' : 'menu-row');
      await closeMenu(page);
      await expect(page.getByRole('button', { name: `Дії: ${opened}`, exact: true })).toBeFocused();
    }
    // New items: no cursor either; one tap on the field starts typing.
    for (const [button, title] of [
      ['Додати рядок', 'Новий рядок'],
      ['Додати заголовок', 'Новий заголовок'],
    ] as const) {
      await skills(page).getByRole('button', { name: button }).click();
      const menu = page.getByRole('dialog', { name: title });
      await expect(menu).toBeVisible();
      await expect(page.locator('input:focus')).toHaveCount(0);
      await menu.getByRole('textbox', { name: 'Назва' }).click();
      await expect(menu.getByRole('textbox', { name: 'Назва' })).toBeFocused();
      await closeMenu(page);
      await expect(skills(page).getByText(title)).toHaveCount(0);
    }
  }
});

test('RM-03, RM-05, RM-06, RM-16: offline rename, move, delete and «Повернути»; kept after a restart and sent later', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  test.slow();
  const id = await newCharacter(page, request, baseURL!);
  await page.getByRole('tab', { name: 'Навички' }).click();
  const value = (name: string) => skills(page).getByRole('textbox', { name: `${name}, число` });
  await value('Скритність').fill('+7');
  await value('Скритність').press('Enter');
  await expect.poll(async () => (await storedRows(request, id, 'Навички й рятунки'))?.some((r) => /^Скритність .*\+7$/.test(r))).toBe(true);
  const before = (await storedRows(request, id, 'Навички й рятунки'))!;
  const at = before.findIndex((r) => r.startsWith('Скритність'));

  // Two moves in one open menu.
  const menu = await openMenu(page, 'Скритність');
  await expect(menu.getByText(`Місце ${at + 1} з ${before.length}`)).toBeVisible();
  await menu.getByRole('button', { name: 'Вище' }).click();
  await expect(menu.getByText(`Місце ${at} з ${before.length}`)).toBeVisible();
  await menu.getByRole('button', { name: 'Вище' }).click();
  await expect(menu.getByText(`Місце ${at - 1} з ${before.length}`)).toBeVisible();
  await closeMenu(page);
  await expect.poll(async () => (await storedRows(request, id, 'Навички й рятунки'))!.findIndex((r) => r.startsWith('Скритність'))).toBe(at - 2);
  const moved = (await storedRows(request, id, 'Навички й рятунки'))!;

  await context.setOffline(true);
  await expect(page.getByText('Без мережі.').first()).toBeVisible();
  // Delete, change another row, bring back: one row returns, the other change stays.
  await (await openMenu(page, 'Скритність')).getByRole('button', { name: 'Видалити' }).click();
  await expect(page.getByRole('button', { name: 'Дії: Скритність' })).toHaveCount(0);
  await value('Аналіз').fill('+3');
  await value('Аналіз').press('Enter');
  await shot(page, 'undo');
  await page.getByRole('button', { name: 'Повернути' }).click();
  await expect(value('Скритність')).toHaveValue('+7');
  await expect(value('Аналіз')).toHaveValue('+3');
  // Rename; delete one for good.
  const rename = await openMenu(page, 'Атлетика');
  await rename.getByRole('textbox', { name: 'Назва' }).fill('Сила рук');
  await rename.getByRole('textbox', { name: 'Назва' }).press('Enter');
  await closeMenu(page);
  await (await openMenu(page, 'Магія')).getByRole('button', { name: 'Видалити' }).click();
  await expect(page.getByRole('button', { name: 'Повернути' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Повернути' })).toBeHidden({ timeout: 8_000 });

  const expected = moved
    .filter((r) => !r.startsWith('Магія'))
    .map((r) => (r.startsWith('Аналіз') ? `${r.replace(/ \S*\d$/, '')} +3` : r.replace(/^Атлетика/, 'Сила рук')));
  await context.setOffline(false);
  await expect.poll(() => storedRows(request, id, 'Навички й рятунки'), { timeout: 20_000 }).toEqual(expected);
  await page.reload();
  await page.getByRole('tab', { name: 'Навички' }).click();
  await expect(skills(page).getByRole('button', { name: 'Дії: Сила рук' })).toBeVisible();
  await expect(skills(page).getByRole('button', { name: 'Дії: Магія' })).toHaveCount(0);
});

test('RM-13: «Золото» 12500 without a max fits on 360 px; «Гра» shows only the number', async ({ page, request, baseURL }, info) => {
  await newCharacter(page, request, baseURL!);
  await page.getByRole('tab', { name: 'Навички' }).click();
  await page.getByRole('button', { name: /^Додати блок «Ресурс ±»( у «Навички»)?$/ }).click();
  await settings(page).getByRole('button', { name: 'Готово' }).click();
  const block = page.getByRole('region', { name: 'Ресурс' });
  const rename = await openMenu(page, 'Рядок 1');
  await rename.getByRole('textbox', { name: 'Назва' }).fill('Золото');
  await rename.getByRole('textbox', { name: 'Назва' }).press('Enter');
  await closeMenu(page);
  const now = block.getByRole('textbox', { name: 'Золото, зараз' });
  await now.fill('12500');
  await now.press('Enter');
  const max = block.getByRole('textbox', { name: /^Золото, максимум/ });
  await expect(max).toHaveValue('');
  await expect(max).toHaveAttribute('placeholder', '∞');
  for (const size of sizes(info.project.name)) {
    await page.setViewportSize(size);
    await scrollTo(block);
    expect(await now.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await badTargets(block.getByRole('list'))).toEqual([]);
    await shot(page, 'resource');
    const menu = await openMenu(page, 'Золото');
    // RM-12: the last row stays.
    await expect(menu.getByRole('button', { name: 'Видалити' })).toBeDisabled();
    await expect(menu.getByText('Останній рядок не видаляється')).toBeVisible();
    await shot(page, 'menu-resource');
    await closeMenu(page);
  }
  await page.getByRole('button', { name: 'Гра', exact: true }).click();
  await expect(block).toContainText('12500');
  await expect(block).not.toContainText('/');
  await expect(block.getByRole('button', { name: 'Золото: плюс 1' })).toBeEnabled();
  // RM-21: no menu in «Гра».
  await expect(page.getByRole('button', { name: /^Дії: / })).toHaveCount(0);
});

test('RM-23 (239): «Бою немає» names the button as it looks, also offline', async ({ page, context, request, baseURL }, info) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.goto('/campaigns');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Копальні' })).toBeVisible();
  await page.goto(`${page.url().replace(/\/$/, '')}/combat`);
  const phone = info.project.name === 'phone';
  const text = page.getByText(phone ? /кнопкою «\+»\./ : /кнопкою «\+ Додати»\./);
  await expect(text).toBeVisible();
  await context.setOffline(true);
  for (const size of phone ? sizes('phone') : [...sizes('tablet'), { width: 1024, height: 768 }]) {
    await page.setViewportSize(size);
    await expect(text).toBeVisible();
    await shot(page, 'no-combat');
  }
});
