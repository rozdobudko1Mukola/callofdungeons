// 0.5.1 (decision 224). The app is reloaded while its queue is still being
// sent, and something is created at once: the queued batch goes twice, its
// refusal breaks the write stream, and the new batch goes twice too. The
// form must not call that a failure.
import { expect, test } from '@playwright/test';
import { readDoc, signUp, waitForServiceWorker } from './emulator';

for (let run = 1; run <= 20; run++) {
  test(`CR-09 (${run}/20): network back, reload, create at once: no false error, each campaign once`, async ({
    page,
    context,
    request,
    baseURL,
  }, info) => {
    test.skip(info.project.name === 'tablet', 'data only: one width is enough');
    const nav = page.getByRole('navigation', { name: 'Меню кампанії' });
    const create = async (name: string) => {
      await page.getByRole('textbox', { name: /Назва/ }).fill(name);
      await page.getByRole('button', { name: 'Створити кампанію' }).click();
      await expect(nav).toBeVisible({ timeout: 15_000 });
      return page.url().split('/').at(-1)!;
    };
    await signUp(page, request, baseURL!, 'Майстер');
    await waitForServiceWorker(page);
    await page.goto('/campaigns/new');
    await context.setOffline(true);
    const first = await create('Перша');
    await context.setOffline(false);
    // Not a wait for a state: the reload has to hit different moments of the sync.
    await page.waitForTimeout(run * 20);
    await page.goto('/campaigns/new');
    const second = await create('Друга');
    for (const id of [first, second]) {
      await expect.poll(async () => (await readDoc(request, `campaigns/${id}`)) !== null, { timeout: 15_000 }).toBe(true);
    }
    await page.goto('/campaigns');
    await expect(page.getByRole('link', { name: /Друга/ })).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByRole('link', { name: /Перша/ })).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByText(/не вдалося зберегти на сервері/)).toBeHidden();
  });
}
