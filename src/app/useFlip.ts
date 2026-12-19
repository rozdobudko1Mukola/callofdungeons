import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

// Smooth move (decision 165, design/tokens.md «Рух»): whatever changes place
// slides from the old place to the new one in `motion-move`, without a
// highlight. One helper for every list (FLIP: First, Last, Invert, Play).
// «Зменшити рух»: no movement, the element is simply in its new place.

const attr = (group: string) => `data-flip-${group}`;

/**
 * Marks an element that moves with its list: `<li {...flipKey(id)}>`. Lists
 * inside lists (rows inside sheet blocks) use another `group`.
 */
export const flipKey = (key: string, group = 'item') => ({ [attr(group)]: key });

type Place = { x: number; y: number };

function motionMs(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--motion-move').trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return 200;
  return raw.endsWith('ms') ? n : n * 1000;
}

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Animates the elements marked with `flipKey` inside `ref` when their order
 * changes (a move, a sort, a deletion closing the gap, a rejected write going
 * back). Places are taken relative to `ref`, so a page scroll moves nothing.
 * A new move cuts the running one short: every element ends in its place.
 *
 * `armed`: only a change right after `arm()` animates (sheet blocks: the menu
 * moves; a drag there has its own animation).
 */
export function useFlip(ref: RefObject<HTMLElement | null>, { armed = false, group = 'item' }: { armed?: boolean; group?: string } = {}) {
  const ATTR = attr(group);
  const last = useRef<{ order: string; places: Map<string, Place> } | null>(null);
  const running = useRef(new Map<string, Animation>());
  const armedUntil = useRef(0);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>(`[${ATTR}]`));
    // The running moves stop first, so the places below are the real ones.
    for (const a of running.current.values()) a.cancel();
    running.current.clear();
    const origin = root.getBoundingClientRect();
    const places = new Map<string, Place>();
    const byKey = new Map<string, HTMLElement>();
    for (const el of els) {
      const key = el.getAttribute(ATTR)!;
      const r = el.getBoundingClientRect();
      places.set(key, { x: r.left - origin.left, y: r.top - origin.top });
      byKey.set(key, el);
    }
    const order = els.map((el) => el.getAttribute(ATTR)).join('|');
    const prev = last.current;
    last.current = { order, places };
    if (!prev || prev.order === order) return;
    if (armed && Date.now() > armedUntil.current) return;
    armedUntil.current = 0;
    if (reducedMotion() || typeof Element.prototype.animate !== 'function') return;
    const duration = motionMs();
    for (const [key, now] of places) {
      const before = prev.places.get(key);
      if (!before) continue;
      const dx = before.x - now.x;
      const dy = before.y - now.y;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      const animation = byKey.get(key)!.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
        duration,
        easing: 'ease-out',
      });
      running.current.set(key, animation);
      animation.onfinish = () => running.current.delete(key);
    }
  });

  /** The next order change (within a few seconds) animates. */
  const arm = useCallback(() => {
    armedUntil.current = Date.now() + 5_000;
  }, []);
  return { arm };
}

let next = 0;
const newId = () => `r${(next += 1)}`;

/**
 * Stable keys for items stored without ids («Список» and «Ресурс ±» rows):
 * `expect(fn)` before a local move or delete says how the keys change once the
 * new items arrive, so the row keeps its key (and its element) at its new place.
 * Changes from another device keep the keys by place.
 */
export function useRowKeys(items: readonly unknown[], length = items.length) {
  const keys = useRef<string[]>([]);
  const pending = useRef<((keys: string[]) => string[]) | null>(null);
  const seen = useRef(items);
  if (seen.current !== items) {
    seen.current = items;
    if (pending.current) {
      keys.current = pending.current(keys.current);
      pending.current = null;
    }
  }
  // `length`: shown rows, a new row not saved yet included (it keeps its key once saved).
  if (keys.current.length > length) keys.current = keys.current.slice(0, length);
  while (keys.current.length < length) keys.current = [...keys.current, newId()];
  const expect = useCallback((fn: (keys: string[]) => string[]) => {
    pending.current = fn;
  }, []);
  return { keys: keys.current, expect };
}

/** Key changes for `useRowKeys`: item `i` moves by `dir`, or is deleted. */
export const keysMoved = (i: number, dir: -1 | 1) => (keys: string[]) => {
  const out = [...keys];
  const j = i + dir;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
};
export const keysDeleted = (i: number) => (keys: string[]) => keys.filter((_, j) => j !== i);
