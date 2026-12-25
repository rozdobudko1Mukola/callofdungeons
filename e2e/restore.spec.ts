import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { readDoc, signUp } from './emulator';

type Fields = Record<string, any>;
const str = (f: Fields, key: string) => f[key]?.stringValue as string | undefined;

test('RST-E1 (схема 24): two restores from one file give two new characters; a copy without «Стани» restored offline is accepted by the rules', async ({
  page,
  context,
  request,
  baseURL,
}, testInfo) => {
  await signUp(page, request, baseURL!, 'Мукола');
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill('Арін');
  await page.getByRole('textbox', { name: /Клас/ }).fill('Паладин');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Арін' })).toBeVisible();
  const originalId = page.url().split('/').at(-1)!;

  await page.getByRole('button', { name: 'Меню листа' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('dialog', { name: 'Арін' }).getByRole('button', { name: /Зберегти копію/ }).click();
  const saved = await download;
  // Picked the way a person picks it: by its suggested name.
  const filePath = testInfo.outputPath(saved.suggestedFilename());
  await saved.saveAs(filePath);
  const original = await readFile(filePath, 'utf8');

  // A copy made before v28 (no «Стани»), written next to the test output.
  const old = JSON.parse(original);
  delete old.public.system.conditions;
  const oldPath = testInfo.outputPath('arin-old.json');
  await writeFile(oldPath, JSON.stringify(old));

  await page.getByRole('button', { name: 'На головний екран' }).click();
  await expect(page).toHaveURL(/\/characters$/);

  async function restore(path: string) {
    await page.getByRole('button', { name: 'Відновити з файлу' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Відновити з файлу' })).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Обрати файл .json' }).click();
    // Passed by content: a path under test-results did not reach the page here.
    await (await chooser).setFiles({ name: basename(path), mimeType: 'application/json', buffer: await readFile(path) });
    const confirm = page.getByRole('dialog', { name: 'Створити персонажа з копії?' });
    await expect(confirm.getByText(/^Паладин рів\. 1 · копія від /)).toBeVisible();
    await confirm.getByRole('button', { name: 'Створити' }).click();
    await expect(page).toHaveURL(/\/characters$/);
    await expect(page.getByRole('status').filter({ hasText: 'Персонажа створено з копії' })).toBeVisible();
  }

  await restore(filePath);
  await expect(page.getByRole('link', { name: /^Арін,/ })).toHaveCount(2);

  await context.setOffline(true);
  await restore(oldPath);
  await expect(page.getByRole('link', { name: /^Арін,/ })).toHaveCount(3);
  await context.setOffline(false);

  // The file on the device is not changed.
  expect(await readFile(filePath, 'utf8')).toBe(original);

  const ids = (await page.getByRole('link', { name: /^Арін,/ }).evaluateAll((links) =>
    links.map((a) => a.getAttribute('href')!.split('/').at(-1)!),
  )).filter((id) => id !== originalId);
  expect(ids).toHaveLength(2);

  const codes = new Set<string>();
  const originalChar = (await readDoc(request, `characters/${originalId}`))!.fields as Fields;
  codes.add(str(originalChar, 'characterCode')!);
  for (const id of ids) {
    await expect.poll(() => readDoc(request, `characters/${id}`), { timeout: 15_000 }).not.toBeNull();
    const ch = (await readDoc(request, `characters/${id}`))!.fields as Fields;
    expect(ch.campaignId).toEqual({ nullValue: null });
    expect(str(ch, 'name')).toBe('Арін');
    codes.add(str(ch, 'characterCode')!);
    const sheet = (await readDoc(request, `characters/${id}/sheet/public`))!.fields as Fields;
    const system = sheet.system.mapValue.fields;
    expect(Object.keys(system).sort()).toEqual(['ac', 'conditions', 'hp', 'initiativeBonus', 'passivePerception', 'proficiencyBonus', 'speed']);
  }
  // Three characters, three different codes.
  expect(codes.size).toBe(3);
});
