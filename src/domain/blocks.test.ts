import { describe, expect, it } from 'vitest';
import {
  conditionsData,
  groupTiles,
  hpLevel,
  listData,
  nextMark,
  parseInteger,
  sheetTabs,
  signed,
  slotLevels,
} from './blocks';
import { newPublicSheet } from './sheet';
import type { PrivateSheet, PublicSheet } from './types';

const block = (over: object) => ({ type: 'text', title: 'Т', order: 0, mode: 'dynamic', locked: false, data: {}, ...over });

describe('sheet view', () => {
  it('BLK-1: new sheet: «Бій» with HP, tiles, «Стани», «Характеристики»; «Навички»; «Нотатки» empty', () => {
    const tabs = sheetTabs(newPublicSheet(), null);
    expect(tabs.map((t) => t.title)).toEqual(['Бій', 'Навички', 'Нотатки']);
    expect(tabs[0]!.items.map((i) => (i.kind === 'system' ? i.key : i.block.title))).toEqual([
      'hp',
      'ac',
      'initiativeBonus',
      'passivePerception',
      'conditions',
      'Характеристики',
    ]);
    expect(tabs[1]!.items.map((i) => i.kind === 'block' && i.block.title)).toEqual(['Навички']);
    expect(tabs[2]!.items).toEqual([]);
    expect(groupTiles(tabs[0]!.items).map((r) => r.kind)).toEqual(['system', 'tiles', 'system', 'block']);
  });

  it('BLK-2: public and private blocks merge by tab id and sort with system blocks by order', () => {
    const pub: PublicSheet = newPublicSheet();
    pub.tabs.combat!.blocks = { b1: block({ title: 'Слоти', type: 'slots', order: 1.5 }) as never };
    pub.tabs.skills = { title: 'Навички', order: 2, blocks: {} };
    const priv: PrivateSheet = {
      schemaVersion: 1,
      tabs: {
        notes: { title: 'Нотатки', order: 1, blocks: { p1: block({ title: 'Особисті', order: 0 }) as never } },
        secret: { title: 'Таємне', order: 3, blocks: { p2: block({ order: 0 }) as never } },
      },
    };
    const tabs = sheetTabs(pub, priv);
    expect(tabs.map((t) => t.id)).toEqual(['combat', 'notes', 'skills', 'secret']);
    const combat = tabs[0]!.items.map((i) => (i.kind === 'system' ? i.key : i.ref.blockId));
    expect(combat).toEqual(['hp', 'ac', 'b1', 'initiativeBonus', 'passivePerception', 'conditions']);
    const notes = tabs[1]!.items[0]!;
    expect(notes.kind === 'block' && notes.ref).toEqual({ sheet: 'private', tabId: 'notes', blockId: 'p1' });
    // Tiles split by another block show as two rows.
    expect(groupTiles(tabs[0]!.items).map((r) => r.kind)).toEqual(['system', 'tiles', 'block', 'tiles', 'system']);
  });

  it('BLK-3: unknown block types are not shown; a lock on a dynamic block is ignored', () => {
    const pub = newPublicSheet();
    pub.tabs.notes!.blocks = {
      r: block({ type: 'records' }) as never,
      d: block({ mode: 'dynamic', locked: true }) as never,
    };
    const items = sheetTabs(pub, null)[1]!.items;
    expect(items).toHaveLength(1);
    expect(items[0]!.kind === 'block' && items[0]!.block.locked).toBe(false);
  });

  it('BLK-4: a sheet from before rules v2 shows «Стани» empty in «Бій»', () => {
    const pub = newPublicSheet();
    delete (pub.system as Partial<typeof pub.system>).conditions;
    expect(sheetTabs(pub, null)[0]!.items.at(-2)).toMatchObject({ kind: 'system', key: 'conditions' });
    expect(conditionsData(pub.system)).toEqual({ items: [], exhaustion: 0 });
  });
});

describe('list rows (DATA_MODEL_v10 розд. 3)', () => {
  it('LIST-1: a plain string (before v30) reads as a row without mark and number', () => {
    expect(listData({ items: ['Загальна'] }).items).toEqual([{ kind: 'row', mark: null, name: 'Загальна', value: '' }]);
  });

  it('LIST-2: rows and headers read as written; unknown marks are none of the three; junk is dropped', () => {
    expect(
      listData({
        items: [
          { kind: 'header', name: 'СПР' },
          { kind: 'row', mark: 'expertise', name: 'Скритність', value: '+7' },
          { kind: 'row', mark: 'legendary', name: 'Х', value: 5 },
          { kind: 'other', name: 'Y' },
          42,
          null,
        ],
      }).items,
    ).toEqual([
      { kind: 'header', name: 'СПР' },
      { kind: 'row', mark: 'expertise', name: 'Скритність', value: '+7' },
      { kind: 'row', mark: null, name: 'Х', value: '' },
    ]);
    expect(listData(undefined).items).toEqual([]);
  });

  it('LIST-3: a tap cycles none → proficient → expertise → none; null stays null', () => {
    expect(nextMark('none')).toBe('proficient');
    expect(nextMark('proficient')).toBe('expertise');
    expect(nextMark('expertise')).toBe('none');
    expect(nextMark(null)).toBeNull();
  });
});

describe('values', () => {
  it('BLK-5: slots sorted by level, used kept within 0…total', () => {
    expect(slotLevels({ '2': { total: 3, used: 5 }, '1': { total: 4, used: -1 }, x: { total: 1 } })).toEqual([
      { level: '1', total: 4, used: 0 },
      { level: '2', total: 3, used: 3 },
    ]);
  });

  it('BLK-6: HP bar thresholds 50% and 25%; 0 / 0 is an empty bar', () => {
    expect(hpLevel(24, 31).level).toBe('ok');
    expect(hpLevel(15, 31).level).toBe('mid');
    expect(hpLevel(7, 31).level).toBe('low');
    expect(hpLevel(0, 0)).toEqual({ percent: 0, level: 'low' });
    expect(hpLevel(40, 31).percent).toBe(100);
  });

  it('BLK-7: integers typed with a sign or spaces; anything else is null', () => {
    expect(parseInteger(' 7 ')).toBe(7);
    expect(parseInteger('+3')).toBe(3);
    expect(parseInteger('−2')).toBe(-2);
    expect(parseInteger('-2')).toBe(-2);
    for (const bad of ['', '2.5', 'abc', '1e3', '--1']) expect(parseInteger(bad)).toBeNull();
    expect(signed(3)).toBe('+3');
    expect(signed(0)).toBe('+0');
    expect(signed(-1)).toBe('−1');
  });
});
