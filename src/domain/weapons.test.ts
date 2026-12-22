// «Зброя» (0.8, spec/weapons.md). ID / preconditions / steps / expected.
import { describe, expect, it } from 'vitest';
import { longestWeapon, many, weapon, weaponsBlock } from '../test/weapons';
import { sheetBefore08 } from '../test/sheets';
import { makeBackup } from './backup';
import { sheetTabs } from './blocks';
import { parsePublicSheet } from './parse';
import { readTabs } from './readSheet';
import { readBackup } from './restore';
import { newPublicSheet } from './sheet';
import type { PrivateSheet, PublicSheet } from './types';
import { countWeapons, isBareWeapon, moveWeapon, nextWeaponOrder, normalizeWeapon, weaponChanges, weaponsOf } from './weapons';

const who = { name: 'Нір', className: '', level: 1, race: '' };
const withWeapons = (items: Record<string, unknown>): PublicSheet => {
  const pub = sheetBefore08();
  pub.tabs.notes!.blocks = { b1: weaponsBlock(items) };
  return pub;
};
const hidden = (items: Record<string, unknown>): PrivateSheet => ({
  schemaVersion: 1,
  tabs: { notes: { title: 'Нотатки', order: 3, blocks: { b2: weaponsBlock(items) } } },
});
const copy = (pub: PublicSheet, priv: PrivateSheet | null = null, edit?: (f: any) => void) => {
  const f = JSON.parse(JSON.stringify(makeBackup(who, pub, priv)));
  edit?.(f);
  return readBackup(JSON.stringify(f));
};
const list = (orders: Record<string, number>) =>
  weaponsOf({ items: Object.fromEntries(Object.entries(orders).map(([id, order]) => [id, weapon(id, { order })])) });

