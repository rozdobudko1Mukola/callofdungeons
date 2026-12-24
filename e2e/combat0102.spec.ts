import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { newCombatData } from '../src/domain/combat';
import { newPublicSheet } from '../src/domain/sheet';
import { accountsOf, readDoc, signUp, uniqueCode, uniqueId, writeDoc, type Plain } from './emulator';

// 0.10.2, part A (docs/tasks/0.10.2-break-ui-fixes.md): the queue, the
// preparation, the NPC screen and the dashboard on every width.
// `SHOTS=<folder>` makes screenshots.

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const WIDTHS = [320, 360, 390, 412, 768, 1024, 1280];
const DAY = 86_400_000;

type Hero = { name: string; className: string; level: number; ago?: number; initiative?: number | null };
const HEROES: Hero[] = [
  { name: 'Ратибор Незламний', className: 'Боєць', level: 5 },
  { name: "Дорнар Кам'яна Клятва", className: 'Жрець', level: 5 },
  { name: "Аелірія Зоряне Полум'я", className: 'Чарівниця', level: 5 },
  { name: 'Мірко Тиха Тінь', className: 'Пройдисвіт', level: 5 },
];
const LONG: Hero = { name: 'Севастіана-Аврелія Чорнокнижник-Задунайс', className: 'Чаклунка-паладинка Присяги Відплати', level: 20 };

type Npc = { name: string; initiative: number };

/** A master with these players, and a combat already on the server. */
async function fight(page: Page, request: APIRequestContext, baseURL: string, heroes: Hero[], npcs: Npc[] = [], phase: 'active' | 'prep' = 'active') {
  const uid = (await accountsOf(request, await signUp(page, request, baseURL, 'Майстер')))[0]!.uid;
  const campaignId = uniqueId('c');
  const now = new Date();
  await writeDoc(request, `campaigns/${campaignId}`, {
    name: 'Копальні',
    masterUid: uid,
    createdAt: now,
    schemaVersion: 1,
    settings: { distanceUnit: 'm', weightUnit: 'kg', abilityNames: ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР'], conditions: [] },
  });
  const member = (id: string, role: string, characterId: string | null, ago = 0) =>
    writeDoc(request, `memberships/${campaignId}_${id}`, {
      campaignId,
      uid: id,
      role,
      displayName: role === 'master' ? 'Майстер' : 'Оля',
      characterId,
      joinedAt: now,
      lastSeenAt: new Date(Date.now() - ago),
    });
  await member(uid, 'master', null);
  const uids: string[] = [];
  for (const h of heroes) {
    const p = uniqueId('p');
    const c = uniqueId('h');
    uids.push(p);
    await writeDoc(request, `characters/${c}`, {
      ownerUid: p,
      characterCode: uniqueCode(),
      campaignId,
      unlinkReason: null,
      name: h.name,
      className: h.className,
      level: h.level,
      race: '',
      summary: { hp: 30, hpMax: 44, ac: 19, passivePerception: 13, initiativeBonus: 2 },
      lastChangedAt: now,
      createdAt: now,
      schemaVersion: 1,
    });
    await writeDoc(request, `characters/${c}/sheet/public`, JSON.parse(JSON.stringify(newPublicSheet())));
    await member(p, 'player', c, h.ago);
  }
  const combat = JSON.parse(JSON.stringify(newCombatData(uids.map((u) => ({ uid: u })), phase))) as { participants: Record<string, Record<string, Plain>> };
  heroes.forEach((h, i) => (combat.participants[`p_${uids[i]}`]!.initiative = h.initiative ?? null));
  npcs.forEach((n, i) => {
    combat.participants[`npc${i}`] = {
      kind: 'npc',
      order: heroes.length + i + 1,
      hp: 7,
      hpMax: 7,
      ac: 15,
      conditions: { items: [], exhaustion: 0 },
      notes: '',
      group: null,
      groupIndex: null,
      ...n,
    };
  });
  await writeDoc(request, `campaigns/${campaignId}/combat/current`, combat);
  return { campaignId, uids };
}

const participants = async (request: APIRequestContext, campaignId: string) =>
  (await readDoc(request, `campaigns/${campaignId}/combat/current`))!.fields as unknown as {
    participants: { mapValue: { fields: Record<string, { mapValue: { fields: Record<string, { stringValue?: string; integerValue?: string }> } }> } };
  };

/** Parts of the first lines of the cards that lie over each other or go out of the card. */
const collisions = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[class*="_r1_"], [class*="_whoTop_"], [class*="_top_"]')].flatMap((row) => {
      const edge = row.getBoundingClientRect().right;
      const parts = [...row.querySelectorAll('[class*="_nm_"], [class*="_name_"], [class*="_lvl_"], [class*="_tag_"], [class*="_status_"]')]
        .map((e) => ({ text: e.textContent, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0);
      // The class is seen with a few letters or not at all.
      const cls = row.querySelector('[class*="_cls_"]')?.getBoundingClientRect();
      const word = row.querySelector('[class*="_cls_"] > span')?.getBoundingClientRect();
      if (cls && word && word.top < cls.bottom - 1 && word.right > cls.right + 1) return [`${row.textContent}: a sliver of the class`];
      // The name is cut only when the class has already given way (decision 133).
      const name = row.querySelector<HTMLElement>('[class*="_nm_"], [class*="_name_"]');
      if (name && cls && word && cls.width > 0 && word.top < cls.bottom - 1) {
        // Even a part of a pixel gives «…»: compare with the width it would like to have.
        const box = name.getBoundingClientRect();
        name.style.flexShrink = '0';
        const whole = name.getBoundingClientRect().width;
        name.style.flexShrink = '';
        const oneLine = (box.top + box.bottom) / 2 > cls.top;
        if (oneLine && box.width < whole - 0.005) return [`${row.textContent}: the name is cut before the class`];
      }
      return parts.flatMap((a, i) => [
        ...(a.r.right > edge + 0.5 ? [`${row.textContent}: «${a.text}» out by ${Math.round(a.r.right - edge)}`] : []),
        ...parts
          .slice(i + 1)
          .filter((b) => a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 0.5 && b.r.top < a.r.bottom - 0.5)
          .map((b) => `${row.textContent}: «${a.text}» over «${b.text}»`),
      ]);
    }),
  );

