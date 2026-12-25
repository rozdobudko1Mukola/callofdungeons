import { describe, expect, it } from 'vitest';
import { makeBackup } from './backup';
import { parseCreature } from './bestiary';
import { readBackup, type RestorePlan } from './restore';
import { newPublicSheet } from './sheet';
import type { PrivateSheet } from './types';

const meta = { name: 'Арін', className: 'Паладин', level: 3, race: 'людина' };
const day = new Date(2026, 11, 12, 21, 40);
let n = 0;
const ids = () => `b${++n}`;

function file(edit?: (f: any) => void): string {
  const priv: PrivateSheet = {
    schemaVersion: 1,
    tabs: {
      notes: {
        title: 'Нотатки',
        order: 2,
        blocks: { secret: { type: 'text', title: 'Таємниця', order: 0, mode: 'static', locked: true, data: { text: 'Брат' } } },
      },
    },
  };
  const f = JSON.parse(JSON.stringify(makeBackup(meta, newPublicSheet(ids), priv, day)));
  edit?.(f);
  return JSON.stringify(f);
}

function plan(raw: string): RestorePlan {
  const r = readBackup(raw);
  if (!r.ok) throw new Error(`refused: ${r.reason}`);
  return r.plan;
}

describe('restore from file (схема 24)', () => {
  it('RST-1: a copy made by «Зберегти копію» restores as it was', () => {
    const raw = file();
    const p = plan(raw);
    expect(p.meta).toEqual(meta);
    expect(p.savedAt.getTime()).toBe(day.getTime());
    const original = JSON.parse(raw);
    expect(p.publicSheet.system).toEqual(original.public.system);
    expect(p.publicSheet.tabs).toEqual(original.public.tabs);
    expect(p.privateSheet?.tabs.notes?.blocks.secret?.data).toEqual({ text: 'Брат' });
  });

  it('RST-2: not JSON, not our format or an object of another kind → bad', () => {
    expect(readBackup('не json')).toEqual({ ok: false, reason: 'bad' });
    expect(readBackup('[]')).toEqual({ ok: false, reason: 'bad' });
    expect(readBackup(file((f) => (f.format = 'other.app')))).toEqual({ ok: false, reason: 'bad' });
    expect(readBackup(file((f) => delete f.formatVersion))).toEqual({ ok: false, reason: 'bad' });
  });

  it('RST-3: a newer format or sheet version → newer', () => {
    expect(readBackup(file((f) => (f.formatVersion = 7)))).toEqual({ ok: false, reason: 'newer' });
    expect(readBackup(file((f) => (f.public.schemaVersion = 2)))).toEqual({ ok: false, reason: 'newer' });
  });

  it('PB-12: own creatures come back without the master\'s notes; an older file has none; a broken one breaks the file', () => {
    const owl = parseCreature('o1', { name: 'Сова', hpMax: 1, actions: 'Пазурі', notes: 'таємне' });
    const raw = JSON.stringify(makeBackup(meta, newPublicSheet(ids), null, day, [owl]));
    expect(raw).not.toContain('таємне');
    expect(plan(raw).creatures).toEqual([expect.objectContaining({ name: 'Сова', hpMax: 1, actions: 'Пазурі', notes: '' })]);
    const old = JSON.parse(raw);
    old.formatVersion = 4;
    delete old.bestiary;
    expect(plan(JSON.stringify(old)).creatures).toEqual([]);
    const broken = [{}, { name: ' Сова ' }, { name: 'Я'.repeat(41) }, { name: 'Сова', hpMax: 1000 }, { name: 'Сова', abilities: ['1'] }, { name: 'Сова', notes: 'x' }];
    for (const c of broken) expect(readBackup(JSON.stringify({ ...JSON.parse(raw), bestiary: [c] }))).toEqual({ ok: false, reason: 'bad' });
    expect(readBackup(JSON.stringify({ ...JSON.parse(raw), bestiary: undefined }))).toEqual({ ok: false, reason: 'bad' });
    expect(readBackup(JSON.stringify({ ...JSON.parse(raw), bestiary: Array(101).fill({ name: 'Сова' }) }))).toEqual({ ok: false, reason: 'bad' });
  });

  it('RST-4: without ХП, КЗ, Пас. уваж. or бонус ініціативи → bad', () => {
    for (const key of ['hp', 'ac', 'passivePerception', 'initiativeBonus']) {
      expect(readBackup(file((f) => delete f.public.system[key]))).toEqual({ ok: false, reason: 'bad' });
    }
  });

  it('RST-5: a system block in the private part → bad, not fixed', () => {
    const conditions = (f: any) => f.public.system.conditions;
    expect(
      readBackup(
        file((f) => {
          f.private.system = { conditions: conditions(f) };
          delete f.public.system.conditions;
        }),
      ),
    ).toEqual({ ok: false, reason: 'bad' });
    expect(
      readBackup(
        file((f) => {
          f.private.tabs.notes.blocks.c = conditions(f);
          delete f.public.system.conditions;
        }),
      ),
    ).toEqual({ ok: false, reason: 'bad' });
  });

  it('RST-6: a copy without «Стани» gets an empty block in «Бій» after the other system blocks', () => {
    const raw = file((f) => delete f.public.system.conditions);
    const p = plan(raw);
    const c = p.publicSheet.system.conditions;
    expect(c).toMatchObject({ tabId: 'combat', mode: 'dynamic', locked: false, order: 6, systemRole: 'conditions' });
    expect(c.data).toEqual({ items: [], exhaustion: 0 });
    // «Характеристики» stood at 7 and stays after «Стани».
    const abilities = Object.values(p.publicSheet.tabs.combat!.blocks).find((b) => b.title === 'Характеристики');
    expect(abilities?.order).toBe(8);
    // The same file gives the same result again: the file is not changed.
    expect(plan(raw)).toEqual(p);
    expect(JSON.parse(raw).public.system.conditions).toBeUndefined();
  });

  it('RST-7: impossible values → bad', () => {
    const cases: ((f: any) => void)[] = [
      (f) => (f.character.level = 25),
      (f) => (f.character.name = ''),
      (f) => (f.character.name = 'а'.repeat(41)),
      (f) => (f.savedAt = 'вчора'),
      (f) => (f.public.system.hp.data.current = '5'),
      (f) => (f.public.system.hp.data.deathSaves.failures = 4),
      (f) => {
        f.public.system.hp.data.current = 3;
        f.public.system.hp.data.deathSaves.successes = 1;
      },
      (f) => (f.public.system.conditions.mode = 'static'),
      (f) => (f.public.system.conditions.data.exhaustion = 7),
      (f) => {
        f.public.system.ac.mode = 'dynamic';
        f.public.system.ac.locked = true;
      },
      (f) => (f.public.system.ac.systemRole = 'hp'),
      (f) => (f.public.system.ac.tabId = 'nowhere'),
      (f) => (f.public.system.extra = {}),
      (f) => (f.public.tabs['a.b'] = { title: 'Х', order: 9, blocks: {} }),
      (f) => (f.private.tabs.notes.blocks.secret.mode = 'dynamic'),
      (f) => (f.private.tabs.notes.blocks.secret.type = 'formula'),
      (f) => (f.private.tabs.notes.blocks.secret.title = ''),
    ];
    for (const edit of cases) expect(readBackup(file(edit))).toEqual({ ok: false, reason: 'bad' });
  });

  it('RST-8: list rows past the limits → bad; old string rows are kept as they are', () => {
    const skills = (f: any) => Object.values(f.public.tabs.skills.blocks)[0] as any;
    expect(readBackup(file((f) => skills(f).data.items.push(...Array(40).fill({ kind: 'header', name: 'Х' }))))).toEqual({
      ok: false,
      reason: 'bad',
    });
    expect(readBackup(file((f) => (skills(f).data.items[1].value = '12345678901')))).toEqual({ ok: false, reason: 'bad' });
    expect(readBackup(file((f) => (skills(f).data.items[1].mark = 'master')))).toEqual({ ok: false, reason: 'bad' });
    const p = plan(file((f) => (skills(f).data.items = ['Атлетика'])));
    expect((Object.values(p.publicSheet.tabs.skills!.blocks)[0]!.data as any).items).toEqual(['Атлетика']);
  });

  it('RST-9: the same block id in both parts → bad', () => {
    expect(
      readBackup(
        file((f) => {
          const [id, block] = Object.entries(f.public.tabs.combat.blocks)[0]!;
          f.private.tabs.notes.blocks[id] = block;
        }),
      ),
    ).toEqual({ ok: false, reason: 'bad' });
  });

  it('RST-10: unknown fields are dropped, no code and no campaign get in', () => {
    const p = plan(
      file((f) => {
        f.characterCode = 'N4RXK7QM';
        f.campaignId = 'c1';
        f.character.campaignId = 'c1';
      }),
    );
    expect(p.meta).toEqual(meta);
    expect(JSON.stringify(p)).not.toContain('N4RXK7QM');
    expect(JSON.stringify(p)).not.toContain('c1');
  });

  it('RST-11: a file without private blocks gives no private sheet', () => {
    expect(plan(file((f) => (f.private = null))).privateSheet).toBeNull();
    expect(plan(file((f) => (f.private.tabs = {}))).privateSheet).toBeNull();
  });

  it('RR-07 (102): «Ресурс ±» restores in the old {current, max} and the new {rows} shape; a broken row is refused', () => {
    const withResource = (d: unknown) =>
      file((f) => {
        f.public.tabs.skills.blocks.r = { type: 'resource', title: 'Ки', order: 9, mode: 'dynamic', locked: false, data: d };
      });
    expect(plan(withResource({ current: 2, max: 4 })).publicSheet.tabs.skills?.blocks.r?.data).toEqual({ current: 2, max: 4 });
    const rows = [
      { name: 'Ки', current: 3, max: 5 },
      { name: 'Золото', current: 120, max: 0 },
    ];
    expect(plan(withResource({ rows })).publicSheet.tabs.skills?.blocks.r?.data).toEqual({ rows });
    expect(readBackup(withResource({ rows: [] }))).toEqual({ ok: false, reason: 'bad' });
    expect(readBackup(withResource({ rows: [{ name: 'а'.repeat(31), current: 0, max: 0 }] }))).toEqual({ ok: false, reason: 'bad' });
    const many = Array.from({ length: 21 }, () => ({ name: '', current: 0, max: 0 }));
    expect(readBackup(withResource({ rows: many }))).toEqual({ ok: false, reason: 'bad' });
  });

  it('PT-03 (101): a copy with locked blocks restores without error', () => {
    const p = plan(file((f) => (f.public.system.ac.locked = true)));
    expect(p.publicSheet.system.ac.locked).toBe(true);
  });

  it('RST-14: the column of a block (0.2.1) is kept in both parts and in a system block; any other value → bad', () => {
    const p = plan(
      file((f) => {
        Object.values<any>(f.public.tabs.skills.blocks)[0].column = 2;
        f.private.tabs.notes.blocks.secret.column = 1;
        f.public.system.conditions.column = 2;
      }),
    );
    expect(Object.values(p.publicSheet.tabs.skills!.blocks)[0]!.column).toBe(2);
    expect(p.privateSheet?.tabs.notes?.blocks.secret?.column).toBe(1);
    expect(p.publicSheet.system.conditions.column).toBe(2);
    expect(readBackup(file((f) => (f.private.tabs.notes.blocks.secret.column = 3)))).toEqual({ ok: false, reason: 'bad' });
  });

  it('SPD-11: a copy from 0.4.1 (version 1, no speed) restores without the block', () => {
    const p = plan(
      file((f) => {
        f.formatVersion = 1;
        delete f.public.system.speed;
      }),
    );
    expect(p.publicSheet.system).not.toHaveProperty('speed');
    expect(p.publicSheet.system.ac.data.value).toBe(0);
  });

  it('SPD-12: speed 7,5 and null restore; a wrong value or speed in the private part → bad', () => {
    expect(plan(file((f) => (f.public.system.speed.data.value = 7.5))).publicSheet.system.speed?.data.value).toBe(7.5);
    expect(plan(file()).publicSheet.system.speed?.data.value).toBeNull();
    for (const v of ['9', -1, 1000, undefined, {}]) {
      expect(readBackup(file((f) => (f.public.system.speed.data.value = v)))).toEqual({ ok: false, reason: 'bad' });
    }
    expect(
      readBackup(
        file((f) => {
          f.private.system = { speed: f.public.system.speed };
          delete f.public.system.speed;
        }),
      ),
    ).toEqual({ ok: false, reason: 'bad' });
  });
});
