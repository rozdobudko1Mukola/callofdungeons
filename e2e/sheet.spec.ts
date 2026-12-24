import { expect, test, type Page } from '@playwright/test';
import { newPublicSheet } from '../src/domain/sheet';
import { readDoc, signUp, writeDoc } from './emulator';
import { settledBoxes } from './settle';

async function newCharacter(page: Page, name: string) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(name);
  await page.getByRole('textbox', { name: /Клас/ }).fill('Паладин');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

const field = (doc: { fields: Record<string, unknown> } | null, path: string[]) => {
  let v: unknown = doc?.fields;
  for (const key of path) v = (v as Record<string, { mapValue?: { fields: unknown } }>)?.[key]?.mapValue?.fields ?? (v as Record<string, unknown>)?.[key];
  return v;
};

/**
 * Tests that walk the phone tabs («Бій» is a tab there). On a tablet «Бій» is
 * the left column: SHEET-E7 and the tablet project cover that layout.
 */
const phoneOnly = (page: Page) =>
  test.skip((page.viewportSize()?.width ?? 0) >= 768, 'phone layout: «Бій» is a tab only on the phone');

test('SHEET-E1 (схема 31, 2, 1): new sheet opens in «Збірка»; HP typed there; «Гра» ± and death saves', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  const id = await newCharacter(page, 'Арін');

  // Opens in «Збірка» with the system blocks as fields.
  await expect(page.getByRole('button', { name: 'Збірка', pressed: true })).toBeVisible();
  await expect(page.getByText('Паладин рів. 1 · Редагувати лист')).toBeVisible();
  await page.getByRole('textbox', { name: 'макс.' }).fill('31');
  await page.getByRole('textbox', { name: 'КЗ' }).fill('16');
  await page.getByRole('textbox', { name: 'бонус ініц.' }).fill('3');
  await page.getByRole('textbox', { name: 'бонус ініц.' }).press('Enter');

  await page.getByRole('button', { name: 'Гра' }).click();
  const hp = page.getByRole('region', { name: 'ХП' });
  await expect(hp.getByRole('button', { name: 'ХП 0 з 31. Ввести точне значення' })).toBeVisible();
  // 0 HP: death saves are visible; marks are kept until HP > 0.
  const ds = page.getByRole('region', { name: 'Смерть-рятунки' });
  await expect(ds).toBeVisible();
  await ds.getByRole('button', { name: 'Провали: 2' }).click();
  await expect(ds.getByRole('group', { name: 'Провали: 2 з 3' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ініціатива' })).toContainText('+3');

  await hp.getByRole('button', { name: 'Плюс 1 ХП' }).click();
  await expect(ds).toBeHidden();
  await hp.getByRole('button', { name: /^ХП 1 з 31/ }).click();
  await page.getByRole('textbox', { name: 'Поточні ХП' }).fill('24');
  await page.getByRole('textbox', { name: 'Поточні ХП' }).press('Enter');
  await expect(hp.getByRole('button', { name: /^ХП 24 з 31/ })).toBeVisible();

  await expect
    .poll(async () => {
      const sheet = await readDoc(request, `characters/${id}/sheet/public`);
      const data = field(sheet, ['system', 'hp', 'data']) as Record<string, unknown>;
      return [data?.current, field(sheet, ['system', 'hp', 'data', 'deathSaves', 'failures'])];
    })
    .toEqual([{ integerValue: '24' }, { integerValue: '0' }]);
  const character = await readDoc(request, `characters/${id}`);
  expect(field(character, ['summary', 'ac'])).toEqual({ integerValue: '16' });
});

test('NUM-E1 (рішення 11; N-01, N-03, N-06): «+» stops at the max; lowering the max offline lowers current in one write, synced later', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  const id = await newCharacter(page, 'Арін');
  await page.getByRole('textbox', { name: 'макс.' }).fill('31');
  await page.getByRole('textbox', { name: 'макс.' }).press('Enter');
  await expect.poll(async () => field(await readDoc(request, `characters/${id}`), ['summary', 'hpMax'])).toEqual({ integerValue: '31' });
  await page.getByRole('textbox', { name: 'поточні' }).fill('30');
  await page.getByRole('textbox', { name: 'поточні' }).press('Enter');

  await page.getByRole('button', { name: 'Гра' }).click();
  const hp = page.getByRole('region', { name: 'ХП' });
  await hp.getByRole('button', { name: 'Плюс 1 ХП' }).click();
  await expect(hp.getByRole('button', { name: /^ХП 31 з 31/ })).toBeVisible();
  await expect(hp.getByRole('button', { name: 'Плюс 1 ХП' })).toBeDisabled();

  // N-06: offline, max 31 → 20: current 20 on the device at once.
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Збірка' }).click();
  await page.getByRole('textbox', { name: 'макс.' }).fill('20');
  await page.getByRole('textbox', { name: 'макс.' }).press('Enter');
  await expect(page.getByRole('textbox', { name: 'поточні' })).toHaveValue('20');
  await context.setOffline(false);

  // N-03: sheet and the master's summary both changed (one batch).
  await expect
    .poll(async () => {
      const sheet = await readDoc(request, `characters/${id}/sheet/public`);
      const character = await readDoc(request, `characters/${id}`);
      return [
        field(sheet, ['system', 'hp', 'data', 'current']),
        field(sheet, ['system', 'hp', 'data', 'max']),
        field(character, ['summary', 'hp']),
        field(character, ['summary', 'hpMax']),
      ];
    })
    .toEqual([{ integerValue: '20' }, { integerValue: '20' }, { integerValue: '20' }, { integerValue: '20' }]);
});

test('SHEET-E2 (розд. 3 «Стани»): add from the list, custom, exhaustion level; offline add syncs later', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  await page.getByRole('button', { name: 'Гра' }).click();

  const block = page.getByRole('region', { name: 'Стани' });
  await block.getByRole('button', { name: 'Додати стан' }).click();
  const sheet = page.getByRole('dialog', { name: 'Додати стан' });
  await sheet.getByRole('button', { name: 'Отруєний' }).click();
  await expect(block.getByText('Отруєний')).toBeVisible();

  await block.getByRole('button', { name: 'Додати стан' }).click();
  await expect(sheet.getByRole('button', { name: /Отруєний/ })).toBeDisabled();
  await sheet.getByRole('textbox', { name: 'Свій стан' }).fill('отруєний');
  await sheet.getByRole('button', { name: 'Додати', exact: true }).click();
  await expect(sheet.getByText('Такий стан уже є')).toBeVisible();
  await sheet.getByRole('textbox', { name: 'Свій стан' }).fill("  П'яний  ");
  await sheet.getByRole('button', { name: 'Додати', exact: true }).click();
  await expect(block.getByText("П'яний")).toBeVisible();

  await block.getByRole('button', { name: 'Додати стан' }).click();
  await sheet.getByRole('button', { name: 'Виснаження' }).click();
  await block.getByRole('button', { name: 'Виснаження 1. Змінити рівень' }).click();
  await page.getByRole('dialog', { name: 'Рівень виснаження' }).getByRole('button', { name: '3' }).click();
  await expect(block.getByRole('button', { name: 'Виснаження 3. Змінити рівень' })).toBeVisible();

  await context.setOffline(true);
  await expect(page.getByText('Без мережі.')).toBeVisible();
  await block.getByRole('button', { name: 'Зняти стан «Отруєний»' }).click();
  await expect(block.getByText('Отруєний')).toBeHidden();

  await context.setOffline(false);
  await expect
    .poll(async () => field(await readDoc(request, `characters/${id}/sheet/public`), ['system', 'conditions', 'data']), {
      timeout: 15_000,
    })
    .toEqual({ exhaustion: { integerValue: '3' }, items: { arrayValue: { values: [{ stringValue: "П'яний" }] } } });
  await expect(page.getByText('Синхронізовано')).toBeVisible();
});

