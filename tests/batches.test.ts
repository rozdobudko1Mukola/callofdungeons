// App batches (src/data/batches) against the Firestore emulator with the real
// rules: every scenario of CLAUDE.md розд. 5.6–5.7 must be accepted as one
// batch, and the documents must end up as DATA_MODEL_v8 describes.
// Test-case format: ID / preconditions / steps / expected (in the test name
// and comments). Run: npm test.

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { addCharacter, lookupCode, removePlayer, unlinkFromDeletedCampaign } from '../src/data/batches/players';
import { createCampaign, createCampaignFromBackup, deleteCampaign, updateCampaign, updateConditionList } from '../src/data/batches/campaign';
import { readCampaignBackup } from '../src/domain/campaignBackup';
import { backupNotes, campaignBackupFile } from '../src/test/campaignBackupFixture';
import { conditionList, saveListCondition } from '../src/domain/campaignConditions';
import { changeConditions, changeHp, createCharacter, deleteCharacter, updateCharacterMeta } from '../src/data/batches/character';
import { addCondition } from '../src/domain/conditions';
import { createNote, deleteNote, newNoteId, pinNote, restoreNote, updateNote } from '../src/data/batches/notes';
import { parseNote } from '../src/domain/notes';
import { deleteCreature, saveCreature } from '../src/data/batches/bestiary';
import { checkCreature, CREATURE_LIMITS, draftOf, parseCreature, type CreatureDraft } from '../src/domain/bestiary';
import { deleteOwnCreature, saveOwnCreature } from '../src/data/batches/ownCreatures';
import { findShown, shareCreature } from '../src/data/batches/sharedCreatures';
import { parseSharedCard, sharePlan, shownData, type SharedCard } from '../src/domain/sharedCreatures';
import { isOnServer } from '../src/data/batches/created';
import { changeDisplayName } from '../src/data/batches/profile';
import {
  changeBlockData,
  changeBlockProps,
  changeDeathSaves,
  changeSystemValue,
  changeProficiency,
  changeSpeed,
  addBlock,
  addSpells,
  addWeapon,
  changeSpell,
  changeWeapon,
  createTab,
  deleteBlock,
  deleteSpell,
  deleteTab,
  deleteWeapon,
  orderTabs,
  renameTab,
  moveBlock,
  orderWeapons,
  placeBlocks,
  restoreBlock,
} from '../src/data/batches/sheet';
import { changeResourceRow, findTarget, moveToTab, newBlock, reorder, sheetTabs, tabMovePlan, type MoveTarget } from '../src/domain/blocks';
import { newPublicSheet, newProficiencyBlock, newSpeedBlock } from '../src/domain/sheet';
import { parseCharacterCode, parsePrivateSheet, parsePublicSheet } from '../src/domain/parse';
import { makeBackup } from '../src/domain/backup';
import { BACKUP_MAX_BYTES, readBackup } from '../src/domain/restore';
import { moveTab, newTabId, tabRemoval } from '../src/domain/tabs';
import { EXAMPLE_SPELLS } from '../src/domain/exampleSpells';
import { spellsOf } from '../src/domain/spells';
import { longestSpell, spell } from '../src/test/spells';
import { moveWeapon, weaponsOf } from '../src/domain/weapons';
import { longestWeapon, weapon } from '../src/test/weapons';
import { isValidCode } from '../src/domain/code';
import { applyState, createCreatureInCombat, endCombat, removeAppliedState, startCombat, updateCombat } from '../src/data/batches/combat';
import { addNpcsUpdate, appliedStateId, parseCombat, nextTurnUpdate, visibleEntries } from '../src/domain/combat';

const PROJECT_ID = 'demo-callofdungeons';
const NAMES: Record<string, string> = { alice: 'Аліса', bob: 'Боб', carol: 'Керол' };
const ts = Timestamp.fromDate(new Date('2026-12-16T10:00:00Z'));

let env: RulesTestEnvironment;

const as = (uid: string) =>
  env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore() as unknown as Firestore;
const admin = async <T>(fn: (db: Firestore) => Promise<T>) => {
  let out!: T;
  await env.withSecurityRulesDisabled(async (ctx) => {
    out = await fn(ctx.firestore() as unknown as Firestore);
  });
  return out;
};
const read = (path: string) => admin(async (db) => (await getDoc(doc(db, path))).data());
const exists = (path: string) => admin(async (db) => (await getDoc(doc(db, path))).exists());

const meta = (name: string) => ({ name, className: 'Паладин', level: 3, race: 'людина' });

async function newCharacter(uid: string, name = 'Арін') {
  const c = createCharacter(as(uid), { uid, ownerDisplayName: NAMES[uid]!, meta: meta(name) });
  await c.committed;
  return c;
}

async function newCampaign(uid = 'alice', name = 'Тіні Ейрдейлу') {
  const k = createCampaign(as(uid), { uid, displayName: NAMES[uid]!, name });
  await k.committed;
  return k;
}

async function codeOf(code: string) {
  return parseCharacterCode(code, (await read(`characterCodes/${code}`))!);
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
  await admin(async (db) => {
    for (const uid of Object.keys(NAMES)) {
      await setDoc(doc(db, 'users', uid), {
        displayName: NAMES[uid],
        email: `${uid}@example.com`,
        createdAt: ts,
        schemaVersion: 1,
      });
    }
  });
});

afterAll(async () => {
  await env?.cleanup();
});

describe('create', () => {
  it('B-CMP-01 / alice / create campaign / campaign + master membership, units m and kg', async () => {
    const { id } = await newCampaign();
    expect(await read(`campaigns/${id}`)).toMatchObject({
      name: 'Тіні Ейрдейлу',
      masterUid: 'alice',
      settings: { distanceUnit: 'm', weightUnit: 'kg' },
      schemaVersion: 1,
    });
    expect(await read(`memberships/${id}_alice`)).toMatchObject({ role: 'master', characterId: null, displayName: 'Аліса' });
  });

  it('B-CMP-02 / campaign of alice / change name and units / accepted', async () => {
    const { id } = await newCampaign();
    await updateCampaign(as('alice'), id, { name: 'Копальні', distanceUnit: 'ft', weightUnit: 'lb' });
    expect(await read(`campaigns/${id}`)).toMatchObject({ name: 'Копальні', settings: { distanceUnit: 'ft', weightUnit: 'lb' } });
  });

  it('B-CMP-03 / campaign of alice / conditions list: describe, rename, 31st / accepted, then rejected', async () => {
    const { id } = await newCampaign();
    const stored = conditionList((await read(`campaigns/${id}`))!.settings);
    let list = saveListCondition(stored, 'Отруєний', 'Отрута', '– раз\n– два');
    await updateConditionList(as('alice'), id, list);
    const after = conditionList((await read(`campaigns/${id}`))!.settings);
    expect(after.conditions).toContain('Отрута');
    expect(after.conditions).not.toContain('Отруєний');
    expect(after.descriptions).toEqual({ Отрута: '– раз\n– два' });
    list = { conditions: Array.from({ length: 31 }, (_, i) => `С${i}`), descriptions: {} };
    await expect(updateConditionList(as('alice'), id, list)).rejects.toThrow();
    await expect(updateConditionList(as('bob'), id, stored)).rejects.toThrow();
  });

  it('B-CMP-04 / CB-01 file / restore as alice twice / two new campaigns, one batch each: settings, descriptions, NPC-only combat, no players', async () => {
    const check = readCampaignBackup(campaignBackupFile());
    if (!check.ok) throw new Error(check.reason);
    const a = createCampaignFromBackup(as('alice'), { uid: 'alice', displayName: 'Аліса', plan: check.plan });
    const b = createCampaignFromBackup(as('alice'), { uid: 'alice', displayName: 'Аліса', plan: check.plan });
    await assertSucceeds(a.committed);
    await assertSucceeds(b.committed);
    expect(a.id).not.toBe(b.id);
    expect(await read(`campaigns/${a.id}`)).toMatchObject({
      name: 'Загублені копальні',
      masterUid: 'alice',
      settings: {
        distanceUnit: 'ft',
        weightUnit: 'lb',
        conditions: ['Виснаження', 'Отруєний', 'Натхненний'],
        conditionDescriptions: { Натхненний: 'Перевага на\nодин кидок' },
      },
    });
    expect(await read(`memberships/${a.id}_alice`)).toMatchObject({ role: 'master', characterId: null });
    const combat = parseCombat((await read(`campaigns/${a.id}/combat/current`))!);
    expect(combat.round).toBe(3);
    expect(combat.turn).toBe('n1');
    expect(combat.entries.map((e) => e.kind)).toEqual(['npc', 'npc']);
    // The master keeps the combat after the restore.
    await updateCombat(as('alice'), a.id, { round: 4 });
    // Bob cannot make himself master of a campaign with a combat.
    const bob = createCampaignFromBackup(as('bob'), { uid: 'alice', displayName: 'Аліса', plan: check.plan });
    await assertFails(bob.committed);
  });

  it('B-CHR-01 / bob / create character / character + code + public sheet, no campaign, zeros', async () => {
    const c = await newCharacter('bob');
    expect(isValidCode(c.code)).toBe(true);
    expect(await read(`characters/${c.id}`)).toMatchObject({
      ownerUid: 'bob',
      characterCode: c.code,
      campaignId: null,
      unlinkReason: null,
      name: 'Арін',
      summary: { hp: 0, hpMax: 0, ac: 0, passivePerception: 0, initiativeBonus: 0, speed: null },
    });
    expect(await read(`characterCodes/${c.code}`)).toMatchObject({
      characterId: c.id,
      ownerDisplayName: 'Боб',
      preview: { name: 'Арін', className: 'Паладин', level: 3 },
      campaignId: null,
    });
    const sheet = await read(`characters/${c.id}/sheet/public`);
    expect(sheet?.system.hp.data.current).toBe(0);
    expect(sheet?.system.conditions).toMatchObject({ mode: 'dynamic', locked: false, data: { items: [], exhaustion: 0 } });
    expect(await exists(`characters/${c.id}/sheet/private`)).toBe(false);
  });

  it('B-CHR-02 / bob / create with sheets from a file / summary from the file, private sheet written', async () => {
    const sheet = newPublicSheet();
    sheet.system.hp.data = { current: 24, max: 31, temp: 0, deathSaves: { successes: 0, failures: 0 } };
    sheet.system.ac.data.value = 16;
    const c = createCharacter(as('bob'), {
      uid: 'bob',
      ownerDisplayName: 'Боб',
      meta: meta('Арін'),
      publicSheet: sheet,
      privateSheet: { schemaVersion: 1, tabs: { notes: { title: 'Нотатки', order: 1, blocks: {} } } },
    });
    await c.committed;
    expect(await read(`characters/${c.id}`)).toMatchObject({ summary: { hp: 24, hpMax: 31, ac: 16 } });
    expect(await exists(`characters/${c.id}/sheet/private`)).toBe(true);
  });

  it('B-CHR-03 / code of carol is taken / bob creates with the same code / refused (20C case)', async () => {
    const carol = await newCharacter('carol', 'Гром');
    const c = createCharacter(as('bob'), { uid: 'bob', ownerDisplayName: 'Боб', meta: meta('Арін'), code: carol.code });
    await assertFails(c.committed);
    expect(await exists(`characters/${c.id}`)).toBe(false);
  });
});

