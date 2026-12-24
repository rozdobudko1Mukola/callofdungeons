import { expect, type Locator, type Page } from '@playwright/test';

type Box = { x: number; y: number; width: number; height: number };

/**
 * Boxes of several elements once the layout has settled: their animations have
 * finished and two frames in a row give the same boxes. All boxes of one
 * reading come from the same frame, so they can be compared with each other
 * (0.4-flaky-tests: no fixed waits, no measuring in the middle of a move).
 */
export async function settledBoxes(page: Page, locators: Locator[]): Promise<Box[]> {
  let boxes: Box[] = [];
  await expect
    .poll(
      async () => {
        const handles = await Promise.all(locators.map((l) => l.elementHandle()));
        const read = await page.evaluate(async (els) => {
          await Promise.all(els.flatMap((el) => el!.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))));
          const frame = () => new Promise((r) => requestAnimationFrame(() => r(undefined)));
          const rects = () =>
            els.map((el) => {
              const r = el!.getBoundingClientRect();
              return { x: r.x, y: r.y, width: r.width, height: r.height };
            });
          await frame();
          const a = rects();
          await frame();
          const b = rects();
          // An element React has replaced meanwhile reads 0 × 0, twice the same: find it again.
          return { a, b, attached: els.every((el) => el!.isConnected) };
        }, handles);
        boxes = read.b;
        return read.attached && JSON.stringify(read.a) === JSON.stringify(read.b);
      },
      { message: 'layout settles' },
    )
    .toBe(true);
  return boxes;
}
