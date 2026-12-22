import { expect, test, type Locator, type Page } from '@playwright/test';
import { signUp, uniqueCode, uniqueId, waitForServiceWorker, writeDoc } from './emulator';

// Spec розд. 15 п. 8: layout criteria checked in a real browser on the phone
// and tablet projects (jsdom has no layout). Long names truncate to one line
// and never cover the neighbouring text or buttons (CLAUDE.md розд. 6).

const NAME_40 = 'Аврелія Залізнорука з Перевалу Семи Вітрів'.slice(0, 40);
const PLAYER_40 = 'Олександра-Вікторія Коваленко-Шевченківна'.slice(0, 40);
const CAMPAIGN_60 = 'Загублені копальні Фанделвера й Храм Безокого Бога в Горах Т'.slice(0, 60);

type Box = { x: number; y: number; width: number; height: number; label: string };

/**
 * Boxes of the visible leaves inside `root`: text without child elements,
 * images, icons and form fields. Nested elements are not compared with their
 * own parents, only leaves with leaves.
 */
async function leafBoxes(root: Locator): Promise<{ root: Box; leaves: Box[] }> {
  return root.evaluate((el) => {
    const box = (e: Element, label: string) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, label };
    };
    const leaves: ReturnType<typeof box>[] = [];
    const walk = (e: Element) => {
      const style = getComputedStyle(e);
      if (style.display === 'none' || style.visibility === 'hidden') return;
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const tag = e.tagName.toLowerCase();
      if (tag === 'svg' || tag === 'img' || tag === 'input' || tag === 'textarea') {
        leaves.push(box(e, `${tag} ${e.getAttribute('aria-label') ?? ''}`.trim()));
        return;
      }
      if (e.children.length === 0) {
        const text = e.textContent?.trim();
        if (text) leaves.push(box(e, text));
        return;
      }
      for (const child of Array.from(e.children)) walk(child);
    };
    walk(el);
    return { root: box(el, 'root'), leaves };
  });
}

const EPS = 0.5;
const overlaps = (a: Box, b: Box) =>
  a.x + a.width - EPS > b.x && b.x + b.width - EPS > a.x && a.y + a.height - EPS > b.y && b.y + b.height - EPS > a.y;
const inside = (a: Box, outer: Box) =>
  a.x >= outer.x - EPS && a.y >= outer.y - EPS && a.x + a.width <= outer.x + outer.width + EPS && a.y + a.height <= outer.y + outer.height + EPS;

/** No two leaves overlap, and every leaf stays inside the card or row. */
async function expectTidy(root: Locator) {
  await expect(root).toBeVisible();
  const { root: outer, leaves } = await leafBoxes(root);
  for (const leaf of leaves) expect(inside(leaf, outer), `«${leaf.label}» stays inside`).toBe(true);
  for (let i = 0; i < leaves.length; i++) {
    for (let j = i + 1; j < leaves.length; j++) {
      expect(overlaps(leaves[i]!, leaves[j]!), `«${leaves[i]!.label}» and «${leaves[j]!.label}» do not overlap`).toBe(false);
    }
  }
}

/** One line with an ellipsis: the full text is in the DOM, the box is one line high. */
async function expectOneLine(text: Locator) {
  const { lines, clipped, ellipsis } = await text.evaluate((e) => {
    const style = getComputedStyle(e);
    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4;
    return {
      lines: Math.round(e.getBoundingClientRect().height / lineHeight),
      clipped: e.scrollWidth > e.clientWidth,
      ellipsis: style.textOverflow === 'ellipsis',
    };
  });
  expect(lines).toBe(1);
  if (clipped) expect(ellipsis).toBe(true);
}

async function expectNoSideScroll(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(width);
}

