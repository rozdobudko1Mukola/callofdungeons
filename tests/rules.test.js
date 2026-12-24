// Поклик Підземелля — тести правил доступу Firestore 0.1.
// Тест-кейси: docs/RULES_TESTS_v3.md (76 шт., ID збігаються з назвами тестів).
// Запуск: npm test (піднімає емулятор Firestore, потрібні Node.js 20+ і Java 11+).

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-callofdungeons';
const ts = Timestamp.fromDate(new Date('2026-12-16T10:00:00Z'));

// ---------- тестові дані ----------

const EMAIL = (uid) => `${uid}@example.com`;
const NAMES = { alice: 'Аліса', bob: 'Боб', carol: 'Керол', dave: 'Дейв', eve: 'Єва' };
const CODES = { ch_bob: 'BBBB2222', ch_bob2: 'BBBB3333', ch_carol: 'CCCC2222', ch_alice: 'AAAA2222' };

const settings = () => ({
  distanceUnit: 'm',
  weightUnit: 'kg',
  abilityNames: ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', 'ХАР'],
  conditions: ['Осліплений', 'Зачарований', 'Оглушений'],
});

const campaign = (masterUid, name = 'Копальні Фанделвера') => ({
  name, masterUid, settings: settings(), createdAt: ts, schemaVersion: 1,
});

const membership = (cid, uid, role, characterId = null) => ({
  campaignId: cid, uid, role, displayName: NAMES[uid], characterId, joinedAt: ts, lastSeenAt: ts,
});

const summary = () => ({ hp: 10, hpMax: 10, ac: 15, passivePerception: 12, initiativeBonus: 2 });

const character = (owner, code, campaignId, over = {}) => ({
  ownerUid: owner,
  characterCode: code,
  campaignId,
  unlinkReason: null,
  name: 'Тарн',
  className: 'Воїн',
  level: 3,
  race: 'Людина',
  summary: summary(),
  lastChangedAt: ts,
  createdAt: ts,
  schemaVersion: 1,
  ...over,
});

const codeDoc = (chid, owner, ch, campaignId = null) => ({
  characterId: chid,
  ownerUid: owner,
  ownerDisplayName: NAMES[owner],
  preview: { name: ch.name, className: ch.className, level: ch.level },
  campaignId,
});

const publicSheet = () => ({
  schemaVersion: 1,
  tabs: { t1: { name: 'Бій', order: 0, blocks: {} } },
  system: {
    hp: { mode: 'dynamic', tabId: 't1', order: 0,
          data: { current: 10, max: 10, temp: 0, deathSaves: { successes: 0, failures: 0 } } },
    ac: { mode: 'static', tabId: 't1', order: 1, data: { value: 15 } },
    passivePerception: { mode: 'static', tabId: 't1', order: 2, data: { value: 12 } },
    initiativeBonus: { mode: 'static', tabId: 't1', order: 3, data: { value: 2 } },
    conditions: { mode: 'dynamic', tabId: 't1', order: 4, data: { items: [], exhaustion: 0 } },
  },
});

const privateSheet = () => ({
  schemaVersion: 1,
  tabs: {
    t2: { name: 'Нотатки', order: 1,
          blocks: { b1: { type: 'text', mode: 'dynamic', order: 0, data: { text: 'Таємниця' } } } },
  },
});

let env;

async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const uid of Object.keys(NAMES)) {
      await setDoc(doc(db, 'users', uid),
        { displayName: NAMES[uid], email: EMAIL(uid), createdAt: ts, schemaVersion: 1 });
    }
    await setDoc(doc(db, 'campaigns/c1'), campaign('alice'));
    await setDoc(doc(db, 'campaigns/c2'), campaign('dave', 'Прокляття Страда'));
    await setDoc(doc(db, 'memberships/c1_alice'), membership('c1', 'alice', 'master'));
    await setDoc(doc(db, 'memberships/c1_bob'), membership('c1', 'bob', 'player', 'ch_bob'));
    await setDoc(doc(db, 'memberships/c2_dave'), membership('c2', 'dave', 'master'));

    const chars = {
      ch_bob: character('bob', CODES.ch_bob, 'c1'),
      ch_bob2: character('bob', CODES.ch_bob2, null, { name: 'Ліра', className: 'Бард' }),
      ch_carol: character('carol', CODES.ch_carol, null, { name: 'Гром', className: 'Варвар' }),
      ch_alice: character('alice', CODES.ch_alice, null, { name: 'Сова', className: 'Жрець' }),
    };
    for (const [id, ch] of Object.entries(chars)) {
      await setDoc(doc(db, 'characters', id), ch);
      await setDoc(doc(db, 'characterCodes', ch.characterCode), codeDoc(id, ch.ownerUid, ch, ch.campaignId));
      await setDoc(doc(db, `characters/${id}/sheet/public`), publicSheet());
      await setDoc(doc(db, `characters/${id}/sheet/private`), privateSheet());
    }
  });
}

// Стан «bob прибраний з c1» (для R-RMV-05, R-RMV-06).
async function seedBobRemoved() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await deleteDoc(doc(db, 'memberships/c1_bob'));
    await updateDoc(doc(db, 'characters/ch_bob'), { campaignId: null, unlinkReason: 'removed' });
    await updateDoc(doc(db, `characterCodes/${CODES.ch_bob}`), { campaignId: null });
  });
}

const as = (uid) => env.authenticatedContext(uid, { email: EMAIL(uid) }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

beforeAll(async () => {
  const hostPort = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, port] = hostPort.split(':');
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host, port: Number(port) },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
  await seed();
});

afterAll(async () => {
  await env?.cleanup();
});

// ---------- помічники пакетів ----------

// Новий персонаж carol: персонаж + код + відкритий лист (сценарій «створити персонажа»).
function newCharBatch(db, { id = 'ch_new', code = 'CCCC3333', over = {}, campaignId = null, withSheet = true } = {}) {
  const ch = character('carol', code, campaignId, { name: 'Нова', ...over });
  const b = writeBatch(db);
  b.set(doc(db, 'characters', id), ch);
  b.set(doc(db, 'characterCodes', code), codeDoc(id, 'carol', ch));
  if (withSheet) b.set(doc(db, `characters/${id}/sheet/public`), publicSheet());
  return b;
}

// Майстер додає персонажа за кодом: членство + campaignId персонажа + campaignId коду.
function addBatch(db, { cid, uid, chid, code, role = 'player', withMembership = true, withCode = true }) {
  const b = writeBatch(db);
  if (withMembership) b.set(doc(db, 'memberships', `${cid}_${uid}`), membership(cid, uid, role, chid));
  b.update(doc(db, 'characters', chid), { campaignId: cid, unlinkReason: null });
  if (withCode) b.update(doc(db, 'characterCodes', code), { campaignId: cid });
  return b;
}

// Майстер прибирає bob з c1: видалити членство + відв'язати персонажа + код.
function removeBobBatch(db, { reason = 'removed', withMembershipDelete = true } = {}) {
  const b = writeBatch(db);
  if (withMembershipDelete) b.delete(doc(db, 'memberships/c1_bob'));
  b.update(doc(db, 'characters/ch_bob'), { campaignId: null, unlinkReason: reason });
  b.update(doc(db, `characterCodes/${CODES.ch_bob}`), { campaignId: null });
  return b;
}

// Гравець видаляє персонажа без кампанії: обидва листи + персонаж + код.
function deleteCharBatch(db, chid) {
  const b = writeBatch(db);
  b.delete(doc(db, `characters/${chid}/sheet/public`));
  b.delete(doc(db, `characters/${chid}/sheet/private`));
  b.delete(doc(db, 'characters', chid));
  b.delete(doc(db, 'characterCodes', CODES[chid]));
  return b;
}

const str = (n, ch = 'а') => ch.repeat(n);

// ==================================================================

describe('Доступ без входу й сторонніх', () => {
  it('R-ANON-01: без входу нічого не читається', async () => {
    const db = anon();
    await assertFails(getDoc(doc(db, 'campaigns/c1')));
    await assertFails(getDoc(doc(db, 'characters/ch_bob')));
    await assertFails(getDoc(doc(db, `characterCodes/${CODES.ch_bob}`)));
    await assertFails(getDoc(doc(db, 'users/bob')));
  });

  it('R-EXT-01: стороння eve нічого не бачить', async () => {
    const db = as('eve');
    await assertFails(getDoc(doc(db, 'campaigns/c1')));
    await assertFails(getDoc(doc(db, 'characters/ch_bob')));
    await assertFails(getDoc(doc(db, 'characters/ch_bob/sheet/public')));
    await assertFails(getDoc(doc(db, 'memberships/c1_bob')));
    await assertFails(getDocs(query(collection(db, 'memberships'), where('campaignId', '==', 'c1'))));
  });
});

describe('Профіль', () => {
  it('R-USR-01: свій профіль читається й змінюється', async () => {
    const db = as('bob');
    await assertSucceeds(getDoc(doc(db, 'users/bob')));
    await assertSucceeds(updateDoc(doc(db, 'users/bob'), { displayName: 'Боб Сміливий' }));
  });

  it('R-USR-02: чужий профіль закрито', async () => {
    const db = as('alice');
    await assertFails(getDoc(doc(db, 'users/bob')));
    await assertFails(updateDoc(doc(db, 'users/bob'), { displayName: 'Злам' }));
  });

  it('R-USR-03: ім\'я 1–40 без пробілів на краях', async () => {
    const ref = doc(as('bob'), 'users/bob');
    await assertFails(updateDoc(ref, { displayName: str(41, 'ж') }));
    await assertFails(updateDoc(ref, { displayName: '' }));
    await assertFails(updateDoc(ref, { displayName: ' Боб' }));
    await assertFails(updateDoc(ref, { displayName: 'Боб ' }));
    await assertFails(updateDoc(ref, { displayName: '   ' }));
    await assertSucceeds(updateDoc(ref, { displayName: str(40, 'ж') }));
  });

  it('R-USR-04: створити профіль лише зі своєю поштою', async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'users/bob')));
    const ref = doc(as('bob'), 'users/bob');
    await assertFails(setDoc(ref, { displayName: 'Боб', email: 'other@example.com', createdAt: ts, schemaVersion: 1 }));
    await assertSucceeds(setDoc(ref, { displayName: 'Боб', email: EMAIL('bob'), createdAt: ts, schemaVersion: 1 }));
  });
});

