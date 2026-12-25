// The optional groups of the creature form, «Докладніше» («Екрани 0.5»).
import type { FormField as WrongField } from '../../data/analytics';
import type { CreatureErrors, CreatureText } from '../../domain/bestiary';
import { uk } from '../../strings/uk';

const t = uk.bestiary;

/** Fixed names: the bestiary is one for all campaigns. */
export const ABILITY_NAMES = ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР'] as const;

export type FormField = { key: CreatureText; label: string; placeholder?: string; rows?: number };
export type FormGroup = { id: string; title: string; kind: 'short' | 'long' | 'abilities'; fields: FormField[] };

export const GROUPS: FormGroup[] = [
  {
    id: 'about',
    title: t.groupAbout,
    kind: 'short',
    fields: [
      { key: 'size', label: t.size, placeholder: t.sizePlaceholder },
      { key: 'type', label: t.kind, placeholder: t.kindPlaceholder },
      { key: 'alignment', label: t.alignment },
      { key: 'challenge', label: t.challenge, placeholder: t.challengePlaceholder },
    ],
  },
  { id: 'abilities', title: t.abilities, kind: 'abilities', fields: [] },
  {
    id: 'defence',
    title: t.defence,
    kind: 'long',
    fields: (
      ['saves', 'skills', 'vulnerabilities', 'resistances', 'damageImmunities', 'conditionImmunities', 'senses', 'languages'] as const
    ).map((key) => ({ key, label: t[key], rows: 1 })),
  },
  {
    id: 'combat',
    title: t.groupCombat,
    kind: 'long',
    fields: [
      { key: 'traits', label: t.traits, rows: 5 },
      { key: 'actions', label: t.actions, rows: 5 },
      { key: 'reactions', label: t.reactions, rows: 3 },
      { key: 'legendaryActions', label: t.legendaryActions, rows: 3 },
      { key: 'lair', label: t.lair, rows: 3 },
    ],
  },
  { id: 'notes', title: t.notes, kind: 'long', fields: [{ key: 'notes', label: t.notesField, rows: 5 }] },
];

/** The first wrong field of the short part, for the statistics: which one, never what is typed. */
export function firstWrong(errors: CreatureErrors): WrongField {
  if (errors.name) return 'Назва';
  if (errors.hpMax) return 'ХП';
  if (errors.ac) return 'КЗ';
  return errors.abilities ? 'Характеристики' : 'Інше';
}
