// What the demos of the landing show (0.10, spec/landing.md): picked from the
// ready-made characters and the example goblin, no numbers of its own except
// the fight, which is in the middle. No Firebase, no reads and no writes.

import { EXAMPLE_CREATURES } from '../domain/exampleCreatures';
import type { Creature } from '../domain/bestiary';
import type { HeroId } from '../domain/heroes';
import type { SlotsData } from '../domain/blocks';
import type { Note } from '../domain/notes';
import { READY_CHARACTERS, type ReadyCharacter } from '../domain/readyCharacters';
import { spellsOf, type Spell } from '../domain/spells';
import type { Block } from '../domain/types';
import { weaponsOf } from '../domain/weapons';
import { uk } from '../strings/uk';

const t = uk.landing.heroes;

export type DemoRow = { name: string; value: string };
export type DemoBlock = { title: string; rows: DemoRow[] };
export type DemoHero = {
  id: HeroId;
  name: string;
  firstName: string;
  className: string;
  about: string;
  hpMax: number;
  tiles: { name: string; value: string }[];
  abilities: { name: string; value: string; note: string }[];
  blocks: DemoBlock[];
};

type Row = { name: string; value?: string; note?: string; mark?: string | null; current?: number; max?: number; kind?: string };

const character = (id: HeroId): ReadyCharacter => READY_CHARACTERS.find((c) => c.id === id)!;

function blockOf(id: HeroId, key: string): Block {
  for (const tab of Object.values(character(id).publicSheet.tabs)) {
    const block = tab.blocks[key];
    if (block) return block;
  }
  throw new Error(`No block ${key} in ${id}`);
}

const rowsOf = (id: HeroId, key: string): Row[] => {
  const data = blockOf(id, key).data as { rows?: Row[]; items?: Row[]; cells?: Row[] };
  return data.rows ?? data.items ?? data.cells ?? [];
};

/** The rows with these names, in this order; a name that is not in the data is an error, seen by the build and the tests. */
function pick<T extends { name: string }>(rows: T[], names: string[]): T[] {
  return names.map((name) => {
    const row = rows.find((r) => r.name === name || r.name.startsWith(`${name} (`));
    if (!row) throw new Error(`No row ${name}`);
    return { ...row, name };
  });
}

const weapons = (id: HeroId, names?: string[]): DemoRow[] => {
  const all = weaponsOf(blockOf(id, 'weapons').data);
  return (names ? pick(all, names) : all.slice(0, 3)).map((w) => ({ name: w.name, value: `${w.attack} · ${w.damage}` }));
};

const spells = (id: HeroId, names: string[]): DemoRow[] =>
  pick(spellsOf(blockOf(id, 'spells').data), names).map((s) => ({ name: s.name, value: t.spellLevel(s.level ?? 0) }));

const uses = (id: HeroId, key: string, names?: string[]): DemoRow[] => {
  const rows = rowsOf(id, key);
  return (names ? pick(rows, names) : rows).map((r) => ({ name: r.name, value: `${r.current} / ${r.max}` }));
};

const slots = (id: HeroId): DemoBlock => {
  const block = blockOf(id, 'slots');
  return {
    title: block.title,
    rows: Object.entries(block.data as Record<string, { total: number; used: number }>).map(([level, { total, used }]) => ({
      name: t.spellLevel(Number(level)),
      value: `${total - used} / ${total}`,
    })),
  };
};

const caster = (id: HeroId, names: string[]): DemoBlock[] => [
  { title: t.spells(spellsOf(blockOf(id, 'spells').data).length), rows: spells(id, names) },
  slots(id),
];

const skills = (id: HeroId, names: string[]): DemoRow[] =>
  pick(rowsOf(id, 'skills'), names).map((r) => {
    const mark = r.mark === 'expertise' || r.mark === 'proficient' ? `${t.marks[r.mark]} ` : '';
    return { name: `${mark}${r.name}`, value: r.value ?? '' };
  });

const BLOCKS: Record<HeroId, () => DemoBlock[]> = {
  ratybor: () => [
    { title: blockOf('ratybor', 'weapons').title, rows: weapons('ratybor') },
    { title: blockOf('ratybor', 'uses').title, rows: uses('ratybor', 'uses', ['Друге дихання', 'Сплеск дій']) },
  ],
  dornar: () => caster('dornar', ["Святе полум'я", 'Лікування ран', 'Духовна зброя', 'Відродження']),
  aeliria: () => caster('aeliria', ['Вогняний заряд', 'Щит', 'Туманний крок', 'Вогняна куля']),
  mirko: () => [
    { title: blockOf('mirko', 'weapons').title, rows: weapons('mirko') },
    { title: uk.landing.heroes.skills, rows: skills('mirko', ['Скритність', 'Спритність рук', 'Уважність']) },
  ],
};

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase('uk') + s.slice(1);

export const DEMO_HEROES: DemoHero[] = READY_CHARACTERS.map(({ id, meta, publicSheet: { system } }) => ({
  id,
  name: meta.name,
  firstName: meta.name.split(' ')[0]!,
  className: meta.className,
  about: t.about(meta.className, meta.level, lowerFirst(meta.race)),
  hpMax: system.hp.data.max,
  tiles: [
    { name: t.tiles.ac, value: String(system.ac.data.value) },
    { name: t.tiles.initiative, value: signed(system.initiativeBonus.data.value ?? 0) },
    { name: t.tiles.passive, value: String(system.passivePerception.data.value) },
    { name: t.tiles.speed, value: t.meters(system.speed?.data.value ?? 0) },
  ],
  abilities: rowsOf(id, 'abilities').map((c) => ({ name: c.name, value: c.value ?? '', note: c.note ?? '' })),
  blocks: BLOCKS[id](),
}));

