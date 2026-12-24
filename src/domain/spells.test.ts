// «Закляття» (0.7, spec/spells.md). ID / preconditions / steps / expected.
import { describe, expect, it } from 'vitest';
import { longestSpell, many, spell, spellsBlock } from '../test/spells';
import docsFile from '../../docs/data/example-spells.json';
import { makeBackup } from './backup';
import { sheetTabs } from './blocks';
import { EXAMPLE_SPELLS } from './exampleSpells';
import file from './exampleSpells.json';
import { EXAMPLES_CHANGES, EXAMPLES_SOURCE } from './exampleCreatures';
import { parsePublicSheet } from './parse';
import { readTabs } from './readSheet';
import { readBackup } from './restore';
import { newPublicSheet } from './sheet';
import { countSpells, isBareSpell, normalizeSpell, spellChanges, spellData, spellGroups, spellsOf } from './spells';
import type { PrivateSheet, PublicSheet } from './types';

const who = { name: 'Нір', className: '', level: 1, race: '' };
const withSpells = (items: Record<string, unknown>): PublicSheet => {
  const pub = newPublicSheet(() => 'b1');
  pub.tabs.spells!.blocks = { b1: spellsBlock(items) };
  return pub;
};
const copy = (pub: PublicSheet, priv: PrivateSheet | null = null, edit?: (f: any) => void) => {
  const f = JSON.parse(JSON.stringify(makeBackup(who, pub, priv)));
  edit?.(f);
  return readBackup(JSON.stringify(f));
};

describe('spells', () => {
  it('SP-06 / levels 0, 1, 3, none, names with Є, І, Ґ / groups / in order, Ukrainian alphabet, no empty groups', () => {
    const list = spellsOf({
      items: {
        a: spell('Яскравість', { level: 1 }),
        b: spell('Єдність', { level: 1 }),
        c: spell('Ґрати', { level: 1 }),
        d: spell('Гнів', { level: 1 }),
        e: spell('Ілюзія', { level: 1 }),
        f: spell('Жах', { level: 1 }),
        i: spell('Йти', { level: 1 }),
        g: spell('Без рівня'),
        h: spell('Вогонь', { level: 3 }),
        z: spell('Світло', { level: 0 }),
      },
    });
    expect(spellGroups(list).map((g) => [g.level, g.spells.map((s) => s.name)])).toEqual([
      [0, ['Світло']],
      [1, ['Гнів', 'Ґрати', 'Єдність', 'Жах', 'Ілюзія', 'Йти', 'Яскравість']],
      [3, ['Вогонь']],
      [null, ['Без рівня']],
    ]);
  });

  it('SP-05, SP-08 / spaces, long texts, a material without «М» / normalize / trimmed and cut; no name → null', () => {
    expect(normalizeSpell(spell('   '))).toBeNull();
    const long = longestSpell(1);
    const over = { ...long, name: long.name + 'щ', description: long.description + 'о', higherLevels: long.higherLevels + 'в' };
    expect(normalizeSpell(over)).toEqual(long);
    expect(normalizeSpell(spell(' Щит ', { material: 'пір’їна' }))).toEqual(spell('Щит'));
  });

  it('SP-11, SP-13 / one field changed / changes / only this field', () => {
    const before = spell('Щит', { level: 1 });
    expect(spellChanges(before, before)).toEqual({});
    expect(spellChanges(before, { ...before, components: { v: true, s: false, m: false }, range: '24 м' })).toEqual({
      components: { v: true, s: false, m: false },
      range: '24 м',
    });
  });

  it('SP-04 / only a name; a level too / bare / yes; no', () => {
    expect(isBareSpell(spell('Щит'))).toBe(true);
    expect(isBareSpell(spell('Щит', { level: 1 }))).toBe(false);
  });

  it('SP-14 / a late change left some fields of a deleted spell / sheet, count, copy / not a spell anywhere', () => {
    const pub = parsePublicSheet(JSON.parse(JSON.stringify(withSpells({ s1: spell('Щит'), late: { name: 'Пізно', range: '9 м' } }))));
    expect(spellsOf(pub.tabs.spells!.blocks.b1!.data).map((s) => s.name)).toEqual(['Щит']);
    expect(countSpells(sheetTabs(pub, null))).toBe(1);
    const check = copy(pub);
    expect(check.ok && Object.keys(check.plan.publicSheet.tabs.spells!.blocks.b1!.data.items as object)).toEqual(['s1']);
  });

  it('SP-17 / empty block; with a spell; next to another block / the master’s tabs / no tab; the tab; only the other block', () => {
    expect(readTabs(newPublicSheet()).map((t) => t.id)).toEqual(['combat', 'skills']);
    expect(readTabs(withSpells({ s1: spell('Щит') })).map((t) => t.id)).toEqual(['combat', 'skills', 'spells']);
    const pub = newPublicSheet();
    pub.tabs.spells!.blocks.t = { type: 'text', title: 'Комірки', order: 1, mode: 'static', locked: false, data: { text: 'х' } };
    expect(readTabs(pub).find((t) => t.id === 'spells')!.items).toHaveLength(1);
  });

  it('SP-22 / 60 visible and 40 hidden spells / count / 100', () => {
    const priv: PrivateSheet = { schemaVersion: 1, tabs: { spells: { title: 'Закляття', order: 2, blocks: { b2: spellsBlock(many(40)) } } } };
    expect(countSpells(sheetTabs(withSpells(many(60)), priv))).toBe(100);
  });
});