describe('Кампанії', () => {
  const newCampaignBatch = (db, { masterUid = 'carol', withMembership = true } = {}) => {
    const b = writeBatch(db);
    b.set(doc(db, 'campaigns/c9'), campaign(masterUid, 'Нова кампанія'));
    if (withMembership) b.set(doc(db, 'memberships/c9_carol'), membership('c9', 'carol', 'master'));
    return b;
  };

  it('R-CMP-01: кампанія + членство майстра одним пакетом', async () => {
    await assertSucceeds(newCampaignBatch(as('carol')).commit());
  });

  it('R-CMP-02: кампанія без членства відхилена', async () => {
    await assertFails(newCampaignBatch(as('carol'), { withMembership: false }).commit());
  });

  it('R-CMP-03: не можна створити кампанію від імені іншого майстра', async () => {
    await assertFails(newCampaignBatch(as('carol'), { masterUid: 'alice' }).commit());
  });

  it('R-CMP-04: назва 1–60 без пробілів на краях', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    await assertFails(updateDoc(ref, { name: str(61, 'к') }));
    await assertFails(updateDoc(ref, { name: '' }));
    await assertFails(updateDoc(ref, { name: ' Копальні' }));
    await assertSucceeds(updateDoc(ref, { name: 'К' }));
    await assertSucceeds(updateDoc(ref, { name: str(60, 'к') }));
  });

  it('R-CMP-05: кампанію читають учасники, сторонні ні', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'campaigns/c1')));
    await assertFails(getDoc(doc(as('carol'), 'campaigns/c1')));
  });

  it('R-CMP-06: гравець не змінює й не видаляє кампанію', async () => {
    const ref = doc(as('bob'), 'campaigns/c1');
    await assertFails(updateDoc(ref, { name: 'Моя кампанія' }));
    await assertFails(deleteDoc(ref));
  });

  it('R-CMP-07: одиниці лише m/ft і kg/lb, назви характеристик не змінюються', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    await assertFails(updateDoc(ref, { 'settings.distanceUnit': 'mile' }));
    await assertFails(updateDoc(ref, { 'settings.abilityNames': ['A', 'B', 'C', 'D', 'E', 'F'] }));
    await assertSucceeds(updateDoc(ref, { 'settings.distanceUnit': 'ft', 'settings.weightUnit': 'lb' }));
  });

  // ---------- список станів кампанії (0.3, рішення 125–128) ----------

  const names = (n) => Array.from({ length: n }, (_, i) => `Стан ${i + 1}`);

  it('R-STL-01 (SL-02, SL-04, SL-09): майстер змінює список і описи одним записом; перейменування й видалення', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    await assertSucceeds(
      updateDoc(ref, {
        'settings.conditions': ['Осліплений', 'Отруєний'],
        'settings.conditionDescriptions': { 'Отруєний': '– перешкода на кидки атаки\n– перешкода на перевірки' },
      }),
    );
    await assertSucceeds(
      updateDoc(ref, { 'settings.conditions': ['Осліплений', 'Отрута'], 'settings.conditionDescriptions': { 'Отрута': 'текст' } }),
    );
    await assertSucceeds(updateDoc(ref, { 'settings.conditions': [], 'settings.conditionDescriptions': {} }));
  });

  it('R-STL-02 (SL-05): не більше 30 станів', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    await assertSucceeds(updateDoc(ref, { 'settings.conditions': names(30) }));
    await assertFails(updateDoc(ref, { 'settings.conditions': names(31) }));
  });

  it('R-STL-03 (SL-06): опис до 500 знаків, рядок; перевіряється кожен з 30', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    const all = names(30);
    const full = Object.fromEntries(all.map((n) => [n, 'а'.repeat(500)]));
    await assertSucceeds(updateDoc(ref, { 'settings.conditions': all, 'settings.conditionDescriptions': full }));
    await assertFails(
      updateDoc(ref, { 'settings.conditions': all, 'settings.conditionDescriptions': { ...full, 'Стан 30': 'а'.repeat(501) } }),
    );
    await assertFails(
      updateDoc(ref, { 'settings.conditions': all, 'settings.conditionDescriptions': { ...full, 'Стан 1': 'а'.repeat(501) } }),
    );
    await assertFails(updateDoc(ref, { 'settings.conditions': all, 'settings.conditionDescriptions': { 'Стан 1': 5 } }));
    await assertFails(updateDoc(ref, { 'settings.conditions': all, 'settings.conditionDescriptions': ['текст'] }));
  });

  it('R-STL-04: опис лише для назви зі списку', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    await assertFails(updateDoc(ref, { 'settings.conditionDescriptions': { 'Невідомий': 'текст' } }));
    await assertSucceeds(updateDoc(ref, { 'settings.conditionDescriptions': { 'Осліплений': 'не бачить' } }));
  });

  it('R-STL-05 (SL-08): гравець кампанії і сторонній не змінюють список і описи', async () => {
    for (const uid of ['bob', 'carol']) {
      const ref = doc(as(uid), 'campaigns/c1');
      await assertFails(updateDoc(ref, { 'settings.conditions': ['Отруєний'] }));
      await assertFails(updateDoc(ref, { 'settings.conditionDescriptions': { 'Осліплений': 'текст' } }));
    }
  });

  it('R-DO-06: порядок карток дашборду (settings.cardOrder) пише лише майстер', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'campaigns/c1'), { 'settings.cardOrder': ['bob'] }));
    await assertFails(updateDoc(doc(as('bob'), 'campaigns/c1'), { 'settings.cardOrder': ['bob'] }));
    await assertFails(updateDoc(doc(as('carol'), 'campaigns/c1'), { 'settings.cardOrder': [] }));
  });

  it('R-STL-06: нова кампанія — з описами чи без; понад 30 станів не створюється', async () => {
    const make = (id, s) => {
      const db = as('dave');
      const batch = writeBatch(db);
      batch.set(doc(db, `campaigns/${id}`), { ...campaign('dave'), settings: s });
      batch.set(doc(db, `memberships/${id}_dave`), membership(id, 'dave', 'master'));
      return batch.commit();
    };
    await assertSucceeds(make('n1', settings()));
    await assertSucceeds(make('n2', { ...settings(), conditionDescriptions: { 'Осліплений': 'не бачить' } }));
    await assertFails(make('n3', { ...settings(), conditions: names(31) }));
    await assertFails(make('n4', { ...settings(), conditionDescriptions: { 'Осліплений': 'а'.repeat(501) } }));
  });

  // ---------- ключі settings (0.3.1, рішення 140) ----------

  const uids = (n) => Array.from({ length: n }, (_, i) => `uid${i + 1}`);
  const makeWith = (id, s) => {
    const db = as('dave');
    const batch = writeBatch(db);
    batch.set(doc(db, `campaigns/${id}`), { ...campaign('dave'), settings: s });
    batch.set(doc(db, `memberships/${id}_dave`), membership(id, 'dave', 'master'));
    return batch.commit();
  };

  it('R-SET-01: майстер змінює settings.cardOrder на 3 uid', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'campaigns/c1'), { 'settings.cardOrder': ['bob', 'uid2', 'uid3'] }));
  });

  it('R-SET-02: невідомий ключ settings.foo — відмова (і разом з відомими)', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    await assertFails(updateDoc(ref, { 'settings.foo': 1 }));
    await assertFails(updateDoc(ref, { 'settings.distanceUnit': 'ft', 'settings.foo': 'x' }));
    // Старий клієнт, що пише лише відомі ключі, працює далі.
    await assertSucceeds(updateDoc(ref, { 'settings.distanceUnit': 'ft' }));
  });

  it('R-SET-03: cardOrder до 100 рядків; 101 — відмова', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    await assertSucceeds(updateDoc(ref, { 'settings.cardOrder': uids(100) }));
    await assertFails(updateDoc(ref, { 'settings.cardOrder': uids(101) }));
    await assertSucceeds(updateDoc(ref, { 'settings.cardOrder': [] }));
  });

  it('R-SET-04: cardOrder лише список рядків', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    await assertFails(updateDoc(ref, { 'settings.cardOrder': ['bob', 5] }));
    await assertFails(updateDoc(ref, { 'settings.cardOrder': [5] }));
    await assertFails(updateDoc(ref, { 'settings.cardOrder': 'bob' }));
    await assertFails(updateDoc(ref, { 'settings.cardOrder': { a: 'bob' } }));
    await assertFails(updateDoc(ref, { 'settings.cardOrder': [...uids(99), 7] }));
    await assertFails(updateDoc(ref, { 'settings.cardOrder': [...uids(37), null, 'x'] }));
    await assertFails(updateDoc(ref, { 'settings.cardOrder': [true] }));
    await assertFails(updateDoc(ref, { 'settings.cardOrder': [{ uid: 'bob' }] }));
  });

  it('R-SET-05: гравець і сторонній не змінюють settings.cardOrder', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'campaigns/c1'), { 'settings.cardOrder': ['bob'] }));
    await assertFails(updateDoc(doc(as('carol'), 'campaigns/c1'), { 'settings.cardOrder': ['carol'] }));
  });

  it('R-SET-06: нова кампанія (і відновлення з копії) лише з відомими ключами settings', async () => {
    await assertSucceeds(makeWith('s1', settings()));
    // Відновлення з файлу: одиниці, стани й описи (createCampaignFromBackup).
    await assertSucceeds(
      makeWith('s2', { ...settings(), distanceUnit: 'ft', weightUnit: 'lb', conditionDescriptions: { 'Осліплений': 'не бачить' } }),
    );
    await assertSucceeds(makeWith('s3', { ...settings(), cardOrder: ['dave'] }));
    await assertFails(makeWith('s4', { ...settings(), foo: 'x' }));
    await assertFails(makeWith('s5', { ...settings(), cardOrder: [1] }));
  });

  it('R-CMP-08: кампанію видаляє лише її майстер', async () => {
    await assertFails(deleteDoc(doc(as('dave'), 'campaigns/c1')));
    await assertSucceeds(deleteDoc(doc(as('alice'), 'campaigns/c1')));
  });
});

describe('Членства', () => {
  it('R-MEM-01: гравець оновлює «онлайн» і ім\'я у своєму членстві', async () => {
    const ref = doc(as('bob'), 'memberships/c1_bob');
    await assertSucceeds(updateDoc(ref, { lastSeenAt: Timestamp.now() }));
    await assertSucceeds(updateDoc(ref, { displayName: 'Бобчик' }));
  });

  it('R-MEM-02: гравець не змінює роль і персонажа', async () => {
    const ref = doc(as('bob'), 'memberships/c1_bob');
    await assertFails(updateDoc(ref, { role: 'master' }));
    await assertFails(updateDoc(ref, { characterId: 'ch_bob2' }));
  });

  it('R-MEM-03: гравець сам не виходить з кампанії', async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'memberships/c1_bob')));
  });

  it('R-MEM-04: гравець не бачить чужих членств', async () => {
    const db = as('bob');
    await assertFails(getDoc(doc(db, 'memberships/c1_alice')));
    await assertFails(getDocs(query(collection(db, 'memberships'), where('campaignId', '==', 'c1'))));
  });

  it('R-MEM-05: членства кампанії запитує лише її майстер', async () => {
    const q = (db) => getDocs(query(collection(db, 'memberships'), where('campaignId', '==', 'c1')));
    await assertSucceeds(q(as('alice')));
    await assertFails(q(as('dave')));
  });

  it('R-MEM-06: запит членств лише за своїм uid', async () => {
    const db = as('bob');
    await assertSucceeds(getDocs(query(collection(db, 'memberships'), where('uid', '==', 'bob'))));
    await assertFails(getDocs(query(collection(db, 'memberships'), where('uid', '==', 'alice'))));
  });

  it('R-MEM-07: собі членство в чужій кампанії не створити', async () => {
    const ref = doc(as('bob'), 'memberships/c2_bob');
    await assertFails(setDoc(ref, membership('c2', 'bob', 'player', 'ch_bob2')));
    await assertFails(setDoc(ref, membership('c2', 'bob', 'master')));
  });
});

describe('Коди', () => {
  it('R-COD-01: будь-хто з входом читає код за значенням', async () => {
    await assertSucceeds(getDoc(doc(as('dave'), `characterCodes/${CODES.ch_bob}`)));
  });

  it('R-COD-02: перелік і запити кодів заборонено', async () => {
    await assertFails(getDocs(collection(as('dave'), 'characterCodes')));
    await assertFails(getDocs(query(collection(as('bob'), 'characterCodes'), where('ownerUid', '==', 'bob'))));
  });

  it('R-COD-03: майстер не змінює ім\'я гравця в коді', async () => {
    await assertFails(updateDoc(doc(as('alice'), `characterCodes/${CODES.ch_bob}`), { ownerDisplayName: 'Інший' }));
  });

  it('R-COD-04: власник не пише campaignId у свій код', async () => {
    await assertFails(updateDoc(doc(as('carol'), `characterCodes/${CODES.ch_carol}`), { campaignId: 'c1' }));
  });
});

