// «Взяти готового» (0.10, tasks/0.10-ready-characters.md): LP-08…LP-11, RC-04, RC-06…RC-09.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { readDoc, signUp, waitForServiceWorker } from './emulator';

const HEROES = [
  { id: 'ratybor', name: 'Ратибор Незламний', take: 'Взяти Ратибора' },
  { id: 'dornar', name: "Дорнар Кам'яна Клятва", take: 'Взяти Дорнара' },
  { id: 'aeliria', name: "Аелірія Зоряне Полум'я", take: 'Взяти Аелірію' },
  { id: 'mirko', name: 'Мірко Тиха Тінь', take: 'Взяти Мірка' },
];
type Hero = (typeof HEROES)[number];

async function approved(id: string) {
  const file = JSON.parse(await readFile('docs/data/ready-characters.json', 'utf8')) as {
    characters: { id: string; character: Record<string, unknown>; public: unknown }[];
  };
  return file.characters.find((c) => c.id === id)!;
}

/** Plain value of a Firestore REST field. */
function plain(v: any): unknown {
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, plain(x)]));
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(plain);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}
const stored = async (request: APIRequestContext, path: string) => {
  const doc = await readDoc(request, path);
  return doc && (plain({ mapValue: { fields: doc.fields } }) as Record<string, any>);
};

async function take(page: Page, hero: Hero) {
  await page.goto('/characters');
  await page.getByRole('button', { name: 'Взяти готового' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Готові персонажі' })).toBeVisible();
  await page.getByText(hero.name, { exact: true }).click();
  await page.getByRole('button', { name: hero.take }).click();
  await expect(page.getByText('Персонажа взято. Код для майстра в меню листа ≡')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: hero.name })).toBeVisible();
  return page.url().split('/').at(-1)!;
}

const noSideScroll = (page: Page) =>
  page.evaluate(() => {
    const wide = [...document.querySelectorAll('body *')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.right > window.innerWidth + 1 && !e.closest('[role=tablist]') && !e.closest('.visually-hidden');
    });
    return [document.documentElement.scrollWidth <= window.innerWidth, wide.slice(0, 3).map((e) => e.textContent?.slice(0, 40))];
  });

const cards = (page: Page) => page.getByRole('main').getByRole('link');

test('LP-08, LP-09, RC-04: from the empty list and the full one; all four: own code, no campaign, the approved sheet, «Гра»', async ({
  page,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Олег');
  await expect(page.getByText('Створіть свого, візьміть готового й одразу грайте або відновіть персонажа з копії файлом')).toBeVisible();
  const codes = new Set<string>();
  for (const hero of HEROES) {
    const id = await take(page, hero);
    await expect(page.getByRole('button', { name: 'Гра', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => stored(request, `characters/${id}`)).not.toBeNull();
    const data = await approved(hero.id);
    const character = (await stored(request, `characters/${id}`))!;
    expect(character).toMatchObject({ ...data.character, campaignId: null });
    codes.add(character.characterCode);
    expect(await stored(request, `characterCodes/${character.characterCode}`)).toMatchObject({ characterId: id, campaignId: null });
    expect(await stored(request, `characters/${id}/sheet/public`)).toEqual(data.public);
    expect(await readDoc(request, `characters/${id}/sheet/private`)).toBeNull();
  }
  expect(codes.size).toBe(4);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: HEROES[3]!.name })).toBeVisible();
  await expect(page.getByText('Персонажа взято.')).toHaveCount(0);
  await page.goto('/characters');
  await expect(cards(page)).toHaveCount(4);
});

test('LP-10: offline, never opened before: taken, restart, network on: on the server; the app killed at the press: whole or none', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Марта');
  await waitForServiceWorker(page);
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible(); // the list has been here once
  await context.setOffline(true);
  const id = await take(page, HEROES[2]!);
  await page.goto('/characters');
  await expect(cards(page)).toHaveCount(1);
  await page.reload();
  await expect(cards(page)).toHaveCount(1);
  await context.setOffline(false);
  await expect.poll(() => stored(request, `characters/${id}/sheet/public`), { timeout: 15_000 }).toEqual((await approved('aeliria')).public);

  await page.goto('/characters/ready?hero=ratybor');
  await page.getByRole('button', { name: 'Взяти Ратибора' }).click({ noWaitAfter: true });
  await page.close();
  const second = await context.newPage();
  await second.goto('/characters');
  await expect(second.getByRole('link', { name: /^Аелірія/ })).toBeVisible();
  // Whole or none: a listed character has its sheet.
  const taken = second.getByRole('link', { name: /^Ратибор/ });
  await second.waitForTimeout(1500);
  if ((await taken.count()) > 0) {
    await taken.click();
    await expect(second.getByRole('region', { name: 'Характеристики' })).toContainText('+4');
  }
});

