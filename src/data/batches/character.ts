// Character batches (DATA_MODEL розд. 5, сценарії 4, 7, 7a, 11, 13).
// Creating and editing work offline; the rules check that the paired
// documents are written in the same batch.

import {
  collection,
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type { CreatureInput } from '../../domain/bestiary';
import { generateCode } from '../../domain/code';
import type { CharacterMetaInput } from '../../domain/fields';
import { CHARACTER_SCHEMA_VERSION, newPublicSheet, nextHp, summaryFromSystem } from '../../domain/sheet';
import type { ConditionsData, HpData, PrivateSheet, PublicSheet } from '../../domain/types';
import type { Created } from './campaign';
import { ownCreatureData } from './ownCreatures';

export type CreatedCharacter = Created & { code: string };

/**
 * Scenario 4 (and 13 with sheets from a file): character + code + public
 * sheet (+ private sheet and own creatures when given). Always without a campaign, with a new
 * id and a new code; the summary is copied from the system blocks.
 */
export function createCharacter(
  db: Firestore,
  input: {
    uid: string;
    ownerDisplayName: string;
    meta: CharacterMetaInput;
    publicSheet?: PublicSheet;
    privateSheet?: PrivateSheet | null;
    /** Own creatures of the copy (0.9), with new ids. */
    creatures?: CreatureInput[];
    code?: string;
  },
): CreatedCharacter {
  const ref = doc(collection(db, 'characters'));
  const code = input.code ?? generateCode();
  const publicSheet = input.publicSheet ?? newPublicSheet();
  const { meta } = input;
  const batch = writeBatch(db);
  batch.set(ref, {
    ownerUid: input.uid,
    characterCode: code,
    campaignId: null,
    unlinkReason: null,
    name: meta.name,
    className: meta.className,
    level: meta.level,
    race: meta.race,
    summary: summaryFromSystem(publicSheet.system),
    lastChangedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    schemaVersion: CHARACTER_SCHEMA_VERSION,
  });
  batch.set(doc(db, 'characterCodes', code), {
    characterId: ref.id,
    ownerUid: input.uid,
    ownerDisplayName: input.ownerDisplayName,
    preview: { name: meta.name, className: meta.className, level: meta.level },
    campaignId: null,
  });
  batch.set(doc(ref, 'sheet', 'public'), publicSheet);
  if (input.privateSheet) batch.set(doc(ref, 'sheet', 'private'), input.privateSheet);
  for (const c of input.creatures ?? []) batch.set(doc(collection(ref, 'bestiary')), ownCreatureData(c));
  return { id: ref.id, code, committed: batch.commit() };
}

/** Scenario 7a: name, class, level, race; the code preview in the same batch. */
export function updateCharacterMeta(
  db: Firestore,
  character: { id: string; characterCode: string },
  meta: CharacterMetaInput,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'characters', character.id), {
    name: meta.name,
    className: meta.className,
    level: meta.level,
    race: meta.race,
  });
  batch.update(doc(db, 'characterCodes', character.characterCode), {
    preview: { name: meta.name, className: meta.className, level: meta.level },
  });
  return batch.commit();
}

/**
 * Scenario 7: HP in the public sheet, the summary and `lastChangedAt` in one
 * batch. HP above 0 resets death saves in the same write.
 */
export function changeHp(
  db: Firestore,
  characterId: string,
  old: HpData,
  change: Partial<Pick<HpData, 'current' | 'max' | 'temp'>>,
): Promise<void> {
  const hp = nextHp(old, change);
  const batch = writeBatch(db);
  const charRef = doc(db, 'characters', characterId);
  batch.update(doc(charRef, 'sheet', 'public'), { 'system.hp.data': hp });
  batch.update(charRef, {
    'summary.hp': hp.current,
    'summary.hpMax': hp.max,
    lastChangedAt: serverTimestamp(),
  });
  return batch.commit();
}

/**
 * Scenario 11: both sheets, own creatures (0.9), the character and its code.
 * Only for a character without a campaign (the rules refuse otherwise).
 */
export function deleteCharacter(
  db: Firestore,
  character: { id: string; characterCode: string },
  creatureIds: readonly string[],
): Promise<void> {
  const charRef = doc(db, 'characters', character.id);
  const batch = writeBatch(db);
  batch.delete(doc(charRef, 'sheet', 'public'));
  batch.delete(doc(charRef, 'sheet', 'private'));
  for (const id of creatureIds) batch.delete(doc(charRef, 'bestiary', id));
  batch.delete(charRef);
  batch.delete(doc(db, 'characterCodes', character.characterCode));
  return batch.commit();
}

/**
 * Scenario 17: add or remove own conditions. One write to the public sheet;
 * the summary does not change. Check the value with domain/conditions first.
 */
export function changeConditions(db: Firestore, characterId: string, data: ConditionsData): Promise<void> {
  return updateDoc(doc(db, 'characters', characterId, 'sheet', 'public'), { 'system.conditions.data': data });
}