describe('edit character', () => {
  it('B-CHR-04 / character of bob / rename, class, level / character and code preview together', async () => {
    const c = await newCharacter('bob');
    await updateCharacterMeta(as('bob'), { id: c.id, characterCode: c.code }, { name: 'Нір', className: 'Розбійниця', level: 5, race: '' });
    expect(await read(`characters/${c.id}`)).toMatchObject({ name: 'Нір', className: 'Розбійниця', level: 5, race: '' });
    expect((await codeOf(c.code)).preview).toEqual({ name: 'Нір', className: 'Розбійниця', level: 5 });
  });

  it('B-HP-01 / HP 0, death saves 2/1 / set HP 5 / sheet, summary, lastChangedAt; saves reset', async () => {
    const c = await newCharacter('bob');
    await admin((db) =>
      updateDoc(doc(db, `characters/${c.id}/sheet/public`), {
        'system.hp.data': { current: 0, max: 20, temp: 0, deathSaves: { successes: 2, failures: 1 } },
      }),
    );
    const old = { current: 0, max: 20, temp: 0, deathSaves: { successes: 2, failures: 1 } };
    await changeHp(as('bob'), c.id, old, { current: 5 });
    expect((await read(`characters/${c.id}/sheet/public`))?.system.hp.data).toEqual({
      current: 5,
      max: 20,
      temp: 0,
      deathSaves: { successes: 0, failures: 0 },
    });
    const ch = await read(`characters/${c.id}`);
    expect(ch?.summary).toMatchObject({ hp: 5, hpMax: 20 });
    expect(ch?.lastChangedAt).toBeInstanceOf(Timestamp);
  });

  it('B-HP-02 / HP 3 / set HP 0 / accepted, saves stay 0', async () => {
    const c = await newCharacter('bob');
    const zero = { current: 3, max: 20, temp: 0, deathSaves: { successes: 0, failures: 0 } };
    await changeHp(as('bob'), c.id, zero, { current: 0 });
    expect((await read(`characters/${c.id}`))?.summary.hp).toBe(0);
  });

  it('B-COND-01 / new character of bob / add «Отруєний», own «П\'яний», exhaustion 2, then clear / accepted', async () => {
    const c = await newCharacter('bob');
    let data = { items: [] as string[], exhaustion: 0 };
    for (const name of ['Отруєний', "П'яний", 'Виснаження']) {
      const r = addCondition(data, name);
      if (!r.ok) throw new Error(r.reason);
      data = r.value;
    }
    await changeConditions(as('bob'), c.id, { ...data, exhaustion: 2 });
    expect((await read(`characters/${c.id}/sheet/public`))?.system.conditions.data).toEqual({
      items: ['Отруєний', "П'яний"],
      exhaustion: 2,
    });
    await changeConditions(as('bob'), c.id, { items: [], exhaustion: 0 });
    await assertFails(changeConditions(as('alice'), c.id, { items: ['Отруєний'], exhaustion: 0 }));
  });

  it('B-SYS-01 / new character of bob / КЗ 16, бонус ініціативи −1 / sheet and summary in one batch; alice refused', async () => {
    const c = await newCharacter('bob');
    await changeSystemValue(as('bob'), c.id, 'ac', 16);
    await changeSystemValue(as('bob'), c.id, 'initiativeBonus', -1);
    const sheet = await read(`characters/${c.id}/sheet/public`);
    expect([sheet?.system.ac.data.value, sheet?.system.initiativeBonus.data.value]).toEqual([16, -1]);
    const ch = await read(`characters/${c.id}`);
    expect([ch?.summary.ac, ch?.summary.initiativeBonus]).toEqual([16, -1]);
    await assertFails(changeSystemValue(as('alice'), c.id, 'ac', 20));
  });

  it('B-SPD-01 / SPD-02, 03, 05 / old sheet of bob / first value, move, new value, empty / block whole, summary in the same batch; alice refused', async () => {
    const c = await newCharacter('bob');
    const pubPath = `characters/${c.id}/sheet/public`;
    await admin((db) => updateDoc(doc(db, pubPath), { 'system.speed': deleteField() }));
    await admin((db) => updateDoc(doc(db, `characters/${c.id}`), { 'summary.speed': deleteField() }));
    await changeSpeed(as('bob'), c.id, 7.5, { tabId: 'combat', order: 7 });
    expect((await read(pubPath))?.system.speed).toEqual(newSpeedBlock('combat', 7, 7.5));
    expect((await read(`characters/${c.id}`))?.summary.speed).toBe(7.5);
    await placeBlocks(as('bob'), c.id, [{ kind: 'system', key: 'speed', order: 2 }]);
    await changeSpeed(as('bob'), c.id, null);
    expect((await read(pubPath))?.system.speed).toEqual(newSpeedBlock('combat', 2));
    expect((await read(`characters/${c.id}`))?.summary.speed).toBeNull();
    await assertFails(changeSpeed(as('bob'), c.id, 1000));
    await assertFails(changeSpeed(as('alice'), c.id, 9));

    await admin((db) => updateDoc(doc(db, pubPath), { 'system.speed': deleteField() }));
    await placeBlocks(as('bob'), c.id, [{ kind: 'system', key: 'speed', order: 1, absent: 'combat' }]);
    expect((await read(pubPath))?.system.speed).toEqual(newSpeedBlock('combat', 1));
  });

  it('B-PRF-01 / PB-03, 04 / old sheet of bob / first value, new value, empty, move / block whole, nothing in the summary; alice refused', async () => {
    const c = await newCharacter('bob');
    const pubPath = `characters/${c.id}/sheet/public`;
    expect((await read(pubPath))?.system.proficiencyBonus.data.value).toBe(2);
    await admin((db) => updateDoc(doc(db, pubPath), { 'system.proficiencyBonus': deleteField() }));
    await changeProficiency(as('bob'), c.id, 3, { tabId: 'combat', order: 8 });
    expect((await read(pubPath))?.system.proficiencyBonus).toEqual(newProficiencyBlock('combat', 8, 3));
    await changeProficiency(as('bob'), c.id, null);
    expect((await read(pubPath))?.system.proficiencyBonus).toEqual(newProficiencyBlock('combat', 8));
    expect((await read(`characters/${c.id}`))?.summary).not.toHaveProperty('proficiencyBonus');
    await assertFails(changeProficiency(as('bob'), c.id, 100));
    await assertFails(changeProficiency(as('alice'), c.id, 3));

    await admin((db) => updateDoc(doc(db, pubPath), { 'system.proficiencyBonus': deleteField() }));
    await placeBlocks(as('bob'), c.id, [{ kind: 'system', key: 'proficiencyBonus', order: 1, absent: 'combat' }]);
    expect((await read(pubPath))?.system.proficiencyBonus).toEqual(newProficiencyBlock('combat', 1));
  });

  it('B-DS-01 / bob at 0 HP / death saves 1 and 2 accepted; at HP 5 a mark is refused, changeHp resets them', async () => {
    const c = await newCharacter('bob');
    await changeDeathSaves(as('bob'), c.id, { successes: 1, failures: 2 });
    const hp = (await read(`characters/${c.id}/sheet/public`))?.system.hp.data;
    expect(hp.deathSaves).toEqual({ successes: 1, failures: 2 });
    await changeHp(as('bob'), c.id, hp, { current: 5 });
    expect((await read(`characters/${c.id}/sheet/public`))?.system.hp.data.deathSaves).toEqual({ successes: 0, failures: 0 });
    await assertFails(changeDeathSaves(as('bob'), c.id, { successes: 1, failures: 0 }));
  });

  it('B-BLK-01 / bob, block in public and private sheet / changeBlockData writes only the data of that block', async () => {
    const pub = newPublicSheet();
    pub.tabs.combat!.blocks = {
      s1: { type: 'slots', title: 'Слоти заклять', order: 5, mode: 'dynamic', locked: false, data: { '1': { total: 4, used: 0 } } },
    };
    const c = createCharacter(as('bob'), {
      uid: 'bob',
      ownerDisplayName: 'Боб',
      meta: meta('Арін'),
      publicSheet: pub,
      privateSheet: {
        schemaVersion: 1,
        tabs: { notes: { title: 'Нотатки', order: 1, blocks: { p1: { type: 'text', title: 'Особисті', order: 0, mode: 'dynamic', locked: false, data: { text: '' } } } } },
      },
    });
    await c.committed;
    await changeBlockData(as('bob'), c.id, { sheet: 'public', tabId: 'combat', blockId: 's1' }, { '1': { total: 4, used: 3 } });
    await changeBlockData(as('bob'), c.id, { sheet: 'private', tabId: 'notes', blockId: 'p1' }, { text: 'Борг Кайлу' });
    const s1 = (await read(`characters/${c.id}/sheet/public`))?.tabs.combat.blocks.s1;
    expect(s1).toMatchObject({ title: 'Слоти заклять', mode: 'dynamic', data: { '1': { total: 4, used: 3 } } });
    expect((await read(`characters/${c.id}/sheet/private`))?.tabs.notes.blocks.p1.data).toEqual({ text: 'Борг Кайлу' });
    await assertFails(changeBlockData(as('alice'), c.id, { sheet: 'public', tabId: 'combat', blockId: 's1' }, {}));
  });

  it('B-BLK-02 / bob, «Характеристики» in «Бій» / rename, dynamic, static / title and mode written, lock off with dynamic; alice refused', async () => {
    const c = await newCharacter('bob');
    const pub = await read(`characters/${c.id}/sheet/public`);
    const ref = { sheet: 'public' as const, tabId: 'combat', blockId: Object.keys(pub?.tabs.combat.blocks).find((id) => pub?.tabs.combat.blocks[id].type === 'grid')! };
    await admin((db) => updateDoc(doc(db, `characters/${c.id}/sheet/public`), `tabs.combat.blocks.${ref.blockId}.locked`, true));
    await changeBlockProps(as('bob'), c.id, ref, { title: 'Атрибути' });
    await changeBlockProps(as('bob'), c.id, ref, { mode: 'dynamic', locked: false });
    let b = (await read(`characters/${c.id}/sheet/public`))?.tabs.combat.blocks[ref.blockId];
    expect([b.title, b.mode, b.locked, b.data.cells.length]).toEqual(['Атрибути', 'dynamic', false, 6]);
    await changeBlockProps(as('bob'), c.id, ref, { mode: 'static' });
    b = (await read(`characters/${c.id}/sheet/public`))?.tabs.combat.blocks[ref.blockId];
    expect([b.mode, b.locked]).toEqual(['static', false]);
    await assertFails(changeBlockProps(as('alice'), c.id, ref, { title: 'Чуже' }));
  });

  it('B-BLK-03 / bob, «Навички» / delete, then «Повернути» / block gone, then back with the same id, values and order', async () => {
    const c = await newCharacter('bob');
    const path = `characters/${c.id}/sheet/public`;
    const before = (await read(path))?.tabs.skills.blocks;
    const blockId = Object.keys(before)[0]!;
    const ref = { sheet: 'public' as const, tabId: 'skills', blockId };
    await deleteBlock(as('bob'), c.id, ref);
    expect((await read(path))?.tabs.skills).toEqual({ title: 'Навички', order: 1, blocks: {} });
    await restoreBlock(as('bob'), c.id, ref, before[blockId]);
    expect((await read(path))?.tabs.skills.blocks).toEqual(before);
    await assertFails(deleteBlock(as('alice'), c.id, ref));
  });

  it('B-VIS-01 / bob in a campaign of alice / hide «Навички», then show / one batch each; the tab leaves the public sheet; alice reads nothing hidden', async () => {
    const k = await newCampaign('alice');
    const c = await newCharacter('bob');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    const pubPath = `characters/${c.id}/sheet/public`;
    const blocks = (await read(pubPath))?.tabs.skills.blocks;
    const blockId = Object.keys(blocks)[0]!;
    const block = blocks[blockId];
    const tab = { title: 'Навички', order: 1 };

    // Public → private: the private sheet is created; «Навички» had only this block.
    await moveBlock(as('bob'), c.id, { ref: { sheet: 'public', tabId: 'skills', blockId }, block, tab, dropPublicTab: true });
    expect((await read(pubPath))?.tabs.skills).toBeUndefined();
    const priv = await read(`characters/${c.id}/sheet/private`);
    expect(priv).toEqual({ schemaVersion: 1, tabs: { skills: { title: 'Навички', order: 1, blocks: { [blockId]: block } } } });
    await assertFails(getDoc(doc(as('alice'), `characters/${c.id}/sheet/private`)));
    expect((await getDoc(doc(as('alice'), pubPath))).data()?.tabs.skills).toBeUndefined();

    // «Характеристики» shares «Основна» with system blocks: the tab stays public.
    const combat = (await read(pubPath))?.tabs.combat.blocks;
    const abilId = Object.keys(combat).find((id) => combat[id].type === 'grid')!;
    const { [abilId]: _moved, ...rest } = combat;
    await moveBlock(as('bob'), c.id, {
      ref: { sheet: 'public', tabId: 'combat', blockId: abilId },
      block: combat[abilId],
      tab: { title: 'Основна', order: 0 },
      dropPublicTab: false,
    });
    expect((await read(pubPath))?.tabs.combat).toEqual({ title: 'Основна', order: 0, blocks: rest });

    // Private → public: the tab comes back with its title and order.
    await moveBlock(as('bob'), c.id, { ref: { sheet: 'private', tabId: 'skills', blockId }, block, tab, dropPublicTab: false });
    expect((await read(pubPath))?.tabs.skills).toEqual({ title: 'Навички', order: 1, blocks: { [blockId]: block } });
    expect((await read(`characters/${c.id}/sheet/private`))?.tabs.skills.blocks).toEqual({});
    await assertFails(
      moveBlock(as('alice'), c.id, { ref: { sheet: 'public', tabId: 'skills', blockId }, block, tab, dropPublicTab: true }),
    );
  });

  it('B-PAL-01 / bob, empty «Нотатки», tab only in the private sheet / add blocks from the palette / written at the end of the tab; tab title and order kept; alice refused', async () => {
    const c = await newCharacter('bob');
    const pubPath = `characters/${c.id}/sheet/public`;
    const res = newBlock('resource', 'Ресурс', 0);
    await addBlock(as('bob'), c.id, { sheet: 'public', tabId: 'notes', blockId: 'b1' }, { title: 'Нотатки', order: 2 }, res);
    expect((await read(pubPath))?.tabs.notes).toEqual({ title: 'Нотатки', order: 2, blocks: { b1: res } });
    // The rest of the sheet is untouched (merge).
    expect(Object.keys((await read(pubPath))?.tabs.combat.blocks)).toHaveLength(2);

    // A tab that exists only in the private sheet: the public block brings the tab with it.
    await admin((db) =>
      setDoc(doc(db, `characters/${c.id}/sheet/private`), {
        schemaVersion: 1,
        tabs: { secret: { title: 'Секрети', order: 3, blocks: { p1: newBlock('text', 'Борги', 0) } } },
      }),
    );
    const num = newBlock('number', 'Число', 1);
    await addBlock(as('bob'), c.id, { sheet: 'public', tabId: 'secret', blockId: 'b2' }, { title: 'Секрети', order: 3 }, num);
    expect((await read(pubPath))?.tabs.secret).toEqual({ title: 'Секрети', order: 3, blocks: { b2: num } });
    await assertFails(
      addBlock(as('alice'), c.id, { sheet: 'public', tabId: 'notes', blockId: 'b3' }, { title: 'Нотатки', order: 2 }, num),
    );
  });

  it('B-LCK-02 (0.3, decision 101) / bob, blocks locked before 0.3 / edit them, switch one to dynamic / all accepted', async () => {
    const c = await newCharacter('bob');
    const pubPath = `characters/${c.id}/sheet/public`;
    const pub0 = await read(pubPath);
    const abilId = Object.keys(pub0?.tabs.combat.blocks).find((id) => pub0?.tabs.combat.blocks[id].type === 'grid')!;
    await admin((db) =>
      updateDoc(doc(db, pubPath), {
        'system.ac.locked': true,
        [`tabs.combat.blocks.${abilId}.locked`]: true,
      }),
    );
    const ref = { sheet: 'public' as const, tabId: 'combat', blockId: abilId };
    await assertSucceeds(changeSystemValue(as('bob'), c.id, 'ac', 17));
    await assertSucceeds(changeBlockData(as('bob'), c.id, ref, { cells: [{ name: 'СИЛ', value: '16', note: '+3' }] }));
    await assertSucceeds(changeBlockProps(as('bob'), c.id, ref, { mode: 'dynamic', locked: false }));
  });

  it('B-RR-01 (0.3, decision 102) / bob, old «Ресурс ±» {current, max} / edit writes {rows} / accepted, whole data replaced; alice refused', async () => {
    const c = await newCharacter('bob');
    const pubPath = `characters/${c.id}/sheet/public`;
    const ref = { sheet: 'public' as const, tabId: 'skills', blockId: 'r1' };
    const old = { ...newBlock('resource', 'Ки', 9), data: { current: 2, max: 4 } };
    await addBlock(as('bob'), c.id, ref, { title: 'Навички', order: 1 }, old);
    const rows = [
      { name: '', current: 1, max: 4 },
      { name: 'Золото', current: 120, max: 0 },
    ];
    await assertSucceeds(changeBlockData(as('bob'), c.id, ref, { rows }));
    expect((await read(pubPath))?.tabs.skills.blocks.r1.data).toEqual({ rows });
    await assertFails(changeBlockData(as('alice'), c.id, ref, { rows: [] }));
  });

  it('B-MOV-01 / bob, new sheet, a tab with only private blocks / grip ⠿: up, to top, tiles and HP to another tab, private block to another tab / orders and tabs in one batch, hidden tab never public; alice refused', async () => {
    const c = await newCharacter('bob');
    const pubPath = `characters/${c.id}/sheet/public`;
    const privPath = `characters/${c.id}/sheet/private`;
    await admin((db) =>
      setDoc(doc(db, privPath), {
        schemaVersion: 1,
        tabs: { secret: { title: 'Секрети', order: 3, blocks: { p1: newBlock('text', 'Борги', 0) } } },
      }),
    );
    const view = async () => {
      const pub = (await read(pubPath)) as Parameters<typeof sheetTabs>[0];
      const priv = (await read(privPath)) as Parameters<typeof sheetTabs>[1];
      return { pub, priv, tabs: sheetTabs(pub, priv) };
    };
    const order = async (tabId: string) =>
      (await view()).tabs
        .find((x) => x.id === tabId)!
        .items.map((i) => (i.kind === 'system' ? i.key : i.block.title));

    // «Стани» up: above the tiles; every item of «Бій» renumbered 0…n.
    let v = await view();
    const combat = v.tabs.find((x) => x.id === 'combat')!;
    await placeBlocks(as('bob'), c.id, reorder(combat, { kind: 'system', keys: ['conditions'] }, 'up'));
    expect(await order('combat')).toEqual(['hp', 'conditions', 'ac', 'initiativeBonus', 'passivePerception', 'speed', 'proficiencyBonus', 'Характеристики', 'Зброя']);
    expect((await read(pubPath))?.system.conditions.order).toBe(1);

    // «Характеристики» to the top.
    v = await view();
    const abilities = v.tabs.find((x) => x.id === 'combat')!.items.find((i) => i.kind === 'block' && i.block.type === 'grid')!;
    const abil: MoveTarget = { kind: 'block', tabId: 'combat', blockId: abilities.kind === 'block' ? abilities.ref.blockId : '' };
    await placeBlocks(as('bob'), c.id, reorder(v.tabs.find((x) => x.id === 'combat')!, abil, 'top'));
    expect((await order('combat'))[0]).toBe('Характеристики');

    // The tiles go together to «Нотатки» (system tabId changes; the rules accept it).
    const move = async (target: MoveTarget, toTabId: string, uid = 'bob') => {
      const { pub, priv, tabs } = await view();
      const from = findTarget(tabs, target)!.tab.id;
      const changes = moveToTab(tabs, target, toTabId);
      const plan = tabMovePlan(pub, priv, tabs, changes, from, toTabId);
      return placeBlocks(as(uid), c.id, changes, { fromTabId: from, toTabId, plan });
    };
    await move({ kind: 'system', keys: ['ac', 'initiativeBonus', 'passivePerception'] }, 'notes');
    expect(await order('notes')).toEqual(['ac', 'initiativeBonus', 'passivePerception', 'speed', 'proficiencyBonus']);
    expect((await read(pubPath))?.system.ac).toMatchObject({ tabId: 'notes', order: 0 });

    // HP to the private-only tab «Секрети»: the tab appears in the public sheet, after «Борги».
    await move({ kind: 'system', keys: ['hp'] }, 'secret');
    expect((await read(pubPath))?.tabs.secret).toEqual({ title: 'Секрети', order: 3, blocks: {} });
    expect(await order('secret')).toEqual(['Борги', 'hp']);

    // HP back to «Бій»: «Секрети» has only private blocks again, so it leaves the public sheet.
    await move({ kind: 'system', keys: ['hp'] }, 'combat');
    expect((await read(pubPath))?.tabs.secret).toBeUndefined();
    expect((await order('combat')).at(-1)).toBe('hp');

    // A private block to «Навички»: stays private, the private sheet gets the tab.
    await move({ kind: 'block', tabId: 'secret', blockId: 'p1' }, 'skills');
    const priv = await read(privPath);
    expect(priv?.tabs.skills).toMatchObject({ title: 'Навички', order: 1, blocks: { p1: { title: 'Борги', order: 1 } } });
    expect(priv?.tabs.secret.blocks).toEqual({});
    expect((await read(pubPath))?.tabs.skills.blocks.p1).toBeUndefined();

    // A public regular block to another tab: the field moves inside the public sheet.
    await move(abil, 'skills');
    const pub = await read(pubPath);
    expect(pub?.tabs.combat.blocks[abil.kind === 'block' ? abil.blockId : '']).toBeUndefined();
    expect(pub?.tabs.skills.blocks[abil.kind === 'block' ? abil.blockId : '']).toMatchObject({ title: 'Характеристики', order: 2 });

    await assertFails(move({ kind: 'system', keys: ['conditions'] }, 'notes', 'alice'));
  });

  it('B-DEL-01 / character of bob without campaign / delete / both sheets, character, code gone', async () => {
    const sheet = newPublicSheet();
    const c = createCharacter(as('bob'), {
      uid: 'bob',
      ownerDisplayName: 'Боб',
      meta: meta('Арін'),
      publicSheet: sheet,
      privateSheet: { schemaVersion: 1, tabs: {} },
    });
    await c.committed;
    await deleteCharacter(as('bob'), { id: c.id, characterCode: c.code }, []);
    for (const p of [`characters/${c.id}`, `characters/${c.id}/sheet/public`, `characters/${c.id}/sheet/private`, `characterCodes/${c.code}`]) {
      expect(await exists(p)).toBe(false);
    }
  });

  it('B-DEL-02 / character of bob in a campaign / delete / refused', async () => {
    const k = await newCampaign();
    const c = await newCharacter('bob');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    await assertFails(deleteCharacter(as('bob'), { id: c.id, characterCode: c.code }, []));
  });
});