test('LP-11: the same one twice, one deleted: the other is unchanged', async ({ page, request, baseURL }) => {
  await signUp(page, request, baseURL!, 'Ірина');
  const first = await take(page, HEROES[3]!);
  const second = await take(page, HEROES[3]!);
  expect(second).not.toBe(first);
  await page.getByRole('button', { name: 'Меню листа' }).click();
  await page.getByRole('dialog', { name: HEROES[3]!.name }).getByRole('button', { name: /^Видалити персонажа/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Видалити/ }).click();
  await expect(page).toHaveURL(/\/characters$/);
  await expect(cards(page)).toHaveCount(1);
  await expect.poll(() => readDoc(request, `characters/${second}`)).toBeNull();
  expect(await stored(request, `characters/${first}/sheet/public`)).toEqual((await approved('mirko')).public);
});

test('RC-06, RC-07, RC-08: a copy restores the same sheet; the master sees every block; a stranger sees nothing', async ({
  page,
  request,
  baseURL,
  browser,
}, info) => {
  await signUp(page, request, baseURL!, 'Богдан');
  const id = await take(page, HEROES[1]!);
  await page.getByRole('button', { name: 'Меню листа' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('dialog', { name: HEROES[1]!.name }).getByRole('button', { name: /Зберегти копію/ }).click();
  const path = info.outputPath('dornar.json');
  await (await download).saveAs(path);
  await page.goto('/characters/restore');
  await page.getByTestId('restore-file').setInputFiles({ name: 'dornar.json', mimeType: 'application/json', buffer: await readFile(path) });
  await page.getByRole('button', { name: 'Створити', exact: true }).click();
  await expect(cards(page)).toHaveCount(2);
  const hrefs = await cards(page).evaluateAll((links) => links.map((a) => a.getAttribute('href')!.split('/').at(-1)!));
  const copy = hrefs.find((x) => x !== id)!;
  await expect.poll(() => stored(request, `characters/${copy}/sheet/public`)).toEqual((await approved('dornar')).public);

  // Another account: the sheet by its address, then a campaign with the character in it.
  const other = await browser.newContext({ baseURL, viewport: { width: 1180, height: 820 } });
  const master = await other.newPage();
  await signUp(master, request, baseURL!, 'Майстер');
  await master.goto(`/characters/${id}`);
  await expect(master.getByText(HEROES[1]!.name)).toHaveCount(0);
  await master.goto('/campaigns/new');
  await master.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await master.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(master.getByRole('heading', { level: 1, name: 'Копальні' })).toBeVisible();
  const campaign = master.url().split('/').at(-1)!;
  const { characterCode } = (await stored(request, `characters/${id}`))!;
  await master.goto(`/campaigns/${campaign}/players/add`);
  await master.getByRole('textbox', { name: /Код персонажа/ }).fill(characterCode);
  await expect(master.getByRole('group', { name: /^Знайдено: Дорнар/ })).toBeVisible();
  await master.getByRole('button', { name: 'Додати в кампанію' }).click();
  await expect.poll(async () => (await stored(request, `characters/${id}`))!.campaignId).toBe(campaign);
  await master.goto(`/campaigns/${campaign}/characters/${id}`);
  await expect(master.getByRole('heading', { level: 1, name: HEROES[1]!.name })).toBeVisible();
  const data = (await approved('dornar')).public as { tabs: Record<string, { title: string; order: number; blocks: Record<string, { title: string }> }> };
  for (const [key, tab] of Object.entries(data.tabs)) {
    if (key !== 'combat') await master.getByRole('tab', { name: tab.title, exact: true }).click();
    for (const block of Object.values(tab.blocks)) {
      await expect(master.getByRole('region', { name: block.title, exact: true }).first()).toBeVisible();
    }
  }
  await other.close();
});

test('RC-09: phone, tablet in both positions, laptop: the list, the choice and the sheet stay inside the screen', async ({
  page,
  request,
  baseURL,
}, info) => {
  await signUp(page, request, baseURL!, 'Ганна');
  const sizes =
    info.project.name === 'phone'
      ? [{ width: 360, height: 640 }, { width: 390, height: 844 }]
      : [{ width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }];
  const check = async (name: string) => {
    for (const size of sizes) {
      await page.setViewportSize(size);
      await expect.poll(() => noSideScroll(page), `${name} ${size.width}`).toEqual([true, []]);
      const small = await page
        .getByRole('button')
        .evaluateAll((els) => els.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent));
      expect(small, `${name} ${size.width}`).toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${size.width}.png` });
    }
  };
  await check('empty');
  await page.getByRole('button', { name: 'Взяти готового' }).click();
  await page.getByText(HEROES[2]!.name, { exact: true }).click();
  await check('pick');
  // Every card can be reached above the pinned button.
  await page.setViewportSize(sizes[0]!);
  await page.getByText(HEROES[3]!.name, { exact: true }).scrollIntoViewIfNeeded();
  await page.getByText(HEROES[3]!.name, { exact: true }).click();
  await expect(page.getByRole('radio', { name: new RegExp(`^${HEROES[3]!.name}`) })).toBeChecked();
  for (const hero of HEROES) {
    await take(page, hero);
    for (const tab of await page.getByRole('tab').all()) {
      await tab.click();
      await check(`sheet-${hero.id}-${(await tab.textContent())!}`);
    }
  }
  await page.goto('/characters');
  await expect(cards(page)).toHaveCount(4);
  await check('list');
});
