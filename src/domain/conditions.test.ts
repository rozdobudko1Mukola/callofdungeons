import { describe, expect, it } from 'vitest';
import { addCondition, isValidConditions, removeCondition, setExhaustion } from './conditions';

const none = { items: [], exhaustion: 0 };

describe('own conditions (spec розд. 3, v28)', () => {
  it('COND-1: from the list and custom up to 30 characters; edges trimmed', () => {
    const a = addCondition(none, 'Отруєний');
    expect(a).toEqual({ ok: true, value: { items: ['Отруєний'], exhaustion: 0 } });
    if (!a.ok) throw new Error();
    expect(addCondition(a.value, "  П'яний  ")).toEqual({ ok: true, value: { items: ['Отруєний', "П'яний"], exhaustion: 0 } });
    expect(addCondition(none, 'я'.repeat(31))).toEqual({ ok: false, reason: 'tooLong' });
    expect(addCondition(none, '   ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('COND-2: no repeats, letter case ignored', () => {
    expect(addCondition({ items: ['Отруєний'], exhaustion: 0 }, 'отруєний')).toEqual({ ok: false, reason: 'repeat' });
  });

  it('COND-3: exhaustion starts at 1, level 1–6, «×» removes it completely', () => {
    const a = addCondition(none, 'виснаження');
    expect(a).toEqual({ ok: true, value: { items: [], exhaustion: 1 } });
    expect(setExhaustion({ items: [], exhaustion: 1 }, 9).exhaustion).toBe(6);
    expect(removeCondition({ items: ['Отруєний'], exhaustion: 4 }, 'Виснаження')).toEqual({ items: ['Отруєний'], exhaustion: 0 });
    expect(addCondition({ items: [], exhaustion: 2 }, 'Виснаження')).toEqual({ ok: false, reason: 'repeat' });
  });

  it('COND-4: not more than 20 (exhaustion counts)', () => {
    const items = Array.from({ length: 19 }, (_, i) => `Стан ${i}`);
    expect(addCondition({ items, exhaustion: 1 }, 'Ще один')).toEqual({ ok: false, reason: 'limit' });
    expect(addCondition({ items, exhaustion: 0 }, 'Ще один').ok).toBe(true);
  });

  it('COND-5: stored data check (backup file)', () => {
    expect(isValidConditions(none)).toBe(true);
    expect(isValidConditions({ items: ['Отруєний'], exhaustion: 3 })).toBe(true);
    expect(isValidConditions({ items: ['А', 'а'], exhaustion: 0 })).toBe(false);
    expect(isValidConditions({ items: [], exhaustion: 7 })).toBe(false);
    expect(isValidConditions({ items: ['Виснаження'], exhaustion: 0 })).toBe(false);
    expect(isValidConditions({ items: [' А'], exhaustion: 0 })).toBe(false);
    expect(isValidConditions({ items: [], exhaustion: 0, rounds: 2 })).toBe(false);
    expect(isValidConditions(undefined)).toBe(false);
  });
});