describe('Персонажі', () => {
  it('R-CHR-01: персонаж + код + відкритий лист одним пакетом', async () => {
    await assertSucceeds(newCharBatch(as('carol')).commit());
  });

  it('R-CHR-02: новий персонаж не може бути одразу в кампанії', async () => {
    await assertFails(newCharBatch(as('carol'), { campaignId: 'c1' }).commit());
  });

  it('R-CHR-03: без відкритого листа відхилено', async () => {
    await assertFails(newCharBatch(as('carol'), { withSheet: false }).commit());
  });

  it('R-CHR-04: код лише з дозволених 8 символів', async () => {
    await assertFails(newCharBatch(as('carol'), { code: 'CCCCO1O1' }).commit());
    await assertFails(newCharBatch(as('carol'), { code: 'CCCC333' }).commit());
  });

  it('R-CHR-05: межі рівня, імені, класу й раси', async () => {
    const db = as('carol');
    const bad = [
      { level: 0 }, { level: 21 }, { level: 2.5 }, { level: '5' },
      { name: str(41, 'і') }, { name: '' }, { className: str(41, 'к') }, { race: str(31, 'р') },
    ];
    for (const over of bad) {
      await assertFails(newCharBatch(db, { over }).commit());
    }
    await assertSucceeds(newCharBatch(db, {
      over: { level: 20, name: str(40, 'і'), className: str(40, 'к'), race: str(30, 'р') },
    }).commit());
  });

  it('R-CHR-06: гравець сам не відв\'язує персонажа від кампанії', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'characters/ch_bob'), { campaignId: null }));
  });

  it('R-CHR-07: unlinkReason пише лише майстер', async () => {
    const ref = doc(as('bob'), 'characters/ch_bob2');
    await assertFails(updateDoc(ref, { unlinkReason: 'replaced' }));
    await env.withSecurityRulesDisabled((ctx) =>
      updateDoc(doc(ctx.firestore(), 'characters/ch_bob2'), { unlinkReason: 'removed' }));
    await assertFails(updateDoc(ref, { unlinkReason: null }));
  });

  it('R-CHR-08: перейменування лише разом з кодом', async () => {
    const db = as('bob');
    await assertFails(updateDoc(doc(db, 'characters/ch_bob'), { name: 'Тарн Хоробрий' }));
    const b = writeBatch(db);
    b.update(doc(db, 'characters/ch_bob'), { name: 'Тарн Хоробрий' });
    b.update(doc(db, `characterCodes/${CODES.ch_bob}`), { 'preview.name': 'Тарн Хоробрий' });
    await assertSucceeds(b.commit());
  });

  it('R-CHR-08a: дані персонажа (0.1.1, C-03): рівень 21, 0, 2.5 і порожнє ім\'я відхилено навіть з кодом; клас, рівень і раса разом з preview — так', async () => {
    const db = as('bob');
    const meta = (m) => {
      const b = writeBatch(db);
      b.update(doc(db, 'characters/ch_bob'), m);
      const preview = {};
      if ('name' in m) preview['preview.name'] = m.name;
      if ('className' in m) preview['preview.className'] = m.className;
      if ('level' in m) preview['preview.level'] = m.level;
      b.update(doc(db, `characterCodes/${CODES.ch_bob}`), preview);
      return b.commit();
    };
    for (const level of [21, 0, 2.5]) await assertFails(meta({ level }));
    await assertFails(meta({ name: '' }));
    // Level without the code copy: denied (C-06: they never differ).
    await assertFails(updateDoc(doc(db, 'characters/ch_bob'), { level: 5 }));
    await assertSucceeds(meta({ name: 'Тарн', className: 'Жрець', level: 5, race: 'дварф' }));
  });

  it('R-CHR-09: ХП у зрізі й у листі одним пакетом', async () => {
    const db = as('bob');
    const b = writeBatch(db);
    b.update(doc(db, 'characters/ch_bob'), { 'summary.hp': 5 });
    b.update(doc(db, 'characters/ch_bob/sheet/public'), { 'system.hp.data.current': 5 });
    await assertSucceeds(b.commit());
  });

  it('R-CHR-10: персонажа в кампанії не видалити', async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'characters/ch_bob')));
  });

  it('R-CHR-11: вільного персонажа видалено з листами й кодом', async () => {
    await assertSucceeds(deleteCharBatch(as('bob'), 'ch_bob2').commit());
  });

  it('R-CHR-12: майстер бачить лише персонажів своєї кампанії', async () => {
    const alice = as('alice');
    await assertSucceeds(getDoc(doc(alice, 'characters/ch_bob')));
    await assertSucceeds(getDocs(query(collection(alice, 'characters'), where('campaignId', '==', 'c1'))));
    await assertFails(getDoc(doc(as('dave'), 'characters/ch_bob')));
    await assertFails(getDoc(doc(alice, 'characters/ch_carol')));
  });

  it('R-CHR-13: майстер не редагує персонажа', async () => {
    const ref = doc(as('alice'), 'characters/ch_bob');
    await assertFails(updateDoc(ref, { 'summary.hp': 1 }));
    await assertFails(updateDoc(ref, { name: 'Інший' }));
  });
});

describe('Листи', () => {
  const pub = (db, chid = 'ch_bob') => doc(db, `characters/${chid}/sheet/public`);
  const priv = (db, chid = 'ch_bob') => doc(db, `characters/${chid}/sheet/private`);

  it('R-SHT-01: майстер читає відкритий лист', async () => {
    await assertSucceeds(getDoc(pub(as('alice'))));
  });

  it('R-SHT-02: майстер не читає приватний лист', async () => {
    await assertFails(getDoc(priv(as('alice'))));
  });

  it('R-SHT-03: майстер не змінює лист', async () => {
    await assertFails(updateDoc(pub(as('alice')), { 'system.hp.data.current': 1 }));
  });

  it('R-SHT-04: інший майстер і сторонні не читають лист', async () => {
    await assertFails(getDoc(pub(as('dave'))));
    await assertFails(getDoc(pub(as('eve'))));
  });

  it('R-SHT-05: системний блок ХП не прибрати', async () => {
    await assertFails(updateDoc(pub(as('bob')), { 'system.hp': deleteField() }));
  });

  it('R-SHT-06: system у приватному листі заборонено', async () => {
    await assertFails(updateDoc(priv(as('bob')), { system: publicSheet().system }));
  });

  it('R-SHT-07: смерть-рятунки лише при ХП ≤ 0', async () => {
    const ref = pub(as('bob'));
    await assertFails(updateDoc(ref, { 'system.hp.data.current': 5, 'system.hp.data.deathSaves.failures': 2 }));
    await assertSucceeds(updateDoc(ref, { 'system.hp.data.current': 0, 'system.hp.data.deathSaves.failures': 2 }));
    await assertSucceeds(updateDoc(ref, { 'system.hp.data.current': 5, 'system.hp.data.deathSaves.failures': 0 }));
  });

  it('R-SHT-08: не більше 3 успіхів смерть-рятунків', async () => {
    await assertFails(updateDoc(pub(as('bob')), {
      'system.hp.data.current': 0, 'system.hp.data.deathSaves.successes': 4,
    }));
  });

  it('R-SHT-09: замок лише на статичному блоці', async () => {
    const ref = pub(as('bob'));
    await assertFails(updateDoc(ref, { 'system.hp.locked': true }));
    await assertSucceeds(updateDoc(ref, { 'system.ac.locked': true }));
  });

  it('R-SHT-10: режим системного блока не змінюється', async () => {
    await assertFails(updateDoc(pub(as('bob')), { 'system.ac.mode': 'dynamic' }));
  });

  it('R-SHT-11: відкритий лист не видалити без персонажа', async () => {
    await assertFails(deleteDoc(pub(as('bob'), 'ch_bob2')));
  });

  it('R-SHT-13: власні стани зі списку й свої, виснаження з рівнем', async () => {
    const ref = pub(as('bob'));
    await assertSucceeds(updateDoc(ref, { 'system.conditions.data.items': ['Отруєний', "П'яний"] }));
    await assertSucceeds(updateDoc(ref, { 'system.conditions.data.exhaustion': 2 }));
    await assertSucceeds(updateDoc(ref, { 'system.conditions.data.items': [], 'system.conditions.data.exhaustion': 0 }));
  });

  it('R-SHT-14: блок «Стани» не прибрати', async () => {
    await assertFails(updateDoc(pub(as('bob')), { 'system.conditions': deleteField() }));
  });

  it('R-SHT-15: не більше 20 станів', async () => {
    const ref = pub(as('bob'));
    const names = (n) => Array.from({ length: n }, (_, i) => `Стан ${i + 1}`);
    await assertSucceeds(updateDoc(ref, { 'system.conditions.data.items': names(20) }));
    await assertFails(updateDoc(ref, { 'system.conditions.data.items': names(21) }));
  });

  it('R-SHT-16: без точних повторів', async () => {
    await assertFails(updateDoc(pub(as('bob')), { 'system.conditions.data.items': ['Отруєний', 'Отруєний'] }));
  });

  it('R-SHT-17: виснаження ціле 0–6', async () => {
    const ref = pub(as('bob'));
    await assertSucceeds(updateDoc(ref, { 'system.conditions.data.exhaustion': 6 }));
    for (const bad of [7, -1, 2.5, '2']) {
      await assertFails(updateDoc(ref, { 'system.conditions.data.exhaustion': bad }));
    }
  });

  it('R-SHT-18: блок «Стани» завжди динамічний і без замка', async () => {
    const ref = pub(as('bob'));
    await assertFails(updateDoc(ref, { 'system.conditions.mode': 'static' }));
    await assertFails(updateDoc(ref, { 'system.conditions.locked': true }));
  });

  it('R-SHT-19: зайве поле в даних станів відхилено', async () => {
    await assertFails(updateDoc(pub(as('bob')), { 'system.conditions.data.rounds': 3 }));
  });

  it('R-SHT-20: майстер не змінює власні стани гравця', async () => {
    await assertFails(updateDoc(pub(as('alice')), { 'system.conditions.data.items': ['Отруєний'] }));
  });

  it('R-SHT-12: блок переноситься з приватного у відкритий одним пакетом', async () => {
    const db = as('bob');
    const block = privateSheet().tabs.t2.blocks.b1;
    const b = writeBatch(db);
    b.update(priv(db), { 'tabs.t2.blocks.b1': deleteField() });
    b.update(pub(db), { 'tabs.t1.blocks.b1': block });
    await assertSucceeds(b.commit());
  });

  it('R-SHT-col: власник пише column звичайного й системного блока, майстер — ні (0.2.1)', async () => {
    const bob = pub(as('bob'));
    await assertSucceeds(updateDoc(bob, {
      'tabs.t1.blocks.b2': { type: 'text', title: 'План', mode: 'static', locked: false, order: 1, column: 2, data: { text: '' } },
    }));
    await assertSucceeds(updateDoc(bob, { 'tabs.t1.blocks.b2.column': 1, 'tabs.t1.blocks.b2.order': 0 }));
    await assertSucceeds(updateDoc(bob, { 'system.hp.column': 2, 'system.ac.column': 1 }));
    const alice = pub(as('alice'));
    await assertFails(updateDoc(alice, { 'tabs.t1.blocks.b2.column': 2 }));
    await assertFails(updateDoc(alice, { 'system.hp.column': 1 }));
  });
});

describe('Додавання за кодом', () => {
  const carol = { cid: 'c1', uid: 'carol', chid: 'ch_carol', code: CODES.ch_carol };

  it('R-ADD-01: майстер додає вільного персонажа carol', async () => {
    await assertSucceeds(addBatch(as('alice'), carol).commit());
  });

  it('R-ADD-02: майстер не додає власного персонажа', async () => {
    await assertFails(addBatch(as('alice'),
      { cid: 'c1', uid: 'alice', chid: 'ch_alice', code: CODES.ch_alice }).commit());
  });

  it('R-ADD-03: персонажа з іншої кампанії не додати', async () => {
    await assertFails(addBatch(as('dave'),
      { cid: 'c2', uid: 'bob', chid: 'ch_bob', code: CODES.ch_bob }).commit());
  });

  it('R-ADD-04: без членства відхилено', async () => {
    await assertFails(addBatch(as('alice'), { ...carol, withMembership: false }).commit());
  });

  it('R-ADD-05: членство з роллю master відхилено', async () => {
    await assertFails(addBatch(as('alice'), { ...carol, role: 'master' }).commit());
  });

  it('R-ADD-06: членство на іншу людину відхилено', async () => {
    const db = as('alice');
    const b = writeBatch(db);
    b.set(doc(db, 'memberships/c1_eve'), { ...membership('c1', 'eve', 'player', 'ch_carol') });
    b.update(doc(db, 'characters/ch_carol'), { campaignId: 'c1' });
    b.update(doc(db, `characterCodes/${CODES.ch_carol}`), { campaignId: 'c1' });
    await assertFails(b.commit());
  });

  it('R-ADD-07: без оновлення коду відхилено', async () => {
    await assertFails(addBatch(as('alice'), { ...carol, withCode: false }).commit());
  });

  it('R-ADD-08: гравець сам себе не додає', async () => {
    await assertFails(addBatch(as('carol'), carol).commit());
  });
});

