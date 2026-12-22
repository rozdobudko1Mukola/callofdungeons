// Four ready-made characters (0.10, decisions 253, 264, 267; spec/landing.md).
// The JSON is a copy of docs/data/ready-characters.json: approved numbers,
// taken as they are and never recounted here. SRD 5.1 only, CC BY 4.0; the
// attribution is in «Профіль» → «Джерела». Import it lazily: it is 100 KB.

import type { CharacterMetaInput } from './fields';
import type { HeroId } from './heroes';
import file from './readyCharacters.json';
import { spellsOf } from './spells';
import type { PublicSheet } from './types';

export type ReadyCharacter = {
  id: HeroId;
  /** One sentence for the choice. */
  tagline: string;
  meta: CharacterMetaInput;
  publicSheet: PublicSheet;
};

export const READY_CHARACTERS: ReadyCharacter[] = file.characters.map((c) => ({
  id: c.id as HeroId,
  tagline: c.tagline,
  meta: c.character,
  publicSheet: c.public as unknown as PublicSheet,
}));

export function spellCount(sheet: PublicSheet): number {
  return Object.values(sheet.tabs)
    .flatMap((tab) => Object.values(tab.blocks))
    .reduce((n, b) => n + (b.type === 'spells' ? spellsOf(b.data).length : 0), 0);
}
