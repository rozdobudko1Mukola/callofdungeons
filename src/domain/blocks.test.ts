import { describe, expect, it } from 'vitest';
import { sheetBefore08 } from '../test/sheets';
import * as b from './blocks';
import {
  conditionsData,
  groupTiles,
  hpLevel,
  listData,
  nextMark,
  parseInteger,
  parseSignedInput,
  resourceData,
  addResourceRow,
  changeResourceRow,
  moveItemAt,
  sheetTabs,
  signed,
  slotLevels,
  switchMark,
  modeChange,
  setSlotTotal,
  changeSlotUsed,
  publicTabKeepsBlocks,
  removeItemAt,
} from './blocks';
import { newPublicSheet, newSpeedBlock } from './sheet';
import type { Block, Column, PrivateSheet, PublicSheet } from './types';

const block = (over: object) => ({ type: 'text', title: 'Т', order: 0, mode: 'dynamic', locked: false, data: {}, ...over });

describe('gridInOneRow (0.10, decision 270)', () => {
  const cells = (n: number, over: Partial<b.GridCell> = {}) =>
    Array.from({ length: n }, (_, i) => ({ name: 'СИЛ', value: '', note: '', ...(i === n - 1 ? over : {}) }));

  it('GR-01, GR-02 / 4–6 short cells, empty or full / one row', () => {
    for (const n of [4, 5, 6]) expect(b.gridInOneRow(cells(n))).toBe(true);
    expect(b.gridInOneRow(cells(6, { name: 'МУДР', value: '+10', note: '(20)' }))).toBe(true);
  });

  it('GR-03 / one long name, value or note / 3 per row', () => {
    for (const over of [{ name: 'МУДРІ' }, { value: '16 (+3)' }, { value: '+100' }, { note: 'рятун' }]) {
      expect(b.gridInOneRow(cells(6, over))).toBe(false);
    }
  });

  it('GR-04 / fewer than 4 or more than 6 cells / 3 per row', () => {
    for (const n of [0, 1, 3, 7, 12]) expect(b.gridInOneRow(cells(n))).toBe(false);
  });

  it('length is counted in characters, not in UTF-16 units', () => {
    expect(b.gridInOneRow(cells(6, { name: '𝟙𝟙𝟙𝟙' }))).toBe(true);
  });
});

describe('sheet view', () => {
  it('BLK-1: new sheet: «Бій» with HP, tiles, «Стани», «Характеристики», «Зброя» (0.8); «Навички»; «Закляття» (0.7); «Нотатки» empty', () => {
    const tabs = sheetTabs(newPublicSheet(), null);
    expect(tabs.map((t) => t.title)).toEqual(['Основна', 'Навички', 'Закляття', 'Нотатки']);
    expect(tabs[0]!.items.map((i) => (i.kind === 'system' ? i.key : i.block.title))).toEqual([
      'hp',
      'ac',
      'initiativeBonus',
      'passivePerception',
      'speed',
      'proficiencyBonus',
      'conditions',
      'Характеристики',
      'Зброя',
    ]);
    expect(tabs[1]!.items.map((i) => i.kind === 'block' && i.block.title)).toEqual(['Навички й рятунки']);
    expect(tabs[2]!.items.map((i) => i.kind === 'block' && i.block.type)).toEqual(['spells']);
    expect(tabs[3]!.items).toEqual([]);
    expect(groupTiles(tabs[0]!.items).map((r) => r.kind)).toEqual(['system', 'tiles', 'system', 'block', 'block']);
  });

  it('BLK-2: public and private blocks merge by tab id and sort with system blocks by order', () => {
    const pub: PublicSheet = newPublicSheet();
    pub.tabs.combat!.blocks = { b1: block({ title: 'Слоти', type: 'slots', order: 1.5 }) as never };
    pub.tabs.skills = { title: 'Навички', order: 2, blocks: {} };
    delete pub.tabs.spells;
    pub.tabs.notes!.order = 1;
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
    expect(combat).toEqual(['hp', 'ac', 'b1', 'initiativeBonus', 'passivePerception', 'speed', 'proficiencyBonus', 'conditions']);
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
    const pub = sheetBefore08();
    delete (pub.system as Partial<typeof pub.system>).conditions;
    delete pub.system.speed;
    delete pub.system.proficiencyBonus;
    const abil = Object.values(pub.tabs.combat!.blocks)[0]!;
    abil.order = 5; // as such a sheet has it
    expect(sheetTabs(pub, null)[0]!.items.at(-4)).toMatchObject({ kind: 'system', key: 'conditions' });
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
    expect(signed(0)).toBe('0');
    expect(signed(-1)).toBe('−1');
  });

  it('PT-12 (110): initiative bonus as typed: «+3», «3», «−2», «-2»; empty is 0; letters are null', () => {
    expect(parseSignedInput('+3')).toBe(3);
    expect(parseSignedInput('3')).toBe(3);
    expect(parseSignedInput('−2')).toBe(-2);
    expect(parseSignedInput('-2')).toBe(-2);
    expect(parseSignedInput('  ')).toBe(0);
    expect(parseSignedInput('x')).toBeNull();
  });
});