describe('Заміна, прибирання, видалення кампанії', () => {
  function replaceBatch(db, { withUnlink = true } = {}) {
    const b = writeBatch(db);
    if (withUnlink) {
      b.update(doc(db, 'characters/ch_bob'), { campaignId: null, unlinkReason: 'replaced' });
      b.update(doc(db, `characterCodes/${CODES.ch_bob}`), { campaignId: null });
    }
    b.update(doc(db, 'memberships/c1_bob'), { characterId: 'ch_bob2', joinedAt: Timestamp.now() });
    b.update(doc(db, 'characters/ch_bob2'), { campaignId: 'c1', unlinkReason: null });
    b.update(doc(db, `characterCodes/${CODES.ch_bob2}`), { campaignId: 'c1' });
    return b;
  }

  it('R-REP-01: повна заміна ch_bob → ch_bob2', async () => {
    await assertSucceeds(replaceBatch(as('alice')).commit());
  });

  it('R-REP-02: заміна без відв\'язки старого відхилена', async () => {
    await assertFails(replaceBatch(as('alice'), { withUnlink: false }).commit());
  });

  it('R-RMV-01: майстер прибирає bob', async () => {
    await assertSucceeds(removeBobBatch(as('alice')).commit());
  });

  it('R-RMV-02: відв\'язка без видалення членства відхилена', async () => {
    await assertFails(removeBobBatch(as('alice'), { withMembershipDelete: false }).commit());
  });

  it('R-RMV-03: невідома причина відв\'язки відхилена', async () => {
    await assertFails(removeBobBatch(as('alice'), { reason: 'kicked' }).commit());
  });

  it('R-RMV-04: чужий майстер не прибирає гравця', async () => {
    await assertFails(removeBobBatch(as('dave')).commit());
  });

  it('R-RMV-05: майстер повертає прибраного bob тим самим кодом', async () => {
    await seedBobRemoved();
    await assertSucceeds(addBatch(as('alice'),
      { cid: 'c1', uid: 'bob', chid: 'ch_bob', code: CODES.ch_bob }).commit());
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), 'characters/ch_bob'));
      expect(snap.data().campaignId).toBe('c1');
      expect(snap.data().unlinkReason).toBeNull();
    });
  });

  it('R-RMV-06: прибраний bob видаляє персонажа з листами й кодом', async () => {
    await seedBobRemoved();
    await assertSucceeds(deleteCharBatch(as('bob'), 'ch_bob').commit());
  });

  it('R-DEL-01: видалення кампанії: прибрати гравців, потім членство майстра й кампанію', async () => {
    const db = as('alice');
    await assertSucceeds(removeBobBatch(db, { reason: 'campaignDeleted' }).commit());
    const b = writeBatch(db);
    b.delete(doc(db, 'memberships/c1_alice'));
    b.delete(doc(db, 'campaigns/c1'));
    await assertSucceeds(b.commit());
  });
});

// Документ кампанії видалено раніше за відв'язку гравців (рішення 187, сценарій 6a).
describe('Відв\'язка від видаленої кампанії (0.4.1)', () => {
  const dropCampaign = ({ membership: withMembership = false } = {}) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'campaigns/c1'));
      if (withMembership) await deleteDoc(doc(ctx.firestore(), 'memberships/c1_bob'));
    });
  const codeRef = (db) => doc(db, `characterCodes/${CODES.ch_bob}`);
  const unlink = { campaignId: null, unlinkReason: 'campaignDeleted' };

  it('R-SUL-01: кампанії немає — bob відв\'язує персонажа, код і своє членство одним пакетом', async () => {
    await dropCampaign();
    const db = as('bob');
    await assertSucceeds(removeBobBatch(db, { reason: 'campaignDeleted' }).commit());
    const ch = (await getDoc(doc(db, 'characters/ch_bob'))).data();
    expect(ch).toEqual({ ...character('bob', CODES.ch_bob, null), unlinkReason: 'campaignDeleted' });
    expect((await getDoc(codeRef(db))).data().campaignId).toBeNull();
  });

  it('R-SUL-02: кампанія існує — той самий пакет відхилено', async () => {
    await assertFails(removeBobBatch(as('bob'), { reason: 'campaignDeleted' }).commit());
    await assertFails(removeBobBatch(as('bob'), { reason: 'campaignDeleted', withMembershipDelete: false }).commit());
  });

  it('R-SUL-03: чужий користувач не відв\'язує чужого персонажа', async () => {
    await dropCampaign();
    // carol і dave — інші гравець і майстер, alice — колишній майстер.
    for (const uid of ['eve', 'carol', 'dave', 'alice']) {
      const db = as(uid);
      await assertFails(removeBobBatch(db, { reason: 'campaignDeleted' }).commit());
      await assertFails(deleteDoc(doc(db, 'memberships/c1_bob')));
    }
  });

  it('R-SUL-04: лише персонаж або лише код — відхилено', async () => {
    await dropCampaign();
    const db = as('bob');
    await assertFails(updateDoc(doc(db, 'characters/ch_bob'), unlink));
    await assertFails(updateDoc(codeRef(db), { campaignId: null }));
  });

  it('R-SUL-05: інша причина, інша кампанія чи зайва зміна — відхилено', async () => {
    await dropCampaign();
    const db = as('bob');
    const batch = (ch, code) => {
      const b = writeBatch(db);
      b.update(doc(db, 'characters/ch_bob'), ch);
      b.update(codeRef(db), code);
      return b.commit();
    };
    await assertFails(batch({ ...unlink, unlinkReason: 'removed' }, { campaignId: null }));
    await assertFails(batch({ ...unlink, unlinkReason: null }, { campaignId: null }));
    await assertFails(batch({ campaignId: 'c2', unlinkReason: null }, { campaignId: 'c2' }));
    await assertFails(batch({ ...unlink, campaignId: 'c2' }, { campaignId: 'c2' }));
    await assertFails(batch({ ...unlink, race: 'Ельф' }, { campaignId: null }));
    await assertFails(batch(unlink, { campaignId: null, ownerDisplayName: 'Інший' }));
  });

  it('R-SUL-06: членства вже немає — вистачає персонажа й коду', async () => {
    await dropCampaign({ membership: true });
    const db = as('bob');
    await assertSucceeds(removeBobBatch(db, { reason: 'campaignDeleted', withMembershipDelete: false }).commit());
  });

  it('R-SUL-07: кампанія існує — гравець не видаляє своє членство', async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'memberships/c1_bob')));
  });

  it('R-SUL-08: після відв\'язки персонажа можна видалити або додати в іншу кампанію', async () => {
    const drop = async () => {
      await dropCampaign();
      await assertSucceeds(removeBobBatch(as('bob'), { reason: 'campaignDeleted' }).commit());
    };
    await drop();
    await assertSucceeds(deleteCharBatch(as('bob'), 'ch_bob').commit());

    await env.clearFirestore();
    await seed();
    await drop();
    await assertSucceeds(addBatch(as('dave'), { cid: 'c2', uid: 'bob', chid: 'ch_bob', code: CODES.ch_bob }).commit());
  });
});

describe('Бій (0.2)', () => {
  const combat = (over = {}) => ({
    round: 1,
    turn: 'p_bob',
    participants: {
      p_bob: { kind: 'player', uid: 'bob', order: 1, initiative: null },
      n1: { kind: 'npc', order: 2, initiative: 12, name: 'Гоблін 1', hp: 7, hpMax: 7, ac: 15, conditions: [], notes: '' },
    },
    out: {},
    startedAt: ts,
    schemaVersion: 1,
    ...over,
  });
  const seedCombat = () => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'campaigns/c1/combat/current'), combat()));

  it('R-CMB-01: майстер починає бій', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'campaigns/c1/combat/current'), combat()));
  });
  it('R-CMB-02: майстер читає, змінює поле учасника й наступний хід', async () => {
    await seedCombat();
    const db = as('alice');
    await assertSucceeds(getDoc(doc(db, 'campaigns/c1/combat/current')));
    await assertSucceeds(updateDoc(doc(db, 'campaigns/c1/combat/current'), { 'participants.n1.hp': 6 }));
    await assertSucceeds(updateDoc(doc(db, 'campaigns/c1/combat/current'), { turn: 'n1', round: 2 }));
  });
  it('R-CMB-03: майстер завершує бій', async () => {
    await seedCombat();
    await assertSucceeds(deleteDoc(doc(as('alice'), 'campaigns/c1/combat/current')));
  });
  it('R-CMB-04: гравець кампанії не читає й не пише бій (CMB-09)', async () => {
    await seedCombat();
    const db = as('bob');
    await assertFails(getDoc(doc(db, 'campaigns/c1/combat/current')));
    await assertFails(updateDoc(doc(db, 'campaigns/c1/combat/current'), { round: 5 }));
    await assertFails(deleteDoc(doc(db, 'campaigns/c1/combat/current')));
  });
  it('R-CMB-05: чужий користувач і майстер іншої кампанії не читають бій', async () => {
    await seedCombat();
    await assertFails(getDoc(doc(as('carol'), 'campaigns/c1/combat/current')));
    await assertFails(getDoc(doc(as('dave'), 'campaigns/c1/combat/current')));
    await assertFails(setDoc(doc(as('dave'), 'campaigns/c1/combat/current'), combat()));
    await assertFails(getDoc(doc(anon(), 'campaigns/c1/combat/current')));
  });
  it('R-CMB-08: нова кампанія разом з боєм одним пакетом (відновлення з файлу, 0.3)', async () => {
    const db = as('dave');
    const b = writeBatch(db);
    b.set(doc(db, 'campaigns/r1'), campaign('dave', 'Відновлена'));
    b.set(doc(db, 'memberships/r1_dave'), membership('r1', 'dave', 'master'));
    b.set(doc(db, 'campaigns/r1/combat/current'), combat());
    await assertSucceeds(b.commit());
  });

  it('R-CMB-09: бій у новій кампанії, створеній іншим майстром, не створюється; без кампанії теж', async () => {
    const db = as('carol');
    const b = writeBatch(db);
    b.set(doc(db, 'campaigns/r2'), campaign('carol', 'Чужа'));
    b.set(doc(db, 'memberships/r2_carol'), membership('r2', 'carol', 'master'));
    await assertSucceeds(b.commit());
    await assertFails(setDoc(doc(as('dave'), 'campaigns/r2/combat/current'), combat()));
    await assertFails(setDoc(doc(as('dave'), 'campaigns/none/combat/current'), combat()));
  });

  it('R-CMB-06: лише документ current', async () => {
    await assertFails(setDoc(doc(as('alice'), 'campaigns/c1/combat/second'), combat()));
  });
  it('R-CMB-07: неправильна форма відхиляється', async () => {
    const db = as('alice');
    const ref = doc(db, 'campaigns/c1/combat/current');
    await assertFails(setDoc(ref, combat({ round: 0 })));
    await assertFails(setDoc(ref, combat({ round: 1.5 })));
    await assertFails(setDoc(ref, combat({ turn: 5 })));
    await assertFails(setDoc(ref, combat({ participants: [] })));
    await assertFails(setDoc(ref, combat({ extra: true })));
    const { out, ...noOut } = combat();
    await assertFails(setDoc(ref, noOut));
  });
  it('R-CMB-10: підготовка бою — phase prep, раунд 0, без ходу (0.4, рішення 149)', async () => {
    const ref = doc(as('alice'), 'campaigns/c1/combat/current');
    await assertSucceeds(setDoc(ref, combat({ phase: 'prep', round: 0, turn: null })));
    await assertSucceeds(updateDoc(ref, { 'participants.n1.initiative': 14 }));
  });
  it('R-CMB-11: неправильна підготовка відхиляється', async () => {
    const ref = doc(as('alice'), 'campaigns/c1/combat/current');
    await assertFails(setDoc(ref, combat({ phase: 'prep', round: 1, turn: null })));
    await assertFails(setDoc(ref, combat({ phase: 'prep', round: 0, turn: 'p_bob' })));
    await assertFails(setDoc(ref, combat({ phase: 'active', round: 0, turn: null })));
    await assertFails(setDoc(ref, combat({ phase: 'other' })));
    await assertFails(setDoc(ref, combat({ phase: true })));
  });
  it('R-CMB-12: «Почати бій» з підготовки одним записом; назад у підготовку — ні', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'campaigns/c1/combat/current'), combat({ phase: 'prep', round: 0, turn: null })),
    );
    const ref = doc(as('alice'), 'campaigns/c1/combat/current');
    await assertSucceeds(updateDoc(ref, { phase: 'active', round: 1, turn: 'n1', 'participants.n1.order': 1, 'participants.p_bob.order': 2 }));
    await assertFails(updateDoc(ref, { phase: 'prep', round: 0, turn: null }));
  });
  it('R-CMB-13: бій без phase (старі клієнти 0.3.x) — «active»: зміни дозволені, у підготовку не переходить', async () => {
    await seedCombat();
    const ref = doc(as('alice'), 'campaigns/c1/combat/current');
    await assertSucceeds(updateDoc(ref, { turn: 'n1', round: 3 }));
    await assertSucceeds(updateDoc(ref, { phase: 'active' }));
    await assertFails(updateDoc(ref, { phase: 'prep', round: 0, turn: null }));
  });
  it('R-CMB-14: старий клієнт «Почати бій» поверх підготовки (повний запис без phase) — дозволено', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'campaigns/c1/combat/current'), combat({ phase: 'prep', round: 0, turn: null })),
    );
    await assertSucceeds(setDoc(doc(as('alice'), 'campaigns/c1/combat/current'), combat()));
  });
  it('R-CMB-15: гравець кампанії не читає підготовку', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'campaigns/c1/combat/current'), combat({ phase: 'prep', round: 0, turn: null })),
    );
    await assertFails(getDoc(doc(as('bob'), 'campaigns/c1/combat/current')));
    await assertFails(getDoc(doc(as('carol'), 'campaigns/c1/combat/current')));
  });
  it('R-CMB-08: видалення кампанії стирає бій тим самим пакетом', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'campaigns/c1/combat/current'), combat());
      await deleteDoc(doc(db, 'memberships/c1_bob'));
    });
    const db = as('alice');
    const b = writeBatch(db);
    b.delete(doc(db, 'campaigns/c1/combat/current'));
    b.delete(doc(db, 'memberships/c1_alice'));
    b.delete(doc(db, 'campaigns/c1'));
    await assertSucceeds(b.commit());
  });
});