describe('players (master)', () => {
  it('B-ADD-01 / free character of bob / lookup + add / membership, character and code linked', async () => {
    const k = await newCampaign();
    const c = await newCharacter('bob');
    const found = await lookupCode(as('alice'), { campaignId: k.id, masterUid: 'alice', code: c.code });
    expect(found).toMatchObject({ status: 'free', replacing: null });
    if (found.status !== 'free') throw new Error('not free');
    await addCharacter(as('alice'), { campaignId: k.id, code: found.code });
    expect(await read(`memberships/${k.id}_bob`)).toMatchObject({ role: 'player', characterId: c.id, displayName: 'Боб' });
    expect(await read(`characters/${c.id}`)).toMatchObject({ campaignId: k.id, unlinkReason: null });
    expect((await codeOf(c.code)).campaignId).toBe(k.id);
  });

  it('B-ADD-02 / lookup errors / missing code, own character, other campaign, already here', async () => {
    const k = await newCampaign();
    const other = await newCampaign('carol', 'Інша');
    const own = await newCharacter('alice', 'Сова');
    const bob = await newCharacter('bob');
    const db = as('alice');
    expect(await lookupCode(db, { campaignId: k.id, masterUid: 'alice', code: 'ZZZZ2222' })).toEqual({ status: 'notFound' });
    expect(await lookupCode(db, { campaignId: k.id, masterUid: 'alice', code: own.code })).toEqual({ status: 'own' });
    await addCharacter(as('carol'), { campaignId: other.id, code: await codeOf(bob.code) });
    expect(await lookupCode(db, { campaignId: k.id, masterUid: 'alice', code: bob.code })).toEqual({ status: 'taken' });
  });

  it('B-ADD-03 / bob has Арін in the campaign / replace with Нір / one batch, Арін unlinked as replaced', async () => {
    const k = await newCampaign();
    const arin = await newCharacter('bob', 'Арін');
    const nir = await newCharacter('bob', 'Нір');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(arin.code) });
    const found = await lookupCode(as('alice'), { campaignId: k.id, masterUid: 'alice', code: nir.code });
    if (found.status !== 'free' || !found.replacing) throw new Error('no replacement found');
    expect(found.replacing).toEqual({ characterId: arin.id, characterCode: arin.code, name: 'Арін' });
    await addCharacter(as('alice'), { campaignId: k.id, code: found.code, replacing: found.replacing });
    expect(await read(`memberships/${k.id}_bob`)).toMatchObject({ characterId: nir.id });
    expect(await read(`characters/${arin.id}`)).toMatchObject({ campaignId: null, unlinkReason: 'replaced' });
    expect((await codeOf(arin.code)).campaignId).toBeNull();
    expect(await read(`characters/${nir.id}`)).toMatchObject({ campaignId: k.id, unlinkReason: null });
  });

  it('B-ADD-04 / character already added / second «Додати» (double tap) / refused, nothing changes', async () => {
    const k = await newCampaign();
    const c = await newCharacter('bob');
    const code = await codeOf(c.code);
    await addCharacter(as('alice'), { campaignId: k.id, code });
    await assertFails(addCharacter(as('alice'), { campaignId: k.id, code }));
  });

  it('B-RMV-01 / bob in the campaign / remove player / membership deleted, unlinked as removed', async () => {
    const k = await newCampaign();
    const c = await newCharacter('bob');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    await removePlayer(as('alice'), { campaignId: k.id, uid: 'bob', characterId: c.id, characterCode: c.code });
    expect(await exists(`memberships/${k.id}_bob`)).toBe(false);
    expect(await read(`characters/${c.id}`)).toMatchObject({ campaignId: null, unlinkReason: 'removed' });
    expect((await codeOf(c.code)).campaignId).toBeNull();
  });

  it('B-RMV-02 / bob removed / add him again / unlinkReason cleared', async () => {
    const k = await newCampaign();
    const c = await newCharacter('bob');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    await removePlayer(as('alice'), { campaignId: k.id, uid: 'bob', characterId: c.id, characterCode: c.code });
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    expect(await read(`characters/${c.id}`)).toMatchObject({ campaignId: k.id, unlinkReason: null });
  });
});