describe('weapons', () => {
  it('WP-06 / a 0, b 5, c 7 / «Нижче» on a, ends, one weapon / two orders swap; nothing at the ends', () => {
    const w = list({ c: 7, a: 0, b: 5 });
    expect(w.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(moveWeapon(w, 'a', 1)).toEqual({ a: 5, b: 0 });
    expect(moveWeapon(w, 'c', -1)).toEqual({ c: 5, b: 7 });
    expect(moveWeapon(w, 'a', -1)).toEqual({});
    expect(moveWeapon(w, 'c', 1)).toEqual({});
    expect(moveWeapon(list({ a: 3 }), 'a', 1)).toEqual({});
    expect(moveWeapon(w, 'gone', 1)).toEqual({});
  });

  it('WP-06, WP-10 / two devices offline gave the same place / «Вище» / all numbered anew, only the changed are written', () => {
    const w = list({ a: 0, b: 1, c: 1, d: 2 });
    expect(moveWeapon(w, 'c', -1)).toEqual({ b: 2, d: 3 });
    expect(nextWeaponOrder(w)).toBe(3);
    expect(nextWeaponOrder([])).toBe(0);
  });

  it('WP-04, WP-05 / spaces, long texts, properties in any order / normalize / trimmed, cut, sorted; no name → null', () => {
    expect(normalizeWeapon(weapon('   ', { damage: '1к8' }))).toBeNull();
    const { order: _order, ...long } = longestWeapon(1);
    const over = { ...long, name: long.name + 'щ', attack: long.attack + 'п', description: long.description + 'о' };
    expect(normalizeWeapon(over)).toEqual(long);
    expect(normalizeWeapon(weapon(' Меч ', { properties: ['versatile', 'heavy'] }))).toMatchObject({ name: 'Меч', properties: ['heavy', 'versatile'] });
  });

  it('WP-08, WP-10 / one field changed / changes / only this field, never the place', () => {
    const before = weapon('Меч', { order: 4 });
    expect(weaponChanges(before, { ...before, order: 9 } as typeof before)).toEqual({});
    expect(weaponChanges(before, { ...before, attack: '+7', properties: ['light'] })).toEqual({ attack: '+7', properties: ['light'] });
  });

  it('WP-03 / only a name; a type of damage too / bare / yes; no', () => {
    expect(isBareWeapon(weapon('Меч', { order: 3 }))).toBe(true);
    expect(isBareWeapon(weapon('Меч', { damageType: 'cold' }))).toBe(false);
  });

  it('WP-11, WP-18 / a late change or move left some fields of a deleted weapon / sheet, count, copy / not a weapon anywhere', () => {
    const pub = parsePublicSheet(JSON.parse(JSON.stringify(withWeapons({ a: weapon('Меч'), late: { name: 'Пізно' }, moved: { order: 1 } }))));
    expect(weaponsOf(pub.tabs.notes!.blocks.b1!.data).map((w) => w.name)).toEqual(['Меч']);
    expect(countWeapons(sheetTabs(pub, null))).toBe(1);
    const check = copy(pub);
    expect(check.ok && Object.keys(check.plan.publicSheet.tabs.notes!.blocks.b1!.data.items as object)).toEqual(['a']);
  });

  it('empty block in «Основна»; the only one of a tab; with a weapon / the master’s tabs / no block, no tab; shown', () => {
    const main = readTabs(newPublicSheet()).find((t) => t.id === 'combat')!;
    expect(main.items.some((i) => i.kind === 'block' && i.block.type === 'weapons')).toBe(false);
    expect(readTabs(withWeapons({})).map((t) => t.id)).toEqual(['combat', 'skills']);
    expect(readTabs(withWeapons({ a: weapon('Меч') })).map((t) => t.id)).toEqual(['combat', 'skills', 'notes']);
  });

  it('WP-05 / 20 visible and 10 hidden weapons / count / 30', () => {
    expect(countWeapons(sheetTabs(withWeapons(many(20)), hidden(many(10))))).toBe(30);
  });
});

describe('copy and restore', () => {
  it('WP-14 / 30 of the longest weapons in both documents / copy, restore / the same, in the same order', () => {
    const items = (from: number, n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${from + i}`, longestWeapon(40 - from - i)]));
    const pub = withWeapons(items(0, 20));
    const priv = hidden(items(20, 10));
    const check = copy(pub, priv);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.plan.publicSheet.tabs.notes).toEqual(pub.tabs.notes);
    expect(check.plan.privateSheet!.tabs.notes).toEqual(priv.tabs.notes);
  });

  const broken: [string, (w: any) => void][] = [
    ['no name', (w) => (w.name = '')],
    ['name 61', (w) => (w.name = 'щ'.repeat(61))],
    ['attack 11', (w) => (w.attack = '1'.repeat(11))],
    ['attack as a number', (w) => (w.attack = 7)],
    ['damage 31', (w) => (w.damage = '1'.repeat(31))],
    ['two hands 31', (w) => (w.twoHanded = '1'.repeat(31))],
    ['range 31', (w) => (w.range = '1'.repeat(31))],
    ['description 1001', (w) => (w.description = 'о'.repeat(1001))],
    ['unknown damage', (w) => (w.damageType = 'магія')],
    ['unknown property', (w) => (w.properties = ['sharp'])],
    ['a property twice', (w) => (w.properties = ['light', 'light'])],
    ['properties as text', (w) => (w.properties = 'light')],
    ['order 1,5', (w) => (w.order = 1.5)],
    ['a field is missing', (w) => delete w.order],
    ['an extra field', (w) => (w.price = 1)],
  ];
  it.each(broken)('WP-14 / %s / restore / rejected', (_, edit) => {
    const check = copy(withWeapons({ a: weapon('Меч') }), null, (f) => edit(f.public.tabs.notes.blocks.b1.data.items.a));
    expect(check).toEqual({ ok: false, reason: 'bad' });
  });

  it('WP-14 / 31 weapons, also 20 + 11 with the hidden ones / restore / rejected', () => {
    expect(copy(withWeapons(many(31)))).toEqual({ ok: false, reason: 'bad' });
    expect(copy(withWeapons(many(20)), hidden(many(11)))).toEqual({ ok: false, reason: 'bad' });
  });

  it('WP-15 / a file of version 3 / restore / as it was, no «Зброя» added', () => {
    const pub = sheetBefore08();
    const check = copy(pub, null, (f) => (f.formatVersion = 3));
    expect(check.ok && check.plan.publicSheet.tabs).toEqual(pub.tabs);
  });
});