describe('«Збірка» edits', () => {
  const r = { kind: 'row' as const, name: 'Скритність', value: '+7' };

  it('BLK-B1: «Позначка» on gives ○ and keeps ● / ◆; off removes the mark; the number stays', () => {
    expect(switchMark({ ...r, mark: null }, true)).toEqual({ ...r, mark: 'none' });
    expect(switchMark({ ...r, mark: 'expertise' }, true)).toEqual({ ...r, mark: 'expertise' });
    expect(switchMark({ ...r, mark: 'proficient' }, false)).toEqual({ ...r, mark: null });
  });

  it('BLK-B2: a removed header leaves the rows under it', () => {
    const items = [{ kind: 'header' as const, name: 'СИЛ' }, { ...r, mark: 'none' as const }];
    expect(removeItemAt(items, 0)).toEqual([{ ...r, mark: 'none' }]);
  });

  it('BLK-B3: switching to dynamic removes the lock in the same write', () => {
    expect(modeChange('dynamic')).toEqual({ mode: 'dynamic', locked: false });
    expect(modeChange('static')).toEqual({ mode: 'static' });
  });

  it('BLK-B4: a smaller slot total keeps used within it; other levels unchanged', () => {
    const d = { '1': { total: 4, used: 3 }, '2': { total: 3, used: 1 } };
    expect(setSlotTotal(d, '1', 2)).toEqual({ '1': { total: 2, used: 2 }, '2': { total: 3, used: 1 } });
    expect(setSlotTotal(d, '2', 5)).toEqual({ '1': { total: 4, used: 3 }, '2': { total: 5, used: 1 } });
  });

  it('N-05: slot «−» spends one, «+» brings one back, never past 0 or the total', () => {
    const d = { '1': { total: 3, used: 0 }, '2': { total: 2, used: 2 } };
    expect(changeSlotUsed(d, '1', 1)).toEqual({ '1': { total: 3, used: 1 }, '2': { total: 2, used: 2 } });
    expect(changeSlotUsed(d, '1', -1)['1']).toEqual({ total: 3, used: 0 });
    expect(changeSlotUsed(d, '2', 1)['2']).toEqual({ total: 2, used: 2 });
    expect(changeSlotUsed(d, '2', -1)['2']).toEqual({ total: 2, used: 1 });
  });

  it('BLK-B5: a public tab keeps blocks when another regular or a system block stays in it', () => {
    const s = newPublicSheet(() => 'x');
    expect(publicTabKeepsBlocks(s, 'skills', 'x')).toBe(false);
    expect(publicTabKeepsBlocks(s, 'combat', 'x')).toBe(true); // system blocks
    s.tabs.skills!.blocks.y = block({}) as Block;
    expect(publicTabKeepsBlocks(s, 'skills', 'x')).toBe(true);
  });
});