describe('delete campaign', () => {
  it('B-KDEL-01 / campaign with bob and carol / delete / players unlinked as campaignDeleted, campaign gone', async () => {
    const k = await newCampaign();
    const b = await newCharacter('bob');
    const c = await newCharacter('carol', 'Гром');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(b.code) });
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    await deleteCampaign(as('alice'), k.id, 'alice');
    for (const ch of [b, c]) {
      expect(await read(`characters/${ch.id}`)).toMatchObject({ campaignId: null, unlinkReason: 'campaignDeleted' });
      expect((await codeOf(ch.code)).campaignId).toBeNull();
    }
    for (const p of [`campaigns/${k.id}`, `memberships/${k.id}_alice`, `memberships/${k.id}_bob`, `memberships/${k.id}_carol`]) {
      expect(await exists(p)).toBe(false);
    }
  });

  it('B-KDEL-02 / delete interrupted after bob / delete again / finishes carol and the campaign', async () => {
    const k = await newCampaign();
    const b = await newCharacter('bob');
    const c = await newCharacter('carol', 'Гром');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(b.code) });
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    // Interrupted: only bob's «remove» batch went through.
    const db = as('alice');
    const batch = writeBatch(db);
    batch.delete(doc(db, `memberships/${k.id}_bob`));
    batch.update(doc(db, `characters/${b.id}`), { campaignId: null, unlinkReason: 'campaignDeleted' });
    batch.update(doc(db, `characterCodes/${b.code}`), { campaignId: null });
    await batch.commit();
    expect(await exists(`campaigns/${k.id}`)).toBe(true);

    await deleteCampaign(as('alice'), k.id, 'alice');
    expect(await read(`characters/${c.id}`)).toMatchObject({ campaignId: null, unlinkReason: 'campaignDeleted' });
    expect(await exists(`campaigns/${k.id}`)).toBe(false);
    expect(await exists(`memberships/${k.id}_alice`)).toBe(false);
  });

  it('B-KDEL-03 / empty campaign / delete / campaign and master membership gone', async () => {
    const k = await newCampaign();
    await deleteCampaign(as('alice'), k.id, 'alice');
    expect(await exists(`campaigns/${k.id}`)).toBe(false);
  });
});

describe('self-unlink from a deleted campaign (0.4.1, decision 187)', () => {
  async function linkedBob({ gone = true } = {}) {
    const k = await newCampaign();
    const c = await newCharacter('bob');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    if (gone) await admin((db) => deleteDoc(doc(db, `campaigns/${k.id}`)));
    return { k, c, p: { uid: 'bob', campaignId: k.id, characterId: c.id } };
  }

  it('B-SUL-01 (SU-01, SU-02, SU-03) / campaign document deleted, bob linked / unlink / all three documents; then another master adds him, or he deletes', async () => {
    const { k, c, p } = await linkedBob();
    expect(await unlinkFromDeletedCampaign(as('bob'), p)).toBe(true);
    expect(await read(`characters/${c.id}`)).toMatchObject({ campaignId: null, unlinkReason: 'campaignDeleted', name: 'Арін' });
    expect((await codeOf(c.code)).campaignId).toBeNull();
    expect(await exists(`memberships/${k.id}_bob`)).toBe(false);
    const other = await newCampaign('carol', 'Копальні');
    await addCharacter(as('carol'), { campaignId: other.id, code: await codeOf(c.code) });
    expect(await read(`characters/${c.id}`)).toMatchObject({ campaignId: other.id, unlinkReason: null });
  });

  it('B-SUL-02 / the same, own membership already gone / unlink / character and code', async () => {
    const { k, c, p } = await linkedBob();
    await admin((db) => deleteDoc(doc(db, `memberships/${k.id}_bob`)));
    expect(await unlinkFromDeletedCampaign(as('bob'), p)).toBe(true);
    expect(await read(`characters/${c.id}`)).toMatchObject({ campaignId: null, unlinkReason: 'campaignDeleted' });
  });

  it('B-SUL-03 (SU-05) / campaign exists; carol instead of bob / unlink / refused, nothing changes', async () => {
    const { k, c, p } = await linkedBob({ gone: false });
    await expect(unlinkFromDeletedCampaign(as('bob'), p)).rejects.toMatchObject({ code: 'permission-denied' });
    await admin((db) => deleteDoc(doc(db, `campaigns/${k.id}`)));
    await expect(unlinkFromDeletedCampaign(as('carol'), { ...p, uid: 'carol' })).rejects.toMatchObject({ code: 'permission-denied' });
    expect(await read(`characters/${c.id}`)).toMatchObject({ campaignId: k.id, unlinkReason: null });
    expect((await codeOf(c.code)).campaignId).toBe(k.id);
    expect(await exists(`memberships/${k.id}_bob`)).toBe(true);
  });

  it('B-SUL-04 (SU-06) / two devices of bob / the second unlinks after the first / nothing to do, no error', async () => {
    const { p } = await linkedBob();
    expect(await unlinkFromDeletedCampaign(as('bob'), p)).toBe(true);
    expect(await unlinkFromDeletedCampaign(as('bob'), p)).toBe(false);
  });
});

describe('combat (master, 0.2)', () => {
  async function campaignWithBob() {
    const k = await newCampaign();
    const c = await newCharacter('bob');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    return { k, c };
  }
  const combatOf = async (id: string) => parseCombat((await read(`campaigns/${id}/combat/current`))!);

  it('B-CMB-01 / campaign with bob / start, add 3 goblins, next turn, end / one document; accepted by the rules', async () => {
    const { k } = await campaignWithBob();
    await startCombat(as('alice'), k.id, [{ uid: 'bob' }]);
    let c = await combatOf(k.id);
    expect(c.entries.map((e) => e.id)).toEqual(['p_bob']);
    let n = 0;
    await updateCombat(as('alice'), k.id, addNpcsUpdate(c, { name: 'Гоблін', count: 3, hpMax: 7, ac: 15, initiative: 12 }, () => `x${++n}`).update);
    c = await combatOf(k.id);
    expect(c.entries).toHaveLength(4);
    const players = [{ uid: 'bob' }];
    await updateCombat(as('alice'), k.id, nextTurnUpdate(c, visibleEntries(c, players))!);
    expect((await combatOf(k.id)).turn).toBe(c.entries[1].id);
    await assertFails(updateCombat(as('bob'), k.id, { round: 3 }));
    await endCombat(as('alice'), k.id);
    expect(await exists(`campaigns/${k.id}/combat/current`)).toBe(false);
  });

  it('B-APS-01 / bob in the campaign / apply «Отруєний» twice, remove / one document, gone after remove', async () => {
    const { k, c } = await campaignWithBob();
    const p = { campaignId: k.id, characterId: c.id, ownerUid: 'bob', state: 'Отруєний', masterUid: 'alice' };
    await applyState(as('alice'), p);
    await applyState(as('alice'), p);
    const id = appliedStateId(c.id, 'Отруєний');
    expect(await read(`campaigns/${k.id}/appliedStates/${id}`)).toMatchObject({ state: 'Отруєний', ownerUid: 'bob' });
    await removeAppliedState(as('alice'), k.id, id);
    expect(await exists(`campaigns/${k.id}/appliedStates/${id}`)).toBe(false);
  });

  it('B-APS-02 / ⚑ on bob / remove bob from the campaign / his applied states reset in the same batch', async () => {
    const { k, c } = await campaignWithBob();
    await applyState(as('alice'), { campaignId: k.id, characterId: c.id, ownerUid: 'bob', state: 'Позначений', masterUid: 'alice' });
    await removePlayer(as('alice'), { campaignId: k.id, uid: 'bob', characterId: c.id, characterCode: c.code });
    expect(await exists(`campaigns/${k.id}/appliedStates/${appliedStateId(c.id, 'Позначений')}`)).toBe(false);
  });

  it('B-APS-03 / ⚑ on Арін / replace with Нір / states of Арін reset', async () => {
    const k = await newCampaign();
    const arin = await newCharacter('bob', 'Арін');
    const nir = await newCharacter('bob', 'Нір');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(arin.code) });
    await applyState(as('alice'), { campaignId: k.id, characterId: arin.id, ownerUid: 'bob', state: 'Отруєний', masterUid: 'alice' });
    const found = await lookupCode(as('alice'), { campaignId: k.id, masterUid: 'alice', code: nir.code });
    if (found.status !== 'free' || !found.replacing) throw new Error('no replacement found');
    await addCharacter(as('alice'), { campaignId: k.id, code: found.code, replacing: found.replacing });
    expect(await exists(`campaigns/${k.id}/appliedStates/${appliedStateId(arin.id, 'Отруєний')}`)).toBe(false);
  });

  it('B-APS-04 / combat running, ⚑ on bob / delete campaign / combat and states gone', async () => {
    const { k, c } = await campaignWithBob();
    await startCombat(as('alice'), k.id, [{ uid: 'bob' }]);
    await applyState(as('alice'), { campaignId: k.id, characterId: c.id, ownerUid: 'bob', state: 'Отруєний', masterUid: 'alice' });
    await deleteCampaign(as('alice'), k.id, 'alice');
    expect(await exists(`campaigns/${k.id}/combat/current`)).toBe(false);
    expect(await exists(`campaigns/${k.id}/appliedStates/${appliedStateId(c.id, 'Отруєний')}`)).toBe(false);
    expect(await exists(`campaigns/${k.id}`)).toBe(false);
  });
});

