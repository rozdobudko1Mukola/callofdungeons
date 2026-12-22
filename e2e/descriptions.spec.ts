import { expect, test, type Page } from '@playwright/test';
import { appliedStateId } from '../src/domain/combat';
import { readDoc, signUp, uniqueId, waitForServiceWorker, writeDoc } from './emulator';

// 0.3.1 bugs 145 and 153: a condition description was saved but never reached
// the screens (the campaign reader dropped `conditionDescriptions`).

async function newCampaign(page: Page) {
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  return page.url().split('/').at(-1)!;
}

test('CD-01 (145): ✎ «Отруєний», description, «Зберегти», ✎ again — the description is there; after reload and offline', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  const campaignId = await newCampaign(page);
  await waitForServiceWorker(page);
  await page.goto(`/campaigns/${campaignId}/settings/conditions`);
  await expect(page.getByRole('heading', { name: 'Стани', exact: true })).toBeVisible();

  const text = '– перешкода на кидки атаки\n– перешкода на перевірки';
  await page.getByRole('button', { name: 'Змінити Отруєний' }).click();
  let sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: /Опис/ }).fill(text);
  await sheet.getByRole('button', { name: 'Зберегти' }).click();
  await expect(sheet).toBeHidden();

  // At once.
  await page.getByRole('button', { name: 'Змінити Отруєний' }).click();
  sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('textbox', { name: /Опис/ })).toHaveValue(text);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // Stored on the server.
  await expect
    .poll(async () => {
      const doc = await readDoc(request, `campaigns/${campaignId}`);
      const s = (doc!.fields.settings as { mapValue: { fields: Record<string, { mapValue?: { fields: Record<string, { stringValue: string }> } }> } })
        .mapValue.fields;
      return s.conditionDescriptions?.mapValue?.fields['Отруєний']?.stringValue;
    })
    .toBe(text);

  // After a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Змінити Отруєний' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: /Опис/ })).toHaveValue(text);
  await page.keyboard.press('Escape');

  // Offline: a local write, visible at once.
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Змінити Осліплений' }).click();
  sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: /Опис/ }).fill('не бачить');
  await sheet.getByRole('button', { name: 'Зберегти' }).click();
  await expect(sheet).toBeHidden();
  await page.getByRole('button', { name: 'Змінити Осліплений' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: /Опис/ })).toHaveValue('не бачить');
  await context.setOffline(false);
});

test('AD-01 / AD-02 / AD-03 (153): the player taps ⚑ — the description from the campaign list; offline from the cache; none — name only', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 768, 'the plate is the same on a tablet; one layout is enough');
  // The player's own device; the master's writes are admin writes.
  await signUp(page, request, baseURL!, 'Оля');
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const ch = page.url().split('/').at(-1)!;
  const owner = ((await readDoc(request, `characters/${ch}`))!.fields.ownerUid as { stringValue: string }).stringValue;

  const campaignId = uniqueId('campAD');
  const master = uniqueId('masterAD');
  const now = new Date();
  await writeDoc(request, `campaigns/${campaignId}`, {
    name: 'Тіні Ейрдейлу',
    masterUid: master,
    settings: {
      distanceUnit: 'm',
      weightUnit: 'kg',
      abilityNames: ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР'],
      conditions: ['Отруєний', 'Осліплений'],
      conditionDescriptions: { 'Отруєний': '– перешкода на кидки атаки' },
    },
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `memberships/${campaignId}_${master}`, {
    campaignId, uid: master, role: 'master', displayName: 'Мукола', characterId: null, joinedAt: now, lastSeenAt: now,
  });
  await writeDoc(request, `memberships/${campaignId}_${owner}`, {
    campaignId, uid: owner, role: 'player', displayName: 'Оля', characterId: ch, joinedAt: now, lastSeenAt: now,
  });
  await writeDoc(request, `characters/${ch}`, { campaignId }, ['campaignId']);
  for (const state of ['Отруєний', 'Осліплений']) {
    await writeDoc(request, `campaigns/${campaignId}/appliedStates/${appliedStateId(ch, state)}`, {
      characterId: ch, ownerUid: owner, state, appliedByUid: master, appliedAt: now,
    });
  }

  await waitForServiceWorker(page);
  await page.reload();
  await page.getByRole('button', { name: 'Гра' }).click();
  const block = page.getByRole('region', { name: 'Стани' });
  const plate = (name: string) => block.getByRole('button', { name: new RegExp(`^${name} ?, накладений$`) });

  // AD-01.
  await plate('Отруєний').click();
  let sheet = page.getByRole('dialog', { name: 'Отруєний' });
  await expect(sheet.getByText('– перешкода на кидки атаки')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // AD-03: a state without a description — the name only.
  await plate('Осліплений').click();
  sheet = page.getByRole('dialog', { name: 'Осліплений' });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('p')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // AD-02: offline after the first load, from the cache.
  await context.setOffline(true);
  await page.reload().catch(() => undefined);
  await page.getByRole('button', { name: 'Гра' }).click();
  await plate('Отруєний').click();
  await expect(page.getByRole('dialog', { name: 'Отруєний' }).getByText('– перешкода на кидки атаки')).toBeVisible();
  await context.setOffline(false);
});