describe('Накладені стани (0.2)', () => {
  const applied = (over = {}) => ({
    characterId: 'ch_bob',
    ownerUid: 'bob',
    state: 'Отруєний',
    appliedByUid: 'alice',
    appliedAt: ts,
    rounds: null,
    note: null,
    schemaVersion: 1,
    ...over,
  });
  const SID = 'campaigns/c1/appliedStates/ch_bob_s1';
  const seedApplied = () => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), SID), applied()));

  it('R-APS-01: майстер накладає стан на персонажа своєї кампанії', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), SID), applied()));
    await assertSucceeds(setDoc(doc(as('alice'), SID), applied({ rounds: 3, note: 'Отрута павука' })));
  });
  it('R-APS-02: майстер знімає стан', async () => {
    await seedApplied();
    await assertSucceeds(deleteDoc(doc(as('alice'), SID)));
  });
  it('R-APS-03: гравець читає свої стани запитом з ownerUid, але не пише й не знімає', async () => {
    await seedApplied();
    const db = as('bob');
    await assertSucceeds(getDocs(query(collection(db, 'campaigns/c1/appliedStates'), where('ownerUid', '==', 'bob'))));
    await assertSucceeds(getDoc(doc(db, SID)));
    await assertFails(deleteDoc(doc(db, SID)));
    await assertFails(setDoc(doc(db, 'campaigns/c1/appliedStates/ch_bob_s2'), applied({ appliedByUid: 'bob' })));
  });
  it('R-APS-04: гравець не читає всі стани кампанії без фільтра', async () => {
    await seedApplied();
    await assertFails(getDocs(collection(as('bob'), 'campaigns/c1/appliedStates')));
  });
  it('R-APS-05: чужий користувач не бачить станів; майстер іншої кампанії не накладає', async () => {
    await seedApplied();
    await assertFails(getDoc(doc(as('carol'), SID)));
    await assertFails(setDoc(doc(as('dave'), 'campaigns/c1/appliedStates/x'), applied({ appliedByUid: 'dave' })));
  });
  it('R-APS-06: лише на персонажа цієї кампанії й з правильним власником', async () => {
    const db = as('alice');
    await assertFails(setDoc(doc(db, 'campaigns/c1/appliedStates/x'), applied({ characterId: 'ch_carol', ownerUid: 'carol' })));
    await assertFails(setDoc(doc(db, 'campaigns/c1/appliedStates/x'), applied({ ownerUid: 'carol' })));
  });
  it('R-APS-07: межі полів', async () => {
    const db = as('alice');
    const ref = doc(db, 'campaigns/c1/appliedStates/x');
    await assertFails(setDoc(ref, applied({ state: '' })));
    await assertFails(setDoc(ref, applied({ state: str(31) })));
    await assertFails(setDoc(ref, applied({ state: ' Отруєний' })));
    await assertFails(setDoc(ref, applied({ appliedByUid: 'bob' })));
    await assertFails(setDoc(ref, applied({ rounds: 0 })));
    await assertFails(setDoc(ref, applied({ note: str(201) })));
    await assertFails(setDoc(ref, applied({ extra: 1 })));
    await assertSucceeds(setDoc(ref, applied({ state: str(30) })));
  });
  it('R-APS-08: прибирання гравця скидає його стани тим самим пакетом', async () => {
    await seedApplied();
    const db = as('alice');
    const b = removeBobBatch(db);
    b.delete(doc(db, SID));
    await assertSucceeds(b.commit());
  });
  it('R-APS-09: повторне додавання персонажа видаляє його старі стани тим самим пакетом (0.2.1)', async () => {
    // Стан ch_carol, що лишився від попередньої участі в c1.
    const stale = 'campaigns/c1/appliedStates/ch_carol_s1';
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), stale), applied({ characterId: 'ch_carol', ownerUid: 'carol' })));
    const db = as('alice');
    const found = await getDocs(query(collection(db, 'campaigns/c1/appliedStates'), where('characterId', '==', 'ch_carol')));
    expect(found.docs.map((d) => d.id)).toEqual(['ch_carol_s1']);
    const b = addBatch(db, { cid: 'c1', uid: 'carol', chid: 'ch_carol', code: CODES.ch_carol });
    for (const d of found.docs) b.delete(d.ref);
    await assertSucceeds(b.commit());
  });
});

describe('Бестіарій майстра (0.5)', () => {
  const creature = (over = {}) => ({ name: 'Гоблін', createdAt: ts, updatedAt: ts, schemaVersion: 1, ...over });
  const full = () => creature({
    hpMax: 7, hpFormula: '2к6', ac: 15, acNote: 'шкіряний, щит', speed: '6 м',
    size: 'малий', type: 'гуманоїд', alignment: 'нейтральний злий', challenge: '1/4 (50)',
    abilities: ['8 (−1)', '14 (+2)', '10 (0)', '10 (0)', '8 (−1)', ''],
    saves: 'СПР +4', skills: 'Скритність +6', vulnerabilities: 'вогонь', resistances: 'холод',
    damageImmunities: 'отрута', conditionImmunities: 'отруєний', senses: 'темнозір 12 м', languages: 'гоблінська',
    traits: 'Спритна втеча.\n\nДругий абзац.', actions: 'Ятаган.', reactions: '-', legendaryActions: '-', lair: '-', notes: 'Боягуз',
  });
  const own = (db, id = 'b1') => doc(db, `users/alice/bestiary/${id}`);
  const seedCreature = () => env.withSecurityRulesDisabled((ctx) => setDoc(own(ctx.firestore()), full()));

  it('R-BST-01: майстер створює, читає, змінює й видаляє свою істоту', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(own(db), full()));
    await assertSucceeds(getDoc(own(db)));
    await assertSucceeds(getDocs(collection(db, 'users/alice/bestiary')));
    await assertSucceeds(setDoc(own(db), creature({ hpMax: 9 })));
    await assertSucceeds(deleteDoc(own(db)));
  });

  it('R-BST-02: гравець кампанії не читає й не пише бестіарій майстра', async () => {
    await seedCreature();
    const db = as('bob');
    await assertFails(getDoc(own(db)));
    await assertFails(getDocs(collection(db, 'users/alice/bestiary')));
    await assertFails(setDoc(own(db, 'b2'), creature()));
    await assertFails(updateDoc(own(db), { hpMax: 1 }));
    await assertFails(deleteDoc(own(db)));
  });

  it('R-BST-03: стороння людина й без входу — відмова', async () => {
    await seedCreature();
    for (const db of [as('carol'), anon()]) {
      await assertFails(getDoc(own(db)));
      await assertFails(getDocs(collection(db, 'users/alice/bestiary')));
      await assertFails(setDoc(own(db, 'b2'), creature()));
      await assertFails(deleteDoc(own(db)));
    }
  });

  it('R-BST-04: назва обов\'язкова, 1–40 без пробілів на краях', async () => {
    const db = as('alice');
    const { name, ...nameless } = creature();
    await assertFails(setDoc(own(db), nameless));
    for (const bad of ['', '   ', ' Гоблін', str(41, 'ж'), 7]) {
      await assertFails(setDoc(own(db), creature({ name: bad })));
    }
    await assertSucceeds(setDoc(own(db), creature({ name: str(40, 'ж') })));
    await assertFails(updateDoc(own(db), { name: deleteField() }));
  });

  it('R-BST-05: зайвий ключ і неправильні числа відхилено', async () => {
    const db = as('alice');
    await assertFails(setDoc(own(db), creature({ foo: 1 })));
    for (const key of ['hpMax', 'ac']) {
      for (const bad of ['7', -1, 1000, 7.5, null]) {
        await assertFails(setDoc(own(db), creature({ [key]: bad })));
      }
      await assertSucceeds(setDoc(own(db), creature({ [key]: 0 })));
      await assertSucceeds(setDoc(own(db), creature({ [key]: 999 })));
    }
  });

  it('R-BST-06: межі всіх текстів, і при зміні теж', async () => {
    const limits = {
      hpFormula: 40, acNote: 100, speed: 100, size: 60, type: 60, alignment: 60, challenge: 60,
      saves: 300, skills: 300, vulnerabilities: 300, resistances: 300, damageImmunities: 300,
      conditionImmunities: 300, senses: 300, languages: 300,
      traits: 5000, actions: 5000, reactions: 5000, legendaryActions: 5000, lair: 5000, notes: 5000,
    };
    const db = as('alice');
    await assertSucceeds(setDoc(own(db), creature(Object.fromEntries(
      Object.entries(limits).map(([key, max]) => [key, str(max, 'ж')])))));
    for (const [key, max] of Object.entries(limits)) {
      await assertFails(updateDoc(own(db), { [key]: str(max + 1, 'ж') }));
      await assertFails(updateDoc(own(db), { [key]: 5 }));
    }
  });

  it('R-BST-06a: характеристики — рівно шість рядків до 12 знаків', async () => {
    const db = as('alice');
    const six = (last) => ['1', '2', '3', '4', '5', last];
    await assertSucceeds(setDoc(own(db), creature({ abilities: six(str(12, 'ж')) })));
    for (const bad of [six(str(13, 'ж')), six(6), ['1'], [...six('6'), '7'], 'СИЛ']) {
      await assertFails(setDoc(own(db), creature({ abilities: bad })));
    }
  });

  it('R-BST-07: досить назви й службових полів; без службових — відмова', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(own(db), creature()));
    for (const key of ['createdAt', 'updatedAt', 'schemaVersion']) {
      await assertFails(setDoc(own(db, 'b2'), creature({ [key]: 'x' })));
      await assertFails(updateDoc(own(db), { [key]: deleteField() }));
    }
  });

  it('R-BST-08: examplesAdded лише ставиться true', async () => {
    const ref = doc(as('alice'), 'users/alice');
    await assertFails(updateDoc(ref, { examplesAdded: false }));
    await assertSucceeds(updateDoc(ref, { examplesAdded: true }));
    await assertFails(updateDoc(ref, { examplesAdded: false }));
    await assertFails(updateDoc(ref, { examplesAdded: deleteField() }));
  });

  it('R-BST-09: examplesAdded не рядок, не чужий; ім\'я змінюється з полем і без', async () => {
    const ref = doc(as('alice'), 'users/alice');
    await assertFails(updateDoc(ref, { examplesAdded: 'yes' }));
    await assertFails(updateDoc(doc(as('bob'), 'users/alice'), { examplesAdded: true }));
    await assertSucceeds(updateDoc(ref, { displayName: 'Аліса Перша' }));
    await assertSucceeds(updateDoc(ref, { examplesAdded: true }));
    await assertSucceeds(updateDoc(ref, { displayName: 'Аліса Друга' }));
  });
});