describe('bestiary (master, 0.5)', () => {
  const input = (d: Partial<CreatureDraft>) => {
    const check = checkCreature({ ...draftOf(null), ...d });
    if (!check.ok) throw new Error(JSON.stringify(check.errors));
    return check.value;
  };
  const path = (id: string) => `users/alice/bestiary/${id}`;

  it('CN-08: a creature made in combat and its NPCs are one write: all or nothing, only the master', async () => {
    const k = await newCampaign();
    await startCombat(as('alice'), k.id, []);
    const c = parseCombat((await read(`campaigns/${k.id}/combat/current`))!);
    let n = 0;
    const npcs = (creatureId: string) =>
      addNpcsUpdate(c, { name: 'Бандит', count: 2, hpMax: 11, ac: 12, initiative: null, creatureId }, () => `x${++n}`).update;
    const bandits = () =>
      admin(async (db) => (await getDocs(collection(db, 'users/alice/bestiary'))).docs.filter((d) => d.data().name === 'Бандит'));
    await createCreatureInCombat(as('alice'), 'alice', k.id, input({ name: 'Бандит', hpMax: '11', ac: '12' }), npcs);
    const made = await bandits();
    expect(made).toHaveLength(1);
    const stored = (await read(`campaigns/${k.id}/combat/current`))!.participants as Record<string, { creatureId?: string }>;
    expect(Object.values(stored).map((p) => p.creatureId)).toEqual([made[0]!.id, made[0]!.id]);
    // A foreign user; then the combat ended on another device: no creature is left behind.
    await assertFails(createCreatureInCombat(as('bob'), 'bob', k.id, input({ name: 'Бандит' }), npcs));
    await endCombat(as('alice'), k.id);
    await expect(createCreatureInCombat(as('alice'), 'alice', k.id, input({ name: 'Бандит' }), npcs)).rejects.toThrow();
    expect(await bandits()).toHaveLength(1);
    expect((await admin((db) => getDocs(collection(db, 'users/bob/bestiary')))).size).toBe(0);
  });

  it('B-BST-01 / alice / create with a name only, change, delete / accepted; no empty fields; `createdAt` kept', async () => {
    const c = saveCreature(as('alice'), 'alice', input({ name: ' Гоблін ' }));
    await c.committed;
    const first = (await read(path(c.id)))!;
    expect(Object.keys(first).sort()).toEqual(['createdAt', 'name', 'schemaVersion', 'updatedAt']);
    const edited = { id: c.id, createdAt: parseCreature(c.id, first).createdAt };
    await saveCreature(as('alice'), 'alice', input({ name: 'Гоблін', hpMax: '7', actions: 'Шабля.\n\nЛук.' }), edited).committed;
    const second = parseCreature(c.id, (await read(path(c.id)))!);
    expect(second).toMatchObject({ name: 'Гоблін', hpMax: 7, actions: 'Шабля.\n\nЛук.', createdAt: edited.createdAt });
    await deleteCreature(as('alice'), 'alice', c.id);
    expect(await exists(path(c.id))).toBe(false);
    // «Зберегти» in a form still open on another device makes the creature again.
    await saveCreature(as('alice'), 'alice', input({ name: 'Гоблін' }), edited).committed;
    expect(await exists(path(c.id))).toBe(true);
  });

  const names = () =>
    admin(async (db) => (await getDocs(collection(db, 'users/alice/bestiary'))).docs.map((d) => d.data().name as string).sort());
  const withExamples = (uid = 'alice', owner = uid) => createCampaign(as(uid), { uid: owner, displayName: NAMES[uid]!, name: 'Копальні', examples: true });

  it('B-EX-01 / EX-01, 05, 07, 09 / own creature; first campaign, then the same batch from a second device / ten examples once, own one kept', async () => {
    await saveCreature(as('alice'), 'alice', input({ name: 'Мій ящір' })).committed;
    await withExamples().committed;
    expect(await names()).toHaveLength(11);
    expect((await read('users/alice'))?.examplesAdded).toBe(true);
    expect(parseCreature('srd-goblin', (await read(path('srd-goblin')))!)).toMatchObject({ name: 'Гоблін', hpMax: 7, ac: 15, speed: '6 м' });
    // The second device was offline and did not know: both campaigns, still ten.
    const second = withExamples();
    await second.committed;
    expect(await exists(`campaigns/${second.id}`)).toBe(true);
    expect(await names()).toHaveLength(11);
  });

  it('B-EX-02 / EX-03, EX-13 / «Троль» deleted / a campaign without the flag / no «Троль»', async () => {
    await withExamples().committed;
    await deleteCreature(as('alice'), 'alice', 'srd-troll');
    await newCampaign();
    expect(await names()).toHaveLength(9);
    expect(await names()).not.toContain('Троль');
  });

  it('B-EX-03 / EX-10 / the server rejects the batch / no campaign, no creatures, no mark', async () => {
    const refused = withExamples('bob', 'alice');
    await assertFails(refused.committed);
    expect(await exists(`campaigns/${refused.id}`)).toBe(false);
    expect(await names()).toEqual([]);
    expect((await read('users/alice'))?.examplesAdded).toBeUndefined();
  });

  it('B-BB-01 / BB-01–04, 07, 11, 13 / file with 60 creatures / restore as bob, change one, delete one, restore again / nothing written over, the deleted one is back, the examples count as added', async () => {
    const file = campaignBackupFile((f) => {
      for (let i = 0; i < 57; i++) f.bestiary.push({ id: `m${i}`, name: `М${i}`, actions: 'я'.repeat(500) });
    });
    const check = readCampaignBackup(file);
    if (!check.ok) throw new Error(check.reason);
    const bestiary = () => admin(async (db) => (await getDocs(collection(db, 'users/bob/bestiary'))).docs.map((d) => parseCreature(d.id, d.data())));
    const restore = async () => {
      const has = new Set((await bestiary()).map((c) => c.id));
      const c = createCampaignFromBackup(as('bob'), {
        uid: 'bob',
        displayName: 'Боб',
        plan: check.plan,
        creatures: check.plan.creatures.filter((x) => !has.has(x.id)),
      });
      await c.committed;
      return c.id;
    };
    const first = await restore();
    expect(await bestiary()).toHaveLength(60);
    expect((await bestiary()).find((c) => c.id === 'c-full')).toMatchObject({ hpMax: 22, notes: 'Боїться вогню', actions: 'Укус.\n\nХвіст.' });
    expect((await read('users/bob'))?.examplesAdded).toBe(true);
    expect((await read(`campaigns/${first}/combat/current`))?.participants.n1).toMatchObject({ creatureId: 'srd-goblin', speed: '6 м' });
    expect(await names()).toEqual([]);

    const goblin = (await bestiary()).find((c) => c.id === 'srd-goblin')!;
    await saveCreature(as('bob'), 'bob', { ...goblin, name: 'Гоблін-ватажок' }, goblin).committed;
    await deleteCreature(as('bob'), 'bob', 'c-name');
    expect(await restore()).not.toBe(first);
    const after = await bestiary();
    expect(after).toHaveLength(60);
    expect(after.find((c) => c.id === 'srd-goblin')?.name).toBe('Гоблін-ватажок');
    expect(after.find((c) => c.id === 'c-name')?.name).toBe('Тінь');
  });

  it('B-BST-02 / every field at its limit in Cyrillic / the app and the rules agree', async () => {
    const texts = Object.fromEntries(Object.entries(CREATURE_LIMITS).map(([k, max]) => [k, 'я'.repeat(max)])) as Partial<CreatureDraft>;
    const full = input({ ...texts, hpMax: '999', ac: '0', abilities: Array.from({ length: 6 }, () => 'я'.repeat(12)) });
    await assertSucceeds(saveCreature(as('alice'), 'alice', full).committed);
    await assertFails(saveCreature(as('bob'), 'alice', full).committed);
  });
});

