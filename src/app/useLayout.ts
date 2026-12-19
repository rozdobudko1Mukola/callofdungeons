import { useSyncExternalStore } from 'react';

/**
 * Screen layouts of the player sheet (spec розд. 3, DESIGN_SYSTEM розд. 8):
 * phone (tabs), portrait tablet (left column 320 px, one column on the right),
 * landscape tablet and desktop (left column 380 px, two columns).
 * Breakpoints are not tokens (CSS variables do not work in media queries),
 * so they live here only; CSS follows the layout through class names.
 */
export type Layout = 'phone' | 'portrait' | 'landscape';

export const PORTRAIT_QUERY = '(min-width: 768px)';
export const LANDSCAPE_QUERY = '(min-width: 1024px)';

function match(query: string): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const lists = [PORTRAIT_QUERY, LANDSCAPE_QUERY].map((q) => window.matchMedia(q));
  for (const l of lists) l.addEventListener('change', onChange);
  return () => {
    for (const l of lists) l.removeEventListener('change', onChange);
  };
}

function current(): Layout {
  if (match(LANDSCAPE_QUERY)) return 'landscape';
  if (match(PORTRAIT_QUERY)) return 'portrait';
  return 'phone';
}

/** The current layout, updated when the window is resized or the tablet turned. */
export function useLayout(): Layout {
  return useSyncExternalStore(subscribe, current, () => 'phone');
}

export const DESKTOP_QUERY = `${LANDSCAPE_QUERY} and (hover: hover)`;

function subscribeDesktop(onChange: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const list = window.matchMedia(DESKTOP_QUERY);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
}

/**
 * Desktop: the wide layout on a device with hover (as the hover tooltips,
 * decision 108). A landscape tablet by touch is not a desktop.
 */
export function useDesktop(): boolean {
  return useSyncExternalStore(subscribeDesktop, () => match(DESKTOP_QUERY), () => false);
}