describe('copy and restore', () => {
  it('SP-18 / 100 of the longest spells in both documents / copy, restore / the same', () => {
    const items = (from: number, n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${from + i}`, longestSpell(from + i)]));
    const priv: PrivateSheet = { schemaVersion: 1, tabs: { spells: { title: 'Закляття', order: 2, blocks: { b2: spellsBlock(items(60, 40)) } } } };
    const pub = withSpells(items(0, 60));
    const check = copy(pub, priv);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.plan.publicSheet.tabs.spells).toEqual(pub.tabs.spells);
    expect(check.plan.privateSheet!.tabs.spells).toEqual(priv.tabs.spells);
  });

  const broken: [string, (s: any) => void][] = [
    ['no name', (s) => (s.name = '')],
    ['61 characters', (s) => (s.name = 'щ'.repeat(61))],
    ['level 10', (s) => (s.level = 10)],
    ['level 1,5', (s) => (s.level = 1.5)],
    ['unknown school', (s) => (s.school = 'магія')],
    ['a field is missing', (s) => delete s.range],
    ['an extra field', (s) => (s.extra = 1)],
    ['components as text', (s) => (s.components = 'С, Т')],
    ['a mark as text', (s) => (s.ritual = 'так')],
    ['description 1501', (s) => (s.description = 'о'.repeat(1501))],
  ];
  it.each(broken)('SP-18 / %s / restore / rejected', (_, edit) => {
    const check = copy(withSpells({ s1: spell('Щит') }), null, (f) => edit(f.public.tabs.spells.blocks.b1.data.items.s1));
    expect(check).toEqual({ ok: false, reason: 'bad' });
  });

  it('SP-18 / 101 spells, also 60 + 41 with the hidden ones / restore / rejected', () => {
    expect(copy(withSpells(many(101)))).toEqual({ ok: false, reason: 'bad' });
    const priv: PrivateSheet = { schemaVersion: 1, tabs: { spells: { title: 'Закляття', order: 2, blocks: { b2: spellsBlock(many(41)) } } } };
    expect(copy(withSpells(many(60)), priv)).toEqual({ ok: false, reason: 'bad' });
  });

  it('SP-19 / a file of version 2 without «Закляття» / restore / as it was, no tab added', () => {
    const pub = newPublicSheet();
    delete pub.tabs.spells;
    const check = copy(pub, null, (f) => (f.formatVersion = 2));
    expect(check.ok && Object.keys(check.plan.publicSheet.tabs)).toEqual(['combat', 'skills', 'notes']);
  });
});

describe('example spells (235)', () => {
  it('five with fixed ids, inside the limits, nothing of the file is lost; the file is the copy of docs/', () => {
    expect(file).toEqual(docsFile);
    expect(EXAMPLE_SPELLS).toHaveLength(5);
    expect(new Set(EXAMPLE_SPELLS.map((s) => s.id)).size).toBe(5);
    for (const s of EXAMPLE_SPELLS) {
      const { id: _id, ...raw } = file.spells.find((x) => x.id === s.id)!;
      expect(spellData(s)).toEqual(raw);
      expect(normalizeSpell(spellData(s))).toEqual(raw);
    }
  });

  it('«Джерела»: the same source and changes as for the creatures', () => {
    expect(file.source).toBe(EXAMPLES_SOURCE);
    expect(file.changes).toBe(EXAMPLES_CHANGES);
  });
});