describe('cards shown to the players (0.9, scenario 21)', () => {
  const goblin = parseCreature('gob', { name: 'Гоблін', ac: 15, notes: 'Знає, де ключ' });
  const cardsOf = (campaignId: string) =>
    admin(async (db) => (await getDocs(collection(db, 'campaigns', campaignId, 'sharedCreatures'))).docs.map((d) => parseSharedCard(d.id, d.data())));
  const addTo = async (campaignId: string, code: string) => {
    const found = await lookupCode(as('alice'), { campaignId, masterUid: 'alice', code });
    if (found.status !== 'free') throw new Error(found.status);
    await addCharacter(as('alice'), { campaignId, code: found.code });
  };
  const setup = async () => {
    const k = await newCampaign();
    const seers: { characterId: string; ownerUid: string; code: string }[] = [];
    for (const uid of ['bob', 'carol']) {
      const c = await newCharacter(uid, uid);
      await addTo(k.id, c.code);
      seers.push({ characterId: c.id, ownerUid: uid, code: c.code });
    }
    return { k, seers };
  };
  type Seers = { characterId: string; ownerUid: string }[];
  const share = (campaignId: string, creature: typeof goblin, cards: SharedCard[], players: Seers, marked: Seers) =>
    shareCreature(as('alice'), campaignId, creature, sharePlan(creature, cards, players, new Set(marked.map((m) => m.characterId))));

  it('B-SHC-01 (PB-01, 03, 04, 16, 17) / two players / show, show changed, hide from one / no duplicates, no notes, the first `sharedAt` kept', async () => {
    const { k, seers } = await setup();
    await share(k.id, goblin, [], seers, seers);
    const first = await cardsOf(k.id);
    expect(first).toHaveLength(2);
    expect(await read(`campaigns/${k.id}/sharedCreatures/gob_${seers[0]!.characterId}`)).toEqual({
      ...shownData(goblin), creatureId: 'gob', characterId: seers[0]!.characterId, ownerUid: 'bob', sharedAt: expect.anything(), schemaVersion: 1,
    });
    const changed = { ...goblin, ac: 16, notes: 'Інше' };
    await share(k.id, changed, first, seers, [seers[0]!]);
    const second = await cardsOf(k.id);
    expect(second).toHaveLength(1);
    expect(second[0]).toMatchObject({ ac: 16, ownerUid: 'bob', sharedAt: first.find((c) => c.ownerUid === 'bob')!.sharedAt });
  });

  it('B-SHC-02 (PB-22) / carol removed meanwhile / show to both / refused whole: bob has no card either', async () => {
    const { k, seers } = await setup();
    await removePlayer(as('alice'), { campaignId: k.id, uid: 'carol', characterId: seers[1]!.characterId, characterCode: seers[1]!.code });
    await assertFails(share(k.id, goblin, [], seers, seers));
    expect(await cardsOf(k.id)).toEqual([]);
  });

  it('B-SHC-03 (PB-08) / shown to both / remove bob; replace carol; delete the campaign / the cards go, own creatures stay', async () => {
    const { k, seers } = await setup();
    await share(k.id, goblin, [], seers, seers);
    await setDoc(doc(as('bob'), `characters/${seers[0]!.characterId}/bestiary/o1`), { name: 'Сова', createdAt: ts, updatedAt: ts, schemaVersion: 1 });
    await removePlayer(as('alice'), { campaignId: k.id, uid: 'bob', characterId: seers[0]!.characterId, characterCode: seers[0]!.code });
    expect((await cardsOf(k.id)).map((c) => c.ownerUid)).toEqual(['carol']);
    expect(await exists(`characters/${seers[0]!.characterId}/bestiary/o1`)).toBe(true);

    const nir = await newCharacter('carol', 'Нір');
    const found = await lookupCode(as('alice'), { campaignId: k.id, masterUid: 'alice', code: nir.code });
    if (found.status !== 'free' || !found.replacing) throw new Error('no replacement found');
    await addCharacter(as('alice'), { campaignId: k.id, code: found.code, replacing: found.replacing });
    expect(await cardsOf(k.id)).toEqual([]);

    const now = [{ characterId: nir.id, ownerUid: 'carol' }];
    await share(k.id, goblin, [], now, now);
    // A card left without its player (risk 31).
    await admin((db) => setDoc(doc(db, `campaigns/${k.id}/sharedCreatures/old_x`), { creatureId: 'old', characterId: 'x' }));
    await deleteCampaign(as('alice'), k.id, 'alice');
    expect(await cardsOf(k.id)).toEqual([]);
    expect(await exists(`campaigns/${k.id}`)).toBe(false);
  });

  it('B-SHC-04 (PB-05) / shown in two campaigns / find and delete the creature / gone in both; another creature stays', async () => {
    const { k, seers } = await setup();
    const k2 = await newCampaign();
    const arin = await newCharacter('bob', 'Арін');
    await addTo(k2.id, arin.code);
    const inK2 = [{ characterId: arin.id, ownerUid: 'bob' }];
    const wolf = { ...goblin, id: 'wolf', name: 'Вовк' };
    await share(k.id, goblin, [], seers, seers);
    await share(k.id, wolf, [], seers, [seers[0]!]);
    await share(k2.id, goblin, [], inK2, inK2);
    const everywhere = findShown(as('alice'), 'alice', 'gob', true);
    expect((await everywhere).map((s) => [s.campaignId, s.cardIds.length]).sort()).toEqual([[k.id, 2], [k2.id, 1]].sort());
    const here = { campaignId: k.id, cardIds: (await cardsOf(k.id)).filter((c) => c.creatureId === 'gob').map((c) => c.id) };
    await deleteCreature(as('alice'), 'alice', 'gob', { here, everywhere });
    expect((await cardsOf(k.id)).map((c) => c.creatureId)).toEqual(['wolf']);
    expect(await cardsOf(k2.id)).toEqual([]);
  });

  it('B-SHC-05 (PB-05a) / the lookup fails or one campaign refuses / delete / the creature is deleted without an error', async () => {
    const { k } = await setup();
    await saveCreature(as('alice'), 'alice', goblin, { id: 'gob', createdAt: null }).committed;
    const here = { campaignId: k.id, cardIds: [] };
    await deleteCreature(as('alice'), 'alice', 'gob', { here, everywhere: Promise.reject(new Error('offline')) });
    expect(await exists('users/alice/bestiary/gob')).toBe(false);
    await deleteCreature(as('alice'), 'alice', 'gob', { here, everywhere: Promise.resolve([{ campaignId: 'gone', cardIds: ['gob_x'] }]) });
  });
});

describe('a refused creation is checked on the server (0.5.1, 224)', () => {
  it('CR-01, CR-08 / own, missing and foreign documents / only the own one counts, also when the reader may see it', async () => {
    const k = await newCampaign('alice');
    const c = await newCharacter('bob');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    const campaign = (uid: string, id = k.id) => isOnServer(as(uid), { uid, kind: 'campaign', path: `campaigns/${id}` });
    const character = (uid: string, id = c.id) => isOnServer(as(uid), { uid, kind: 'character', path: `characters/${id}` });
    expect(await campaign('alice')).toBe(true);
    expect(await character('bob')).toBe(true);
    expect(await campaign('alice', 'nothing')).toBe(false);
    expect(await character('bob', 'nothing')).toBe(false);
    // A player reads the campaign and the master reads the character, but they did not create them.
    expect(await campaign('bob')).toBe(false);
    expect(await character('alice')).toBe(false);
    // A stranger is denied.
    expect(await campaign('carol')).toBe(false);
    expect(await character('carol')).toBe(false);
  });
});

describe('profile', () => {
  it('B-NAME-01 / bob plays in a campaign, has two characters / rename / user, membership and both codes', async () => {
    const k = await newCampaign();
    const a = await newCharacter('bob', 'Арін');
    const n = await newCharacter('bob', 'Нір');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(a.code) });
    await changeDisplayName(as('bob'), 'bob', 'Борис');
    expect((await read('users/bob'))?.displayName).toBe('Борис');
    expect((await read(`memberships/${k.id}_bob`))?.displayName).toBe('Борис');
    expect((await codeOf(a.code)).ownerDisplayName).toBe('Борис');
    expect((await codeOf(n.code)).ownerDisplayName).toBe('Борис');
  });
});

describe('session notes (0.6)', () => {
  const list = async (campaignId: string) => {
    let out: ReturnType<typeof parseNote>[] = [];
    await admin(async (db) => {
      out = (await getDocs(collection(db, `campaigns/${campaignId}/notes`))).docs.map((d) => parseNote(d.id, d.data()));
    });
    return out;
  };
  const restore = async (edit?: (f: any) => void) => {
    const check = readCampaignBackup(campaignBackupFile(edit));
    if (!check.ok) throw new Error(check.reason);
    return createCampaignFromBackup(as('alice'), { uid: 'alice', displayName: 'Аліса', plan: check.plan });
  };

  it('B-NOTE-01 / NT-04, 07, 13 / create, change, pin, delete, return, change a deleted one', async () => {
    const { id: cid } = await newCampaign();
    const db = as('alice');
    const id = newNoteId(db, cid);
    await createNote(db, cid, id, { name: '', text: 'Міст' });
    await updateNote(db, cid, id, { name: 'Барон' });
    const [before] = await list(cid);
    expect(before).toMatchObject({ id, name: 'Барон', text: 'Міст', pinned: false });
    await pinNote(db, cid, id, true);
    const [pinned] = await list(cid);
    expect(pinned).toEqual({ ...before, pinned: true });
    await deleteNote(db, cid, id);
    await expect(updateNote(db, cid, id, { text: 'ще' })).rejects.toThrow();
    expect(await list(cid)).toEqual([]);
    await restoreNote(db, cid, pinned!);
    expect(await list(cid)).toEqual([pinned]);
    await expect(updateNote(as('bob'), cid, id, { text: 'ще' })).rejects.toThrow();
  });

  it('B-NOTE-02 / NT-16 / restored with the campaign: the same names, texts, dates and pin', async () => {
    const made = await restore();
    await made.committed;
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
    expect((await list(made.id)).map(({ id: _, ...n }) => n).sort(byName)).toEqual([...backupNotes].sort(byName));
  });

  it('B-NOTE-03 / NT-19, 21 / 200 notes of 10 000 Cyrillic letters: restored in one batch, deleted with the campaign', async () => {
    const made = await restore((f) => (f.notes = Array.from({ length: 200 }, (_, i) => ({ ...f.notes[1], name: `Сесія ${i}`, text: 'ї'.repeat(10_000) }))));
    await made.committed;
    expect(await list(made.id)).toHaveLength(200);
    await deleteCampaign(as('alice'), made.id, 'alice');
    expect(await list(made.id)).toEqual([]);
    expect(await exists(`campaigns/${made.id}`)).toBe(false);
  }, 30_000);

  it('B-NOTE-04 / NT-19 / one refused note: nothing of the campaign is created', async () => {
    const check = readCampaignBackup(campaignBackupFile());
    if (!check.ok) throw new Error(check.reason);
    check.plan.notes[2]!.name = 'я'.repeat(61);
    const made = createCampaignFromBackup(as('alice'), { uid: 'alice', displayName: 'Аліса', plan: check.plan });
    await assertFails(made.committed);
    expect(await exists(`campaigns/${made.id}`)).toBe(false);
    expect(await list(made.id)).toEqual([]);
  });

  it('B-NOTE-05 / NT-21 / delete interrupted after the players, more notes than one batch takes / repeated: nothing is left', async () => {
    const k = await newCampaign();
    const b = await newCharacter('bob');
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(b.code) });
    await admin(async (db) => {
      for (const from of [0, 300]) {
        const batch = writeBatch(db);
        for (let i = from; i < from + 300; i++) batch.set(doc(db, `campaigns/${k.id}/notes/n${i}`), { ...backupNotes[1], schemaVersion: 1 });
        await batch.commit();
      }
    });
    await removePlayer(as('alice'), { campaignId: k.id, uid: 'bob', characterId: b.id, characterCode: b.code, reason: 'campaignDeleted' });
    await deleteCampaign(as('alice'), k.id, 'alice');
    expect(await list(k.id)).toEqual([]);
    expect(await exists(`campaigns/${k.id}`)).toBe(false);
  }, 30_000);
});