/** Polled: a new width may be another layout (two columns), drawn anew a moment after the resize. */
const tidy = (page: Page, message: string) => expect.poll(() => collisions(page), { message }).toEqual([]);

test.skip(({ isMobile, viewport }) => !isMobile || viewport!.width > 600, 'sets its own widths');

test('TURN-01, TURN-02, TURN-04: the turn of each ready-made character, every width, on line and long offline', async ({ page, request, baseURL }) => {
  test.setTimeout(90_000);
  const heroes = [...HEROES, ...HEROES.map((h) => ({ ...h, ago: 40 * DAY })), LONG, { ...LONG, ago: 40 * DAY }];
  const { campaignId } = await fight(page, request, baseURL!, heroes);
  await page.goto(`/campaigns/${campaignId}/combat`);
  const cards = page.getByTestId('queue-card');
  for (let turn = 0; turn < heroes.length; turn++) {
    const hero = heroes[turn]!;
    await expect(cards.first()).toContainText(hero.name);
    await expect(cards.first()).toContainText('ХІД');
    await expect(cards.first()).not.toContainText('рів.');
    await expect(cards.last()).toContainText('рів.');
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await tidy(page, `${hero.name} at ${width}`);
      if (turn === 2 || turn === 9) await shot(page, `turn-${turn}-${width}`);
    }
    await page.getByRole('button', { name: 'Наступний хід' }).click();
  }
});

test('TURN-03: offline «Наступний хід» gives the class back to one card and takes it from the next', async ({ page, context, request, baseURL }) => {
  const { campaignId } = await fight(page, request, baseURL!, HEROES.slice(0, 2));
  await page.goto(`/campaigns/${campaignId}/combat`);
  const cards = page.getByTestId('queue-card');
  await expect(cards.first()).toContainText('Ратибор');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Наступний хід' }).click();
  await expect(cards.first()).toContainText('Дорнар');
  await expect(cards.first()).not.toContainText('рів.');
  await expect(cards.last()).toContainText('рів. 5');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await tidy(page, `at ${width}`);
  }
});

test('the level lies over nothing in «Хто буде в бою» and on the dashboard', async ({ page, request, baseURL }) => {
  const heroes = [...HEROES, LONG].flatMap((h) => [h, { ...h, ago: 40 * DAY }]);
  const { campaignId } = await fight(page, request, baseURL!, heroes, [], 'prep');
  for (const [path, ready] of [
    ['', page.getByRole('link', { name: /^Ратибор/ }).first()],
    ['/combat', page.getByTestId('who-card').first()],
  ] as const) {
    await page.goto(`/campaigns/${campaignId}${path}`);
    await expect(ready).toBeVisible();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await tidy(page, `${path || 'dashboard'} at ${width}`);
      await shot(page, `${path ? 'who' : 'dashboard'}-${width}`);
    }
  }
});

