// Ready-made characters (0.10, tasks/0.10-ready-characters.md). ID / preconditions / steps / expected.
import { describe, expect, it } from 'vitest';
import docsFile from '../../docs/data/ready-characters.json';
import { makeBackup } from './backup';
import { EXAMPLES_SOURCE } from './exampleCreatures';
import { HERO_IDS } from './heroes';
import { parsePublicSheet } from './parse';
import { READY_CHARACTERS, spellCount } from './readyCharacters';
import file from './readyCharacters.json';
import { readBackup } from './restore';

describe('ready-made characters', () => {
  it('RC-05 / the data file / compare with docs / the app has the same bytes of data, four known ids, the same SRD notice', () => {
    expect(file).toEqual(docsFile);
    expect(READY_CHARACTERS.map((c) => c.id)).toEqual([...HERO_IDS]);
    expect(file.source).toBe(EXAMPLES_SOURCE);
  });

  it.each(READY_CHARACTERS.map((c) => [c.id, c] as const))(
    'RC-05, RC-06 / %s / copy, check, restore / passes the check, the sheet equals the data file',
    (id, c) => {
      const stored = docsFile.characters.find((x) => x.id === id)!;
      expect(c.publicSheet).toEqual(stored.public);
      expect(stored.private).toBeNull();
      const check = readBackup(JSON.stringify(makeBackup(c.meta, c.publicSheet, null)));
      if (!check.ok) throw new Error(check.reason);
      expect(check.plan.meta).toEqual(stored.character);
      expect(check.plan.publicSheet).toEqual(stored.public);
      expect(check.plan.privateSheet).toBeNull();
      // What the screens read from the database is the same sheet too.
      expect(parsePublicSheet(JSON.parse(JSON.stringify(c.publicSheet)))).toEqual(stored.public);
    },
  );

  it('numbers of the cards: spells of the caster only', () => {
    expect(READY_CHARACTERS.map((c) => spellCount(c.publicSheet))).toEqual([0, 19, 14, 0]);
  });
});