test('SHEET-E3 (розд. 3 v30, схеми 31, 32): minimal block set; a mark set offline in «Збірка» syncs later', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  phoneOnly(page);
  await signUp(page, request, baseURL!, 'Ірина');
  const id = await newCharacter(page, 'Тала');

  await expect(page.getByRole('tab')).toHaveText(['Основна', 'Навички', 'Закляття', 'Нотатки']);
  await expect(page.getByRole('region', { name: 'Характеристики' }).getByRole('textbox', { name: 'Клітинка 1, назва' })).toHaveValue('СИЛ');
  await page.getByRole('tab', { name: 'Навички' }).click();
  const block = page.getByRole('region', { name: 'Навички й рятунки' });
  // «Збірка»: the headers of the groups; their text is edited in the menu ⋯ (225).
  await expect(block.getByRole('heading', { level: 3 })).toHaveText(['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР']);

  await context.setOffline(true);
  await expect(page.getByText('Без мережі.')).toBeVisible();
  await block.getByRole('button', { name: 'Скритність: без володіння' }).click();
  await block.getByRole('button', { name: 'Скритність: володіння' }).click();
  await expect(block.getByRole('button', { name: 'Скритність: експертиза' })).toBeVisible();
  // «Збірка»: the number is a field of the row.
  await block.getByRole('textbox', { name: 'Скритність, число' }).fill('+7');
  await block.getByRole('textbox', { name: 'Скритність, число' }).press('Enter');
  await expect(block.getByRole('textbox', { name: 'Скритність, число' })).toHaveValue('+7');

  // «Гра»: the list is static, the mark only shows.
  await page.getByRole('button', { name: 'Гра' }).click();
  await expect(block.getByRole('img', { name: 'Скритність: експертиза' })).toBeVisible();

  await context.setOffline(false);
  await expect
    .poll(
      async () => {
        const sheet = await readDoc(request, `characters/${id}/sheet/public`);
        const blocks = field(sheet, ['tabs', 'skills', 'blocks']) as Record<string, unknown> | undefined;
        const first = blocks && (Object.values(blocks)[0] as { mapValue: { fields: unknown } }).mapValue.fields;
        const items = (field({ fields: first as Record<string, unknown> }, ['data']) as { items?: { arrayValue: { values: { mapValue: { fields: Record<string, { stringValue?: string }> } }[] } } })
          ?.items?.arrayValue.values;
        const row = items?.find((v) => v.mapValue.fields.name?.stringValue === 'Скритність')?.mapValue.fields;
        return row && [row.kind?.stringValue, row.mark?.stringValue, row.value?.stringValue];
      },
      { timeout: 15_000 },
    )
    .toEqual(['row', 'expertise', '+7']);
});

