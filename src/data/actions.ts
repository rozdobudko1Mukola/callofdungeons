// Batches bound to the app's Firestore. Screens call these; unit tests
// replace this module (src/test/setup.ts).

import { db } from './firebase';
import { createCampaign } from './batches/campaign';
import { createCharacter } from './batches/character';

export const actions = {
  createCampaign: (input: Parameters<typeof createCampaign>[1]) => createCampaign(db, input),
  createCharacter: (input: Parameters<typeof createCharacter>[1]) => createCharacter(db, input),
};
