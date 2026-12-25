import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { newCombatData } from '../src/domain/combat';
import { deleteDoc, readDoc, signUp, waitForServiceWorker, writeDoc } from './emulator';

// NPC panel for reading and «Змінити» (0.5.1, decision 223; docs/tasks/0.5.1-npc-panel.md).
// SHOTS=<dir> saves screenshots.

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${page.viewportSize()!.width}.png` });
};

/** A campaign with the ten example creatures and a combat of two goblins taken from them. */
async function goblins(page: Page, request: APIRequestContext, baseURL: string, phase?: 'prep') {
  await signUp(page, request, baseURL, 'Мукола');
  await page.goto('/campaigns');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const data = JSON.parse(JSON.stringify(newCombatData([], phase)));
  for (const n of [1, 2]) {
    data.participants[`n${n}`] = {
      kind: 'npc',
      order: n,
      initiative: 12,
      name: `Гоблін ${n}`,
      hp: 7,
      hpMax: 7,
      ac: 15,
      speed: '9 м',
      creatureId: 'srd-goblin',
      conditions: { items: n === 1 ? ['Отруєний'] : [], exhaustion: 0 },
      notes: n === 1 ? 'Знає пароль до брами.' : '',
      group: null,
      groupIndex: null,
    };
  }
  if (!phase) data.turn = 'n1';
  await writeDoc(request, `campaigns/${campaignId}/combat/current`, data);
  await page.getByRole('navigation', { name: 'Меню кампанії' }).getByRole('link', { name: 'Бій' }).click();
  return campaignId;
}

/** Fields of an NPC as the server has them. */
async function onServer(request: APIRequestContext, campaignId: string, id: string) {
  const doc = await readDoc(request, `campaigns/${campaignId}/combat/current`);
  type Value = { stringValue?: string; integerValue?: string; mapValue?: { fields?: Record<string, Value> } };
  const npc = (doc!.fields as Record<string, Value>).participants?.mapValue?.fields?.[id]?.mapValue?.fields;
  return { name: npc?.name?.stringValue, hp: Number(npc?.hp?.integerValue), ac: Number(npc?.ac?.integerValue) };
}

test('NP-E1 (NP-03, 08, 11, 14): the form on the phone and desktop, offline, the app killed while typing, the system «back»', async ({
  page,
  context,
  request,
  baseURL,
}, info) => {
  const phone = info.project.name === 'phone';
  await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  const campaignId = await goblins(page, request, baseURL!);
  await expect(page.getByTestId('queue-card')).toHaveCount(2);
  await waitForServiceWorker(page);
  const openNpc = async () => {
    if (phone) await page.getByRole('button', { name: /^Гоблін 1, НПС/ }).click();
  };
  await openNpc();
  await expect(page.getByRole('region', { name: 'КЗ' })).toHaveText(/^КЗ15./);
  await expect(page.getByRole('region', { name: 'Картка з бестіарію' })).toBeVisible();
  for (const name of ['Змінити', 'Прибрати з бою', 'Меню НПС']) {
    const b = (await page.getByRole('button', { name }).boundingBox())!;
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
  }
  await shot(page, 'npc-panel');

  // NP-08: HP, a state and the form offline.
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Мінус 1 ХП' }).click();
  await page.getByRole('button', { name: 'Зняти стан Отруєний' }).click();
  await expect(page.getByRole('button', { name: 'Зняти стан Отруєний' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Змінити' }).click();
  await expect(page.getByRole('group', { name: 'Змінити' })).toBeFocused();
  await shot(page, 'npc-form');
  await page.getByRole('textbox', { name: 'КЗ', exact: true }).fill('17');
  const done = page.getByRole('button', { name: 'Готово' });
  expect((await done.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await done.click();
  await expect(page.getByRole('region', { name: 'КЗ' })).toHaveText('КЗ17');
  await expect(page.getByRole('button', { name: 'Змінити' })).toBeFocused();
  expect(await onServer(request, campaignId, 'n1')).toEqual({ name: 'Гоблін 1', hp: 7, ac: 15 });
  await context.setOffline(false);
  await expect.poll(() => onServer(request, campaignId, 'n1'), { timeout: 15_000 }).toEqual({ name: 'Гоблін 1', hp: 6, ac: 17 });
  expect(await onServer(request, campaignId, 'n2')).toEqual({ name: 'Гоблін 2', hp: 7, ac: 15 });

  // NP-11: killed while typing — the stored value of that field stays.
  await page.getByRole('button', { name: 'Змінити' }).click();
  await page.getByRole('textbox', { name: 'Назва' }).fill('Недописа');
  await page.goto('about:blank');
  await page.goto(`/campaigns/${campaignId}/combat`);
  await expect(page.getByRole('button', { name: /^Гоблін 1, НПС, .*ХП 6 \/ 7, КЗ 17/ })).toBeVisible();
  expect(await onServer(request, campaignId, 'n1')).toEqual({ name: 'Гоблін 1', hp: 6, ac: 17 });

  // NP-14: the system «back» leaves the form with the value saved, then the panel.
  if (phone) {
    await openNpc();
    await page.getByRole('button', { name: 'Змінити' }).click();
    await page.getByRole('textbox', { name: 'Назва' }).fill('Ватажок');
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Ватажок' })).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();
  }
});

test('NP-E2 (NP-07, 09, 13): tablet and desktop panel, the drawer of preparation; removed and deleted elsewhere', async ({
  page,
  request,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'tablet', 'sets its own window sizes');
  await page.setViewportSize({ width: 1280, height: 800 });
  const campaignId = await goblins(page, request, baseURL!, 'prep');
  await page.getByRole('button', { name: /^Гоблін 1, НПС/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Гоблін 1' });
  await expect(drawer.getByRole('region', { name: 'Картка з бестіарію' })).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Меню НПС' })).toHaveCount(0);
  await shot(page, 'npc-prep');
  await drawer.getByRole('button', { name: 'Змінити' }).click();
  await expect(drawer.getByRole('group', { name: 'Змінити' })).toBeFocused();
  await shot(page, 'npc-prep-form');
  await drawer.getByRole('textbox', { name: 'Назва' }).fill('Ватажок');
  await drawer.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('dialog', { name: 'Ватажок' }).getByRole('button', { name: 'Змінити' })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Почати бій' }).click();
  await expect(page.getByRole('heading', { name: 'Раунд 1' })).toBeVisible();

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.getByRole('button', { name: /^Гоблін 2, НПС/ }).click();
  await expect(page.getByRole('region', { name: 'Картка з бестіарію' })).toBeVisible();
  await shot(page, 'npc-panel');
  await page.getByRole('button', { name: 'Змінити' }).click();
  await shot(page, 'npc-form');
  // The creature is gone from the bestiary; then the NPC is removed on another device.
  const { masterUid } = (await readDoc(request, `campaigns/${campaignId}`))!.fields as { masterUid: { stringValue: string } };
  await deleteDoc(request, `users/${masterUid.stringValue}/bestiary/srd-goblin`);
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByText('Картку видалено з бестіарію')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Швидкість' })).toContainText('9 м');
  await page.getByRole('button', { name: 'Змінити' }).click();
  await writeDoc(request, `campaigns/${campaignId}/combat/current`, {}, ['participants.n2']);
  const panel = page.getByRole('region', { name: 'Вибрана картка' });
  await expect(panel.getByRole('heading', { name: 'Ватажок' })).toBeVisible();
  await expect(panel.getByRole('textbox')).toHaveCount(0);
});