// ---------- «Лишіть те, чим граєте» ----------

export const SHEET_BLOCKS = ['spells', 'weapons', 'supplies', 'gear', 'notes'] as const;
export type SheetBlock = (typeof SHEET_BLOCKS)[number];

export const SHEET_ROWS: Record<Exclude<SheetBlock, 'supplies'>, DemoRow[]> = {
  spells: spells('aeliria', ['Вогняна куля', 'Щит']),
  weapons: weapons('mirko', ['Короткий лук', 'Кинджал']),
  gear: pick(rowsOf('mirko', 'gear'), ['Злодійські інструменти', "Мотузка прядив'яна"]).map((r) => ({ name: r.name, value: r.value ?? '' })),
  notes: [{ name: uk.landing.blocks.note, value: '' }],
};

export const SUPPLIES: { name: string; count: number }[] = ['Стріли', 'Зілля лікування', 'Золото'].map((name) => ({
  name,
  count: pick(rowsOf('mirko', 'supplies'), [name])[0]!.current ?? 0,
}));

// ---------- «Ще одну вогняну кулю?» ----------

const aeliriaSlots = blockOf('aeliria', 'slots');
/** Her approved slots in the middle of a day: one of the 2nd and one of the 3rd level are spent. */
export const SLOTS: { title: string; data: SlotsData } = {
  title: aeliriaSlots.title,
  data: Object.fromEntries(
    Object.entries(aeliriaSlots.data as SlotsData).map(([level, { total }]) => [level, { total, used: level === '1' ? 0 : 1 }]),
  ),
};
export const DEMO_SPELLS: Spell[] = pick(spellsOf(blockOf('aeliria', 'spells').data), ['Вогняний заряд', 'Щит', 'Туманний крок', 'Вогняна куля']);

// ---------- «Як звали того корчмаря?» ----------

/** `when` is a ready text: the page is drawn at build time and must read the same in the browser. */
export type DemoNote = Note & { when: string; draft?: boolean };

/** The first is the last changed; the dates only keep the order. */
export const DEMO_NOTES: DemoNote[] = uk.landing.notes.samples.map(({ name, text, when, pinned }, i) => {
  const at = new Date(Date.UTC(2026, 11, 20 - i));
  return { id: `sample-${i}`, name, text, when, pinned, createdAt: at, updatedAt: at };
});

// ---------- «Скільки залишилося ХП?» ----------

const goblin = EXAMPLE_CREATURES.find((c) => c.id === 'srd-goblin')!;
const goblinHp = goblin.hpMax ?? 0;
const hero = (id: HeroId, initiative: number, lost: number): Fighter => {
  const { firstName, hpMax } = DEMO_HEROES.find((h) => h.id === id)!;
  return { name: firstName, initiative, hp: hpMax - lost, hpMax, npc: false };
};
const npc = (n: number, initiative: number): Fighter => ({ name: `${goblin.name} ${n}`, initiative, hp: goblinHp, hpMax: goblinHp, npc: true });

export type Fighter = { name: string; initiative: number; hp: number; hpMax: number; npc: boolean };

export const FIGHT: Fighter[] = [
  hero('mirko', 19, 8),
  npc(1, 15),
  hero('aeliria', 12, 10),
  hero('dornar', 11, 0),
  npc(2, 9),
  hero('ratybor', 6, 7),
];

export type Fight = { fighters: Fighter[]; turn: number; round: number };

/** The next one with ХП left; the round grows when the queue starts over. Heroes never fall here, so somebody is always left. */
export function nextTurn({ fighters, turn, round }: Fight): Fight {
  let next = turn;
  let r = round;
  do {
    next += 1;
    if (next >= fighters.length) {
      next = 0;
      r += 1;
    }
  } while (fighters[next]!.hp === 0 && next !== turn);
  return { fighters, turn: next, round: r };
}

// ---------- «А як він виглядає?» ----------

/** «Шабля. +4 до попадання…» → the name in bold and the rest. */
const named = (text: string): { name: string; text: string } => {
  const line = text.split('\n')[0]!;
  const dot = line.indexOf('. ') + 1;
  return { name: line.slice(0, dot), text: line.slice(dot + 1) };
};

const cardOf = (c: Creature) => ({
  name: c.name,
  about: uk.landing.creature.about(c.size, c.type, c.ac ?? 0, c.hpMax ?? 0, c.speed),
  // «14 (+2)» → «+2», as the sheet shows abilities; «+0» → «0».
  abilities: c.abilities.map((a, i) => ({
    name: DEMO_HEROES[0]!.abilities[i]!.name,
    value: (/\((.+)\)/.exec(a)?.[1] ?? a).replace('+0', '0'),
  })),
  // The first action and the first trait; some have no traits.
  lines: [c.actions, c.traits].filter(Boolean).map(named),
});

export const CREATURE_CARDS: Record<string, ReturnType<typeof cardOf>> = Object.fromEntries(EXAMPLE_CREATURES.map((c) => [c.id, cardOf(c)]));
