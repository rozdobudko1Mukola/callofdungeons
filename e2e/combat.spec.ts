import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { newPublicSheet } from '../src/domain/sheet';
import { appliedStateId } from '../src/domain/combat';
import { readDoc, signUp, uniqueCode, uniqueId, waitForServiceWorker, writeDoc } from './emulator';
import { settledBoxes } from './settle';

// The player's device is played by admin writes on the emulator; the master's
// device reads and writes through the access rules.
async function campaignWithPlayer(page: Page, request: APIRequestContext, baseURL: string) {
  const player = uniqueId('playerC');
  const ch = uniqueId('chC');
  await signUp(page, request, baseURL, 'Мукола');
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const now = new Date();
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: player,
    characterCode: uniqueCode(),
    campaignId,
    unlinkReason: null,
    name: 'Арін',
    className: 'Паладин',
    level: 3,
    race: '',
    summary: { hp: 24, hpMax: 31, ac: 16, passivePerception: 13, initiativeBonus: 2 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `characters/${ch}/sheet/public`, JSON.parse(JSON.stringify(newPublicSheet())));
  await writeDoc(request, `memberships/${campaignId}_${player}`, {
    campaignId,
    uid: player,
    role: 'player',
    displayName: 'Оля',
    characterId: ch,
    joinedAt: now,
    lastSeenAt: now,
  });
  await expect(page.getByRole('link', { name: /^Арін, Паладин рів\. 3/ })).toBeVisible();
  return { campaignId, ch, player };
}

/**
 * The combat as the server has it. The screen also shows a local write the
 * server has not accepted yet (or will reject), so the screen proves nothing
 * about the rules (decision 189).
 */
async function serverCombat(request: APIRequestContext, campaignId: string) {
  const doc = await readDoc(request, `campaigns/${campaignId}/combat/current`);
  if (!doc) return null;
  const f = doc.fields as {
    phase?: { stringValue: string };
    round?: { integerValue: string };
    participants?: { mapValue: { fields?: object } };
  };
  return {
    phase: f.phase?.stringValue,
    round: Number(f.round?.integerValue),
    participants: Object.keys(f.participants?.mapValue.fields ?? {}).length,
  };
}