describe('own tabs (0.7, decision 236)', () => {
  /** bob's character in alice's campaign: «Нотатки» with 2 visible and 1 hidden block. */
  async function withNotes() {
    const c = await newCharacter('bob');
    const text = (title: string) => ({ ...newBlock('text', title, 0) });
    const notes = { title: 'Нотатки', order: 2 };
    await addBlock(as('bob'), c.id, { sheet: 'public', tabId: 'notes', blockId: 'a' }, notes, text('А'));
    await addBlock(as('bob'), c.id, { sheet: 'public', tabId: 'notes', blockId: 'b' }, notes, text('Б'));
    // «Видно майстру» off, as ⚙ does it.
    const hidden = { sheet: 'public', tabId: 'notes', blockId: 'p' } as const;
    await addBlock(as('bob'), c.id, hidden, notes, text('Таємне'));
    await moveBlock(as('bob'), c.id, { ref: hidden, block: text('Таємне'), tab: notes, dropPublicTab: false });
    return c;
  }
  const sheets = async (id: string) => {
    const priv = await read(`characters/${id}/sheet/private`);
    return { pub: parsePublicSheet((await read(`characters/${id}/sheet/public`))!), priv: priv ? parsePrivateSheet(priv) : null };
  };
  const removalOf = async (id: string, tabId: string) => {
    const { pub, priv } = await sheets(id);
    return tabRemoval(pub, priv, sheetTabs(pub, priv), tabId)!;
  };

  it('B-TAB-01 (TB-01, TB-04) / bob / create «Інвентар», rename it and «Нотатки» in both documents / accepted; blocks unchanged', async () => {
    const c = await withNotes();
    const id = newTabId();
    await createTab(as('bob'), c.id, id, { title: 'Інвентар', order: 3 });
    const before = await sheets(c.id);
    expect(before.pub.tabs[id]).toEqual({ title: 'Інвентар', order: 3, blocks: {} });
    await renameTab(as('bob'), c.id, id, 'Речі', ['public']);
    await renameTab(as('bob'), c.id, 'notes', 'Щоденник', ['public', 'private']);
    const after = await sheets(c.id);
    expect(after.pub.tabs[id]!.title).toBe('Речі');
    expect([after.pub.tabs.notes!.title, after.priv!.tabs.notes!.title]).toEqual(['Щоденник', 'Щоденник']);
    expect(after.pub.tabs.notes!.blocks).toEqual(before.pub.tabs.notes!.blocks);
    expect(after.priv!.tabs.notes!.blocks).toEqual(before.priv!.tabs.notes!.blocks);
  });

  it('B-TAB-02 (TB-07, TB-08, TB-19) / КЗ and «Стани» with one state in «Нотатки» / delete the tab / both documents; system blocks end «Основна» with their values; the card is unchanged', async () => {
    const c = await withNotes();
    const db = as('bob');
    await changeSystemValue(db, c.id, 'ac', 17);
    await updateDoc(doc(db, `characters/${c.id}/sheet/public`), {
      'system.ac.tabId': 'notes',
      'system.ac.order': 5,
      'system.conditions.tabId': 'notes',
      'system.conditions.order': 6,
      'system.conditions.data.items': ['Отруєний'],
    });
    const card = (await read(`characters/${c.id}`))!.summary;
    const removal = await removalOf(c.id, 'notes');
    expect(removal.blocks).toBe(3);
    await deleteTab(db, c.id, removal, ['public', 'private']);
    const { pub, priv } = await sheets(c.id);
    expect(pub.tabs.notes).toBeUndefined();
    expect(priv!.tabs.notes).toBeUndefined();
    expect(sheetTabs(pub, priv)[0]!.items.slice(-2).map((i) => (i.kind === 'system' ? i.key : i.kind))).toEqual(['ac', 'conditions']);
    expect(pub.system.ac.data.value).toBe(17);
    expect((await read(`characters/${c.id}/sheet/public`))!.system.conditions.data).toEqual({ items: ['Отруєний'], exhaustion: 0 });
    expect((await read(`characters/${c.id}`))!.summary).toEqual(card);
  });

  it('B-TAB-03 (TB-11) / one of the two writes is refused / delete / nothing changed in either document', async () => {
    const c = await withNotes();
    const before = [await read(`characters/${c.id}/sheet/public`), await read(`characters/${c.id}/sheet/private`)];
    const removal = await removalOf(c.id, 'notes');
    // The private sheet is gone on the server: its part of the batch cannot be applied.
    await admin((db) => deleteDoc(doc(db, `characters/${c.id}/sheet/private`)));
    await expect(deleteTab(as('bob'), c.id, removal, ['public', 'private'])).rejects.toThrow();
    expect(await read(`characters/${c.id}/sheet/public`)).toEqual(before[0]);
    await admin((db) => setDoc(doc(db, `characters/${c.id}/sheet/private`), before[1]!));
    await deleteTab(as('bob'), c.id, removal, ['public', 'private']);
    expect((await sheets(c.id)).pub.tabs.notes).toBeUndefined();
  });

  it('B-TAB-04 (TB-12) / the tab is deleted on device A / late value, rename and order from device B / no tab, no crash; a new copy restores', async () => {
    const c = await withNotes();
    const db = as('bob');
    await deleteTab(db, c.id, await removalOf(c.id, 'notes'), ['public', 'private']);
    const ref = { sheet: 'public', tabId: 'notes', blockId: 'a' } as const;
    await changeBlockData(db, c.id, ref, { text: 'пізно' });
    await changeBlockProps(db, c.id, ref, { title: 'Пізно' });
    await renameTab(db, c.id, 'notes', 'Пізно', ['public']);
    expect((await read(`characters/${c.id}/sheet/public`))!.tabs.notes).toBeDefined();
    const { pub, priv } = await sheets(c.id);
    expect(sheetTabs(pub, priv).map((t) => t.id)).toEqual(['combat', 'skills', 'spells']);
    const copy = makeBackup(meta('Арін'), pub, priv);
    expect(readBackup(JSON.stringify(copy)).ok).toBe(true);
  });

  it('B-TAB-05 (TB-14) / master of the campaign, a stranger / create, rename, delete a tab / denied', async () => {
    const c = await withNotes();
    const k = await newCampaign();
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    const removal = await removalOf(c.id, 'notes');
    for (const uid of ['alice', 'carol']) {
      await assertFails(createTab(as(uid), c.id, newTabId(), { title: 'Чужа', order: 3 }));
      await assertFails(renameTab(as(uid), c.id, 'notes', 'Чужа', ['public']));
      await assertFails(deleteTab(as(uid), c.id, removal, ['public', 'private']));
      await assertFails(getDoc(doc(as(uid), `characters/${c.id}/sheet/private`)));
    }
    expect((await sheets(c.id)).pub.tabs.notes!.title).toBe('Нотатки');
  });

  /** What the screen writes for `tabId` at `index`. */
  const orderOf = async (id: string, tabId: string, index: number) => {
    const { pub, priv } = await sheets(id);
    return moveTab(sheetTabs(pub, priv), tabId, index).map((c) => ({
      ...c,
      sheets: [...(c.tabId in pub.tabs ? (['public'] as const) : []), ...(priv && c.tabId in priv.tabs ? (['private'] as const) : [])],
    }));
  };
  const shown = async (id: string) => {
    const { pub, priv } = await sheets(id);
    return sheetTabs(pub, priv).map((t) => t.id);
  };

  it('B-TAB-06 (MT-08, MT-09) / «Нотатки» in both documents / to the first place; one part refused / the same order in both, blocks unchanged; refused: nothing changed', async () => {
    const c = await withNotes();
    const before = [await read(`characters/${c.id}/sheet/public`), await read(`characters/${c.id}/sheet/private`)];
    const changes = await orderOf(c.id, 'notes', 0);
    await admin((db) => deleteDoc(doc(db, `characters/${c.id}/sheet/private`)));
    await expect(orderTabs(as('bob'), c.id, changes)).rejects.toThrow();
    expect(await read(`characters/${c.id}/sheet/public`)).toEqual(before[0]);
    await admin((db) => setDoc(doc(db, `characters/${c.id}/sheet/private`), before[1]!));

    await orderTabs(as('bob'), c.id, changes);
    expect(await shown(c.id)).toEqual(['combat', 'notes', 'skills', 'spells']);
    const { pub, priv } = await sheets(c.id);
    expect(priv!.tabs.notes!.order).toBe(pub.tabs.notes!.order);
    expect(pub.tabs.combat!.order).toBe(0);
    expect((await read(`characters/${c.id}/sheet/public`))!.tabs.notes.blocks).toEqual(before[0]!.tabs.notes.blocks);
    // The private sheet has no tab but «Нотатки»: nothing else is created there.
    expect(Object.keys((await read(`characters/${c.id}/sheet/private`))!.tabs)).toEqual(['notes']);
  });

  it('B-TAB-07 (MT-11, MT-12) / two devices planned different moves; one tab deleted meanwhile / both arrive / no tab lost, the deleted one stays away', async () => {
    const c = await withNotes();
    const db = as('bob');
    const a = await orderOf(c.id, 'notes', 0);
    const b = await orderOf(c.id, 'skills', 2);
    await orderTabs(db, c.id, a);
    await orderTabs(db, c.id, b);
    expect((await shown(c.id)).toSorted()).toEqual(['combat', 'notes', 'skills', 'spells']);
    expect((await shown(c.id))[0]).toBe('combat');

    const late = await orderOf(c.id, 'notes', 0).then(async (x) => (x.length > 0 ? x : orderOf(c.id, 'notes', 2)));
    expect(late.map((x) => x.tabId)).toContain('notes');
    await deleteTab(db, c.id, await removalOf(c.id, 'notes'), ['public', 'private']);
    await orderTabs(db, c.id, late);
    expect((await read(`characters/${c.id}/sheet/public`))!.tabs.notes).toEqual({ order: expect.any(Number) });
    expect((await shown(c.id)).toSorted()).toEqual(['combat', 'skills', 'spells']);
  });

  it('B-TAB-08 (MT-15) / master of the campaign, a stranger / move a tab / denied', async () => {
    const c = await withNotes();
    const k = await newCampaign();
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    const before = await shown(c.id);
    for (const uid of ['alice', 'carol']) {
      await assertFails(orderTabs(as(uid), c.id, [{ tabId: 'notes', order: 1, sheets: ['public'] }]));
      await assertFails(orderTabs(as(uid), c.id, [{ tabId: 'notes', order: 1, sheets: ['private'] }]));
    }
    expect(await shown(c.id)).toEqual(before);
  });
});

describe('«Ресурс ±» from two devices (0.8)', () => {
  it('RP-10 / two devices with the same rows / each changes its own row / known limit: `rows` is one field, the later write keeps only its change', async () => {
    const c = await newCharacter('bob');
    const ref = { sheet: 'public', tabId: 'combat', blockId: 'r' } as const;
    const rows = [
      { name: 'Ки', current: 3, max: 5 },
      { name: 'Золото', current: 135, max: 0 },
    ];
    await addBlock(as('bob'), c.id, ref, { title: 'Основна', order: 0 }, { ...newBlock('resource', 'Ресурс', 9), data: { rows } });
    await changeBlockData(as('bob'), c.id, ref, { rows: changeResourceRow(rows, 0, { current: 2 }) });
    await changeBlockData(as('bob'), c.id, ref, { rows: changeResourceRow(rows, 1, { current: 95 }) });
    const stored = (await read(`characters/${c.id}/sheet/public`))!.tabs.combat.blocks.r.data.rows;
    expect(stored).toEqual([rows[0], { ...rows[1], current: 95 }]);
  });
});

