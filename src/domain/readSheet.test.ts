import { describe, expect, it } from 'vitest';
import { blockSignatures, changedKeys, DEATH_SAVES_KEY, readTabs } from './readSheet';
import { newPublicSheet } from './sheet';
import type { Block } from './types';

const note = (title: string, text: string, order = 0): Block => ({
  type: 'text',
  title,
  order,
  mode: 'dynamic',
  locked: false,
  data: { text },
});

describe('blockSignatures / changedKeys (26: «щойно змінилось»)', () => {
  it('RS-D1: first sight lights nothing; a changed value lights only its block', () => {
    const seen = new Map<string, string>();
    const a = newPublicSheet();
    expect(changedKeys(seen, blockSignatures(a))).toEqual([]);
    const b = structuredClone(a);
    b.system.hp.data.current = 7;
    expect(changedKeys(seen, blockSignatures(b))).toEqual(['hp']);
    // The same state again: nothing.
    expect(changedKeys(seen, blockSignatures(b))).toEqual([]);
  });

  it('RS-D2: death saves are separate from HP', () => {
    const seen = new Map<string, string>();
    const a = newPublicSheet();
    changedKeys(seen, blockSignatures(a));
    const b = structuredClone(a);
    b.system.hp.data.deathSaves.failures = 1;
    expect(changedKeys(seen, blockSignatures(b))).toEqual([DEATH_SAVES_KEY]);
  });

  it('RS-D3: a regular block lights by id; moving it (order) is not a change; a block shown again is new', () => {
    const seen = new Map<string, string>();
    const a = newPublicSheet();
    a.tabs.notes!.blocks.n1 = note('Нотатка', 'a');
    changedKeys(seen, blockSignatures(a));
    const moved = structuredClone(a);
    moved.tabs.notes!.blocks.n1!.order = 5;
    expect(changedKeys(seen, blockSignatures(moved))).toEqual([]);
    const typed = structuredClone(moved);
    typed.tabs.notes!.blocks.n1!.data = { text: 'b' };
    expect(changedKeys(seen, blockSignatures(typed))).toEqual(['n1']);
    const shown = structuredClone(typed);
    shown.tabs.notes!.blocks.n2 = note('Друга', 'x', 1);
    expect(changedKeys(seen, blockSignatures(shown))).toEqual([]);
  });

  it('R-HL-D1 (рішення 36): the same values with fields in another order light nothing; only the changed block lights', () => {
    const seen = new Map<string, string>();
    const a = newPublicSheet();
    a.tabs.notes!.blocks.n1 = note('Нотатка', 'a');
    changedKeys(seen, blockSignatures(a));
    // Every map of the sheet rebuilt with its keys reversed, HP lowered.
    const reorder = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reorder)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reorder(x)]))
          : v;
    const b = reorder(structuredClone(a)) as typeof a;
    b.system.hp.data.current = 3;
    expect(changedKeys(seen, blockSignatures(b))).toEqual(['hp']);
  });

  it('R-HL-D2: lists keep their order: a reordered list is a change', () => {
    const seen = new Map<string, string>();
    const a = newPublicSheet();
    a.system.conditions.data = { items: ['Отруєна', 'Осліплена'], exhaustion: 0 };
    changedKeys(seen, blockSignatures(a));
    const b = structuredClone(a);
    b.system.conditions.data.items.reverse();
    expect(changedKeys(seen, blockSignatures(b))).toEqual(['conditions']);
  });
});

describe('readTabs (26: hidden tabs are absent)', () => {
  it('RS-D4: only public tabs with something in them', () => {
    const pub = newPublicSheet();
    pub.tabs.empty = { title: 'Порожня', order: 9, blocks: {} };
    pub.tabs.notes!.blocks = {};
    const tabs = readTabs(pub).map((t) => t.title);
    expect(tabs).toContain('Основна');
    expect(tabs).toContain('Навички');
    expect(tabs).not.toContain('Порожня');
    expect(tabs).not.toContain('Нотатки');
  });
});
