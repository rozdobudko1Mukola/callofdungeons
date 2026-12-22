import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { newPublicSheet } from '../src/domain/sheet';
import { type Plain, readDoc, signUp, uniqueCode, uniqueId, waitForServiceWorker, writeDoc } from './emulator';

// 0.10-sheet: saves in a new sheet (269), the one-row grid (270), no weight unit (271).
// SHOTS=<dir> saves screenshots.
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.png` });
};

const NEW_ROWS = 24;
const skills = (page: Page) => page.getByRole('region', { name: 'Навички й рятунки' });
const abilities = (page: Page) => page.getByRole('region', { name: 'Характеристики' });

async function newCharacter(page: Page) {
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Нір');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Нір' })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

/** Items of «Навички й рятунки» on the server: name, mark, value. */
async function storedItems(request: APIRequestContext, id: string) {
  const doc = await readDoc(request, `characters/${id}/sheet/public`);
  if (!doc) return null;
  const blocks = (doc.fields as any).tabs.mapValue.fields.skills.mapValue.fields.blocks.mapValue.fields;
  const items = (Object.values(blocks)[0] as any).mapValue.fields.data.mapValue.fields.items.arrayValue.values as any[];
  return items.map((v) => {
    const f = v.mapValue.fields;
    return `${f.name.stringValue}|${f.mark?.stringValue ?? '#'}|${f.value?.stringValue ?? ''}`;
  });
}

/** Rows of the grid by their top edge, and texts wider than their cell or cells out of the block. */
const gridLook = (page: Page) =>
  abilities(page)
    .getByRole('listitem')
    .evaluateAll((cells) => {
      if (cells.length === 0) return { rows: 0, cut: [] };
      const boxes = cells.map((c) => c.getBoundingClientRect());
      const block = cells[0]!.closest('section, [role="region"]')!.getBoundingClientRect();
      const cut: string[] = [];
      cells.forEach((cell, i) => {
        const box = boxes[i]!;
        if (box.left < block.left || box.right > block.right + 0.5) cut.push(`cell ${i} out of the block`);
        for (const text of cell.children) {
          const range = document.createRange();
          range.selectNodeContents(text);
          const t = range.getBoundingClientRect();
          if (t.left < box.left - 1 || t.right > box.right + 1) cut.push(`${text.textContent} in cell ${i}`);
        }
      });
      return { rows: new Set(boxes.map((r) => Math.round(r.top))).size, cut };
    });

const sizesOf = (project: string) =>
  project === 'phone'
    ? [
        { width: 390, height: 844 },
        { width: 360, height: 740 },
      ]
    : [
        { width: 1024, height: 768 },
        { width: 768, height: 1024 },
        { width: 1280, height: 800 },
      ];

test('SAV-01, SAV-04, SAV-05, SAV-06: 24 rows also offline; a save row is marked, deleted and brought back; the same on another device', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Олег');
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();
  await waitForServiceWorker(page);
  await context.setOffline(true);
  const id = await newCharacter(page);
  await page.reload();
  await page.getByRole('tab', { name: 'Навички' }).click();
  await expect(skills(page).getByRole('heading', { level: 3 })).toHaveText(['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР']);
  await context.setOffline(false);
  await expect.poll(async () => (await storedItems(request, id))?.length, { timeout: 20_000 }).toBe(NEW_ROWS + 6);
  const fresh = (await storedItems(request, id))!;
  expect(fresh.slice(0, 3)).toEqual(['СИЛ|#|', 'РЯТУНОК СИЛ|none|', 'Атлетика|none|']);
  expect(fresh.filter((r) => r.endsWith('|none|'))).toHaveLength(NEW_ROWS);

  const build = page.getByRole('button', { name: 'Збірка', exact: true });
  if ((await build.getAttribute('aria-pressed')) !== 'true') await build.click();
  await skills(page).getByRole('button', { name: 'РЯТУНОК ІНТ: без володіння' }).click();
  await skills(page).getByRole('textbox', { name: 'РЯТУНОК ІНТ, число' }).fill('+7');
  await skills(page).getByRole('textbox', { name: 'РЯТУНОК ІНТ, число' }).press('Enter');
  const changed = fresh.map((r) => (r.startsWith('РЯТУНОК ІНТ') ? 'РЯТУНОК ІНТ|proficient|+7' : r));
  await expect.poll(() => storedItems(request, id)).toEqual(changed);
  await skills(page).getByRole('button', { name: 'Дії: РЯТУНОК ІНТ' }).click();
  await page.getByRole('dialog', { name: 'РЯТУНОК ІНТ' }).getByRole('button', { name: 'Видалити' }).click();
  await expect.poll(async () => (await storedItems(request, id))!.length).toBe(NEW_ROWS + 5);
  await page.getByRole('button', { name: 'Повернути' }).click();
  await expect.poll(() => storedItems(request, id)).toEqual(changed);

  await page.getByRole('button', { name: 'Гра', exact: true }).click();
  await shot(page, 'saves');
  await skills(page).getByRole('button', { name: 'Згорнути Навички й рятунки' }).click();
  await expect(skills(page)).toContainText('Навички й рятунки · 24');
});

test('GR-01, GR-02, GR-03, GR-06: six short cells in one row at every width; a long value or «Збірка» — 3 per row', async ({
  page,
  request,
  baseURL,
}, info) => {
  await signUp(page, request, baseURL!, 'Олег');
  const id = await newCharacter(page);
  const sizes = sizesOf(info.project.name);
  await page.setViewportSize(sizes[0]!);
  expect((await gridLook(page)).rows).toBe(2);
  const small = await abilities(page)
    .locator('input')
    .evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 43.5).length);
  expect(small).toBe(0);

  await page.getByRole('button', { name: 'Гра', exact: true }).click();
  await expect.poll(() => readDoc(request, `characters/${id}/sheet/public`)).not.toBeNull();
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect.poll(() => gridLook(page)).toEqual({ rows: 1, cut: [] });
    await shot(page, 'grid-empty');
  }

  const pub = newPublicSheet();
  const grid = Object.values(pub.tabs.combat!.blocks).find((b) => b.type === 'grid')!;
  const { cells } = grid.data as { cells: { name: string; value: string; note: string }[] };
  for (const c of cells) Object.assign(c, { value: '+10', note: '20' });
  const write = () => writeDoc(request, `characters/${id}/sheet/public`, JSON.parse(JSON.stringify(pub)) as Record<string, Plain>);
  await write();
  await expect(abilities(page).getByText('+10')).toHaveCount(6);
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect.poll(() => gridLook(page)).toEqual({ rows: 1, cut: [] });
    await shot(page, 'grid-full');
  }

  cells[0]!.value = '16 (+3)';
  await write();
  await expect(abilities(page).getByText('16 (+3)')).toBeVisible();
  expect((await gridLook(page)).rows).toBe(2);
});

test('GR-05, WU-01, WU-02: the master sees the same row; the settings have no weight, a stored «lb» stays', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.goto('/campaigns');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Відстань у метрах. Змінити можна пізніше в налаштуваннях кампанії')).toBeVisible();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Копальні' })).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const unit = async () => ((await readDoc(request, `campaigns/${campaignId}`))?.fields as any)?.settings.mapValue.fields.weightUnit.stringValue;
  await expect.poll(unit).toBe('kg');

  const [player, ch, now] = [uniqueId('pl'), uniqueId('ch'), new Date()];
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: player,
    characterCode: uniqueCode(),
    campaignId,
    unlinkReason: null,
    name: 'Лія',
    className: '',
    level: 3,
    race: '',
    summary: { hp: 0, hpMax: 0, ac: 0, passivePerception: 0, initiativeBonus: 0 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `characters/${ch}/sheet/public`, JSON.parse(JSON.stringify(newPublicSheet())) as Record<string, Plain>);
  await writeDoc(request, `memberships/${campaignId}_${player}`, {
    campaignId,
    uid: player,
    role: 'player',
    displayName: 'Оля',
    characterId: ch,
    joinedAt: now,
    lastSeenAt: now,
  });
  await page.getByRole('link', { name: /^Лія/ }).click();
  await expect(page.getByText('лише читання')).toBeVisible();
  await expect.poll(() => gridLook(page)).toEqual({ rows: 1, cut: [] });

  await writeDoc(request, `campaigns/${campaignId}`, { settings: { weightUnit: 'lb' } }, ['settings.weightUnit']);
  await page.goto(`/campaigns/${campaignId}/settings`);
  await expect(page.getByRole('button', { name: 'фути' })).toBeVisible();
  await expect(page.getByText('Вага')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'фунти' })).toHaveCount(0);
  await shot(page, 'settings');
  await page.getByRole('textbox', { name: /^Назва/ }).fill('Копальні 2');
  await page.getByRole('textbox', { name: /^Назва/ }).blur();
  await expect
    .poll(async () => ((await readDoc(request, `campaigns/${campaignId}`))?.fields as any)?.name.stringValue)
    .toBe('Копальні 2');
  expect(await unit()).toBe('lb');
});
