import { describe, expect, it } from 'vitest';
import {
  LIST_LIMITS,
  canAddListItem,
  normalizeBlockTitle,
  checkCampaignForm,
  checkCharacterForm,
  checkLevel,
  metaWithinLimits,
  normalizeListItem,
  normalizeListValue,
  normalizeText,
  showCounter,
} from './fields';

const form = (over: Partial<{ name: string; className: string; level: string; race: string }> = {}) => ({
  name: 'Арін',
  className: '',
  level: '',
  race: '',
  ...over,
});

describe('form fields (spec розд. 16)', () => {
  it('FLD-1: empty or only spaces is not accepted', () => {
    expect(checkCampaignForm({ name: '' })).toEqual({ ok: false, error: 'nameEmpty' });
    expect(checkCampaignForm({ name: '   ' })).toEqual({ ok: false, error: 'nameEmpty' });
    expect(checkCharacterForm(form({ name: '  ' }))).toMatchObject({ ok: false, errors: { name: 'nameEmpty' } });
  });

  it('FLD-2: «  Арін  » is saved as «Арін»', () => {
    expect(checkCharacterForm(form({ name: '  Арін  ' }))).toMatchObject({ ok: true, value: { name: 'Арін' } });
    expect(checkCampaignForm({ name: ' Тіні Ейрдейлу ' })).toEqual({ ok: true, value: { name: 'Тіні Ейрдейлу' } });
  });

  it('FLD-3: level −1, 0, 21, 2.5 are refused; 1 and 20 accepted; empty gives 1', () => {
    expect(checkLevel('-1')).toEqual({ ok: false, reason: 'outOfRange' });
    expect(checkLevel('0')).toEqual({ ok: false, reason: 'outOfRange' });
    expect(checkLevel('21')).toEqual({ ok: false, reason: 'outOfRange' });
    expect(checkLevel('2.5')).toEqual({ ok: false, reason: 'notInteger' });
    expect(checkLevel('abc')).toEqual({ ok: false, reason: 'notInteger' });
    expect(checkLevel('1')).toEqual({ ok: true, level: 1 });
    expect(checkLevel('20')).toEqual({ ok: true, level: 20 });
    expect(checkLevel('')).toEqual({ ok: true, level: 1 });
    expect(checkLevel(' 7 ')).toEqual({ ok: true, level: 7 });
  });

  it('FLD-4: all field errors are reported at once', () => {
    expect(checkCharacterForm(form({ name: '', level: '25' }))).toEqual({
      ok: false,
      errors: { name: 'nameEmpty', level: 'levelOutOfRange' },
    });
  });

  it('FLD-5: limits 60 / 40 / 40 / 30 characters, no edge space after the cut', () => {
    expect(checkCampaignForm({ name: 'к'.repeat(70) })).toEqual({ ok: true, value: { name: 'к'.repeat(60) } });
    const r = checkCharacterForm(form({ name: 'и'.repeat(41), className: 'в'.repeat(45), race: 'р'.repeat(31) }));
    expect(r).toEqual({
      ok: true,
      value: { name: 'и'.repeat(40), className: 'в'.repeat(40), level: 1, race: 'р'.repeat(30) },
    });
    expect(normalizeText(`${'а'.repeat(29)} б`, 30)).toBe('а'.repeat(29));
  });

  it('FLD-6: counter shows near the limit', () => {
    expect(showCounter('а'.repeat(34), 40)).toBe(false);
    expect(showCounter('а'.repeat(35), 40)).toBe(true);
  });

  it('FLD-7: backup meta check uses the same limits', () => {
    const ok = { name: 'Арін', className: 'Паладин', level: 3, race: 'людина' };
    expect(metaWithinLimits(ok)).toBe(true);
    expect(metaWithinLimits({ ...ok, level: 25 })).toBe(false);
    expect(metaWithinLimits({ ...ok, level: 2.5 })).toBe(false);
    expect(metaWithinLimits({ ...ok, name: '' })).toBe(false);
    expect(metaWithinLimits({ ...ok, name: ' Арін' })).toBe(false);
    expect(metaWithinLimits({ ...ok, race: 'р'.repeat(31) })).toBe(false);
  });
});

describe('list rows (spec розд. 9, question 35)', () => {
  it('LIM-1: limits: name 30, number 10, 50 rows with headers', () => {
    expect(LIST_LIMITS).toEqual({ name: 30, value: 10, items: 50 });
  });

  it('LIM-2: a row without a name and a header without text are not saved', () => {
    expect(normalizeListItem({ kind: 'row', mark: 'none', name: '   ', value: '+1' })).toBeNull();
    expect(normalizeListItem({ kind: 'header', name: '' })).toBeNull();
  });

  it('LIM-3: name and number trimmed and cut by characters; the mark is kept', () => {
    const long = 'Ж'.repeat(35);
    expect(normalizeListItem({ kind: 'row', mark: 'expertise', name: `  ${long}`, value: ' +12345678901 ' })).toEqual({
      kind: 'row',
      mark: 'expertise',
      name: 'Ж'.repeat(30),
      value: '+123456789',
    });
    expect(normalizeListItem({ kind: 'header', name: ' СПР ' })).toEqual({ kind: 'header', name: 'СПР' });
    expect(normalizeListValue('   ')).toBe('');
  });

  it('LIM-4: the 51st row does not fit', () => {
    const row = { kind: 'row', mark: null, name: 'р', value: '' } as const;
    expect(canAddListItem(Array(49).fill(row))).toBe(true);
    expect(canAddListItem(Array(50).fill(row))).toBe(false);
  });
});

describe('block title (owner 17.12.2026)', () => {
  it('FLD-B1: trimmed, cut to 30; empty after trimming is not saved', () => {
    expect(normalizeBlockTitle('  Слоти заклять  ')).toBe('Слоти заклять');
    expect(normalizeBlockTitle('а'.repeat(31))).toBe('а'.repeat(30));
    expect(normalizeBlockTitle('   ')).toBeNull();
  });
});
