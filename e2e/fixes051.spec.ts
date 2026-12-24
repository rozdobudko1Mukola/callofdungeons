import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { newCombatData } from '../src/domain/combat';
import { newPublicSheet } from '../src/domain/sheet';
import { deleteDoc, signUp, uniqueCode, uniqueId, writeDoc } from './emulator';
import { settledBoxes } from './settle';

// 0.5.1 fixes (decisions 219–222; docs/tasks/0.5.1-fixes.md). Window sizes are
// set in the tests, so one project is enough. SHOTS=<dir> saves screenshots.

const PHONE = { width: 390, height: 844 };
const TABLET = { width: 768, height: 1024 };
const DESKTOP = { width: 1280, height: 800 };
const SIZES = [DESKTOP, TABLET, PHONE];

// oxlint-disable-next-line no-empty-pattern -- Playwright takes only a destructured first argument.
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'tablet', 'sets its own window sizes');
});

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.png` });
};

const box = async (l: Locator) => (await l.boundingBox())!;
const pageScrolls = (page: Page) =>
  page.evaluate(() => {
    const d = document.documentElement;
    return d.scrollHeight > d.clientHeight || d.scrollWidth > d.clientWidth;
  });

async function newCampaign(page: Page) {
  await page.goto('/campaigns');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  return page.url().split('/').at(-1)!;
}

type Summary = { hp: number; hpMax: number; speed: number | null };

async function addPlayer(request: APIRequestContext, campaignId: string, name: string, summary: Summary, temp = 0) {
  const uid = uniqueId('playerF');
  const ch = uniqueId('chF');
  const now = new Date();
  const full = { ac: 16, passivePerception: 13, initiativeBonus: 2, ...summary };
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: uid,
    characterCode: uniqueCode(),
    campaignId,
    unlinkReason: null,
    name,
    className: 'Паладин',
    level: 3,
    race: '',
    summary: full,
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  const sheet = JSON.parse(JSON.stringify(newPublicSheet()));
  sheet.system.hp.data = { ...sheet.system.hp.data, current: summary.hp, max: summary.hpMax, temp };
  await writeDoc(request, `characters/${ch}/sheet/public`, sheet);
  await writeDoc(request, `memberships/${campaignId}_${uid}`, {
    campaignId,
    uid,
    role: 'player',
    displayName: name,
    characterId: ch,
    joinedAt: now,
    lastSeenAt: now,
  });
  return {
    uid,
    ch,
    setSummary: (s: Summary) =>
      writeDoc(request, `characters/${ch}`, { summary: { ...full, ...s }, lastChangedAt: new Date() }, ['summary', 'lastChangedAt']),
    setTemp: (n: number) => writeDoc(request, `characters/${ch}/sheet/public`, { system: { hp: { data: { temp: n } } } }, ['system.hp.data.temp']),
  };
}

/** The frame of an empty state against the window: 24 px margins from 768 px, the buttons in one row. */
async function checkEmpty(page: Page, title: string, buttons: string[]) {
  const frame = page.getByRole('region', { name: title });
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await expect(frame).toBeVisible();
    const wide = size.width >= 768;
    const [f, ...bs] = await settledBoxes(page, [frame, ...buttons.map((name) => frame.getByRole('button', { name }))]);
    expect(f!.x).toBe(wide ? 24 : 16);
    expect(f!.width).toBe(size.width - (wide ? 48 : 32));
    if (wide) {
      expect(new Set(bs.map((b) => b.y)).size).toBe(1);
      for (const b of bs) expect(b.width).toBeLessThan(320);
      const mid = (bs[0]!.x + bs.at(-1)!.x + bs.at(-1)!.width) / 2;
      expect(Math.abs(mid - size.width / 2)).toBeLessThan(2);
    } else {
      expect(new Set(bs.map((b) => b.x)).size).toBe(1);
      for (const b of bs) expect(b.width).toBeGreaterThan(280);
    }
    expect(await pageScrolls(page)).toBe(false);
  }
}

test('FX5-01, FX5-02, FX5-03 (219): empty screens fill the width on tablet and desktop, the phone as before', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await checkEmpty(page, 'Персонажів ще немає', ['Створити персонажа', 'Взяти готового', 'Відновити з файлу']);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await shot(page, 'empty-characters');
  }
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await checkEmpty(page, 'Кампаній ще немає', ['Створити кампанію', 'Відновити кампанію з файлу']);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await shot(page, 'empty-campaigns');
  }
  await newCampaign(page);
  await checkEmpty(page, 'Гравців ще немає', ['Додати персонажа']);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await shot(page, 'empty-dashboard');
  }
  await page.setViewportSize(DESKTOP);
  await context.setOffline(true);
  await expect(page.getByRole('button', { name: 'Додати персонажа' })).toBeDisabled();
  await expect(page.getByText('Немає мережі.')).toBeVisible();
});

/** Lines (top edges) of the two groups of values and whether anything leaves the card. */
const values = (card: Locator) =>
  card.evaluate((a) => {
    const c = a.getBoundingClientRect();
    const [hp, rest] = [...a.querySelector('[class*="bottom"]')!.children].map((e) => e.getBoundingClientRect());
    const inside = [...a.querySelectorAll('*')].every((e) => {
      const r = e.getBoundingClientRect();
      return r.left >= c.left - 0.5 && r.right <= c.right + 0.5;
    });
    return { oneLine: Math.abs(hp!.bottom - rest!.bottom) < 2, wholeBelow: rest!.top >= hp!.bottom - 1, inside };
  });

for (const part of ['desktop and tablet', 'phone'] as const)
  test(`FX5-04, FX5-05, FX5-06 (220), ${part}: values in one line while they fit, else the second group below; a change keeps the height`, async ({
  page,
  request,
  baseURL,
}) => {
  await page.setViewportSize(part === 'phone' ? PHONE : DESKTOP);
  await signUp(page, request, baseURL!, 'Мукола');
  const campaignId = await newCampaign(page);
  const arin = await addPlayer(request, campaignId, 'Арін', { hp: 40, hpMax: 40, speed: 9 });
  await addPlayer(request, campaignId, 'Борін', { hp: 100, hpMax: 100, speed: 7.5 });
  await addPlayer(request, campaignId, 'Віра', { hp: 0, hpMax: 100, speed: 7.5 });
  const card = (name: string) => page.getByRole('link', { name: new RegExp(`^${name}, `) });
  await expect(card('Віра')).toBeVisible();
  await expect(card('Борін')).toBeVisible();
  // The highlight of the new cards is over before the heights are measured.
  await expect(page.getByText('· щойно змінилось')).toHaveCount(0, { timeout: 8_000 });

  let hp = 39;
  const choose = async (layout: string) => {
    await page.getByRole('button', { name: 'Розкладка карток' }).click();
    await page.getByRole('radio', { name: layout }).click();
  };
  const check = async (tag: string) => {
    for (const name of ['Арін', 'Борін', 'Віра']) expect((await values(card(name))).inside, `${tag} ${name}`).toBe(true);
    // Heights to 0.005 px: a box is a float (96 or 95.99998), the smallest step of the layout is 1/64 px.
    const before = (await box(card('Арін'))).height;
    await arin.setSummary({ hp: --hp, hpMax: 40, speed: 9 });
    const label = card('Арін').getByText('· щойно змінилось');
    await expect(label).toBeVisible();
    expect((await box(card('Арін'))).height, tag).toBeCloseTo(before, 2);
    expect((await values(card('Арін'))).inside, `${tag} lit`).toBe(true);
    await shot(page, tag);
    await expect(label).toHaveCount(0, { timeout: 8_000 });
    expect((await box(card('Арін'))).height, tag).toBeCloseTo(before, 2);
  };
  if (part !== 'phone') {
    expect(await values(card('Арін'))).toEqual({ oneLine: true, wholeBelow: false, inside: true });
    await check('cards-grid');
    await page.setViewportSize(TABLET);
    await check('cards-grid');
    for (const name of ['Арін', 'Борін', 'Віра']) expect(await values(card(name))).toMatchObject({ oneLine: false, wholeBelow: true });
    return;
  }
  await check('cards-column');
  await choose('Сітка');
  await check('cards-grid');
  for (const name of ['Арін', 'Борін', 'Віра']) expect(await values(card(name))).toMatchObject({ oneLine: false, wholeBelow: true });
});

async function combatWithNpcs(page: Page, request: APIRequestContext, phase: 'active' | 'prep', temp = 0) {
  const campaignId = await newCampaign(page);
  const arin = await addPlayer(request, campaignId, 'Арін', { hp: 24, hpMax: 31, speed: 9 }, temp);
  await expect(page.getByRole('link', { name: /^Арін, / })).toBeVisible();
  const data = JSON.parse(JSON.stringify(newCombatData([{ uid: arin.uid }], phase === 'prep' ? 'prep' : undefined)));
  for (let i = 1; i <= 6; i++) {
    data.participants[`n${i}`] = {
      kind: 'npc',
      order: 10 + i,
      initiative: 20 - i,
      name: `Гоблін ${i}`,
      hp: 7,
      hpMax: 7,
      ac: 15,
      conditions: { items: [], exhaustion: 0 },
      notes: '',
      group: null,
      groupIndex: null,
    };
  }
  await writeDoc(request, `campaigns/${campaignId}/combat/current`, data);
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бій' }).click();
  return { campaignId, arin };
}

test('FX5-07, FX5-09 (221): «+ Додати» in the header left of the sort, every ⋮ can be pressed, «Повернути» covers no button', async ({
  page,
  request,
  baseURL,
}) => {
  await page.setViewportSize(DESKTOP);
  await signUp(page, request, baseURL!, 'Мукола');
  await combatWithNpcs(page, request, 'active');
  const cards = page.getByTestId('queue-card');
  await expect(cards).toHaveCount(7);
  const add = page.getByRole('banner').getByRole('button', { name: 'Додати в бій' });
  const pressAllMenus = async () => {
    for (const menu of await cards.getByRole('button', { name: /^Меню: / }).all()) {
      // `trial` fails when another element would take the press.
      await menu.click({ trial: true, timeout: 3_000 });
    }
  };
  for (const [i, size] of [DESKTOP, TABLET].entries()) {
    await page.setViewportSize(size);
    await expect(page.getByRole('button', { name: 'Додати в бій' })).toHaveCount(1);
    const [a, s, e] = await settledBoxes(page, [
      add,
      page.getByRole('button', { name: 'Сортувати за ініціативою' }),
      page.getByRole('button', { name: 'Завершити бій' }),
    ]);
    expect(a!.x + a!.width).toBeLessThanOrEqual(s!.x);
    expect(e!.x + e!.width).toBeLessThanOrEqual(size.width);
    expect(a!.height).toBeGreaterThanOrEqual(44);
    await pressAllMenus();
    await shot(page, 'combat');

    await page.getByRole('button', { name: `Меню: Гоблін ${i + 1}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Прибрати з бою' }).click();
    await expect(page.getByRole('button', { name: 'Повернути' })).toBeVisible();
    await expect(cards).toHaveCount(6);
    await shot(page, 'combat-undo');
    await pressAllMenus();
    await page.getByRole('button', { name: 'Повернути' }).click();
    await expect(cards).toHaveCount(7);
    await expect(page.getByRole('button', { name: 'Повернути' })).toHaveCount(0);
  }
  await page.setViewportSize(PHONE);
  await expect(add).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Додати в бій' })).toHaveCount(1);
  await shot(page, 'combat');
});