test('CMB-E1: start, add NPC batch, initiative, ⚑, next turn, reload, end with confirmation', async ({ page, request, baseURL }) => {
  const { campaignId, ch } = await campaignWithPlayer(page, request, baseURL!);

  // CMB-12: «Бій» without combat.
  const nav = page.getByRole('navigation', { name: 'Меню кампанії' });
  await nav.getByRole('link', { name: 'Бій' }).click();
  await expect(page.getByRole('heading', { name: 'Бою немає' })).toBeVisible();

  // CMB-01.
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Бій, іде бій' })).toBeVisible();
  await expect(page.getByTestId('queue-card')).toHaveCount(1);

  // Initiative on the player card.
  await page.getByRole('button', { name: 'Ініціатива Арін: не введено' }).click();
  await page.getByRole('textbox', { name: 'Ініціатива Арін' }).fill('15');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Ініціатива Арін: 15' })).toBeVisible();

  // CMB-26.
  await page.getByRole('button', { name: 'Додати в бій' }).click();
  await page.getByRole('button', { name: 'Створити НПС або монстра' }).click();
  await page.getByRole('textbox', { name: 'Назва' }).fill('Гоблін');
  await page.getByRole('button', { name: 'Більше' }).click();
  await page.getByRole('textbox', { name: 'ХП макс.' }).fill('7');
  await page.getByRole('textbox', { name: 'Ініціатива' }).fill('18');
  await page.getByRole('button', { name: 'Додати 2' }).click();
  await page.getByRole('button', { name: 'Створити', exact: true }).click(); // The examples have this name (0.10.3).
  await expect(page.getByTestId('queue-card')).toHaveCount(3);
  await expect(page.getByRole('button', { name: /^Гоблін 1, НПС, Ініціатива 18, ХП 7 \/ 7/ })).toBeVisible();

  // Sort: goblins first; round 1 not started, so the turn goes to Гоблін 1.
  await page.getByRole('button', { name: 'Сортувати за ініціативою' }).click();
  await expect(page.getByTestId('queue-card').first()).toContainText('Гоблін 1');
  await expect(page.getByTestId('queue-card').first()).toContainText('ХІД');

  // CMB-21: «Стани ⚑» → the state is written for the player.
  await page.getByRole('button', { name: 'Меню: Арін' }).click();
  await page.getByRole('button', { name: 'Стани ⚑' }).click();
  await page.getByRole('checkbox', { name: 'Отруєний' }).click();
  await expect(page.getByRole('checkbox', { name: 'Отруєний', checked: true })).toBeVisible();
  await page.getByRole('button', { name: 'Закрити' }).click();
  await expect(page.getByRole('button', { name: /^Арін, .*Отруєний \(накладений\)/ })).toBeVisible();
  await expect
    .poll(async () => (await readDoc(request, `campaigns/${campaignId}/appliedStates/${appliedStateId(ch, 'Отруєний')}`))?.fields.state)
    .toEqual({ stringValue: 'Отруєний' });

  // Next turn twice: Гоблін 2, then Арін.
  await page.getByRole('button', { name: 'Наступний хід' }).click();
  await page.getByRole('button', { name: 'Наступний хід' }).click();
  await expect(page.getByTestId('queue-card').first()).toContainText('Арін');

  // Saved: a reload shows the same combat (CMB-08 online part).
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await expect(page.getByTestId('queue-card')).toHaveCount(3);
  await expect(page.getByTestId('queue-card').first()).toContainText('Арін');

  // Last of the round → round 2.
  await page.getByRole('button', { name: 'Наступний хід' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 2' })).toBeVisible();

  // CMB-07.
  await page.getByRole('button', { name: 'Завершити бій' }).click();
  await page.getByRole('button', { name: 'Ні', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Завершити бій' }).click();
  await page.getByRole('button', { name: 'Так, завершити' }).click();
  await expect(page.getByRole('heading', { name: 'Бою немає' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Бій, іде бій' })).toHaveCount(0);
  await expect.poll(() => readDoc(request, `campaigns/${campaignId}/combat/current`)).toBeNull();
  // Applied states stay after the combat.
  expect(await readDoc(request, `campaigns/${campaignId}/appliedStates/${appliedStateId(ch, 'Отруєний')}`)).not.toBeNull();
  // APS-21-01: the dashboard card shows ⚑ after the combat (0.2.1, decision 72).
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Гравці' }).click();
  await expect(page.getByRole('link', { name: /^Арін, .*Отруєний, накладений/ })).toBeVisible();
});

test('CMB-E2 (CMB-08): offline master — start, add NPC, reload; synced on reconnect', async ({ page, context, request, baseURL }) => {
  const { campaignId } = await campaignWithPlayer(page, request, baseURL!);
  await waitForServiceWorker(page);
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бій' }).click();
  await expect(page.getByRole('heading', { name: 'Бою немає' })).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Додати в бій' }).click();
  await page.getByRole('button', { name: 'Створити НПС або монстра' }).click();
  await page.getByRole('textbox', { name: 'Назва' }).fill('Вовк');
  await page.getByRole('button', { name: 'Додати 1' }).click();
  await page.getByRole('button', { name: 'Створити', exact: true }).click(); // The examples have this name (0.10.3).
  await expect(page.getByTestId('queue-card')).toHaveCount(2);
  expect(await readDoc(request, `campaigns/${campaignId}/combat/current`)).toBeNull();

  await page.goto(`/campaigns/${campaignId}/combat`);
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Вовк, НПС/ })).toBeVisible();
  await expect(page.getByText('Немає мережі.')).toBeVisible();

  await context.setOffline(false);
  await expect
    .poll(async () => Object.keys(((await readDoc(request, `campaigns/${campaignId}/combat/current`))?.fields.participants as { mapValue?: { fields?: object } })?.mapValue?.fields ?? {}).length, {
      timeout: 15_000,
    })
    .toBe(2);
});

test('CMB-E3: the queue stays after «Почати бій» with several players; own conditions load', async ({ page, request, baseURL }) => {
  const { campaignId } = await campaignWithPlayer(page, request, baseURL!);
  const player = uniqueId('playerD');
  const ch = uniqueId('chD');
  const now = new Date();
  await writeDoc(request, `characters/${ch}`, {
    ownerUid: player,
    characterCode: uniqueCode(),
    campaignId,
    unlinkReason: null,
    name: 'Лія',
    className: 'Чарівниця',
    level: 3,
    race: '',
    summary: { hp: 18, hpMax: 18, ac: 12, passivePerception: 11, initiativeBonus: 3 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  const sheet = JSON.parse(JSON.stringify(newPublicSheet()));
  sheet.system.conditions.data.items = ['Отруєний'];
  await writeDoc(request, `characters/${ch}/sheet/public`, sheet);
  await writeDoc(request, `memberships/${campaignId}_${player}`, {
    campaignId,
    uid: player,
    role: 'player',
    displayName: 'Ніна',
    characterId: ch,
    joinedAt: now,
    lastSeenAt: now,
  });
  await expect(page.getByRole('link', { name: /^Лія, Чарівниця рів\. 3/ })).toBeVisible();

  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бій' }).click();
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await expect(page.getByTestId('queue-card')).toHaveCount(2);
  await expect(page.getByTestId('queue-card').filter({ hasText: 'Отруєний' })).toHaveCount(1);
  // The combat must not fall back to «Бою немає» once the server answers.
  await page.waitForTimeout(1500);
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Додати в бій' }).click();
  await page.getByRole('button', { name: 'Створити НПС або монстра' }).click();
  await page.getByRole('textbox', { name: 'Назва' }).fill('Гоблін');
  await page.getByRole('button', { name: 'Додати 1' }).click();
  await page.getByRole('button', { name: 'Створити', exact: true }).click(); // The examples have this name (0.10.3).
  await expect(page.getByTestId('queue-card')).toHaveCount(3);
});

test('UB-01 / UB-02 (155): remove an NPC — «Повернути» never over «+»; «+» opens «Додати в бій» while the bar is shown', async ({
  page,
  request,
  baseURL,
}, info) => {
  // Narrow phone (360 px) for the phone project; the tablet project is the wide layout.
  if (info.project.name === 'phone') await page.setViewportSize({ width: 360, height: 780 });
  await campaignWithPlayer(page, request, baseURL!);
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бій' }).click();
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Додати в бій' }).click();
  await page.getByRole('button', { name: 'Створити НПС або монстра' }).click();
  await page.getByRole('textbox', { name: 'Назва' }).fill('Довгоіменний вовк-перевертень');
  await page.getByRole('button', { name: 'Додати 1' }).click();
  await expect(page.getByTestId('queue-card')).toHaveCount(2);

  await page.getByRole('button', { name: /^Меню: Довгоіменний/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Прибрати з бою' }).click();
  const undo = page.getByRole('button', { name: 'Повернути' });
  await expect(undo).toBeVisible();
  // The bar shows at once; the card leaves with the next snapshot and the row
  // with «+» moves up: measure once the card is gone and nothing moves.
  await expect(page.getByTestId('queue-card')).toHaveCount(1);
  const [bar, plus, undoBox] = await settledBoxes(page, [
    page.getByRole('status').filter({ has: undo }),
    page.getByRole('button', { name: 'Додати в бій' }),
    undo,
  ]);
  if (info.project.name === 'phone') {
    // The bar ends left of «+», on the same row, inside the window.
    expect(bar.x + bar.width).toBeLessThanOrEqual(plus.x);
    expect(Math.abs(bar.y + bar.height / 2 - (plus.y + plus.height / 2))).toBeLessThan(plus.height / 2);
  } else {
    // «+ Додати» is in the header (221), the bar at the bottom of the queue column.
    expect(plus.y + plus.height).toBeLessThanOrEqual(bar.y);
  }
  expect(bar.x).toBeGreaterThanOrEqual(0);
  expect(undoBox.height).toBeGreaterThanOrEqual(44);

  await page.getByRole('button', { name: 'Додати в бій' }).click();
  await expect(page.getByRole('button', { name: 'Створити НПС або монстра' })).toBeVisible();
});

test('DT-12 (147): desktop, no fight — «Бою немає» on the left, «Хто буде в бою» on the right with read-only cards', async ({ page, request, baseURL }, info) => {
  test.skip(info.project.name !== 'tablet', 'wide layout');
  await page.setViewportSize({ width: 1280, height: 800 });
  await campaignWithPlayer(page, request, baseURL!);
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бій' }).click();
  await expect(page.getByRole('heading', { name: 'Бою немає' })).toBeVisible();
  const right = page.getByRole('region', { name: 'Хто буде в бою' });
  await expect(right.getByRole('listitem', { name: /^Арін, Паладин рів\. 3, онлайн, ХП 24 \/ 31, КЗ 16, Швидкість —, Пас\. уваж\. 13$/ })).toBeVisible();
  await expect(right.getByRole('button')).toHaveCount(0);
  await expect(right.getByRole('link')).toHaveCount(0);
  const start = await page.getByRole('button', { name: 'Почати бій' }).boundingBox();
  const list = await right.boundingBox();
  expect(start!.x + start!.width).toBeLessThanOrEqual(list!.x);
  // «Почати бій» still starts it.
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
});

test('CP-E1 (CP-01, CP-02, CP-06, CP-08): prepare, add NPCs and initiative, reload, «Почати бій» sorts and starts round 1', async ({
  page,
  request,
  baseURL,
}) => {
  const { campaignId } = await campaignWithPlayer(page, request, baseURL!);
  const nav = page.getByRole('navigation', { name: 'Меню кампанії' });
  await nav.getByRole('link', { name: 'Бій' }).click();
  await page.getByRole('button', { name: 'Підготувати бій' }).click();
  await expect
    .poll(() => serverCombat(request, campaignId), { message: '«Підготувати бій» is on the server' })
    .toEqual({ phase: 'prep', round: 0, participants: 1 });

  // CP-01: no round, no turn, no red dot.
  await expect(page.getByRole('heading', { name: 'Підготовка бою' })).toBeVisible();
  await expect(page.getByText(/1 учасник · ініціатива 0 з 1$/)).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Бій', exact: true })).toBeVisible();
  await expect(page.getByText('ХІД')).toHaveCount(0);

  // CP1-02, CP1-05: the same screen with a field on every card; no order buttons, no queue.
  await expect(page.getByRole('region', { name: 'Хто буде в бою' }).getByText('натисніть картку, щоб відкрити')).toBeVisible();
  await expect(page.getByRole('button', { name: /Сортувати|Меню: |Закрити панель/ })).toHaveCount(0);
  await expect(page.getByTestId('queue-card')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Ініціатива Арін' }).fill('12');
  await page.keyboard.press('Enter');

  // CP-08, CP1-11: the same «+» on every device.
  await page.getByRole('button', { name: 'Додати в бій' }).click();
  const add = page.getByRole('dialog', { name: 'Додати в бій' });
  await expect(add.getByRole('button', { name: 'З бестіарію' })).toBeEnabled();
  await add.getByRole('button', { name: 'Створити НПС або монстра' }).click();
  const form = page.getByRole('dialog', { name: 'Створити НПС або монстра' });
  // AC-01, AC-07 (240): no cursor in a field; one tap on «Назва» starts typing; Tab stays inside.
  await expect(form).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(form.locator(':focus')).toHaveCount(1);
  await form.getByRole('textbox', { name: 'Назва' }).click();
  await page.keyboard.type('Гоблін');
  await form.getByRole('button', { name: 'Більше' }).click();
  await form.getByRole('textbox', { name: 'Ініціатива' }).fill('14');
  await form.getByRole('button', { name: 'Додати 2' }).click();
  await page.getByRole('button', { name: 'Створити', exact: true }).click(); // The examples have this name (0.10.3).
  // CP1-03: at the end, in the order of adding.
  await expect(page.getByTestId('who-card')).toHaveCount(3);
  await expect(page.getByTestId('who-card').nth(0)).toContainText('Арін');
  await expect(page.getByTestId('who-card').nth(2)).toContainText('Гоблін 2');
  await expect(page.getByText(/3 учасники · ініціатива 3 з 3$/)).toBeVisible();
  await expect
    .poll(() => serverCombat(request, campaignId), { message: 'the NPCs are on the server' })
    .toEqual({ phase: 'prep', round: 0, participants: 3 });

  // CP-06: preparation survives a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Підготовка бою' })).toBeVisible();
  await expect(page.getByTestId('who-card')).toHaveCount(3);

  // CP-02: one write — sorted, round 1, the turn to the first.
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Бій, іде бій' })).toBeVisible();
  const cards = page.getByTestId('queue-card');
  await expect(cards.nth(0)).toContainText('Гоблін 1');
  await expect(cards.nth(0)).toContainText('ХІД');
  await expect(cards.nth(2)).toContainText('Арін');
  await expect
    .poll(() => serverCombat(request, campaignId), { message: '«Почати бій» is on the server' })
    .toEqual({ phase: 'active', round: 1, participants: 3 });
});

test('EV-05: preparation started offline is on the server after the network returns', async ({ page, context, request, baseURL }) => {
  const { campaignId } = await campaignWithPlayer(page, request, baseURL!);
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бій' }).click();
  await expect(page.getByRole('button', { name: 'Підготувати бій' })).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Підготувати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Підготовка бою' })).toBeVisible();
  expect(await serverCombat(request, campaignId)).toBeNull();

  await context.setOffline(false);
  await expect
    .poll(() => serverCombat(request, campaignId), { timeout: 15_000 })
    .toEqual({ phase: 'prep', round: 0, participants: 1 });
});

/** One NPC through «+» in preparation. */
async function addNpc(page: Page, name: string, initiative: string) {
  await page.getByRole('button', { name: 'Додати в бій' }).click();
  await page.getByRole('button', { name: 'Створити НПС або монстра' }).click();
  await page.getByRole('textbox', { name: 'Назва' }).fill(name);
  await page.getByRole('dialog').getByRole('textbox', { name: 'Ініціатива' }).fill(initiative);
  await page.getByRole('button', { name: 'Додати 1' }).click();
  await page.getByRole('button', { name: 'Створити', exact: true }).click(); // The examples have this name (0.10.3).
}

const openCombat = (page: Page) =>
  page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бій' }).click();

test('CP1-01, CP1-14: before «Підготувати бій» the cards are read-only and there is no combat on the server', async ({ page, request, baseURL }) => {
  const { campaignId } = await campaignWithPlayer(page, request, baseURL!);
  await openCombat(page);
  const who = page.getByRole('region', { name: 'Хто буде в бою' });
  const card = who.getByRole('listitem', { name: /^Арін, Паладин рів\. 3/ });
  await card.click();
  await expect(card).toBeVisible();
  await expect(who.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Додати в бій' })).toHaveCount(0);
  expect(await serverCombat(request, campaignId)).toBeNull();
});

test('CP1-08: offline — unlock, add an NPC, initiative, «Почати бій»; round 1 on the server after the network returns', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const { campaignId } = await campaignWithPlayer(page, request, baseURL!);
  await openCombat(page);
  await expect(page.getByRole('button', { name: 'Підготувати бій' })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Підготувати бій' }).click();
  await expect(page.getByText('Немає мережі.')).toBeVisible();
  await addNpc(page, 'Вовк', '14');
  await expect(page.getByTestId('who-card')).toHaveCount(2);
  await page.getByRole('textbox', { name: 'Ініціатива Арін' }).fill('15');
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  await expect(page.getByTestId('queue-card').first()).toContainText('Арін');
  expect(await serverCombat(request, campaignId)).toBeNull();

  await context.setOffline(false);
  await expect
    .poll(() => serverCombat(request, campaignId), { timeout: 15_000 })
    .toEqual({ phase: 'active', round: 1, participants: 2 });
});

test('CP1-09: «Скасувати» with confirmation locks the screen; the combat is gone on the server, applied states stay', async ({ page, request, baseURL }) => {
  const { campaignId, ch, player } = await campaignWithPlayer(page, request, baseURL!);
  const applied = `campaigns/${campaignId}/appliedStates/${appliedStateId(ch, 'Отруєний')}`;
  await writeDoc(request, applied, { characterId: ch, ownerUid: player, state: 'Отруєний', appliedBy: 'master', appliedAt: new Date() });
  await openCombat(page);
  // ⚑ on the card before the tap too (196).
  await expect(page.getByRole('listitem', { name: /^Арін, .*Отруєний \(накладений\)$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Підготувати бій' }).click();
  await addNpc(page, 'Вовк', '14');
  await expect.poll(() => serverCombat(request, campaignId)).toEqual({ phase: 'prep', round: 0, participants: 2 });

  await page.getByRole('button', { name: /^Скасувати/ }).click();
  await page.getByRole('dialog', { name: 'Скасувати підготовку?' }).getByRole('button', { name: 'Так, скасувати' }).click();
  await expect(page.getByRole('heading', { name: 'Бою немає' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Додати в бій' })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /^Ініціатива/ })).toHaveCount(0);
  await expect(page.getByTestId('who-card')).toHaveCount(1);
  await expect.poll(() => serverCombat(request, campaignId)).toBeNull();
  expect(await readDoc(request, applied)).not.toBeNull();
});

test('CP1-06, CP1-13: a card opens the NPC editor or the read-only sheet; a removed player returns with «Повернути»', async ({ page, request, baseURL }, info) => {
  const { campaignId } = await campaignWithPlayer(page, request, baseURL!);
  const drawers = info.project.name === 'tablet';
  await openCombat(page);
  await page.getByRole('button', { name: 'Підготувати бій' }).click();
  await addNpc(page, 'Вовк', '14');

  await page.getByRole('button', { name: /^Вовк, НПС/ }).click();
  await expect(page.getByRole('button', { name: 'Прибрати з бою' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Меню НПС' })).toHaveCount(0);
  await page.getByRole('button', { name: drawers ? 'Закрити' : 'Назад', exact: true }).click();

  await page.getByRole('button', { name: /^Арін, Паладин/ }).click();
  await expect(page.getByText('лише читання')).toBeVisible();
  await expect(page.getByRole('tablist')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Стани ⚑' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Прибрати з бою' }).click();
  await expect(page.getByTestId('who-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Повернути' }).click();
  await expect(page.getByTestId('who-card')).toHaveCount(2);
  await expect(page.getByTestId('who-card').first()).toContainText('Арін');
  await expect.poll(() => serverCombat(request, campaignId)).toEqual({ phase: 'prep', round: 0, participants: 2 });

  // In the fight ⋮ has «Стани ⚑» again.
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await page.getByRole('button', { name: 'Меню: Арін' }).click();
  await expect(page.getByRole('button', { name: 'Стани ⚑' })).toBeVisible();
});

test('CP1-16 (180, 195): desktop — the drawer stands over the right column; ✕, the scrim and Esc close it, the initiative stays', async ({ page, request, baseURL }, info) => {
  test.skip(info.project.name !== 'tablet', 'wide layout');
  await page.setViewportSize({ width: 1280, height: 800 });
  await campaignWithPlayer(page, request, baseURL!);
  await openCombat(page);
  await page.getByRole('button', { name: 'Підготувати бій' }).click();
  await page.getByRole('textbox', { name: 'Ініціатива Арін' }).fill('15');
  const card = page.getByRole('button', { name: /^Арін, Паладин/ });
  const drawer = page.getByRole('dialog', { name: 'Арін' });

  await card.click();
  await expect(drawer.getByRole('button', { name: 'Прибрати з бою' })).toBeVisible();
  const [box, column] = await settledBoxes(page, [drawer, page.getByRole('region', { name: 'Хто буде в бою' })]);
  expect(Math.abs(box.x + box.width / 2 - (column.x + column.width / 2))).toBeLessThanOrEqual(1);
  expect(box.x).toBeGreaterThanOrEqual(column.x);
  await expect(page.getByRole('button', { name: 'Закрити панель' })).toHaveCount(0);

  await drawer.getByRole('button', { name: 'Закрити' }).click();
  await expect(drawer).toHaveCount(0);
  await card.click();
  await expect(drawer).toBeVisible();
  await page.mouse.click(100, 100);
  await expect(drawer).toHaveCount(0);
  await card.click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Ініціатива Арін' })).toHaveValue('15');
});
