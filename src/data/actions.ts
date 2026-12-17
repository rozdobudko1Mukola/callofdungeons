// Batches bound to the app's Firestore. Screens call these; unit tests
// replace this module (src/test/setup.ts).

import { db } from './firebase';
import { createCampaign } from './batches/campaign';
import { changeConditions, changeHp, createCharacter } from './batches/character';
import {
  changeBlockData,
  changeBlockProps,
  changeDeathSaves,
  changeSystemValue,
  deleteBlock,
  moveBlock,
  restoreBlock,
} from './batches/sheet';

type Rest<F> = F extends (db: never, ...rest: infer R) => infer T ? (...rest: R) => T : never;
const bind =
  <F extends (...args: never[]) => unknown>(fn: F) =>
  (...rest: Parameters<Rest<F>>) =>
    (fn as unknown as (...a: unknown[]) => ReturnType<F>)(db, ...rest);

export const actions = {
  createCampaign: bind(createCampaign),
  createCharacter: bind(createCharacter),
  changeHp: bind(changeHp),
  changeSystemValue: bind(changeSystemValue),
  changeDeathSaves: bind(changeDeathSaves),
  changeConditions: bind(changeConditions),
  changeBlockData: bind(changeBlockData),
  changeBlockProps: bind(changeBlockProps),
  deleteBlock: bind(deleteBlock),
  restoreBlock: bind(restoreBlock),
  moveBlock: bind(moveBlock),
};