describe('«Закляття» (0.7, decision 234)', () => {
  /** bob's character in alice's campaign and the block of its tab «Закляття». */
  async function withBlock() {
    const c = await newCharacter('bob');
    const k = await newCampaign();
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    const pub = parsePublicSheet((await read(`characters/${c.id}/sheet/public`))!);
    const blockId = Object.keys(pub.tabs.spells!.blocks)[0]!;
    return { c, ref: { sheet: 'public', tabId: 'spells', blockId } as const, block: pub.tabs.spells!.blocks[blockId]! };
  }
  const stored = async (id: string, blockId: string, sheet: 'public' | 'private' = 'public') => {
    const d = (await read(`characters/${id}/sheet/${sheet}`))!;
    const tabs = (sheet === 'public' ? parsePublicSheet(d) : parsePrivateSheet(d)).tabs;
    return spellsOf(tabs.spells?.blocks[blockId]?.data ?? {}).sort((a, b) => (a.id < b.id ? -1 : 1));
  };

  it('B-SPL-01 (SP-03, SP-20) / empty block / the five examples twice / one write, five spells', async () => {
    const { c, ref } = await withBlock();
    await addSpells(as('bob'), c.id, ref, EXAMPLE_SPELLS);
    await addSpells(as('bob'), c.id, ref, EXAMPLE_SPELLS);
    expect(await stored(c.id, ref.blockId)).toEqual([...EXAMPLE_SPELLS].sort((a, b) => (a.id < b.id ? -1 : 1)));
  });

  it('B-SPL-02 (SP-11, SP-13, SP-14) / A and B / delete A, change one field of B, bring A back; change a deleted spell / B keeps both changes; the deleted one stays deleted', async () => {
    const { c, ref } = await withBlock();
    const db = as('bob');
    const a = { id: 'a', ...spell('Аура') };
    await addSpells(db, c.id, ref, [a, { id: 'b', ...spell('Буря') }]);
    await deleteSpell(db, c.id, ref, 'a');
    await changeSpell(db, c.id, ref, 'b', { range: '24 м' });
    await changeSpell(db, c.id, ref, 'b', { level: 3, components: { v: true, s: false, m: false } });
    await addSpells(db, c.id, ref, [a]);
    const b = { id: 'b', ...spell('Буря', { range: '24 м', level: 3, components: { v: true, s: false, m: false } }) };
    expect(await stored(c.id, ref.blockId)).toEqual([a, b]);
    await deleteSpell(db, c.id, ref, 'b');
    await changeSpell(db, c.id, ref, 'b', { name: 'Пізно' });
    expect(await stored(c.id, ref.blockId)).toEqual([a]);
  });

  it('B-SPL-03 (SP-09) / 100 of the longest spells one by one / save, read as the owner and the master / accepted, under 1 MiB', async () => {
    const { c, ref } = await withBlock();
    const db = as('bob');
    for (let i = 0; i < 100; i += 10) {
      await addSpells(db, c.id, ref, Array.from({ length: 10 }, (_, n) => ({ id: `s${i + n}`, ...longestSpell(i + n) })));
    }
    await changeSpell(db, c.id, ref, 's7', { range: '9 м' });
    expect(await stored(c.id, ref.blockId)).toHaveLength(100);
    const seen = await assertSucceeds(getDoc(doc(as('alice'), `characters/${c.id}/sheet/public`)));
    const bytes = new TextEncoder().encode(JSON.stringify((seen as { data: () => unknown }).data())).length;
    expect(bytes).toBeLessThan(1024 * 1024);
  }, 30_000);

  it('B-SPL-04 (SP-15) / a spell in the block / «Видно майстру» off / the private sheet has it, the master cannot read it, also by a query', async () => {
    const { c, ref, block } = await withBlock();
    const db = as('bob');
    await addSpells(db, c.id, ref, [{ id: 'a', ...spell('Таємна аура') }]);
    const data = (await read(`characters/${c.id}/sheet/public`))!.tabs.spells.blocks[ref.blockId].data;
    await moveBlock(db, c.id, { ref, block: { ...block, data }, tab: { title: 'Закляття', order: 2 }, dropPublicTab: true });
    expect(await stored(c.id, ref.blockId, 'private')).toHaveLength(1);
    const seen = await getDoc(doc(as('alice'), `characters/${c.id}/sheet/public`));
    expect(JSON.stringify(seen.data())).not.toContain('Таємна аура');
    expect(seen.data()!.tabs.spells).toBeUndefined();
    await assertFails(getDoc(doc(as('alice'), `characters/${c.id}/sheet/private`)));
    await assertFails(getDocs(collection(as('alice'), `characters/${c.id}/sheet`)));
    // The owner goes on in the hidden block.
    await addSpells(db, c.id, { ...ref, sheet: 'private' }, [{ id: 'b', ...spell('Буря') }]);
    expect(await stored(c.id, ref.blockId, 'private')).toHaveLength(2);
  });

  it('B-SPL-05 (SP-16) / the master of the campaign, a stranger / add, change, delete a spell / denied', async () => {
    const { c, ref } = await withBlock();
    await addSpells(as('bob'), c.id, ref, [{ id: 'a', ...spell('Аура') }]);
    for (const uid of ['alice', 'carol']) {
      await assertFails(addSpells(as(uid), c.id, ref, [{ id: 'x', ...spell('Чуже') }]));
      await assertFails(changeSpell(as(uid), c.id, ref, 'a', { name: 'Чуже' }));
      await assertFails(deleteSpell(as(uid), c.id, ref, 'a'));
    }
    expect(await stored(c.id, ref.blockId)).toEqual([{ id: 'a', ...spell('Аура') }]);
  });
});

describe('«Зброя» (0.8, decision 247)', () => {
  /** bob's character in alice's campaign and its block «Зброя» in «Основна». */
  async function withBlock() {
    const c = await newCharacter('bob');
    const k = await newCampaign();
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    const pub = parsePublicSheet((await read(`characters/${c.id}/sheet/public`))!);
    const [blockId, block] = Object.entries(pub.tabs.combat!.blocks).find(([, b]) => b.type === 'weapons')!;
    return { c, ref: { sheet: 'public', tabId: 'combat', blockId } as const, block };
  }
  const stored = async (id: string, blockId: string, sheet: 'public' | 'private' = 'public') => {
    const d = (await read(`characters/${id}/sheet/${sheet}`))!;
    const tabs = (sheet === 'public' ? parsePublicSheet(d) : parsePrivateSheet(d)).tabs;
    return weaponsOf(tabs.combat?.blocks[blockId]?.data ?? {});
  };
  const a = { id: 'a', ...weapon('Меч', { order: 0 }) };
  const b = { id: 'b', ...weapon('Лук', { order: 1 }) };

  it('B-WPN-01 (WP-06, WP-08, WP-10, WP-11) / A and B / delete A, change B, A back; order; change and move a deleted one / nothing is lost, the deleted one stays deleted', async () => {
    const { c, ref } = await withBlock();
    const db = as('bob');
    await addWeapon(db, c.id, ref, a);
    await addWeapon(db, c.id, ref, b);
    await deleteWeapon(db, c.id, ref, 'a');
    await changeWeapon(db, c.id, ref, 'b', { range: '30/120 м' });
    await changeWeapon(db, c.id, ref, 'b', { properties: ['heavy', 'loading'] });
    await addWeapon(db, c.id, ref, a);
    const changed = { ...b, range: '30/120 м', properties: ['heavy', 'loading'] };
    expect(await stored(c.id, ref.blockId)).toEqual([a, changed]);
    await orderWeapons(db, c.id, ref, moveWeapon(await stored(c.id, ref.blockId), 'b', -1));
    expect(await stored(c.id, ref.blockId)).toEqual([{ ...changed, order: 0 }, { ...a, order: 1 }]);
    await deleteWeapon(db, c.id, ref, 'b');
    await changeWeapon(db, c.id, ref, 'b', { name: 'Пізно' });
    await orderWeapons(db, c.id, ref, { b: 1, a: 0 });
    expect(await stored(c.id, ref.blockId)).toEqual([a]);
  });

  it('B-WPN-02 (WP-05) / 30 of the longest weapons / save, read as the master / accepted, under 1 MiB', async () => {
    const { c, ref } = await withBlock();
    for (let i = 0; i < 30; i++) await addWeapon(as('bob'), c.id, ref, { id: `w${i}`, ...longestWeapon(i) });
    expect(await stored(c.id, ref.blockId)).toHaveLength(30);
    const seen = await assertSucceeds(getDoc(doc(as('alice'), `characters/${c.id}/sheet/public`)));
    expect(new TextEncoder().encode(JSON.stringify((seen as { data: () => unknown }).data())).length).toBeLessThan(1024 * 1024);
  }, 30_000);

  it('B-WPN-03 (WP-12) / a weapon in the block / «Видно майстру» off / the master cannot read it, also by a query', async () => {
    const { c, ref, block } = await withBlock();
    await addWeapon(as('bob'), c.id, ref, { ...a, name: 'Таємний клинок' });
    const data = (await read(`characters/${c.id}/sheet/public`))!.tabs.combat.blocks[ref.blockId].data;
    await moveBlock(as('bob'), c.id, { ref, block: { ...block, data }, tab: { title: 'Основна', order: 0 }, dropPublicTab: false });
    expect(await stored(c.id, ref.blockId, 'private')).toHaveLength(1);
    const seen = await getDoc(doc(as('alice'), `characters/${c.id}/sheet/public`));
    expect(JSON.stringify(seen.data())).not.toContain('Таємний клинок');
    await assertFails(getDoc(doc(as('alice'), `characters/${c.id}/sheet/private`)));
    await assertFails(getDocs(collection(as('alice'), `characters/${c.id}/sheet`)));
  });

  it('B-WPN-04 (WP-13) / the master of the campaign, a stranger / add, change, order, delete / denied', async () => {
    const { c, ref } = await withBlock();
    await addWeapon(as('bob'), c.id, ref, a);
    for (const uid of ['alice', 'carol']) {
      await assertFails(addWeapon(as(uid), c.id, ref, b));
      await assertFails(changeWeapon(as(uid), c.id, ref, 'a', { name: 'Чуже' }));
      await assertFails(orderWeapons(as(uid), c.id, ref, { a: 5 }));
      await assertFails(deleteWeapon(as(uid), c.id, ref, 'a'));
    }
    expect(await stored(c.id, ref.blockId)).toEqual([a]);
  });
});

describe('own creatures of a player (0.9, decision 252)', () => {
  const owl = (n: number) => parseCreature('', { name: `Сова ${n}`, hpMax: n, notes: 'не зберігається' });
  /** Every text as long as the limits allow. */
  const longest = (n: number) =>
    parseCreature('', {
      ...Object.fromEntries(Object.entries(CREATURE_LIMITS).map(([k, max]) => [k, 'ї'.repeat(max)])),
      name: `Сова ${n}`,
      hpMax: 999,
      ac: 999,
    });
  const create = (creatures: ReturnType<typeof owl>[]) =>
    createCharacter(as('bob'), {
      uid: 'bob',
      ownerDisplayName: 'Боб',
      meta: meta('Арін'),
      publicSheet: newPublicSheet(),
      privateSheet: { schemaVersion: 1, tabs: {} },
      creatures,
    });
  const idsOf = async (id: string) => (await getDocs(collection(as('bob'), `characters/${id}/bestiary`))).docs.map((d) => d.id);

  it('B-PBS-01 (PB-09) / add, change, delete / one document without notes, `createdAt` kept', async () => {
    const c = await newCharacter('bob');
    const made = saveOwnCreature(as('bob'), c.id, owl(1));
    await made.committed;
    const path = `characters/${c.id}/bestiary/${made.id}`;
    const first = await read(path);
    expect(first).toEqual({ name: 'Сова 1', hpMax: 1, createdAt: expect.anything(), updatedAt: expect.anything(), schemaVersion: 1 });
    await saveOwnCreature(as('bob'), c.id, owl(2), { id: made.id, createdAt: first!.createdAt.toDate() }).committed;
    expect(await read(path)).toMatchObject({ name: 'Сова 2', createdAt: first!.createdAt });
    await deleteOwnCreature(as('bob'), c.id, made.id);
    expect(await exists(path)).toBe(false);
  });

  it('B-PBS-02 (PB-10, 12, 13) / a copy with 50 longest creatures / restore, then delete the character / each is one batch; nothing is left', async () => {
    const all = Array.from({ length: 50 }, (_, n) => longest(n + 1));
    const copy = makeBackup(meta('Арін'), newPublicSheet(), null, new Date(), all);
    const raw = JSON.stringify(copy, null, 2);
    expect(new TextEncoder().encode(raw).length).toBeLessThan(BACKUP_MAX_BYTES);
    const back = readBackup(raw);
    if (!back.ok) throw new Error(back.reason);
    const c = create(back.plan.creatures);
    await c.committed;
    const ids = await idsOf(c.id);
    expect(ids).toHaveLength(50);
    await deleteCharacter(as('bob'), { id: c.id, characterCode: c.code }, ids);
    expect(await exists(`characters/${c.id}`)).toBe(false);
    for (const id of ids) expect(await exists(`characters/${c.id}/bestiary/${id}`)).toBe(false);
  });

  it('B-PBS-03 (PB-13) / the master added the character meanwhile / delete with creatures / refused whole: they stay', async () => {
    const c = create([owl(1), owl(2)]);
    await c.committed;
    const ids = await idsOf(c.id);
    const k = await newCampaign();
    await addCharacter(as('alice'), { campaignId: k.id, code: await codeOf(c.code) });
    await assertFails(deleteCharacter(as('bob'), { id: c.id, characterCode: c.code }, ids));
    expect(await idsOf(c.id)).toHaveLength(2);
  });
});