test('LAYOUT-E1 (розд. 4, 5, 16): 40-character names and a 60-character campaign name fit cards and rows', async ({
  page,
  request,
  baseURL,
}) => {
  await signUp(page, request, baseURL!, PLAYER_40);

  // Home, «Персонажі»: own character with a 40-character name.
  await page.getByRole('button', { name: 'Створити персонажа' }).first().click();
  await page.getByRole('textbox', { name: /Ім'я/ }).fill(NAME_40);
  await page.getByRole('textbox', { name: /Клас/ }).fill('Чарівниця-заклинателька');
  await page.getByRole('button', { name: 'Створити персонажа' }).click();
  await expect(page.getByRole('heading', { level: 1, name: NAME_40 })).toBeVisible();
  await expectOneLine(page.getByRole('heading', { level: 1, name: NAME_40 }));
  await expectNoSideScroll(page);
  await page.goto('/characters');
  const characterCard = page.getByRole('link', { name: new RegExp(`^${NAME_40}`) });
  await expectTidy(characterCard);
  await expectOneLine(characterCard.getByText(NAME_40, { exact: true }));
  await expectNoSideScroll(page);

  // Home, «Кампанії»: a 60-character campaign name next to the role mark and the arrow.
  await page.getByRole('navigation', { name: 'Головне меню' }).getByRole('link', { name: 'Кампанії' }).click();
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await page.getByRole('textbox', { name: /Назва/ }).fill(CAMPAIGN_60);
  await page.getByRole('button', { name: 'Створити кампанію' }).click();
  await expect(page.getByRole('heading', { level: 1, name: CAMPAIGN_60 })).toBeVisible();
  const campaignId = page.url().split('/').at(-1)!;
  await page.goto('/campaigns');
  const campaignCard = page.getByRole('link', { name: new RegExp(`^${CAMPAIGN_60}`) });
  await expectTidy(campaignCard);
  await expectOneLine(campaignCard.getByText(CAMPAIGN_60, { exact: true }));
  await expectNoSideScroll(page);

  // A player with long names joins (their device is played by admin writes).
  const player = uniqueId('playerL');
  const characterId = uniqueId('chL');
  const code = uniqueCode();
  const now = new Date();
  await writeDoc(request, `characters/${characterId}`, {
    ownerUid: player,
    characterCode: code,
    campaignId,
    unlinkReason: null,
    name: NAME_40,
    className: 'Чарівниця-заклинателька',
    level: 20,
    race: 'Напіврослиця',
    summary: { hp: 188, hpMax: 188, ac: 21, passivePerception: 18, initiativeBonus: 5 },
    lastChangedAt: now,
    createdAt: now,
    schemaVersion: 1,
  });
  await writeDoc(request, `memberships/${campaignId}_${player}`, {
    campaignId,
    uid: player,
    role: 'player',
    displayName: PLAYER_40,
    characterId,
    joinedAt: now,
    lastSeenAt: now,
  });

  // Dashboard card: the name does not run into the class and the status.
  await page.goto(`/campaigns/${campaignId}`);
  const dashboardCard = page.getByRole('link', { name: new RegExp(`^${NAME_40}`) });
  await expectTidy(dashboardCard);
  await expectOneLine(dashboardCard.getByText(NAME_40, { exact: true }));
  await expectNoSideScroll(page);

  // «Гравці кампанії»: the names do not run into «Прибрати».
  await page.goto(`/campaigns/${campaignId}/players`);
  const row = page.getByRole('listitem', { name: new RegExp(`^${NAME_40}`) });
  await expectTidy(row);
  await expectOneLine(row.getByText(NAME_40, { exact: true }));
  const remove = row.getByRole('button', { name: /Прибрати/ });
  const removeBox = (await remove.boundingBox())!;
  expect(removeBox.height).toBeGreaterThanOrEqual(44);
  await expectNoSideScroll(page);
});

test('LAYOUT-E2 (розд. 20): on a 360 × 640 screen the ornament covers no button, field or caption, also offline', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/login');
  await waitForServiceWorker(page);
  for (const offline of [false, true]) {
    await context.setOffline(offline);
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Поклик Підземелля' })).toBeVisible();

    // Vault over the logo and the brick wall at the bottom (CSS Module names keep the local name).
    const ornament = page.locator('svg[class*="_vaultArch_"], svg[class*="_wall_"]');
    await expect(ornament).toHaveCount(2);
    for (const o of await ornament.all()) {
      await expect(o).toHaveAttribute('aria-hidden', 'true');
      expect(await o.evaluate((e) => getComputedStyle(e).pointerEvents), 'the ornament takes no taps').toBe('none');
    }

    // The faint wall lies behind the bottom of the form by design: nothing of the
    // ornament may be painted over the controls. With hit testing forced on for
    // the ornament, each control is still the top element at its centre and corners.
    const controls = [
      page.getByLabel('Пошта'),
      page.getByLabel('Пароль', { exact: true }),
      page.getByRole('button', { name: 'Увійти', exact: true }),
      page.getByRole('button', { name: 'Створити акаунт' }),
      page.getByRole('button', { name: 'Забули пароль?' }),
      page.getByRole('heading', { level: 1, name: 'Поклик Підземелля' }),
      ...(await page.locator('main p').all()),
    ];
    await page.addStyleTag({ content: 'svg[class*="_vaultArch_"], svg[class*="_wall_"] { pointer-events: auto !important; }' });
    for (const control of controls) {
      const label = (await control.textContent())?.trim() || 'Пошта';
      const covered = await control.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const points = [
          [r.x + r.width / 2, r.y + r.height / 2],
          [r.x + 2, r.y + 2],
          [r.right - 2, r.y + 2],
          [r.x + 2, r.bottom - 2],
          [r.right - 2, r.bottom - 2],
        ];
        return points.some(([x, y]) => {
          const top = document.elementFromPoint(x!, y!);
          return !!top && !!top.closest('svg[class*="_vaultArch_"], svg[class*="_wall_"]');
        });
      });
      expect(covered, `ornament over «${label}»`).toBe(false);
    }
    await expectNoSideScroll(page);
  }
  await context.setOffline(false);
});
