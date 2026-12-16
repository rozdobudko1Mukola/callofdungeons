import { describe, expect, it } from 'vitest';
import { CODE_ALPHABET, codeFieldValue, formatCode, generateCode, isValidCode, normalizeCodeInput } from './code';

describe('character code', () => {
  it('CODE-1: alphabet has 31 characters, no O 0 I 1 L', () => {
    expect(CODE_ALPHABET).toHaveLength(31);
    for (const c of 'O0I1L') expect(CODE_ALPHABET).not.toContain(c);
  });

  it('CODE-2: generated codes are valid and differ', () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateCode()));
    for (const c of codes) expect(isValidCode(c)).toBe(true);
    expect(codes.size).toBe(200);
  });

  it('CODE-3: generation skips bytes outside the fair range', () => {
    // 248 is above the last full block of 31 (248 = 8·31): it must be skipped.
    let call = 0;
    const code = generateCode((n) => new Uint8Array(n).fill(call++ === 0 ? 248 : 0));
    expect(code).toBe('AAAAAAAA');
  });

  it('CODE-4: «n4rx k7qm», «N4RXK7QM» and «N4RX-K7QM» give the same code', () => {
    for (const raw of ['n4rx k7qm', 'N4RXK7QM', 'N4RX-K7QM', ' n4rx-k7qm ']) {
      expect(normalizeCodeInput(raw)).toBe('N4RXK7QM');
    }
  });

  it('CODE-5: O→0 and I→1, so «N4RX-K7QO» is looked up as «N4RX-K7Q0»', () => {
    expect(normalizeCodeInput('N4RX-K7QO')).toBe('N4RXK7Q0');
    expect(normalizeCodeInput('i')).toBe('1');
    expect(isValidCode('N4RXK7Q0')).toBe(false);
  });

  it('CODE-6: input is cut to 8 characters; field shows the dash after the 4th', () => {
    expect(normalizeCodeInput('N4RXK7QMZZ')).toBe('N4RXK7QM');
    expect(codeFieldValue('n4r')).toBe('N4R');
    expect(codeFieldValue('n4rx')).toBe('N4RX');
    expect(codeFieldValue('n4rxk')).toBe('N4RX-K');
    expect(formatCode('N4RXK7QM')).toBe('N4RX-K7QM');
  });

  it('CODE-7: validity matches the rules regex', () => {
    expect(isValidCode('N4RXK7QM')).toBe(true);
    expect(isValidCode('N4RX-K7QM')).toBe(false);
    expect(isValidCode('n4rxk7qm')).toBe(false);
    expect(isValidCode('N4RXK7QL')).toBe(false);
    expect(isValidCode('N4RXK7Q')).toBe(false);
  });
});