const NPCS: Npc[] = [
  ...[1, 2, 3].map((n) => ({ name: `Гоблін-лучник із засідки ${n}`, initiative: -2 })),
  { name: 'Скелет-воїн Чорного Кореня 12', initiative: 4 },
  ...['Гоблін', 'Страж2', '7'].map((name) => ({ name, initiative: 1 })),
];

test('NUM-01, NUM-02, NUM-03, MIN-01: the number of an NPC is seen whole, the initiative has «−»', async ({ page, request, baseURL }) => {
  const { campaignId } = await fight(page, request, baseURL!, [{ ...HEROES[0]!, initiative: -2 }], NPCS);
  await page.goto(`/campaigns/${campaignId}/combat`);
  const cards = page.getByTestId('queue-card');
  await expect(cards).toHaveCount(8);
  // The number stands inside what is seen of the name.
  const numbers = () =>
    page.locator('[class*="_nm_"] [class*="_number_"], h1 [class*="_number_"], h2 [class*="_number_"]').evaluateAll((all) =>
      all.filter((e) => e.checkVisibility()).map((e) => {
        const box = e.closest('[class*="_nm_"], h1, h2')!.getBoundingClientRect();
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.right <= box.right + 0.5 && r.left >= box.left - 0.5 ? e.textContent!.trim() : `cut ${e.textContent}`;
      }),
    );
  await page.getByRole('button', { name: 'Наступний хід' }).click();
  await expect(cards.first()).toContainText('Гоблін-лучник із засідки 1');
  await expect(cards.first()).toContainText('ХІД');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => (await numbers()).slice(0, 4), { message: `at ${width}` }).toEqual(['1', '2', '3', '12']);
    await tidy(page, `at ${width}`);
    await shot(page, `npc-${width}`);
  }
  for (const name of ['Гоблін', 'Страж2', '7']) await expect(cards.getByText(name, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Гоблін-лучник із засідки 2, НПС, Ініціатива −2,/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ініціатива Ратибор Незламний: −2' })).toHaveText(/−2/);

  // The NPC screen on a phone: the number in the header, the name itself is not changed.
  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByRole('button', { name: /^Скелет-воїн/ }).click();
  await expect(page.getByRole('heading', { name: 'Скелет-воїн Чорного Кореня 12' })).toBeVisible();
  await expect.poll(numbers).toEqual(['12']);
  await shot(page, 'npc-screen-390');
  await page.getByRole('button', { name: /Назад/ }).click();
  await page.getByRole('button', { name: /^Гоблін-лучник із засідки 1/ }).click();
  await expect(page.getByText('НПС · ініціатива −2')).toBeVisible();
  const stored = (await participants(request, campaignId)).participants.mapValue.fields;
  expect(stored.npc3!.mapValue.fields.name!.stringValue).toBe('Скелет-воїн Чорного Кореня 12');
});

test('NUM-01, MIN-01: the preparation; «-3» and «−3» are both saved as −3', async ({ page, request, baseURL }) => {
  const { campaignId } = await fight(page, request, baseURL!, [{ ...HEROES[0]!, initiative: -2 }], NPCS.slice(0, 3), 'prep');
  await page.goto(`/campaigns/${campaignId}/combat`);
  await expect(page.getByTestId('who-card')).toHaveCount(4);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    for (const n of ['1', '2', '3']) await expect(page.locator('[class*="_nm_"] [class*="_number_"]').filter({ hasText: n })).toBeInViewport({ ratio: 1 });
    await shot(page, `prep-${width}`);
  }
  await expect(page.getByRole('textbox', { name: 'Ініціатива Ратибор Незламний' })).toHaveValue('−2');
  for (const [who, id, typed] of [
    ['Гоблін-лучник із засідки 1', 'npc0', '-3'],
    ['Гоблін-лучник із засідки 2', 'npc1', '−3'],
  ] as const) {
    const field = page.getByRole('textbox', { name: `Ініціатива ${who}` });
    await field.fill(typed);
    await field.press('Enter');
    await expect
      .poll(async () => (await participants(request, campaignId)).participants.mapValue.fields[id]!.mapValue.fields.initiative!.integerValue)
      .toBe('-3');
    await expect(field).toHaveValue('−3');
  }
});