test('SHEET-E4 (схема 25, розд. 3): ⚙ hides a block from the master; × deletes, «Повернути» brings it back; a new list row', async ({
  page,
  request,
  baseURL,
}) => {
  phoneOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  const tabsOf = async (path: string) => Object.keys((field(await readDoc(request, path), ['tabs']) as object) ?? {}).sort();

  // Hide «Навички»: the block moves to the private sheet, the tab leaves the public one.
  await page.getByRole('tab', { name: 'Навички' }).click();
  await page.getByRole('button', { name: 'Налаштування блока «Навички й рятунки»' }).click();
  const settings = page.getByRole('dialog', { name: 'Навички й рятунки' });
  await settings.getByRole('button', { name: 'Ні' }).click();
  await expect(settings).toContainText('Блок приватний: його немає на пристрої майстра.');
  await settings.getByRole('textbox', { name: 'Назва' }).fill('Вміння');
  await settings.getByRole('textbox', { name: 'Назва' }).press('Enter');
  // The dialog is named after the block, so after the rename it is «Вміння».
  await page.getByRole('dialog', { name: 'Вміння' }).getByRole('button', { name: 'Готово' }).click();
  const skills = page.getByRole('region', { name: 'Вміння' });
  await expect(skills.getByRole('img', { name: 'Приховано від майстра' })).toBeVisible();
  await expect.poll(() => tabsOf(`characters/${id}/sheet/public`)).toEqual(['combat', 'notes', 'spells']);
  await expect.poll(() => tabsOf(`characters/${id}/sheet/private`)).toEqual(['skills']);

  // A new row: written once it has a name.
  await skills.getByRole('button', { name: 'Додати рядок' }).click();
  const row = page.getByRole('dialog', { name: 'Новий рядок' });
  await row.getByRole('textbox', { name: 'Назва' }).fill('Злам замків');
  await row.getByRole('textbox', { name: 'Назва' }).press('Enter');
  const named = page.getByRole('dialog', { name: 'Злам замків' });
  await expect(named.getByRole('switch', { name: 'Позначка володіння' })).toBeChecked();
  await named.getByRole('button', { name: 'Закрити' }).click();
  await expect(skills.getByRole('button', { name: 'Дії: Злам замків' })).toBeFocused();

  // Delete «Характеристики» and bring it back.
  await page.getByRole('tab', { name: 'Основна' }).click();
  await page.getByRole('button', { name: 'Видалити блок «Характеристики»' }).click();
  await expect(page.getByRole('region', { name: 'Характеристики' })).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Блок «Характеристики» видалено' })).toBeVisible();
  await page.getByRole('button', { name: 'Повернути' }).click();
  await expect(page.getByRole('region', { name: 'Характеристики' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Повернути' })).toBeHidden();
});

test('SHEET-E5 (розд. 3, план 3c; PT-04): a block from the palette, slots in «Гра»; «Перейти до гри» writes no lock', async ({
  page,
  request,
  baseURL,
}) => {
  phoneOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  const pubPath = `characters/${id}/sheet/public`;

  // «Комірки» from the palette in «Навички»: ⚙ opens at once, the player names it.
  await page.getByRole('tab', { name: 'Навички' }).click();
  await page.getByRole('button', { name: 'Додати блок «Комірки»' }).click();
  const settings = page.getByRole('dialog', { name: 'Комірки' });
  await expect(settings.getByRole('button', { name: 'Динамічний', pressed: true })).toBeVisible();
  await settings.getByRole('textbox', { name: 'Назва' }).fill('Комірки заклять');
  await settings.getByRole('textbox', { name: 'Назва' }).press('Enter');
  await settings.getByRole('button', { name: 'Готово' }).click();
  const slots = page.getByRole('region', { name: 'Комірки заклять' });
  await slots.getByRole('button', { name: 'Додати рівень комірок' }).click();
  await slots.getByRole('textbox', { name: '1 рів.' }).fill('2');
  await slots.getByRole('textbox', { name: '1 рів.' }).press('Enter');
  await expect
    .poll(async () => {
      const blocks = (field(await readDoc(request, pubPath), ['tabs', 'skills', 'blocks']) ?? {}) as Record<string, unknown>;
      const at = (k: string, path: string[]) => field({ fields: blocks }, [k, ...path]);
      return Object.keys(blocks)
        .filter((k) => (at(k, ['type']) as { stringValue?: string } | undefined)?.stringValue === 'slots')
        .map((k) => [at(k, ['title']), at(k, ['data', '1', 'total'])]);
    })
    .toEqual([[{ stringValue: 'Комірки заклять' }, { integerValue: '2' }]]);

  // «Перейти до гри» only switches the mode (decision 101); the dynamic slots stay usable.
  await page.getByRole('button', { name: 'Перейти до гри' }).click();
  await expect(page.getByRole('button', { name: 'Гра', pressed: true })).toBeVisible();
  // Slot «−» / «+» (рішення 11): «+» is off while all slots are available.
  await expect(page.getByRole('button', { name: '1 рівень: повернути комірку' })).toBeDisabled();
  await page.getByRole('button', { name: '1 рівень: витратити комірку' }).click();
  await expect(page.getByLabel('1 рівень: доступно 1 з 2')).toBeVisible();
  await expect(page.getByRole('button', { name: '1 рівень: повернути комірку' })).toBeEnabled();
  expect(field(await readDoc(request, pubPath), ['system', 'ac', 'locked'])).toEqual({ booleanValue: false });

  // Back in «Збірка»: no lock icon, «Характеристики» is editable at once.
  await page.getByRole('button', { name: 'Збірка' }).click();
  await page.getByRole('tab', { name: 'Основна' }).click();
  const abil = page.getByRole('region', { name: 'Характеристики' });
  await expect(abil.getByRole('button', { name: /Заблокувати|Розблокувати/ })).toHaveCount(0);
  await expect(abil.getByRole('textbox', { name: 'Клітинка 1, назва' })).toHaveValue('СИЛ');
});

test('SHEET-E6 (план 3c, частина 2): grip ⠿ moves «Характеристики» up and «Стани» to «Навички»; the order survives a reload', async ({
  page,
  request,
  baseURL,
}) => {
  phoneOnly(page);
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  const pubPath = `characters/${id}/sheet/public`;
  const grips = () =>
    page
      .getByRole('button', { name: /^Перемістити блок/ })
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')!.slice(18, -1)));

  // «Характеристики» up twice: above «Стани» and the tiles; the menu stays open.
  await page.getByRole('button', { name: 'Перемістити блок «Характеристики»' }).click();
  const menu = page.getByRole('dialog', { name: 'Характеристики' });
  await expect(menu.getByText('Місце 4 з 5 у вкладці «Основна»')).toBeVisible();
  await menu.getByRole('button', { name: 'Вище' }).click();
  await expect(menu.getByText('Місце 3 з 5 у вкладці «Основна»')).toBeVisible();
  await menu.getByRole('button', { name: 'Вище' }).click();
  await expect(menu.getByText('Місце 2 з 5 у вкладці «Основна»')).toBeVisible();
  await menu.getByRole('button', { name: 'Закрити' }).click();
  expect(await grips()).toEqual(['ХП', 'Характеристики', 'КЗ · Ініціатива · Пас. уваж. · Швидкість', 'Стани', 'Зброя']);

  // «Стани» to «Навички»: the system block changes tab; «Нотатки» is offered too (245).
  await page.getByRole('button', { name: 'Перемістити блок «Стани»' }).click();
  await page.getByRole('button', { name: 'В іншу вкладку…' }).click();
  const tabsStep = page.getByRole('dialog', { name: 'В іншу вкладку' });
  await expect(tabsStep.getByRole('button', { name: 'Нотатки' })).toBeVisible();
  await tabsStep.getByRole('button', { name: 'Навички' }).click();
  await expect(page.getByText('«Стани» перенесено у вкладку «Навички»')).toBeVisible();
  await expect
    .poll(async () => field(await readDoc(request, pubPath), ['system', 'conditions', 'tabId']))
    .toEqual({ stringValue: 'skills' });

  await page.reload();
  await page.getByRole('button', { name: 'Збірка' }).click();
  expect(await grips()).toEqual(['ХП', 'Характеристики', 'КЗ · Ініціатива · Пас. уваж. · Швидкість', 'Зброя']);
  await page.getByRole('tab', { name: 'Навички' }).click();
  expect(await grips()).toEqual(['Навички й рятунки', 'Стани']);
  // In «Гра» the block works in its new tab.
  await page.getByRole('button', { name: 'Гра' }).click();
  await expect(page.getByRole('button', { name: /стан/ }).first()).toBeVisible();
});

test('SHEET-E7 (план 3d, розд. 3 «Планшет»): «Бій» in the left column, other tabs on the right; turning to portrait keeps the columns', async ({
  page,
  request,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page, 'Нір');
  const pubPath = `characters/${id}/sheet/public`;
  const left = page.getByRole('region', { name: 'Колонка «Основна»' });

  // «Збірка»: the left column is editable (fields, grips, its own palette).
  await expect(left.getByText('Колонка «Основна»')).toBeVisible();
  await left.getByRole('textbox', { name: 'макс.' }).fill('20');
  await left.getByRole('textbox', { name: 'макс.' }).press('Enter');
  await expect(page.getByRole('region', { name: 'Додати блок у «Навички»' })).toBeVisible();
  await left.getByRole('button', { name: 'Додати блок «Число» у «Основна»' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Готово' }).click();
  await expect(left.getByRole('button', { name: 'Перемістити блок «Число»' })).toBeVisible();

  // «Гра»: «Основна» stays visible while the right part switches tabs.
  await page.getByRole('button', { name: 'Перейти до гри' }).click();
  expect(await page.getByRole('tab').allTextContents()).toEqual(['Навички', 'Закляття', 'Нотатки']);
  const hp = left.getByRole('region', { name: 'ХП' });
  await hp.getByRole('button', { name: 'Плюс 1 ХП' }).click();
  await page.getByRole('tab', { name: 'Нотатки' }).click();
  await expect(hp.getByRole('button', { name: /^ХП 1 з 20/ })).toBeVisible();
  const [leftBox, panelBox] = [await left.boundingBox(), await page.getByRole('tabpanel').boundingBox()];
  expect(leftBox!.width).toBe(380);
  expect(panelBox!.x).toBeGreaterThanOrEqual(380);

  // Portrait tablet: left column 320 px, still no «Бій» tab.
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect.poll(async () => (await left.boundingBox())?.width).toBe(320);
  expect(await page.getByRole('tab').allTextContents()).toEqual(['Навички', 'Закляття', 'Нотатки']);

  await expect
    .poll(async () => field(await readDoc(request, pubPath), ['system', 'hp', 'data', 'current']))
    .toEqual({ integerValue: '1' });
});

test('C-01, C-04, C-06 (0.1.1): «Дані персонажа» in «Збірка»: level 1 → 5, then class offline; character and code preview match after sync', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  const id = await newCharacter(page, 'Арін');
  const header = page.getByRole('button', { name: "Арін. Змінити ім'я, клас, рівень і расу" });
  const dialog = page.getByRole('dialog', { name: 'Дані персонажа' });
  const meta = async () => {
    const ch = await readDoc(request, `characters/${id}`);
    const code = (ch!.fields.characterCode as { stringValue: string }).stringValue;
    const preview = field(await readDoc(request, `characterCodes/${code}`), ['preview']) as Record<string, Record<string, string>>;
    const f = ch!.fields as Record<string, Record<string, string>>;
    return [f.className!.stringValue, f.level!.integerValue, preview.className!.stringValue, preview.level!.integerValue].join(' ');
  };

  await header.click();
  await dialog.getByRole('textbox', { name: /Рівень/ }).fill('5');
  await dialog.getByRole('button', { name: 'Зберегти' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Паладин рів. 5 · Редагувати лист')).toBeVisible();
  await expect.poll(meta).toBe('Паладин 5 Паладин 5');

  // Offline: visible at once, synced later; both documents change together.
  await context.setOffline(true);
  await header.click();
  await dialog.getByRole('textbox', { name: /Клас/ }).fill('Жрець');
  await dialog.getByRole('button', { name: 'Зберегти' }).click();
  await expect(page.getByText('Жрець рів. 5 · Редагувати лист')).toBeVisible();
  await context.setOffline(false);
  await expect.poll(meta, { timeout: 15_000 }).toBe('Жрець 5 Жрець 5');

  // «Гра»: the header is not a button.
  await page.getByRole('button', { name: 'Гра' }).click();
  await expect(header).toHaveCount(0);
});

test('SPD-E1 (SPD-02, 03, 07, 08, 14): old sheet; offline value and reload; sheet and card agree; four tiles fit', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  const id = await newCharacter(page, 'Арін');
  // A sheet made before 0.5 has no speed block.
  const old = newPublicSheet();
  delete old.system.speed;
  await writeDoc(request, `characters/${id}/sheet/public`, JSON.parse(JSON.stringify(old)));
  await expect(page.getByRole('button', { name: 'Перемістити блок «Швидкість»' })).toBeVisible();
  expect(field(await readDoc(request, `characters/${id}/sheet/public`), ['system', 'speed'])).toBeUndefined();

  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null);
  await context.setOffline(true);
  await page.getByRole('textbox', { name: 'Швидкість, м' }).fill('7,5');
  await page.getByRole('textbox', { name: 'Швидкість, м' }).press('Enter');
  await page.getByRole('button', { name: 'Гра' }).click();
  await expect(page.getByRole('region', { name: 'Швидкість' })).toContainText('7,5 м');
  // «Бій» on a tablet and the tab on a phone: the write is in the device's queue before the reload.
  await page.waitForTimeout(500);
  await page.reload();
  // The sheet may open in «Збірка» again.
  await page.getByRole('button', { name: 'Гра' }).click();
  await expect(page.getByRole('region', { name: 'Швидкість' })).toContainText('7,5 м');
  await context.setOffline(false);
  await expect
    .poll(async () => {
      const value = (doc: unknown, path: string[]) => JSON.stringify(field(doc as never, path));
      return [
        value(await readDoc(request, `characters/${id}/sheet/public`), ['system', 'speed', 'data', 'value']),
        value(await readDoc(request, `characters/${id}`), ['summary', 'speed']),
      ];
    }, { timeout: 20_000 })
    .toEqual(['{"doubleValue":7.5}', '{"doubleValue":7.5}']);

  // The whole row of a new sheet, with long values.
  const fresh = newPublicSheet();
  fresh.system.speed!.data.value = 7.5;
  fresh.system.ac.data.value = 18;
  fresh.system.initiativeBonus.data.value = 12;
  fresh.system.passivePerception.data.value = 23;
  await writeDoc(request, `characters/${id}/sheet/public`, JSON.parse(JSON.stringify(fresh)));
  const tiles = ['КЗ', 'Ініціатива', 'Пас. уваж.', 'Швидкість'].map((name) => page.getByRole('region', { name, exact: true }));
  await expect(tiles[2]!).toContainText('23');
  const boxes = await settledBoxes(page, tiles);
  expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1);
  for (const x of tiles) {
    expect(await x.evaluate((el) => [el, ...el.querySelectorAll('*')].every((n) => n.scrollWidth <= Math.max(n.clientWidth, el.clientWidth)))).toBe(true);
  }
});