describe('Швидкість персонажа (0.5)', () => {
  const pub = (db) => doc(db, 'characters/ch_bob/sheet/public');
  const speed = (value, over = {}) => ({ type: 'number', title: 'Швидкість', mode: 'static', locked: false, tabId: 't1', order: 5, data: { value }, ...over });

  it('R-SPD-01: лист без швидкості працює як раніше', async () => {
    await assertSucceeds(updateDoc(pub(as('bob')), { 'system.hp.data.current': 5 }));
  });

  it('R-SPD-02: швидкість додається в старий лист: 7.5, 0, 999, null', async () => {
    for (const ok of [7.5, 0, 999, null]) {
      await assertSucceeds(updateDoc(pub(as('bob')), { 'system.speed': speed(ok) }));
      await assertSucceeds(updateDoc(doc(as('bob'), 'characters/ch_bob'), { 'summary.speed': ok }));
    }
  });

  it('R-SPD-03: не число й поза межами — відмова, у зрізі теж', async () => {
    for (const bad of ['9', -1, 1000, true]) {
      await assertFails(updateDoc(pub(as('bob')), { 'system.speed': speed(bad) }));
      await assertFails(updateDoc(doc(as('bob'), 'characters/ch_bob'), { 'summary.speed': bad }));
    }
    await assertFails(updateDoc(pub(as('bob')), { 'system.speed': speed(9, { data: {} }) }));
    await assertFails(updateDoc(pub(as('bob')), { 'system.speed': speed(9, { data: { value: 9, foo: 1 } }) }));
  });

  it('R-SPD-04: невідомий ключ або швидкість замість КЗ — відмова', async () => {
    await assertFails(updateDoc(pub(as('bob')), { 'system.speed': speed(9), 'system.foo': speed(9) }));
    await assertFails(updateDoc(pub(as('bob')), { 'system.speed': speed(9), 'system.ac': deleteField() }));
  });

  it('R-SPD-05: режим наявної не змінюється; замок лише на статичному', async () => {
    await assertFails(updateDoc(pub(as('bob')), { 'system.speed': speed(9, { mode: 'dynamic', locked: true }) }));
    await assertFails(updateDoc(pub(as('bob')), { 'system.speed': speed(9, { mode: 'інший' }) }));
    await assertSucceeds(updateDoc(pub(as('bob')), { 'system.speed': speed(9) }));
    await assertFails(updateDoc(pub(as('bob')), { 'system.speed.mode': 'dynamic' }));
  });

  it('R-SPD-06: майстер лише читає; сторонні не читають і не пишуть', async () => {
    await assertSucceeds(updateDoc(pub(as('bob')), { 'system.speed': speed(9) }));
    await assertSucceeds(getDoc(pub(as('alice'))));
    await assertFails(updateDoc(pub(as('alice')), { 'system.speed.data.value': 1 }));
    await assertFails(updateDoc(doc(as('alice'), 'characters/ch_bob'), { 'summary.speed': 1 }));
    await assertFails(getDoc(pub(as('eve'))));
    await assertFails(updateDoc(pub(as('eve')), { 'system.speed.data.value': 1 }));
  });
});

describe('Бонус майстерності (0.10.4)', () => {
  const pub = (db) => doc(db, 'characters/ch_bob/sheet/public');
  const bonus = (value, over = {}) => ({ type: 'number', title: 'Бонус майстерності', mode: 'static', locked: false, tabId: 't1', order: 6, data: { value }, ...over });
  const KEY = 'system.proficiencyBonus';

  it('R-PRF-01: лист без бонусу працює як раніше', async () => {
    await assertSucceeds(updateDoc(pub(as('bob')), { 'system.hp.data.current': 5 }));
  });

  it('R-PRF-02: бонус додається в старий лист: 0, 2, 99, null', async () => {
    for (const ok of [0, 2, 99, null]) await assertSucceeds(updateDoc(pub(as('bob')), { [KEY]: bonus(ok) }));
  });

  it('R-PRF-03: не ціле й поза межами — відмова', async () => {
    for (const bad of ['2', -1, 100, 2.5, true]) await assertFails(updateDoc(pub(as('bob')), { [KEY]: bonus(bad) }));
    await assertFails(updateDoc(pub(as('bob')), { [KEY]: bonus(2, { data: {} }) }));
    await assertFails(updateDoc(pub(as('bob')), { [KEY]: bonus(2, { data: { value: 2, foo: 1 } }) }));
  });

  it('R-PRF-04: замість КЗ або в картковому зрізі — відмова', async () => {
    await assertFails(updateDoc(pub(as('bob')), { [KEY]: bonus(2), 'system.ac': deleteField() }));
    await assertFails(updateDoc(doc(as('bob'), 'characters/ch_bob'), { 'summary.proficiencyBonus': 2 }));
  });

  it('R-PRF-05: режим наявного не змінюється; замок лише на статичному', async () => {
    await assertFails(updateDoc(pub(as('bob')), { [KEY]: bonus(2, { mode: 'dynamic', locked: true }) }));
    await assertFails(updateDoc(pub(as('bob')), { [KEY]: bonus(2, { mode: 'інший' }) }));
    await assertSucceeds(updateDoc(pub(as('bob')), { [KEY]: bonus(2) }));
    await assertFails(updateDoc(pub(as('bob')), { [`${KEY}.mode`]: 'dynamic' }));
  });

  it('R-PRF-06: майстер лише читає; сторонні не читають і не пишуть', async () => {
    await assertSucceeds(updateDoc(pub(as('bob')), { [KEY]: bonus(2) }));
    await assertSucceeds(getDoc(pub(as('alice'))));
    await assertFails(updateDoc(pub(as('alice')), { [`${KEY}.data.value`]: 3 }));
    await assertFails(getDoc(pub(as('eve'))));
    await assertFails(updateDoc(pub(as('eve')), { [`${KEY}.data.value`]: 3 }));
  });
});

