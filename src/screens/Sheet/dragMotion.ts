import { useEffect, useState } from 'react';

// Motion of dragging in «Збірка», shared by blocks and tabs (design/layout.md «Перетягування»).

/** Tokens of motion (design/tokens.md) read from CSS; the numbers are the same tokens for tests without styles. */
function token(name: string, fallback: number): number {
  if (typeof document === 'undefined') return fallback;
  const n = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(n) ? n : fallback;
}

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_QUERY).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(REDUCED_QUERY);
    const on = () => setReduced(list.matches);
    list.addEventListener('change', on);
    return () => list.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function useDragMotion(): { reduced: boolean; motionMs: number; holdMs: number } {
  const reduced = useReducedMotion();
  return { reduced, motionMs: reduced ? 0 : token('--motion-move', 200), holdMs: token('--drag-hold', 250) };
}
