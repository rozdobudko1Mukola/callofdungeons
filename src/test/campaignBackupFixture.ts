// A campaign copy as CB-01 saves it: two players, custom descriptions, a combat.
import { makeCampaignBackup } from '../domain/campaignBackup';
import { parseCreature } from '../domain/bestiary';
import { parseNote } from '../domain/notes';
import type { Combat } from '../domain/combat';

export const backupSavedAt = new Date(2026, 11, 18, 20, 15);

const npc = (id: string, order: number, name: string) => ({
  kind: 'npc' as const,
  id,
  order,
  initiative: 12,
  name,
  hp: 7,
  hpMax: 7,
  ac: 15,
  conditions: { items: ['Отруєний'], exhaustion: 0 },
  notes: 'Ховається за бочками',
  group: null,
  groupIndex: null,
});

export const backupCombat: Combat = {
  phase: 'active',
  round: 3,
  turn: 'p_u2',
  entries: [
    { kind: 'player', id: 'p_u2', uid: 'u2', order: 1, initiative: 18 },
    { ...npc('n1', 2, 'Гоблін'), creatureId: 'srd-goblin', speed: '6 м' },
    { kind: 'player', id: 'p_u3', uid: 'u3', order: 3, initiative: 9 },
    npc('n2', 4, 'Корчмар'),
  ],
  out: ['u3'],
};

/** Three creatures as they are stored: every field, a name only, an example. */
export const backupCreatures = [
  {
    id: 'c-full',
    name: 'Мій ящір',
    hpMax: 22,
    ac: 13,
    abilities: ['14 (+2)', '10', '12', '6', '10', '7'],
    hpFormula: '3к8 + 9',
    speed: '6 м',
    type: 'дракон',
    challenge: '1 (200)',
    actions: 'Укус.\n\nХвіст.',
    notes: 'Боїться вогню',
  },
  { id: 'c-name', name: 'Тінь' },
  { id: 'srd-goblin', name: 'Гоблін', hpMax: 10, ac: 15 },
];

/** Three session notes, one pinned, one without a name. */
export const backupNotes = [
  { name: 'Таємниці барона', text: 'Лист у сейфі.\n\nКлюч у сестри. ', pinned: true, createdAt: new Date(2026, 10, 2, 9), updatedAt: new Date(2026, 11, 18, 19) },
  { name: 'Сесія 12', text: 'Затоплений штрек', pinned: false, createdAt: new Date(2026, 11, 17, 9), updatedAt: new Date(2026, 11, 17, 23) },
  { name: '', text: '', pinned: false, createdAt: new Date(2026, 11, 1, 9), updatedAt: new Date(2026, 11, 1, 9) },
];

export function campaignBackupFile(edit?: (f: any) => void): string {
  const f = JSON.parse(
    JSON.stringify(
      makeCampaignBackup({
        name: 'Загублені копальні',
        distanceUnit: 'ft',
        weightUnit: 'lb',
        conditions: { conditions: ['Виснаження', 'Отруєний', 'Натхненний'], descriptions: { Натхненний: 'Перевага на\nодин кидок' } },
        combat: backupCombat,
        roster: [
          { name: 'Арін', player: 'Мукола', className: 'Паладин', level: 3 },
          { name: 'Лілея', player: 'Оля', className: 'Друїд', level: 2 },
        ],
        appliedStates: [{ character: 'Арін', state: 'Натхненний' }],
        bestiary: backupCreatures.map((c) => parseCreature(c.id, c)),
        notes: backupNotes.map((n, i) => parseNote(`n${i}`, n)),
        now: backupSavedAt,
      }),
    ),
  );
  edit?.(f);
  return JSON.stringify(f);
}

/** A copy saved by 0.5: no session notes. */
export const campaignBackupFileV2 = () =>
  campaignBackupFile((f) => {
    f.formatVersion = 2;
    delete f.notes;
  });

/** A copy saved by 0.3–0.4.1: no bestiary, no creature ids. */
export const campaignBackupFileV1 = () =>
  campaignBackupFile((f) => {
    f.formatVersion = 1;
    delete f.bestiary;
    delete f.notes;
    delete f.combat.participants.n1.creatureId;
    delete f.combat.participants.n1.speed;
  });
