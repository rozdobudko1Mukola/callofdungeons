import { expect, test } from '@playwright/test';
import { openSignInLink, readDoc, signInLink, signUp } from './emulator';

const str = (doc: { fields: Record<string, unknown> } | null, key: string) =>
  (doc?.fields[key] as { stringValue?: string } | undefined)?.stringValue;

test('PRF-E1 (схема 22, сценарії 12, 16): rename in one batch; unsent changes warn; sign-out clears the device, sign-in brings everything back', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const email = await signUp(page, request, baseURL!, 'Мукола');

  // A character (its code carries the owner's name) and a campaign (its membership does).
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const characterId = page.url().split('/').at(-1)!;
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill('Загублені копальні');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByText('Майстер · 0 гравців')).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  const uid = str(await readDoc(request, `campaigns/${campaignId}`), 'masterUid')!;
  const code = str(await readDoc(request, `characters/${characterId}`), 'characterCode')!;

  // Rename: user, membership and code in one batch the rules accept.
  await page.goto('/characters');
  await page.getByRole('link', { name: 'Профіль' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Профіль' })).toBeVisible();
  const name = page.getByRole('textbox', { name: /Ім'я/ });
  await name.fill('  Микола ');
  await name.press('Enter');
  await expect.poll(async () => str(await readDoc(request, `users/${uid}`), 'displayName')).toBe('Микола');
  expect(str(await readDoc(request, `memberships/${campaignId}_${uid}`), 'displayName')).toBe('Микола');
  expect(str(await readDoc(request, `characterCodes/${code}`), 'ownerDisplayName')).toBe('Микола');
  await expect(page.getByText('М', { exact: true })).toBeVisible();

  // Offline with a queued write: the name is off, «Вийти» warns about unsent changes.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.goto('/campaigns/new');
  await page.getByRole('textbox', { name: /Назва/ }).fill('Офлайн');
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Офлайн' })).toBeVisible();
  const offlineId = page.url().split('/').at(-1)!;
  await page.getByRole('link', { name: 'На головний екран' }).click();
  await page.getByRole('link', { name: 'Профіль' }).click();
  await expect(page.getByRole('textbox', { name: /Ім'я/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Вийти' }).click();
  const unsent = page.getByRole('dialog', { name: 'Вийти без мережі?' });
  await expect(unsent).toBeVisible();
  await unsent.getByRole('button', { name: 'Скасувати' }).click();
  await expect(unsent).toBeHidden();

  // Back online: the queue empties, the usual confirmation.
  await context.setOffline(false);
  await expect.poll(async () => str(await readDoc(request, `campaigns/${offlineId}`), 'name'), { timeout: 15_000 }).toBe('Офлайн');
  await page.getByRole('button', { name: 'Вийти' }).click();
  const confirm = page.getByRole('dialog', { name: 'Вийти з акаунта?' });
  // The page reloads onto the login screen with a fresh Firestore.
  const reloaded = page.waitForEvent('load');
  await confirm.getByRole('button', { name: 'Вийти' }).click();
  await reloaded;
  await page.waitForURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Поклик Підземелля' })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cod.')))).toEqual([]);

  // Sign in again: characters and campaigns are where they were.
  await page.getByLabel('Пошта').fill(email);
  await page.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await page.getByRole('heading', { level: 1, name: 'Перевірте пошту' }).waitFor();
  await openSignInLink(page, await signInLink(request, baseURL!, email));
  await page.waitForURL(/\/characters$/);
  await expect(page.getByRole('link', { name: /^Арін/ })).toBeVisible();
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await expect(page.getByRole('link', { name: /^Загублені копальні/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Офлайн/ })).toBeVisible();
});