describe('Суворіші правила (0.6, рішення 229)', () => {
  const adminDo = (fn) => env.withSecurityRulesDisabled((ctx) => fn(ctx.firestore()));
  const newCampaign = (db, id, uid, over = {}, member = {}) => {
    const b = writeBatch(db);
    b.set(doc(db, `campaigns/${id}`), { ...campaign(uid), ...over });
    b.set(doc(db, `memberships/${id}_${uid}`), { ...membership(id, uid, 'master'), ...member });
    return b.commit();
  };
  const combat = (over = {}) => ({
    round: 1, turn: null, participants: {}, out: {}, startedAt: ts, schemaVersion: 1, ...over,
  });
  const COMBAT = 'campaigns/c1/combat/current';
  /** Без одного ключа: поле відсутнє. */
  const without = (data, key) => Object.fromEntries(Object.entries(data).filter(([k]) => k !== key));

  it('R-HRD-01: 30 станів по 30 знаків (з комою, емодзі, описами по 500) і порожній список — дозволено', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    const long = Array.from({ length: 30 }, (_, i) => `${i + 10}${str(28, 'я')}`);
    long[3] = `отрута, що пече, ${str(13, 'о')}`;
    long[4] = `${str(29, '🐉')}а`;
    expect(long.every((n) => Array.from(n).length === 30)).toBe(true);
    await assertSucceeds(updateDoc(ref, {
      'settings.conditions': long,
      'settings.conditionDescriptions': Object.fromEntries(long.map((n) => [n, str(500, 'о')])),
      'settings.cardOrder': Array.from({ length: 100 }, (_, i) => `uid${i}${str(24, 'x')}`),
    }));
    // Усі назви з емодзі: ліміт рахує знаки так само, як застосунок.
    const dragons = Array.from({ length: 30 }, (_, i) => `${i + 10}${str(28, '🐉')}`);
    await assertSucceeds(updateDoc(ref, { 'settings.conditions': dragons, 'settings.conditionDescriptions': {} }));
    await assertSucceeds(updateDoc(ref, { 'settings.conditions': ['один'] }));
    await assertSucceeds(updateDoc(ref, { 'settings.conditions': [] }));
    // Решта налаштувань змінюється і з повним, і з порожнім списком.
    await assertSucceeds(updateDoc(ref, { name: 'Інша назва' }));
  });

  it('R-HRD-02: не-рядок серед станів або стан на 5 000 знаків — відмова', async () => {
    const ref = doc(as('alice'), 'campaigns/c1');
    for (const list of [['Отруєний', 7], [7], [null], [true, 'x'], [{ a: 'x' }], [str(5000)], [str(901)]]) {
      await assertFails(updateDoc(ref, { 'settings.conditions': list }));
    }
  });

  it('R-HRD-03: нова кампанія з назвою характеристики на 5 000 знаків або числом — відмова', async () => {
    const names = (last) => ({ settings: { ...settings(), abilityNames: ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МУД', last] } });
    await assertFails(newCampaign(as('carol'), 'h1', 'carol', names(str(5000))));
    await assertFails(newCampaign(as('carol'), 'h1', 'carol', names(5)));
    await assertSucceeds(newCampaign(as('carol'), 'h1', 'carol', names('ХАР')));
  });

  it('R-HRD-04: combat.out — 100 ключів дозволено, 101 — відмова', async () => {
    const out = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`uid${i}`, true]));
    const ref = doc(as('alice'), COMBAT);
    await assertFails(setDoc(ref, combat({ out: out(101) })));
    await assertSucceeds(setDoc(ref, combat({ out: out(100) })));
    await assertFails(updateDoc(ref, { 'out.ще': true }));
    await assertSucceeds(updateDoc(ref, { round: 2 }));
  });

  it('R-HRD-05: summary зі швидкістю і без неї — дозволено; зайвий ключ — відмова', async () => {
    const ref = doc(as('bob'), 'characters/ch_bob');
    await assertSucceeds(updateDoc(ref, { summary: summary() }));
    await assertSucceeds(updateDoc(ref, { summary: { ...summary(), speed: 9 } }));
    await assertFails(updateDoc(ref, { summary: { ...summary(), extra: 'x' } }));
    await assertFails(updateDoc(ref, { 'summary.extra': 1 }));
  });

  it('R-HRD-06: schemaVersion рядком — відмова в кожному документі; без поля — дозволено', async () => {
    const profile = { displayName: 'Єва', email: EMAIL('eve'), createdAt: ts, schemaVersion: 1 };
    const applied = {
      characterId: 'ch_bob', ownerUid: 'bob', state: 'Отруєний', appliedByUid: 'alice', appliedAt: ts,
      rounds: null, note: null, schemaVersion: 1,
    };
    await adminDo((db) => deleteDoc(doc(db, 'users/eve')));
    const kinds = {
      profile: (d) => setDoc(doc(as('eve'), 'users/eve'), d(profile)),
      campaign: (d) => newCampaign(as('carol'), 'h6', 'carol', d({ ...campaign('carol') })),
      character: (d) => updateDoc(doc(as('bob'), 'characters/ch_bob'), d({ schemaVersion: 1 })),
      applied: (d) => setDoc(doc(as('alice'), 'campaigns/c1/appliedStates/s6'), d(applied)),
    };
    for (const write of Object.values(kinds)) {
      await assertFails(write((x) => ({ ...x, schemaVersion: '1' })));
    }
    // Бій і лист вимагають поле і раніше: лише тип.
    await assertFails(setDoc(doc(as('alice'), COMBAT), combat({ schemaVersion: '1' })));
    await assertFails(updateDoc(doc(as('bob'), 'characters/ch_bob/sheet/public'), { schemaVersion: '1' }));
    await assertSucceeds(kinds.profile((x) => without(x, 'schemaVersion')));
    await assertSucceeds(kinds.applied((x) => without(x, 'schemaVersion')));
    await assertSucceeds(kinds.character(() => ({ schemaVersion: deleteField() })));
    await assertSucceeds((() => {
      const db = as('carol');
      const b = writeBatch(db);
      b.set(doc(db, 'campaigns/h7'), without(campaign('carol'), 'schemaVersion'));
      b.set(doc(db, 'memberships/h7_carol'), membership('h7', 'carol', 'master'));
      return b.commit();
    })());
  });

  it('R-HRD-06: дата рядком — відмова в кожному документі; без поля або порожня — дозволено', async () => {
    const day = '2026-12-22';
    const profile = { displayName: 'Єва', email: EMAIL('eve'), createdAt: ts, schemaVersion: 1 };
    await adminDo((db) => deleteDoc(doc(db, 'users/eve')));
    await assertFails(setDoc(doc(as('eve'), 'users/eve'), { ...profile, createdAt: day }));
    await assertSucceeds(setDoc(doc(as('eve'), 'users/eve'), without(profile, 'createdAt')));

    const ch = doc(as('bob'), 'characters/ch_bob');
    for (const key of ['createdAt', 'lastChangedAt']) {
      await assertFails(updateDoc(ch, { [key]: day }));
      await assertFails(newCharBatch(as('carol'), { over: { [key]: day } }).commit());
      await assertSucceeds(updateDoc(ch, { [key]: null }));
      await assertSucceeds(updateDoc(ch, { [key]: deleteField() }));
    }

    const fight = doc(as('alice'), COMBAT);
    await assertFails(setDoc(fight, combat({ startedAt: day })));
    await assertSucceeds(setDoc(fight, without(combat(), 'startedAt')));

    for (const key of ['joinedAt', 'lastSeenAt']) {
      await assertFails(newCampaign(as('carol'), 'h8', 'carol', {}, { [key]: day }));
    }
    await assertSucceeds(newCampaign(as('carol'), 'h8', 'carol', {}, { joinedAt: null, lastSeenAt: null }));
  });

  it('R-HRD-07: майстер видаляє лише членство bob — відмова; разом з відв\'язкою персонажа й коду — дозволено', async () => {
    await assertFails(deleteDoc(doc(as('alice'), 'memberships/c1_bob')));
    await assertSucceeds(removeBobBatch(as('alice')).commit());
  });

  it('R-HRD-08: персонаж членства вже вільний, в іншій кампанії або не існує — майстер видаляє членство', async () => {
    const member = 'memberships/c1_bob';
    const cases = [
      (db) => updateDoc(doc(db, 'characters/ch_bob'), { campaignId: null }),
      (db) => updateDoc(doc(db, 'characters/ch_bob'), { campaignId: 'c2' }),
      (db) => deleteDoc(doc(db, 'characters/ch_bob')),
      (db) => updateDoc(doc(db, member), { characterId: null }),
    ];
    for (const change of cases) {
      await adminDo(async (db) => {
        await setDoc(doc(db, 'characters/ch_bob'), character('bob', CODES.ch_bob, 'c1'));
        await setDoc(doc(db, member), membership('c1', 'bob', 'player', 'ch_bob'));
        await change(db);
      });
      await assertSucceeds(deleteDoc(doc(as('alice'), member)));
    }
  });

  it('R-HRD-09: персонаж без коду або код без персонажа не видаляється; разом з листами — дозволено', async () => {
    const db = as('bob');
    await assertFails(deleteDoc(doc(db, `characterCodes/${CODES.ch_bob2}`)));
    await assertFails(deleteDoc(doc(db, 'characters/ch_bob2')));
    const b = writeBatch(db);
    b.delete(doc(db, 'characters/ch_bob2/sheet/public'));
    b.delete(doc(db, 'characters/ch_bob2/sheet/private'));
    b.delete(doc(db, 'characters/ch_bob2'));
    await assertFails(b.commit());
    await assertSucceeds(deleteCharBatch(db, 'ch_bob2').commit());
  });

  it('R-HRD-10: залишок — персонаж без коду, код без персонажа — власник прибирає', async () => {
    await adminDo((db) => deleteDoc(doc(db, `characterCodes/${CODES.ch_bob2}`)));
    await assertSucceeds(deleteDoc(doc(as('bob'), 'characters/ch_bob2')));
    await adminDo((db) => deleteDoc(doc(db, 'characters/ch_carol')));
    await assertSucceeds(deleteDoc(doc(as('carol'), `characterCodes/${CODES.ch_carol}`)));
  });

  // R-HRD-11: R-SUL-01–08 вище, без змін.

  it('R-HRD-12: сторонній — кожне видалення вище відхилено', async () => {
    const db = as('eve');
    await assertFails(deleteDoc(doc(db, 'memberships/c1_bob')));
    await assertFails(removeBobBatch(db).commit());
    await assertFails(deleteCharBatch(db, 'ch_bob2').commit());
    await adminDo(async (a) => {
      await updateDoc(doc(a, 'characters/ch_bob'), { campaignId: null });
      await deleteDoc(doc(a, `characterCodes/${CODES.ch_bob2}`));
      await deleteDoc(doc(a, 'characters/ch_carol'));
    });
    await assertFails(deleteDoc(doc(db, 'memberships/c1_bob')));
    await assertFails(deleteDoc(doc(db, 'characters/ch_bob2')));
    await assertFails(deleteDoc(doc(db, `characterCodes/${CODES.ch_carol}`)));
  });

  it('RH-02: кампанія, персонаж і бій з полями 0.1–0.2 (без speed, phase, описів) змінюються', async () => {
    await adminDo((db) => setDoc(doc(db, COMBAT), combat()));
    await assertSucceeds(updateDoc(doc(as('alice'), 'campaigns/c1'), { 'settings.distanceUnit': 'ft' }));
    await assertSucceeds(updateDoc(doc(as('alice'), COMBAT), { round: 2, 'out.bob': true }));
    await assertSucceeds(updateDoc(doc(as('bob'), 'characters/ch_bob'), { 'summary.hp': 4, lastChangedAt: Timestamp.now() }));
    await assertSucceeds(updateDoc(doc(as('bob'), 'memberships/c1_bob'), { lastSeenAt: Timestamp.now() }));
  });
});

describe('Нотатки сесії (0.6)', () => {
  const NOTE = 'campaigns/c1/notes/n1';
  const note = (over = {}) => ({
    name: 'Барон', text: 'Бреше про скарб.', pinned: false, createdAt: ts, updatedAt: ts, schemaVersion: 1, ...over,
  });
  const seedNotes = (n = 1, cid = 'c1') =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const b = writeBatch(db);
      for (let i = 1; i <= n; i++) b.set(doc(db, `campaigns/${cid}/notes/n${i}`), note());
      await b.commit();
    });

  it('R-NOT-01: майстер створює, читає, запитує, змінює й видаляє нотатку своєї кампанії', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, NOTE), note()));
    await assertSucceeds(getDoc(doc(db, NOTE)));
    const all = await assertSucceeds(getDocs(collection(db, 'campaigns/c1/notes')));
    expect(all.size).toBe(1);
    await assertSucceeds(updateDoc(doc(db, NOTE), { text: 'Правда', updatedAt: Timestamp.now() }));
    await assertSucceeds(updateDoc(doc(db, NOTE), { pinned: true }));
    await assertSucceeds(deleteDoc(doc(db, NOTE)));
  });

  // R-NOT-02: гравець; R-NOT-03: майстер іншої кампанії, сторонній, без входу.
  for (const [id, uid] of [['R-NOT-02', 'bob'], ['R-NOT-03', 'dave'], ['R-NOT-03', 'eve'], ['R-NOT-03', null]]) {
    it(`${id}: ${uid ?? 'без входу'} — читання, запит і запис нотатки відхилено`, async () => {
      await seedNotes();
      const db = uid ? as(uid) : anon();
      await assertFails(getDoc(doc(db, NOTE)));
      await assertFails(getDocs(collection(db, 'campaigns/c1/notes')));
      await assertFails(getDocs(query(collection(db, 'campaigns/c1/notes'), where('pinned', '==', false))));
      await assertFails(setDoc(doc(db, 'campaigns/c1/notes/n2'), note()));
      await assertFails(updateDoc(doc(db, NOTE), { pinned: true }));
      await assertFails(deleteDoc(doc(db, NOTE)));
    });
  }

  it('R-NOT-04: межі назви й тексту', async () => {
    const ref = doc(as('alice'), NOTE);
    for (const name of ['', 'Б', str(60)]) await assertSucceeds(setDoc(ref, note({ name })));
    for (const name of [str(61), 'Барон ', ' Барон', ' ', 5, null]) await assertFails(setDoc(ref, note({ name })));
    for (const text of ['', str(10000), 'Абзац\n\n  другий\n']) await assertSucceeds(setDoc(ref, note({ text })));
    for (const text of [str(10001), 5, null]) await assertFails(setDoc(ref, note({ text })));
    // Те саме при зміні наявної нотатки.
    await assertFails(updateDoc(ref, { name: str(61) }));
    await assertFails(updateDoc(ref, { text: str(10001) }));
  });

  it('R-NOT-05: зайвий ключ, немає тексту, неправильні типи, змінена дата створення — відмова', async () => {
    const ref = doc(as('alice'), NOTE);
    const { text, ...noText } = note();
    for (const bad of [note({ extra: 1 }), noText, note({ pinned: 'так' }), note({ updatedAt: '2026-12-22' }),
      note({ createdAt: '2026-12-22' }), note({ schemaVersion: '1' })]) {
      await assertFails(setDoc(ref, bad));
    }
    await assertSucceeds(setDoc(ref, note()));
    await assertFails(updateDoc(ref, { createdAt: Timestamp.now() }));
    await assertFails(updateDoc(ref, { createdAt: deleteField() }));
    await assertFails(updateDoc(ref, { text: deleteField() }));
  });

  it('R-NOT-06: нова кампанія, членство, бій і 200 нотаток одним пакетом; у чужу кампанію — відмова', async () => {
    const db = as('carol');
    const notes = (b, cid) => {
      for (let i = 1; i <= 200; i++) b.set(doc(db, `campaigns/${cid}/notes/n${i}`), note({ name: `Нотатка ${i}` }));
      return b;
    };
    const b = writeBatch(db);
    b.set(doc(db, 'campaigns/c9'), campaign('carol', 'З копії'));
    b.set(doc(db, 'memberships/c9_carol'), membership('c9', 'carol', 'master'));
    b.set(doc(db, 'campaigns/c9/combat/current'), {
      round: 1, turn: null, participants: {}, out: {}, startedAt: ts, schemaVersion: 1,
    });
    await assertSucceeds(notes(b, 'c9').commit());
    await assertFails(notes(writeBatch(db), 'c1').commit());
  });

  it('R-NOT-07: кампанія з 200 нотатками, боєм і членством майстра видаляється одним пакетом', async () => {
    await seedNotes(200);
    const db = as('alice');
    const b = writeBatch(db);
    for (let i = 1; i <= 200; i++) b.delete(doc(db, `campaigns/c1/notes/n${i}`));
    b.delete(doc(db, 'campaigns/c1/combat/current'));
    b.delete(doc(db, 'memberships/c1_alice'));
    b.delete(doc(db, 'campaigns/c1'));
    await assertSucceeds(b.commit());
  });

  it('R-NOT-08: кампанію видалено, нотатка лишилась — ніхто її не читає', async () => {
    await seedNotes();
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'campaigns/c1')));
    for (const uid of ['alice', 'bob']) {
      await assertFails(getDoc(doc(as(uid), NOTE)));
      await assertFails(getDocs(collection(as(uid), 'campaigns/c1/notes')));
    }
  });
});

