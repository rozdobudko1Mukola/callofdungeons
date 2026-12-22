import { describe, expect, it } from 'vitest';
import { checkCreature, creatureData, draftOf } from './bestiary';
import { EXAMPLE_CREATURES, EXAMPLES_CHANGES, EXAMPLES_SOURCE } from './exampleCreatures';
import file from './exampleCreatures.json';

describe('example creatures (0.5, 215)', () => {
  it('ten, with their own fixed ids and names', () => {
    expect(EXAMPLE_CREATURES).toHaveLength(10);
    expect(new Set(EXAMPLE_CREATURES.map((c) => c.id)).size).toBe(10);
    expect(EXAMPLE_CREATURES.every((c) => /^srd-[a-z-]+$/.test(c.id))).toBe(true);
    expect(EXAMPLE_CREATURES.map((c) => c.name)).toEqual([
      'Гоблін', 'Вовк', 'Скелет', 'Зомбі', 'Орк', 'Огр', 'Гігантський павук', 'Розбійник', 'Упир', 'Троль',
    ]);
  });

  it.each(file.creatures.map((c) => [c.name, c] as const))('%s: inside the limits of the form, no field of the file is lost', (_, raw) => {
    const creature = EXAMPLE_CREATURES.find((c) => c.id === raw.id)!;
    expect(checkCreature(draftOf(creature)).ok).toBe(true);
    const { id: _id, ...fields } = raw;
    expect(creatureData(creature)).toEqual(fields);
  });

  it('the attribution names SRD 5.1 and CC BY 4.0; the changes are told', () => {
    expect(EXAMPLES_SOURCE).toContain('System Reference Document 5.1');
    expect(EXAMPLES_SOURCE).toContain('https://creativecommons.org/licenses/by/4.0/legalcode');
    expect(EXAMPLES_CHANGES).toContain('5 футів = 1 м');
  });
});
