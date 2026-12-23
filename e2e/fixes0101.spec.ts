import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp } from './emulator';

// 0.10.1 (docs/tasks/0.10.1-fixes.md): heads of the blocks in «Збірка» (273),
// ⋯ of a tab, the collapse button of a group, the bottom of the landing (274).
// `SHOTS=<folder>` makes screenshots.

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

async function takeHero(page: Page, name: string, take: string) {
  await page.goto(`/characters/ready?hero=${name}`);
  await page.getByRole('button', { name: take }).click();
  await page.getByRole('button', { name: 'Збірка', exact: true }).click();
}

/** The head of every block on the page: cut names, lines, sizes and overlaps. */
const heads = (scope: Locator) =>
  scope.getByRole('region').evaluateAll((blocks) =>
    blocks.flatMap((block) => {
      const h2 = block.querySelector('h2');
      const head = h2?.parentElement;
      if (!h2 || !head || !block.querySelector('button[aria-label^="Налаштування блока"]')) return [];
      const text = (h2.firstElementChild ?? h2) as HTMLElement; // «Стани» has no span inside
      const parts = [...head.children].map((e) => e.getBoundingClientRect());
      const crosses = (a: DOMRect, b: DOMRect) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      return [
        {
          name: block.getAttribute('aria-label') ?? h2.textContent,
          text: h2.textContent,
          cut: text.scrollHeight > text.clientHeight + 1 || text.scrollWidth > text.clientWidth + 1,
          lines: Math.round(text.getBoundingClientRect().height / parseFloat(getComputedStyle(text).lineHeight)),
          small: [...head.querySelectorAll('button')].some((b) => b.offsetWidth < 44 || b.offsetHeight < 44),
          overlap: parts.some((p, i) => parts.slice(i + 1).some((q) => crosses(p, q))),
          outside: Math.max(...parts.map((p) => p.right)) > block.getBoundingClientRect().right + 0.5,
        },
      ];
    }),
  );

test('BN-01, BN-02: Мірко and Дорнар, every width: the names in one or two lines, no type', async ({ page, request, baseURL }, info) => {
  test.skip(info.project.name !== 'phone', 'sets its own widths');
  test.setTimeout(90_000);
  await signUp(page, request, baseURL!, 'Мирослава');
  for (const [hero, take, widths] of [
    ['mirko', 'Взяти Мірка', [360, 390]],
    ['dornar', 'Взяти Дорнара', [390, 768, 1024, 1280]],
  ] as const) {
    await takeHero(page, hero, take);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      // From a tablet up «Основна» is the left column, not a tab.
      await expect(page.getByRole('tab', { name: 'Основна' })).toHaveCount(width < 768 ? 1 : 0);
      for (const tab of await page.getByRole('tab').all()) {
        await tab.click();
        const all = await heads(page.locator('body'));
        expect(all.length).toBeGreaterThan(0);
        for (const h of all) {
          expect(h, `${hero} ${width} ${h.text}`).toMatchObject({ small: false, overlap: false, outside: false });
          // Only on the narrowest phone a long name may end with an ellipsis.
          if (width > 360 || h.text === 'Запаси') expect(h, `${hero} ${width} ${h.text}`).toMatchObject({ cut: false });
          expect(h.lines).toBeLessThanOrEqual(2);
          expect(h.text).not.toMatch(/статичний|динамічний/);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await shot(page, `build-${hero}-${width}-${await tab.textContent()}`);
      }
    }
  }
});

