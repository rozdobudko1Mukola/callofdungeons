// Batches bound to the app's Firestore. Screens call these; unit tests
// replace this module (src/test/setup.ts).

import { db } from './firebase';
import { beat } from './presence';
import { deleteCreature, saveCreature } from './batches/bestiary';
import { createCampaign, createCampaignFromBackup, deleteCampaign, updateCampaign, updateCardOrder, updateConditionList } from './batches/campaign';
import { addCharacter, lookupCode, removePlayer, unlinkFromDeletedCampaign } from './batches/players';
import { deleteOwnCreature, saveOwnCreature } from './batches/ownCreatures';
import { findShown, shareCreature } from './batches/sharedCreatures';
import { createNote, deleteNote, newNoteId, pinNote, restoreNote, updateNote } from './batches/notes';
import { changeDisplayName } from './batches/profile';
import { applyState, createCreatureInCombat, endCombat, removeAppliedState, startCombat, updateCombat } from './batches/combat';
import { changeConditions, changeHp, createCharacter, deleteCharacter, updateCharacterMeta } from './batches/character';
import {
  addBlock,
  addSpells,
  addWeapon,
  changeBlockData,
  changeBlockProps,
  changeDeathSaves,
  changeProficiency,
  changeSpeed,
  changeSpell,
  changeSystemValue,
  changeWeapon,
  createTab,
  deleteBlock,
  deleteSpell,
  deleteTab,
  deleteWeapon,
  moveBlock,
  orderWeapons,
  placeBlocks,
  orderTabs,
  renameTab,
  restoreBlock,
} from './batches/sheet';

type Rest<F> = F extends (db: never, ...rest: infer R) => infer T ? (...rest: R) => T : never;
const bind =
  <F extends (...args: never[]) => unknown>(fn: F) =>
  (...rest: Parameters<Rest<F>>) =>
    (fn as unknown as (...a: unknown[]) => ReturnType<F>)(db, ...rest);

export const actions = {
  /** «Онлайн» at once (275), with the same conditions as the beat of every minute. */
  sayOnline: bind(beat),
  createCampaign: bind(createCampaign),
  createCampaignFromBackup: bind(createCampaignFromBackup),
  updateCampaign: bind(updateCampaign),
  updateConditionList: bind(updateConditionList),
  updateCardOrder: bind(updateCardOrder),
  deleteCampaign: bind(deleteCampaign),
  removePlayer: bind(removePlayer),
  unlinkFromDeletedCampaign: bind(unlinkFromDeletedCampaign),
  lookupCode: bind(lookupCode),
  addCharacter: bind(addCharacter),
  createCharacter: bind(createCharacter),
  deleteCharacter: bind(deleteCharacter),
  updateCharacterMeta: bind(updateCharacterMeta),
  changeHp: bind(changeHp),
  changeSystemValue: bind(changeSystemValue),
  changeProficiency: bind(changeProficiency),
  changeSpeed: bind(changeSpeed),
  changeDeathSaves: bind(changeDeathSaves),
  changeConditions: bind(changeConditions),
  changeBlockData: bind(changeBlockData),
  changeBlockProps: bind(changeBlockProps),
  deleteBlock: bind(deleteBlock),
  restoreBlock: bind(restoreBlock),
  moveBlock: bind(moveBlock),
  placeBlocks: bind(placeBlocks),
  addBlock: bind(addBlock),
  createTab: bind(createTab),
  renameTab: bind(renameTab),
  orderTabs: bind(orderTabs),
  deleteTab: bind(deleteTab),
  addSpells: bind(addSpells),
  changeSpell: bind(changeSpell),
  deleteSpell: bind(deleteSpell),
  addWeapon: bind(addWeapon),
  changeWeapon: bind(changeWeapon),
  orderWeapons: bind(orderWeapons),
  deleteWeapon: bind(deleteWeapon),
  changeDisplayName: bind(changeDisplayName),
  startCombat: bind(startCombat),
  updateCombat: bind(updateCombat),
  createCreatureInCombat: bind(createCreatureInCombat),
  endCombat: bind(endCombat),
  applyState: bind(applyState),
  removeAppliedState: bind(removeAppliedState),
  saveCreature: bind(saveCreature),
  deleteCreature: bind(deleteCreature),
  shareCreature: bind(shareCreature),
  findShown: bind(findShown),
  saveOwnCreature: bind(saveOwnCreature),
  deleteOwnCreature: bind(deleteOwnCreature),
  newNoteId: bind(newNoteId),
  createNote: bind(createNote),
  updateNote: bind(updateNote),
  pinNote: bind(pinNote),
  deleteNote: bind(deleteNote),
  restoreNote: bind(restoreNote),
};