test('FX5-08, FX5-09 (221): preparation — «+ Додати» in the header opens «Додати в бій»; before «Підготувати бій» there is none', async ({
  page,
  request,
  baseURL,
}) => {
  await page.setViewportSize(DESKTOP);
  await signUp(page, request, baseURL!, 'Мукола');
  const { campaignId } = await combatWithNpcs(page, request, 'prep');
  const add = page.getByRole('banner').getByRole('button', { name: 'Додати в бій' });
  for (const [i, size] of [DESKTOP, TABLET].entries()) {
    await page.setViewportSize(size);
    await expect(page.getByTestId('who-card')).toHaveCount(7);
    await expect(page.getByRole('button', { name: 'Додати в бій' })).toHaveCount(1);
    await shot(page, 'prep');
    await add.click();
    await expect(page.getByRole('dialog', { name: 'Додати в бій' }).getByRole('button', { name: 'Створити НПС або монстра' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: new RegExp(`^Гоблін ${i + 1}, `) }).click();
    await page.getByRole('button', { name: 'Прибрати з бою' }).click();
    const undo = page.getByRole('button', { name: 'Повернути' });
    await expect(undo).toBeVisible();
    await expect(page.getByTestId('who-card')).toHaveCount(6);
    await shot(page, 'prep-undo');
    for (const c of await page.getByTestId('who-card').getByRole('button').all()) await c.click({ trial: true, timeout: 3_000 });
    await undo.click();
    await expect(page.getByTestId('who-card')).toHaveCount(7);
  }
  await deleteDoc(request, `campaigns/${campaignId}/combat/current`);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await expect(page.getByRole('heading', { name: 'Бою немає' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Додати в бій' })).toHaveCount(0);
  }
});

test('FX5-10, FX5-11, FX5-12, FX5-13 (222): temporary HP in the queue, live, kept offline; a removed player leaves no error', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await page.setViewportSize(DESKTOP);
  await signUp(page, request, baseURL!, 'Мукола');
  const { campaignId, arin } = await combatWithNpcs(page, request, 'active', 5);
  const card = page.getByTestId('queue-card').filter({ hasText: 'Арін' });
  await expect(card).toContainText('ХП 24 / 31 +5');
  await expect(card.getByRole('button', { name: /ХП 24 \/ 31, тимчасові ХП: 5, КЗ 16/ })).toBeVisible();
  await expect(card.getByRole('button', { name: /тимчасові/ }).locator('i')).toHaveAttribute('style', 'width: 77%;');
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await shot(page, 'temp-hp');
  }
  await context.setOffline(true);
  await expect(page.getByText('Немає мережі.')).toBeVisible();
  await expect(card).toContainText('ХП 24 / 31 +5');
  await context.setOffline(false);
  await arin.setTemp(2);
  await expect(card).toContainText('ХП 24 / 31 +2', { timeout: 15_000 });
  await arin.setTemp(0);
  await expect(card).not.toContainText('+');

  // Removed from the campaign: the character is unlinked, the membership gone.
  await arin.setTemp(4);
  await expect(card).toContainText('+4');
  await writeDoc(request, `characters/${arin.ch}`, { campaignId: null, unlinkReason: 'removed' }, ['campaignId', 'unlinkReason']);
  await deleteDoc(request, `memberships/${campaignId}_${arin.uid}`);
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('queue-card')).toHaveCount(6);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('Не вдалося зберегти зміну.')).toHaveCount(0);
});
