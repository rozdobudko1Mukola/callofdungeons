// Own tabs (0.7, spec/tabs.md). Test-case format: ID / preconditions / steps / expected.
import { describe, expect, it } from 'vitest';
import { sheetBefore08 } from '../test/sheets';
import { makeBackup } from './backup';
import { sheetTabs } from './blocks';
import { parsePrivateSheet, parsePublicSheet } from './parse';
import { readTabs } from './readSheet';
import { readBackup } from './restore';
import { newPublicSheet } from './sheet';
import { canAddTab, movableTabs, moveTab, newTabId, nextTabOrder, normalizeTabTitle, tabAfter, tabRemoval } from './tabs';
import type { Block, PrivateSheet, PublicSheet } from './types';

const text = (title: string, order = 0): Block => ({ type: 'text', title, order, mode: 'static', locked: false, data: { text: '' } });
const priv = (tabs: PrivateSheet['tabs']): PrivateSheet => ({ schemaVersion: 1, tabs });
const raw = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, unknown>;
const who = { name: 'Нір', className: '', level: 1, race: '' };

describe('own tabs', () => {
  it('TB-02, TB-03 / spaces; 30 and 31 characters / nothing; the 31st is cut', () => {
    expect(normalizeTabTitle('   ')).toBeNull();
    expect(normalizeTabTitle('  Інвентар ')).toBe('Інвентар');
    expect(normalizeTabTitle('я'.repeat(30))).toHaveLength(30);
    expect(normalizeTabTitle('я'.repeat(31))).toHaveLength(30);
  });

  it('TB-01, TB-03 / 4 tabs, 9 tabs, 10 tabs / a new one / last by order; the tenth fits, the eleventh does not', () => {
    const pub = newPublicSheet();
    expect(nextTabOrder(sheetTabs(pub, null))).toBe(4);
    for (let i = 4; i < 9; i++) pub.tabs[`t${i}`] = { title: 'Інвентар', order: i, blocks: {} };
    expect(canAddTab(sheetTabs(pub, null))).toBe(true);
    pub.tabs.t9 = { title: 'Інвентар', order: 9, blocks: {} };
    expect(canAddTab(sheetTabs(pub, null))).toBe(false);
    expect(newTabId()).toMatch(/^t[0-9a-f]{18}$/);
  });

  it('TB-07, TB-08, TB-19 / private and system blocks in the tab / removal / private counted, system named, after the last block of «Основна»', () => {
    const pub = sheetBefore08();
    pub.tabs.notes!.blocks = { a: text('А'), b: text('Б', 1) };
    pub.system.conditions = { ...pub.system.conditions, tabId: 'notes', order: 3 };
    pub.system.ac = { ...pub.system.ac, tabId: 'notes', order: 2 };
    const hidden = priv({ notes: { title: 'Нотатки', order: 2, blocks: { c: text('В', 4) } } });
    const removal = tabRemoval(pub, hidden, sheetTabs(pub, hidden), 'notes');
    // «Характеристики» is the last in «Основна» with order 7.
    expect(removal).toEqual({
      tabId: 'notes',
      blocks: 3,
      system: [
        { key: 'ac', order: 8 },
        { key: 'conditions', order: 9 },
      ],
      mainTabId: 'combat',
    });
  });

  it('TB-05 / «Основна» / removal / none; an empty tab has nothing to warn about', () => {
    const pub = newPublicSheet();
    const tabs = sheetTabs(pub, null);
    expect(tabRemoval(pub, null, tabs, 'combat')).toBeNull();
    expect(tabRemoval(pub, null, tabs, 'gone')).toBeNull();
    expect(tabRemoval(pub, null, tabs, 'notes')).toMatchObject({ blocks: 0, system: [] });
  });

  it('TB-07b / a block of a later version, not shown here / removal / still counted, so the tab is not deleted silently', () => {
    const pub = newPublicSheet();
    pub.tabs.notes!.blocks.r = { ...text('Записи'), type: 'records' as Block['type'] };
    expect(tabRemoval(pub, null, sheetTabs(pub, null), 'notes')!.blocks).toBe(1);
  });

  it('TB-06 / phone and tablet / tab to open after a deletion / on the left; the first on the tablet: the next one', () => {
    const tabs = sheetTabs(newPublicSheet(), null);
    expect(tabAfter(tabs, 'skills')).toBe('combat');
    expect(tabAfter(tabs.slice(1), 'notes')).toBe('spells');
    expect(tabAfter(tabs.slice(1), 'skills')).toBe('spells');
    expect(tabAfter(tabs.slice(1, 2), 'skills')).toBeUndefined();
  });
});