describe('palette and locks (plan 3c)', () => {
  it('newBlock: resource and slots dynamic, the rest static; never locked', () => {
    for (const type of b.PALETTE_TYPES) {
      const block = b.newBlock(type, 'X', 3);
      expect(block.mode).toBe(type === 'resource' || type === 'slots' ? 'dynamic' : 'static');
      expect([block.locked, block.order, block.title]).toEqual([false, 3, 'X']);
    }
  });

  it('addSlotLevel: next after the highest, gaps kept, nothing past 9', () => {
    expect(b.addSlotLevel({})).toEqual({ '1': { total: 0, used: 0 } });
    expect(Object.keys(b.addSlotLevel({ '1': { total: 4, used: 1 }, '3': { total: 2, used: 0 } }))).toEqual(['1', '3', '4']);
    expect(b.canAddSlotLevel({ '9': { total: 1, used: 0 } })).toBe(false);
    expect(b.addSlotLevel({ '9': { total: 1, used: 0 } })).toEqual({ '9': { total: 1, used: 0 } });
  });

  it('addGridCell: up to 12 cells', () => {
    const twelve = Array.from({ length: 12 }, () => ({ name: 'a', value: '', note: '' }));
    expect(b.addGridCell(twelve, 'b')).toHaveLength(12);
    expect(b.addGridCell([], 'Клітинка 1')).toEqual([{ name: 'Клітинка 1', value: '', note: '' }]);
  });
});

