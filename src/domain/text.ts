// Field limits are counted in characters (code points), the same way in UI
// and rules (CLAUDE.md розд. 5.11).

/** Number of characters (code points), not UTF-16 units. */
export function charLength(value: string): number {
  return Array.from(value).length;
}

/** Cuts a value to `max` characters without splitting a surrogate pair. */
export function limitChars(value: string, max: number): string {
  const chars = Array.from(value);
  return chars.length > max ? chars.slice(0, max).join('') : value;
}

export const DISPLAY_NAME_MAX = 40;

/**
 * Display name as written to Firestore: edge spaces trimmed, at most 40
 * characters. Empty string means «no name».
 */
export function normalizeDisplayName(raw: string | null | undefined): string {
  return limitChars((raw ?? '').trim(), DISPLAY_NAME_MAX).trim();
}

export type EmailCheck = { ok: true; email: string } | { ok: false; reason: 'empty' | 'noAt' };

/** Light check before sending a sign-in link; Firebase validates the rest. */
export function checkEmail(raw: string): EmailCheck {
  const email = raw.trim();
  if (email === '') return { ok: false, reason: 'empty' };
  if (!email.includes('@')) return { ok: false, reason: 'noAt' };
  return { ok: true, email };
}