describe('leftovers of a deleted tab (risk 30)', () => {
  const withLeftovers = (): Record<string, unknown> => {
    const d = raw(newPublicSheet());
    Object.assign(d.tabs as object, {
      // A late value, a late rename, a late order of a block of the deleted tab.
      gone1: { blocks: { x: { data: { text: 'пізно' } } } },
      gone2: { title: 'Знову тут' },
      gone3: { blocks: { y: { order: 2 } } },
    });
    ((d.tabs as Record<string, { blocks: object }>).skills!).blocks = { z: { title: 'Без типу' }, ok: text('Є') };
    return d;
  };

  it('TB-12 / leftovers in the document / sheet, read-only sheet / not shown, the live blocks stay', () => {
    const pub = parsePublicSheet(withLeftovers());
    expect(sheetTabs(pub, null).map((t) => t.id)).toEqual(['combat', 'skills', 'spells', 'notes']);
    expect(Object.keys(pub.tabs.skills!.blocks)).toEqual(['ok']);
    expect(readTabs(pub).map((t) => t.id)).toEqual(['combat', 'skills']);
    expect(parsePrivateSheet({ tabs: { gone: { blocks: { x: { title: 'А' } } } } }).tabs).toEqual({});
  });

  it('TB-12 / leftovers and a system block moved into the deleted tab / a new backup / restores, КЗ in «Основна»', () => {
    const d = withLeftovers();
    (d.system as Record<string, { tabId: string }>).ac!.tabId = 'gone1';
    const pub = parsePublicSheet(d);
    const check = readBackup(JSON.stringify(makeBackup(who, pub, null)));
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(Object.keys(check.plan.publicSheet.tabs)).toEqual(['combat', 'skills', 'spells', 'notes']);
    expect(check.plan.publicSheet.system.ac.tabId).toBe('combat');
    expect(sheetTabs(pub, null)[0]!.items.some((i) => i.kind === 'system' && i.key === 'ac')).toBe(true);
  });

  it('TB-15 / own tabs, hidden blocks / copy and restore / the same titles, order and blocks', () => {
    const pub: PublicSheet = newPublicSheet();
    pub.tabs.t1 = { title: 'Інвентар', order: 3, blocks: { b1: text('Мотузка') } };
    pub.tabs.t2 = { title: 'Інвентар', order: 4, blocks: {} };
    const hidden = priv({ t1: { title: 'Інвентар', order: 3, blocks: { b2: text('Скарб', 1) } } });
    const check = readBackup(JSON.stringify(makeBackup(who, pub, hidden)));
    expect(check).toMatchObject({ ok: true, plan: { publicSheet: pub, privateSheet: hidden } });
  });

  /** The sheet after `moveTab`, as the batch writes it. */
  const moved = (pub: PublicSheet, id: string, index: number) => {
    const next = structuredClone(pub);
    const changes = moveTab(sheetTabs(pub, null), id, index);
    for (const c of changes) next.tabs[c.tabId]!.order = c.order;
    return { next, changes, ids: sheetTabs(next, null).map((t) => t.id) };
  };

  it('MT-01, MT-03 / a new sheet / «Нотатки» to the left twice, past the edge / first after «Основна»; only changed tabs are written', () => {
    const pub = newPublicSheet();
    const one = moved(pub, 'notes', 1);
    expect(one.changes).toEqual([{ tabId: 'notes', order: 2 }, { tabId: 'spells', order: 3 }]);
    const two = moved(one.next, 'notes', 0);
    expect(two.ids).toEqual(['combat', 'notes', 'skills', 'spells']);
    expect(two.next.tabs.combat!.order).toBe(0);
    expect(moveTab(sheetTabs(two.next, null), 'notes', -1)).toEqual([]);
    expect(moveTab(sheetTabs(pub, null), 'notes', 9)).toEqual([]);
    expect(moveTab(sheetTabs(pub, null), 'combat', 1)).toEqual([]);
    expect(moveTab(sheetTabs(pub, null), 'gone', 1)).toEqual([]);
    expect(movableTabs(sheetTabs(pub, null)).map((t) => t.id)).toEqual(['skills', 'spells', 'notes']);
  });

  it('MT-13 / tabs with the same order, also as «Основна» / one step / swapped at once, all orders differ, «Основна» lowest', () => {
    for (const order of [0, 1]) {
      const pub = newPublicSheet();
      for (const id of ['skills', 'spells', 'notes']) pub.tabs[id]!.order = order;
      const before = sheetTabs(pub, null).map((t) => t.id).filter((id) => id !== 'combat');
      const { next, ids } = moved(pub, before[0]!, 1);
      expect(ids).toEqual(['combat', before[1], before[0], before[2]]);
      expect(new Set(Object.values(next.tabs).map((t) => t.order)).size).toBe(4);
      expect(next.tabs.combat!.order).toBe(0);
    }
  });

  it('MT-16 / a changed order / copy and restore / the same order', () => {
    const { next, ids } = moved(newPublicSheet(), 'notes', 0);
    const check = readBackup(JSON.stringify(makeBackup(who, next, null)));
    expect(check.ok && sheetTabs(check.plan.publicSheet, null).map((t) => t.id)).toEqual(ids);
  });
});