describe('reordering (plan 3c, part 2)', () => {
  const ids = ['abil', 'skills'];
  const fresh = () => {
    let n = 0;
    return sheetBefore08(() => ids[n++]!);
  };
  const names = (tab: b.TabView) => tab.items.map((i) => (i.kind === 'system' ? i.key : i.block.title));
  /** Applies the changes to a copy of the public sheet (as the write does: `tabId` moves, `column` is set). */
  const apply = (pub: PublicSheet, changes: b.OrderChange[]) => {
    const next = structuredClone(pub);
    for (const c of changes) {
      if (c.kind === 'block' && c.ref.sheet === 'private') continue; // the private sheet is not checked here
      const column = c.column !== undefined ? { column: c.column } : {};
      if (c.kind === 'system') {
        if (c.absent) next.system.speed = newSpeedBlock(c.absent, c.order);
        Object.assign(next.system[c.key]!, { order: c.order, ...column }, c.tabId ? { tabId: c.tabId } : {});
      } else if (c.tabId) {
        delete next.tabs[c.ref.tabId]!.blocks[c.ref.blockId];
        next.tabs[c.tabId]!.blocks[c.ref.blockId] = { ...c.block, order: c.order, ...column };
      } else Object.assign(next.tabs[c.ref.tabId]!.blocks[c.ref.blockId]!, { order: c.order, ...column });
    }
    return next;
  };
  const combat = (pub: PublicSheet) => sheetTabs(pub, null).find((t) => t.id === 'combat')!;
  const tiles: b.MoveTarget = { kind: 'system', keys: ['ac', 'initiativeBonus', 'passivePerception'] };
  const abil: b.MoveTarget = { kind: 'block', tabId: 'combat', blockId: 'abil' };

  it('MOV-D1 / new sheet / «Стани» up / above the tiles, «Бій» renumbered 0…7, only changed items written', () => {
    const pub = fresh();
    const changes = b.reorder(combat(pub), { kind: 'system', keys: ['conditions'] }, 'up');
    expect(changes.map((c) => (c.kind === 'system' ? `${c.key}:${c.order}` : ''))).toEqual([
      'conditions:1',
      'ac:2',
      'initiativeBonus:3',
      'passivePerception:4',
      'speed:5',
      'proficiencyBonus:6',
    ]);
    expect(names(combat(apply(pub, changes)))).toEqual(['hp', 'conditions', 'ac', 'initiativeBonus', 'passivePerception', 'speed', 'proficiencyBonus', 'Характеристики']);
  });

  it('MOV-D2 / new sheet / tiles down, «Характеристики» top, HP bottom / the tiles move as one unit', () => {
    let pub = fresh();
    pub = apply(pub, b.reorder(combat(pub), tiles, 'down'));
    expect(names(combat(pub))).toEqual(['hp', 'conditions', 'ac', 'initiativeBonus', 'passivePerception', 'speed', 'proficiencyBonus', 'Характеристики']);
    pub = apply(pub, b.reorder(combat(pub), abil, 'top'));
    expect(names(combat(pub))[0]).toBe('Характеристики');
    pub = apply(pub, b.reorder(combat(pub), { kind: 'system', keys: ['hp'] }, 'bottom'));
    expect(names(combat(pub)).at(-1)).toBe('hp');
  });

  it('MOV-D3 / first and last unit / «Вище» on the first, «Нижче» on the last, unknown target / nothing to write', () => {
    const pub = fresh();
    expect(b.reorder(combat(pub), { kind: 'system', keys: ['hp'] }, 'up')).toEqual([]);
    expect(b.reorder(combat(pub), { kind: 'system', keys: ['hp'] }, 'top')).toEqual([]);
    expect(b.reorder(combat(pub), abil, 'down')).toEqual([]);
    expect(b.reorder(combat(pub), { kind: 'block', tabId: 'combat', blockId: 'nope' }, 'up')).toEqual([]);
  });

  it('MOV-D4 / new sheet / place of units / the tiles count as one unit', () => {
    const tabs = sheetTabs(fresh(), null);
    expect(b.findTarget(tabs, tiles)).toMatchObject({ index: 1, count: 4 });
    expect(b.findTarget(tabs, { kind: 'system', keys: ['initiativeBonus'] })).toMatchObject({ index: 1 });
    expect(b.findTarget(tabs, { kind: 'block', tabId: 'skills', blockId: 'skills' })).toMatchObject({ index: 0, count: 1 });
  });

  it('MOV-D5 / new sheet / tiles to «Нотатки», «Характеристики» to «Навички» / at the end of the tab, tab id written', () => {
    let pub = fresh();
    let tabs = sheetTabs(pub, null);
    const toNotes = b.moveToTab(tabs, tiles, 'notes');
    expect(toNotes).toEqual([
      { kind: 'system', key: 'ac', order: 0, column: 1, tabId: 'notes' },
      { kind: 'system', key: 'initiativeBonus', order: 1, column: 1, tabId: 'notes' },
      { kind: 'system', key: 'passivePerception', order: 2, column: 1, tabId: 'notes' },
      { kind: 'system', key: 'speed', order: 3, column: 1, tabId: 'notes' },
      { kind: 'system', key: 'proficiencyBonus', order: 4, column: 1, tabId: 'notes' },
    ]);
    pub = apply(pub, toNotes);
    tabs = sheetTabs(pub, null);
    expect(names(tabs.find((t) => t.id === 'notes')!)).toEqual(['ac', 'initiativeBonus', 'passivePerception', 'speed', 'proficiencyBonus']);
    const toSkills = b.moveToTab(tabs, abil, 'skills');
    // «Навички» gets its columns (its only block stays left); the block arrives at the bottom of the right one.
    expect(toSkills).toMatchObject([
      { kind: 'block', order: 0, column: 1, ref: { tabId: 'skills', blockId: 'skills' } },
      { kind: 'block', order: 1, column: 2, tabId: 'skills', ref: { tabId: 'combat', blockId: 'abil' } },
    ]);
    expect(b.moveToTab(tabs, abil, 'combat')).toEqual([]);
  });

  it('SPD-02 / sheet made before 0.5 / shown last, nothing else moves; written only when something goes after it', () => {
    const pub = fresh();
    delete pub.system.speed;
    // «Швидкість» alone is missing.
    pub.system.proficiencyBonus!.order = 4;
    pub.system.conditions.order = 5;
    pub.tabs.combat!.blocks.abil!.order = 6;
    const old = combat(pub);
    expect(names(old)).toEqual(['hp', 'ac', 'initiativeBonus', 'passivePerception', 'proficiencyBonus', 'conditions', 'Характеристики', 'speed']);
    expect(old.items.slice(0, 7).map((i) => i.order)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    // A move of other blocks leaves it out of the write.
    expect(b.reorder(old, { kind: 'system', keys: ['conditions'] }, 'up').some((c) => c.kind === 'system' && c.key === 'speed')).toBe(false);
    const speed: b.MoveTarget = { kind: 'system', keys: ['speed'] };
    const up = b.reorder(old, speed, 'up');
    expect(up[0]).toEqual({ kind: 'system', key: 'speed', order: 6, absent: 'combat' });
    expect(names(combat(apply(pub, up))).slice(-2)).toEqual(['speed', 'Характеристики']);
    // Another block below it, from here and from another tab: it is stored where it is.
    expect(names(combat(apply(pub, b.reorder(old, abil, 'bottom')))).slice(-2)).toEqual(['speed', 'Характеристики']);
    const arrive = b.moveToTab(sheetTabs(pub, null), { kind: 'block', tabId: 'skills', blockId: 'skills' }, 'combat');
    expect(names(combat(apply(pub, arrive))).slice(-2)).toEqual(['speed', 'Навички й рятунки']);
    // To another tab.
    expect(b.moveToTab(sheetTabs(pub, null), speed, 'skills')).toContainEqual(
      { kind: 'system', key: 'speed', order: 1, column: 2, tabId: 'skills', absent: 'combat' },
    );
  });

  it('MOV-D6 / tab «Секрети» only in the private sheet / HP there and back; private block out / tab added to public, then dropped', () => {
    const pub = fresh();
    const priv: PrivateSheet = {
      schemaVersion: 1,
      tabs: { secret: { title: 'Секрети', order: 3, blocks: { p1: { ...b.newBlock('text', 'Борги', 0) } } } },
    };
    let tabs = sheetTabs(pub, priv);
    const hp: b.MoveTarget = { kind: 'system', keys: ['hp'] };
    let changes = b.moveToTab(tabs, hp, 'secret');
    expect(b.tabMovePlan(pub, priv, tabs, changes, 'combat', 'secret')).toEqual({
      addTab: { public: { tabId: 'secret', title: 'Секрети', order: 3 } },
      dropPublicTab: null,
    });
    // HP is in «Секрети» now; going back leaves only private blocks there.
    const there = apply(pub, changes);
    there.system.hp.tabId = 'secret';
    there.tabs.secret = { title: 'Секрети', order: 3, blocks: {} };
    tabs = sheetTabs(there, priv);
    changes = b.moveToTab(tabs, hp, 'combat');
    expect(b.tabMovePlan(there, priv, tabs, changes, 'secret', 'combat')).toEqual({ addTab: {}, dropPublicTab: 'secret' });
    // A private block to «Навички»: the private sheet gets the tab; nothing public leaves.
    changes = b.moveToTab(tabs, { kind: 'block', tabId: 'secret', blockId: 'p1' }, 'skills');
    expect(b.tabMovePlan(there, priv, tabs, changes, 'secret', 'skills')).toEqual({
      addTab: { private: { tabId: 'skills', title: 'Навички', order: 1 } },
      dropPublicTab: null,
    });
  });

  it('MOV-D7 / public «Навички» emptied, no private tab / move its only block / the empty tab stays public', () => {
    const pub = fresh();
    const tabs = sheetTabs(pub, null);
    const changes = b.moveToTab(tabs, { kind: 'block', tabId: 'skills', blockId: 'skills' }, 'notes');
    expect(b.tabMovePlan(pub, null, tabs, changes, 'skills', 'notes')).toEqual({ addTab: {}, dropPublicTab: null });
  });
});

describe('free layout: columns of the right part (0.2.1, decisions 86–92)', () => {
  /** «Навички» with text blocks named by `titles`, each with the stored column (undefined: none). */
  const skills = (blocks: [string, Column | undefined][]) => {
    let n = 0;
    const pub = sheetBefore08(() => ['abil', 'skills'][n++]!);
    pub.tabs.skills!.blocks = {};
    blocks.forEach(([title, column], i) => {
      pub.tabs.skills!.blocks[title] = { ...b.newBlock('text', title, i), ...(column ? { column } : {}) };
    });
    return pub;
  };
  const tab = (pub: ReturnType<typeof skills>, id = 'skills') => sheetTabs(pub, null).find((x) => x.id === id)!;
  const cols = (t: b.TabView) => b.splitColumns(b.tabUnits(t)).map((c) => c.map((u) => u.key.slice(2)));
  const target = (title: string): b.MoveTarget => ({ kind: 'block', tabId: 'skills', blockId: title });
  const brief = (changes: b.OrderChange[]) =>
    changes.map((c) => [c.kind === 'block' ? c.ref.blockId : c.key, c.order, c.column, c.tabId ?? null]);

  it('DL-01 / old sheet, 4 blocks without `column` / split / 1, 3 left; 2, 4 right, as before 0.2.1', () => {
    expect(cols(tab(skills([['a', undefined], ['b', undefined], ['c', undefined], ['d', undefined]])))).toEqual([
      ['a', 'c'],
      ['b', 'd'],
    ]);
  });

  it('DL-01b / stored columns, some invalid / split / by `column`, in `order`; an invalid value reads as none', () => {
    const pub = skills([['a', 2], ['b', 2], ['c', 1], ['d', undefined]]);
    (pub.tabs.skills!.blocks.d as unknown as { column: number }).column = 7;
    // d has no valid column: its place (4th, even) → right.
    expect(cols(tab(pub))).toEqual([['c'], ['a', 'b', 'd']]);
  });

  it('DL-16 / left 3, right 2 / new block column / right; equal → left; «Бій» none', () => {
    expect(b.newBlockColumn(tab(skills([['a', 1], ['b', 1], ['c', 1], ['d', 2], ['e', 2]])))).toBe(2);
    expect(b.newBlockColumn(tab(skills([['a', 1], ['b', 2]])))).toBe(1);
    expect(b.newBlockColumn(tab(skills([['a', 2], ['b', 2]])))).toBe(1);
    expect(b.newBlockColumn(tab(skills([]), 'combat'))).toBeUndefined();
    expect(b.newBlock('text', 'T', 3, 2)).toMatchObject({ order: 3, column: 2 });
    expect(b.newBlock('text', 'T', 3)).not.toHaveProperty('column');
  });

  it('DL-03 / old sheet a b c d / a dropped under d in the right column / one batch: every block gets its column, a at the bottom right', () => {
    const t = tab(skills([['a', undefined], ['b', undefined], ['c', undefined], ['d', undefined]]));
    expect(brief(b.dropUnit([t], target('a'), 'skills', 2, 2))).toEqual([
      ['b', 0, 2, null],
      ['c', 1, 1, null],
      ['d', 2, 2, null],
      ['a', 3, 2, null],
    ]);
  });

  it('DL-04 / after DL-03 / phone order / follows `order`: b c d a, the others keep their order', () => {
    const pub = skills([['b', 2], ['c', 1], ['d', 2], ['a', 2]]);
    expect(tab(pub).items.map((i) => (i.kind === 'block' ? i.ref.blockId : i.key))).toEqual(['b', 'c', 'd', 'a']);
  });

  it('DL-07 / a left / «У праву колонку» / bottom of the right column; the current column gives nothing', () => {
    const t = tab(skills([['a', 1], ['b', 2], ['c', 1], ['d', 2]]));
    expect(brief(b.moveToColumn(t, target('a'), 2))).toEqual([
      ['b', 0, 2, null],
      ['c', 1, 1, null],
      ['d', 2, 2, null],
      ['a', 3, 2, null],
    ]);
    expect(b.moveToColumn(t, target('a'), 1)).toEqual([]);
  });

  it('DL-08 / right column A, B / menu of B «Вище» / B above A; the left column untouched', () => {
    const t = tab(skills([['l1', 1], ['A', 2], ['l2', 1], ['B', 2]]));
    const changes = b.reorderInColumn(t, target('B'), 'up');
    expect(brief(changes)).toEqual([
      ['B', 1, 2, null],
      ['A', 2, 2, null],
      ['l2', 3, 1, null],
    ]);
    expect(b.columnPlace(t, target('B'))).toEqual({ column: 2, index: 1, count: 2 });
    expect(b.reorderInColumn(t, target('A'), 'up')).toEqual([]);
  });

  it('DL-09 / «Навички» on the right / dropped at place 2 of «Бій» / moves to «Бій» there; «Навички» keeps its places, gets columns', () => {
    let n = 0;
    const pub = sheetBefore08(() => ['abil', 'skills'][n++]!);
    pub.tabs.skills!.blocks.t1 = b.newBlock('text', 'Т', 1);
    const tabs = sheetTabs(pub, null);
    const changes = b.dropUnit(tabs, { kind: 'block', tabId: 'skills', blockId: 'skills' }, 'combat', null, 1);
    // «Бій» has no columns: ХП 0, «Навички» 1, then the tiles, «Стани», «Характеристики» renumbered.
    expect(brief(changes)).toEqual([
      ['t1', 1, 2, null],
      ['skills', 1, undefined, 'combat'],
      ['ac', 2, undefined, null],
      ['initiativeBonus', 3, undefined, null],
      ['passivePerception', 4, undefined, null],
      ['speed', 5, undefined, null],
      ['proficiencyBonus', 6, undefined, null],
      ['conditions', 7, undefined, null],
      ['abil', 8, undefined, null],
    ]);
  });

  it('DL-09b / a system block in two columns / into the empty right column / `tabId` and `column` written, tiles move together', () => {
    let n = 0;
    const pub = sheetBefore08(() => ['abil', 'skills'][n++]!);
    const tabs = sheetTabs(pub, null);
    const tiles: b.MoveTarget = { kind: 'system', keys: ['ac', 'initiativeBonus', 'passivePerception'] };
    // The right column is empty: by `order` the tiles come after «Навички» (left).
    expect(brief(b.dropUnit(tabs, tiles, 'skills', 2, 0))).toEqual([
      ['skills', 0, 1, null],
      ['ac', 1, 2, 'skills'],
      ['initiativeBonus', 2, 2, 'skills'],
      ['passivePerception', 3, 2, 'skills'],
      ['speed', 4, 2, 'skills'],
      ['proficiencyBonus', 5, 2, 'skills'],
    ]);
  });

  it('DL-12 / drop at its own place / nothing to write', () => {
    const t = tab(skills([['a', 1], ['b', 2]]));
    expect(b.dropUnit([t], target('b'), 'skills', 2, 0)).toEqual([]);
  });

  it('RR (102, 116): resource rows — old shape is one unnamed row; add up to 20; a max below the current clamps it', () => {
    expect(resourceData({ current: 2, max: 4 })).toEqual({ rows: [{ name: '', current: 2, max: 4 }] });
    expect(resourceData({ rows: [{ name: 'Ки', current: 1, max: 0 }] })).toEqual({ rows: [{ name: 'Ки', current: 1, max: 0 }] });
    const twenty = Array.from({ length: 20 }, () => ({ name: '', current: 0, max: 0 }));
    expect(addResourceRow(twenty)).toHaveLength(20);
    expect(addResourceRow([])).toEqual([{ name: '', current: 0, max: 0 }]);
    const rows = [{ name: 'Ки', current: 4, max: 5 }];
    expect(changeResourceRow(rows, 0, { max: 3 })).toEqual([{ name: 'Ки', current: 3, max: 3 }]);
    expect(changeResourceRow(rows, 0, { max: 0, current: 40 })).toEqual([{ name: 'Ки', current: 40, max: 0 }]);
    expect(moveItemAt(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItemAt(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});
