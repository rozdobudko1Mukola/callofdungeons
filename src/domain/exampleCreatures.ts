// Ten example creatures (0.5; decisions 215, 216; spec/bestiary.md «Приклади
// істот»). The JSON is a copy of docs/data/example-creatures.json: SRD 5.1 only,
// CC BY 4.0, so `source` is shown word for word in «Профіль» → «Джерела».

import { parseCreature, type Creature } from './bestiary';
import file from './exampleCreatures.json';

export const EXAMPLES_SOURCE: string = file.source;
export const EXAMPLES_CHANGES: string = file.changes;

/** With fixed ids: two devices that add them offline make ten, not twenty. */
export const EXAMPLE_CREATURES: Creature[] = file.creatures.map((c) => parseCreature(c.id, c));
