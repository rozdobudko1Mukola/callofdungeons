// Five example spells (0.7; decision 235; spec/spells.md «Приклади й авторське
// право»). The JSON is a copy of docs/data/example-spells.json: SRD 5.1 only,
// CC BY 4.0; the attribution is in «Профіль» → «Джерела».

import file from './exampleSpells.json';
import { spellsOf, type Spell } from './spells';

/** With fixed ids: two quick taps or two devices make five, not ten. */
export const EXAMPLE_SPELLS: Spell[] = file.spells.flatMap(({ id, ...data }) => spellsOf({ items: { [id]: data } }));
