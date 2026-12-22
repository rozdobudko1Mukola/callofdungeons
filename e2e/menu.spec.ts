import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { readDoc, signUp } from './emulator';

test('MENU-E1 (схема 23, 28B): code, «Зберегти копію» downloads the sheet, «Видалити» removes character, code and sheet', async ({
  page,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const id = page.url().split('/').at(-1)!;
  const character = await readDoc(request, `characters/${id}`);
  const code = (character!.fields.characterCode as { stringValue: string }).stringValue;

  await page.getByRole('button', { name: 'Меню листа' }).click();
  const menu = page.getByRole('dialog', { name: 'Арін' });
  await expect(menu.getByText(`${code.slice(0, 4)}-${code.slice(4)}`)).toBeVisible();

  const download = page.waitForEvent('download');
  await menu.getByRole('button', { name: /Зберегти копію/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^arin-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(backup.character.name).toBe('Арін');
  expect(Object.keys(backup.public.system)).toHaveLength(6);
  expect(JSON.stringify(backup)).not.toContain(code);
  await expect(page.getByRole('status').filter({ hasText: 'Копію збережено' })).toBeVisible();

  await page.getByRole('button', { name: 'Меню листа' }).click();
  await menu.getByRole('button', { name: /Видалити персонажа/ }).click();
  const confirm = page.getByRole('dialog', { name: 'Видалити «Арін» назавжди?' });
  await confirm.getByRole('button', { name: 'Видалити' }).click();
  await expect(page).toHaveURL(/\/characters$/);
  await expect(page.getByRole('heading', { name: 'Персонажів ще немає' })).toBeVisible();

  await expect.poll(() => readDoc(request, `characters/${id}`)).toBeNull();
  expect(await readDoc(request, `characterCodes/${code}`)).toBeNull();
  expect(await readDoc(request, `characters/${id}/sheet/public`)).toBeNull();
});