test('BN-03: 30 wide letters without spaces, a block with ˅, 360 px: two lines and an ellipsis; the full name for screen readers', async ({
  page,
  request,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'phone', 'sets its own width');
  await page.setViewportSize({ width: 360, height: 800 });
  await signUp(page, request, baseURL!, 'Мирослава');
  await takeHero(page, 'dornar', 'Взяти Дорнара');
  await page.getByRole('tab', { name: 'Навички' }).click();
  await page.getByRole('button', { name: 'Налаштування блока «Навички й рятунки»' }).click();
  const wide = 'Щ'.repeat(30);
  await page.getByRole('group', { name: 'Видно майстру' }).getByRole('button', { name: 'Ні' }).click(); // both marks in the head
  await expect(page.getByRole('group', { name: 'Видно майстру' }).getByRole('button', { name: 'Ні' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('textbox', { name: 'Назва' }).fill(wide);
  await page.getByRole('button', { name: 'Готово' }).click();
  await page.getByRole('tab', { name: 'Навички' }).click();
  const block = page.getByRole('region', { name: wide });
  await expect(block.getByRole('heading', { level: 2, name: wide })).toBeVisible();
  await expect(block.getByRole('img', { name: /^(Статичний|Приховано)/ })).toHaveCount(2);
  const head = (await heads(page.locator('body'))).find((h) => h.name === wide)!;
  expect(head).toMatchObject({ cut: true, lines: 2, small: false, overlap: false, outside: false });
  await shot(page, 'build-wide-360');
});

test('AX-01, AX-02: ⋯ of the open tab after the tabs by keyboard, next to its tab for the eye; group buttons ≥ 44 × 44', async ({
  page,
  request,
  baseURL,
}, info) => {
  await signUp(page, request, baseURL!, 'Мирослава');
  await takeHero(page, 'dornar', 'Взяти Дорнара');
  const tab = page.getByRole('tab', { name: 'Навички' });
  await tab.click();
  const more = page.getByRole('button', { name: 'Дії: Навички' });
  expect(await page.getByRole('tablist').evaluate((l) => [...l.children].every((c) => c.getAttribute('role') === 'tab'))).toBe(true);
  const a = (await tab.boundingBox())!;
  const b = (await more.boundingBox())!;
  expect(b.y).toBeCloseTo(a.y, 0);
  expect(Math.abs(b.x - (a.x + a.width))).toBeLessThanOrEqual(12);
  await page.getByRole('tab').last().focus();
  await page.keyboard.press('Tab');
  await expect(more).toBeFocused();
  await shot(page, `tabs-${info.project.name}`);

  await page.getByRole('button', { name: 'Гра', exact: true }).click();
  if (info.project.name === 'phone') await page.setViewportSize({ width: 360, height: 800 });
  const groups = page.getByRole('region', { name: 'Навички й рятунки' }).getByRole('heading', { level: 3 }).getByRole('button');
  await expect(groups).toHaveCount(6);
  for (const g of await groups.all()) {
    const box = (await g.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});

test('LG-04, LG-05: the new text without scripts; the bottom: centred, the line as wide as between the parts, nothing over the edge', async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== 'phone', 'sets its own widths');
  expect(await (await request.get('/')).text()).toContain(
    'Ще не маєте персонажа? Візьміть когось із цих чотирьох. Лист уже заповнений: грайте одразу або змініть у ньому що завгодно й зробіть героя своїм.',
  );
  await page.goto('/');
  for (const width of [360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const m = await page.evaluate(() => {
      const [first, second] = [...document.querySelectorAll('#landing footer p')];
      const box = (e: Element) => e.getBoundingClientRect();
      const part = box(document.querySelector('#landing main section')!);
      return {
        left: box(first!).left - part.left,
        right: box(first!).right - part.right,
        align: [first!, second!].map((p) => getComputedStyle(p).textAlign),
        over: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(m.left).toBeCloseTo(0, 0);
    expect(m.right).toBeCloseTo(0, 0);
    expect(m.align).toEqual(['center', 'center']);
    expect(m.over).toBeLessThanOrEqual(0);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await shot(page, `landing-bottom-${width}`);
  }
});

test('BN-05: a block with a two-line name is dragged: the frame of the place has the same height', async ({ page, request, baseURL }, info) => {
  test.skip(info.project.name !== 'tablet', 'no drag on a phone');
  await signUp(page, request, baseURL!, 'Мирослава');
  await takeHero(page, 'dornar', 'Взяти Дорнара');
  for (const width of [1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole('tab', { name: 'Навички' }).click();
    const block = page.getByRole('region', { name: 'Навички й рятунки' }).first();
    const grip = page.getByRole('button', { name: 'Перемістити блок «Навички й рятунки»' }).first();
    const before = (await block.boundingBox())!;
    const g = (await grip.boundingBox())!;
    await page.mouse.move(g.x + 22, g.y + 22);
    await page.mouse.down();
    await page.mouse.move(g.x + 40, g.y + 40, { steps: 6 });
    const copies = page.getByRole('region', { name: 'Навички й рятунки', includeHidden: true });
    await expect(copies).toHaveCount(2); // the place and the lifted block
    // `offsetHeight`: the lifted block is drawn a little larger.
    const heights = await copies.evaluateAll((all) => all.map((e) => (e as HTMLElement).offsetHeight));
    for (const height of heights) expect(Math.abs(height - before.height)).toBeLessThanOrEqual(1);
    await shot(page, `drag-${width}`);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(copies).toHaveCount(1);
  }
});