describe('Бестіарій гравця (0.9)', () => {
  const fields = (over = {}) => ({
    name: 'Гоблін', hpMax: 7, ac: 15, acNote: 'щит', speed: '6 м', type: 'гуманоїд',
    abilities: ['8', '14', '10', '10', '8', '8'], actions: 'Шабля.\n\nЛук.', ...over,
  });
  const LONGEST = {
    hpFormula: 40, acNote: 100, speed: 100, size: 60, type: 60, alignment: 60, challenge: 60,
    saves: 300, skills: 300, vulnerabilities: 300, resistances: 300, damageImmunities: 300,
    conditionImmunities: 300, senses: 300, languages: 300,
    traits: 5000, actions: 5000, reactions: 5000, legendaryActions: 5000, lair: 5000,
  };
  const longest = () => ({
    name: str(40, 'ж'), hpMax: 999, ac: 999, abilities: Array(6).fill(str(12, 'ж')),
    ...Object.fromEntries(Object.entries(LONGEST).map(([key, max]) => [key, str(max, 'ж')])),
  });

  // Показана картка.
  const card = (over = {}) => ({
    creatureId: 'gob', characterId: 'ch_bob', ownerUid: 'bob', sharedAt: ts, schemaVersion: 1, ...fields(), ...over,
  });
  const CARDS = 'campaigns/c1/sharedCreatures';
  const BOB = `${CARDS}/gob_ch_bob`;
  const seedCard = (path = BOB, data = card()) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), data));

  // Своя істота.
  const mine = (over = {}) => ({ ...fields(), createdAt: ts, updatedAt: ts, schemaVersion: 1, ...over });
  const OWN = 'characters/ch_bob/bestiary';
  const seedOwn = () => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${OWN}/o1`), mine()));

  it('R-SHC-01: майстер показує, оновлює, читає й ховає картку', async () => {
    const db = as('alice');
    await assertSucceeds(setDoc(doc(db, BOB), card()));
    await assertSucceeds(setDoc(doc(db, BOB), card({ ac: 16 })));
    await assertSucceeds(getDocs(collection(db, CARDS)));
    await assertSucceeds(getDocs(query(collection(db, CARDS), where('creatureId', '==', 'gob'))));
    await assertSucceeds(deleteDoc(doc(db, BOB)));
  });
  it('R-SHC-02 (PB-02): гравець читає лише показані йому, і прямим запитом', async () => {
    await seedCard();
    await seedCard(`${CARDS}/gob_ch_eve`, card({ characterId: 'ch_eve', ownerUid: 'eve' }));
    const db = as('bob');
    const own = await assertSucceeds(getDocs(query(collection(db, CARDS),
      where('ownerUid', '==', 'bob'), where('characterId', '==', 'ch_bob'))));
    expect(own.docs.map((d) => d.id)).toEqual(['gob_ch_bob']);
    await assertSucceeds(getDoc(doc(db, BOB)));
    await assertFails(getDoc(doc(db, `${CARDS}/gob_ch_eve`)));
    await assertFails(getDocs(collection(db, CARDS)));
    await assertFails(getDocs(query(collection(db, CARDS), where('ownerUid', '==', 'eve'))));
  });
  it('R-SHC-03: гравець не пише й не видаляє показаних карток', async () => {
    await seedCard();
    const db = as('bob');
    await assertFails(setDoc(doc(db, BOB), card({ ac: 1 })));
    await assertFails(updateDoc(doc(db, BOB), { ac: 1 }));
    await assertFails(deleteDoc(doc(db, BOB)));
    await assertFails(setDoc(doc(db, `${CARDS}/wolf_ch_bob`), card({ creatureId: 'wolf' })));
  });
  it('R-SHC-04: чужий, майстер іншої кампанії й без входу — відмова', async () => {
    await seedCard();
    for (const db of [as('carol'), as('dave'), anon()]) {
      await assertFails(getDoc(doc(db, BOB)));
      await assertFails(getDocs(collection(db, CARDS)));
      await assertFails(setDoc(doc(db, BOB), card()));
      await assertFails(deleteDoc(doc(db, BOB)));
    }
  });
  it('R-SHC-05 (PB-03): копія з нотатками майстра відхиляється, і при зміні теж', async () => {
    const db = as('alice');
    await assertFails(setDoc(doc(db, BOB), card({ notes: 'Ватажок знає, де ключ' })));
    await assertFails(setDoc(doc(db, BOB), card({ notes: '' })));
    await assertSucceeds(setDoc(doc(db, BOB), card()));
    await assertFails(updateDoc(doc(db, BOB), { notes: 'Таємниця' }));
  });
  it('R-SHC-06: лише персонажу цієї кампанії, з правильним власником і ідентифікатором', async () => {
    const db = as('alice');
    await assertFails(setDoc(doc(db, `${CARDS}/gob_ch_carol`), card({ characterId: 'ch_carol', ownerUid: 'carol' })));
    await assertFails(setDoc(doc(db, `${CARDS}/gob_ch_none`), card({ characterId: 'ch_none' })));
    await assertFails(setDoc(doc(db, BOB), card({ ownerUid: 'carol' })));
    await assertFails(setDoc(doc(db, `${CARDS}/x`), card()));
    await assertFails(setDoc(doc(db, BOB), card({ creatureId: 'wolf' })));
  });
  it('R-SHC-07: поля й межі картки, і при зміні теж', async () => {
    const db = as('alice');
    const ref = doc(db, BOB);
    for (const key of ['name', 'creatureId', 'characterId', 'ownerUid', 'sharedAt', 'schemaVersion']) {
      const { [key]: _, ...rest } = card();
      await assertFails(setDoc(ref, rest));
      await assertFails(setDoc(ref, card({ [key]: null })));
    }
    await assertFails(setDoc(ref, card({ foo: 1 })));
    await assertFails(setDoc(ref, card({ name: str(41, 'ж') })));
    await assertFails(setDoc(ref, card({ hpMax: 1000 })));
    await assertFails(setDoc(ref, card({ abilities: ['8'] })));
    await assertSucceeds(setDoc(ref, card(longest())));
    for (const [key, max] of Object.entries(LONGEST)) {
      await assertFails(updateDoc(ref, { [key]: str(max + 1, 'ж') }));
    }
  });
  it('R-SHC-08: прибирання гравця скидає його картки тим самим пакетом', async () => {
    await seedCard();
    const db = as('alice');
    const b = removeBobBatch(db);
    b.delete(doc(db, BOB));
    await assertSucceeds(b.commit());
  });
  it('R-SHC-09: пакет, у якому одного гравця вже прибрано, відхиляється весь', async () => {
    const db = as('alice');
    const b = writeBatch(db);
    b.set(doc(db, BOB), card());
    b.set(doc(db, `${CARDS}/gob_ch_carol`), card({ characterId: 'ch_carol', ownerUid: 'carol' }));
    await assertFails(b.commit());
    await env.withSecurityRulesDisabled(async (ctx) => expect((await getDoc(doc(ctx.firestore(), BOB))).exists()).toBe(false));
  });

  it('R-PBS-01: власник створює, читає, змінює й видаляє свою істоту; персонаж у кампанії й без неї', async () => {
    const db = as('bob');
    for (const id of ['ch_bob', 'ch_bob2']) {
      const ref = doc(db, `characters/${id}/bestiary/o1`);
      await assertSucceeds(setDoc(ref, mine()));
      await assertSucceeds(getDocs(collection(db, `characters/${id}/bestiary`)));
      await assertSucceeds(setDoc(ref, mine({ ac: 11 })));
      await assertSucceeds(deleteDoc(ref));
    }
  });
  it('R-PBS-02 (PB-11): майстер, чужий і без входу не читають і не пишуть', async () => {
    await seedOwn();
    for (const db of [as('alice'), as('carol'), anon()]) {
      await assertFails(getDoc(doc(db, `${OWN}/o1`)));
      await assertFails(getDocs(collection(db, OWN)));
      await assertFails(setDoc(doc(db, `${OWN}/o2`), mine()));
      await assertFails(updateDoc(doc(db, `${OWN}/o1`), { ac: 1 }));
      await assertFails(deleteDoc(doc(db, `${OWN}/o1`)));
    }
  });
  it('R-PBS-03: поля й межі, без нотаток майстра', async () => {
    const db = as('bob');
    const ref = doc(db, `${OWN}/o1`);
    for (const bad of [{ notes: 'x' }, { foo: 1 }, { name: '' }, { name: str(41, 'ж') }, { ac: -1 }, { createdAt: 'x' }]) {
      await assertFails(setDoc(ref, mine(bad)));
    }
    await assertSucceeds(setDoc(ref, mine({ ...longest() })));
    for (const [key, max] of Object.entries(LONGEST)) {
      await assertFails(updateDoc(ref, { [key]: str(max + 1, 'ж') }));
    }
    await assertFails(updateDoc(ref, { notes: 'x' }));
    for (const key of ['name', 'createdAt', 'updatedAt', 'schemaVersion']) await assertFails(updateDoc(ref, { [key]: deleteField() }));
  });
  it('R-PBS-04 (PB-10, 12): новий персонаж і 50 найдовших істот — одним пакетом', async () => {
    const db = as('carol');
    const b = newCharBatch(db);
    for (let i = 0; i < 50; i++) b.set(doc(db, `characters/ch_new/bestiary/o${i}`), mine(longest()));
    await assertSucceeds(b.commit());
  });
  it('R-PBS-05: істоту неіснуючого персонажа створити не можна', async () => {
    await assertFails(setDoc(doc(as('bob'), 'characters/ch_none/bestiary/o1'), mine()));
  });
  it('R-PBS-06 (PB-13): персонаж без кампанії видаляється разом з істотами', async () => {
    const db = as('bob');
    const b = writeBatch(db);
    for (let i = 0; i < 50; i++) await setDoc(doc(db, `characters/ch_bob2/bestiary/o${i}`), mine());
    for (let i = 0; i < 50; i++) b.delete(doc(db, `characters/ch_bob2/bestiary/o${i}`));
    b.delete(doc(db, 'characters/ch_bob2/sheet/public'));
    b.delete(doc(db, 'characters/ch_bob2/sheet/private'));
    b.delete(doc(db, 'characters/ch_bob2'));
    b.delete(doc(db, `characterCodes/${CODES.ch_bob2}`));
    await assertSucceeds(b.commit());
  });
});

describe('Пізніші версії', () => {
  it('R-FUT-01: журнал закритий', async () => {
    const db = as('alice');
    await assertFails(setDoc(doc(db, 'campaigns/c1/log/l1'), { text: 'Запис' }));
  });
});
