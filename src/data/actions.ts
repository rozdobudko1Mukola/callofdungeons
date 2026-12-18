// Batches bound to the app's Firestore. Screens call these; unit tests
// replace this module (src/test/setup.ts).

import { db } from './firebase';
import { createCampaign, deleteCampaign, updateCampaign } from './batches/campaign';
import { addCharacter, lookupCode, removePlayer } from './batches/players';
import { changeDisplayName } from './batches/profile';
import { applyState, endCombat, removeAppliedState, startCombat, updateCombat } from './batches/combat';
import { changeConditions, changeHp, createCharacter, deleteCharacter, updateCharacterMeta } from './batches/character';
import {
  addBlock,
  changeBlockData,
  changeBlockProps,
  changeDeathSaves,
  changeSystemValue,
  deleteBlock,
  lockStatic,
  moveBlock,
  placeBlocks,
  restoreBlock,
  setSystemLocked,
} from './batches/sheet';

type Rest<F> = F extends (db: never, ...rest: infer R) => infer T ? (...rest: R) => T : never;
const bind =
  <F extends (...args: never[]) => unknown>(fn: F) =>
  (...rest: Parameters<Rest<F>>) =>
    (fn as unknown as (...a: unknown[]) => ReturnType<F>)(db, ...rest);

export const actions = {
  createCampaign: bind(createCampaign),
  updateCampaign: bind(updateCampaign),
  deleteCampaign: bind(deleteCampaign),
  removePlayer: bind(removePlayer),
  lookupCode: bind(lookupCode),
  addCharacter: bind(addCharacter),
  createCharacter: bind(createCharacter),
  deleteCharacter: bind(deleteCharacter),
  updateCharacterMeta: bind(updateCharacterMeta),
  changeHp: bind(changeHp),
  changeSystemValue: bind(changeSystemValue),
  changeDeathSaves: bind(changeDeathSaves),
  changeConditions: bind(changeConditions),
  changeBlockData: bind(changeBlockData),
  changeBlockProps: bind(changeBlockProps),
  deleteBlock: bind(deleteBlock),
  restoreBlock: bind(restoreBlock),
  moveBlock: bind(moveBlock),
  placeBlocks: bind(placeBlocks),
  addBlock: bind(addBlock),
  setSystemLocked: bind(setSystemLocked),
  lockStatic: bind(lockStatic),
  changeDisplayName: bind(changeDisplayName),
  startCombat: bind(startCombat),
  updateCombat: bind(updateCombat),
  endCombat: bind(endCombat),
  applyState: bind(applyState),
  removeAppliedState: bind(removeAppliedState),
};
