// Character code (spec розд. 16, DATA_MODEL розд. 3 characterCodes):
// 8 characters from A–H J K M N P–Z 2–9 (no O, 0, I, 1, L). Stored without
// the dash (`N4RXK7QM`), shown as `N4RX-K7QM`.

export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;

const CODE_RE = /^[A-HJKMNP-Z2-9]{8}$/;

/** Same check as `validCode` in firestore.rules. */
export function isValidCode(code: string): boolean {
  return CODE_RE.test(code);
}

/** Random code. `random` returns n random bytes (crypto by default). */
export function generateCode(random: (n: number) => Uint8Array = cryptoBytes): string {
  let out = '';
  // Rejection sampling keeps every character equally likely.
  const limit = 256 - (256 % CODE_ALPHABET.length);
  while (out.length < CODE_LENGTH) {
    for (const byte of random(CODE_LENGTH * 2)) {
      if (byte < limit && out.length < CODE_LENGTH) out += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
  }
  return out;
}

function cryptoBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** `N4RXK7QM` → `N4RX-K7QM` (shorter input is shown as typed so far). */
export function formatCode(code: string): string {
  return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

/**
 * Raw input (typed or pasted) → stored form, at most 8 characters:
 * uppercase, spaces and dashes dropped, O→0 and I→1 (spec розд. 16, схема 30).
 * Characters that are not letters or digits are dropped as well.
 */
export function normalizeCodeInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/I/g, '1')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);
}

/** What the code field shows while typing: normalized, dash after the 4th. */
export function codeFieldValue(raw: string): string {
  return formatCode(normalizeCodeInput(raw));
}
