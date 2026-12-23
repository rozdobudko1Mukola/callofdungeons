// Clean start (0.10, decision 258): scripts/clean-start.mjs on the Auth and
// Firestore emulators. CS-08…CS-12 (devices) are in e2e/cleanStart.spec.ts.
// Run: npm test. The emulator project is emptied, so this file cleans up after itself.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ACCOUNTS_RUN_NAME,
  CONFIRM_WORD,
  contextFrom,
  emulatorContext,
  lastAccountsRunOf,
  LIVE_PROJECT,
  main,
  run,
  Stop,
} from '../scripts/clean-start.mjs';

const PROJECT = 'demo-callofdungeons';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? 'localhost:9099';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080';
const AUTH = `http://${authHost}`;
const DOCS = `http://${firestoreHost}/v1/projects/${PROJECT}/databases/(default)/documents`;
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

const ago = (minutes) => new Date(Date.now() - minutes * 60_000);
const context = (more = {}) =>
  emulatorContext({ authHost, firestoreHost, lastAccountsRun: async () => ago(71), ...more });

async function ok(res) {
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}
const createAccount = (n) =>
  fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `person${n}@example.com`, password: 'password-1' }),
  }).then(ok);
const write = (path) =>
  fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ fields: { name: { stringValue: 'Нір' } } }) }).then(ok);

// Counted by the emulators' own means, not by the script's.
const accountCount = async () =>
  (await ok(await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:query`, { method: 'POST', headers: owner, body: '{}' }))).userInfo?.length ?? 0;
async function documentCount() {
  const count = async (parent) => {
    const { collectionIds = [] } = await ok(await fetch(`${DOCS}${parent}:listCollectionIds`, { method: 'POST', headers: owner, body: '{}' }));
    let n = 0;
    for (const id of collectionIds) {
      const { documents = [] } = await ok(await fetch(`${DOCS}${parent}/${id}?pageSize=300&showMissing=true&mask.fieldPaths=name`, { headers: owner }));
      for (const d of documents) {
        if (d.createTime) n += 1;
        n += await count(d.name.split('/documents')[1]);
      }
    }
    return n;
  };
  return count('');
}
async function empty() {
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE', headers: owner });
  await fetch(`http://${firestoreHost}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE', headers: owner });
}

/** Every place of docs/data/collections.md where a document can stand. */
const GAME = [
  'users/u1', 'users/u2', 'users/u3', 'users/u1/bestiary/goblin',
  'characters/c1', 'characters/c1/sheet/public', 'characters/c1/sheet/private', 'characters/c1/bestiary/owl',
  'characters/c2', 'characters/c2/sheet/public', 'characters/c2/appliedConditions/a1',
  'characterCodes/N4RXK7QM', 'characterCodes/ABCDEFGH',
  'campaigns/g1', 'campaigns/g1/combat/current', 'campaigns/g1/notes/n1', 'campaigns/g1/sharedCreatures/goblin_c1',
  'memberships/g1_u1', 'memberships/g1_u2',
];
/** Without a parent: docs/data/risks.md, 26 and 28. */
const ORPHANS = ['campaigns/gone/notes/n1', 'campaigns/gone/notes/n2', 'characters/gone/appliedConditions/a1'];

beforeEach(empty);
afterAll(empty);

describe('clean start on the emulators', () => {
  it('CS-01 / 3 accounts, characters, a campaign with everything in it / accounts, then data / 0 accounts, 0 documents', async () => {
    await Promise.all([1, 2, 3].map(createAccount));
    await Promise.all(GAME.map(write));
    expect(await documentCount()).toBe(GAME.length);

    const accounts = await run(context(), 'accounts', CONFIRM_WORD);
    expect(accounts[0]).toBe('Видалено акаунтів: 3');
    expect(await accountCount()).toBe(0);
    expect(await documentCount()).toBe(GAME.length);

    const data = await run(context(), 'data', CONFIRM_WORD);
    expect(data).toEqual([
      `Видалено документів: ${GAME.length}`,
      'Лишилося акаунтів: 0',
      'Лишилося кореневих колекцій: 0',
      'Готово: проєкт порожній. Можна створювати акаунти.',
    ]);
    expect(await documentCount()).toBe(0);
  });

  it('CS-02 / notes and applied states without a campaign / data / deleted too', async () => {
    await Promise.all(ORPHANS.map(write));
    expect(await documentCount()).toBe(3);
    expect((await run(context(), 'data', CONFIRM_WORD))[0]).toBe('Видалено документів: 3');
    expect(await documentCount()).toBe(0);
  });

  it.each(['', undefined, 'видалити все', 'ВИДАЛИТИ', 'ВИДАЛИТИ ВСЕ ', 'ВИДАЛИТИ  ВСЕ'])(
    'CS-03 / data exists / the word is %j / stops, nothing is deleted',
    async (word) => {
      await createAccount(1);
      await write('users/u1');
      for (const step of ['accounts', 'data']) await expect(run(context(), step, word)).rejects.toThrow('нічого не видалено');
      expect(await accountCount()).toBe(1);
      expect(await documentCount()).toBe(1);
    },
  );

  it('CS-04 / an account exists / data / refuses, nothing is deleted', async () => {
    await createAccount(1);
    await write('users/u1');
    await expect(run(context(), 'data', CONFIRM_WORD)).rejects.toThrow('Є хоча б один акаунт');
    expect(await accountCount()).toBe(1);
    expect(await documentCount()).toBe(1);
  });

  it('CS-05 / accounts ran 10 minutes ago, or never / data / refuses and says how long to wait', async () => {
    await write('users/u1');
    const now = () => 1_800_000_000_000;
    const after = (minutes) => run(context({ now, lastAccountsRun: async () => new Date(now() - minutes * 60_000) }), 'data', CONFIRM_WORD);
    await expect(after(10)).rejects.toThrow('Зачекайте ще 60 хв.');
    await expect(after(69.5)).rejects.toThrow('Зачекайте ще 1 хв.');
    await expect(run(context({ lastAccountsRun: async () => null }), 'data', CONFIRM_WORD)).rejects.toThrow('Спершу запустіть його');
    expect(await documentCount()).toBe(1);
    await after(70);
    expect(await documentCount()).toBe(0);
  });

  it('CS-06 / data stops midway / run again / the rest is deleted, 0 documents', async () => {
    await Promise.all(Array.from({ length: 450 }, (_, i) => write(`campaigns/g1/notes/n${i}`)));
    let commits = 0;
    const broken = (url, init) => (String(url).endsWith(':commit') && ++commits > 1 ? Promise.reject(new TypeError('fetch failed')) : fetch(url, init));
    const ctx = context({ fetch: broken });
    await expect(run(ctx, 'data', CONFIRM_WORD)).rejects.toThrow('Запустіть цей крок ще раз');
    expect(ctx.deleted).toBe(200);
    expect((await run(context(), 'data', CONFIRM_WORD))[0]).toBe('Видалено документів: 250');
    expect(await documentCount()).toBe(0);
  });

  it('CS-06 / accounts stops midway / run again / the rest is deleted', async () => {
    await Promise.all([1, 2].map(createAccount));
    const broken = (url, init) => (String(url).endsWith(':batchDelete') ? Promise.reject(new TypeError('fetch failed')) : fetch(url, init));
    await expect(run(context({ fetch: broken }), 'accounts', CONFIRM_WORD)).rejects.toThrow(Stop);
    expect((await run(context(), 'accounts', CONFIRM_WORD))[0]).toBe('Видалено акаунтів: 2');
    expect(await accountCount()).toBe(0);
  });

  it('CS-07 / an empty project / both steps / success, zero counts', async () => {
    expect((await run(context(), 'accounts', CONFIRM_WORD))[0]).toBe('Видалено акаунтів: 0');
    expect(await run(context(), 'data', CONFIRM_WORD)).toEqual(
      expect.arrayContaining(['Видалено документів: 0', 'Лишилося акаунтів: 0', 'Лишилося кореневих колекцій: 0']),
    );
  });
});

describe('clean start: refusals and the public log', () => {
  const answer = (status, body = {}) => async () => new Response(JSON.stringify(body), { status });

  it('no role / the text names the role; the daily limit / the text says tomorrow', async () => {
    await expect(run(context({ fetch: answer(403) }), 'accounts', CONFIRM_WORD)).rejects.toThrow('roles/firebaseauth.admin');
    const only = (part, reply) => (url, init) => (String(url).endsWith(part) ? reply() : fetch(url, init));
    await expect(run(context({ fetch: only(':runQuery', answer(403)) }), 'data', CONFIRM_WORD)).rejects.toThrow('roles/datastore.user');
    await write('users/u1');
    await expect(run(context({ fetch: only(':commit', answer(429)) }), 'data', CONFIRM_WORD)).rejects.toThrow('ще раз завтра');
  });

  it('the summary has counts only: no email, name or id, also after an error', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'clean-start-'));
    const GITHUB_STEP_SUMMARY = join(dir, 'summary.md');
    const env = { FIREBASE_AUTH_EMULATOR_HOST: authHost, FIRESTORE_EMULATOR_HOST: firestoreHost, GITHUB_STEP_SUMMARY };
    const printed = [];
    const print = (line) => printed.push(line);
    try {
      const { localId } = await createAccount(1);
      await write('users/u1');
      expect(await main({ ...env, STEP: 'data', CONFIRM: CONFIRM_WORD }, print)).toBe(false);
      expect(await main({ ...env, STEP: 'accounts', CONFIRM: 'так' }, print)).toBe(false);
      expect(await main({ ...env, STEP: 'accounts', CONFIRM: CONFIRM_WORD }, print)).toBe(true);
      expect(await main({ ...env, STEP: 'data', CONFIRM: CONFIRM_WORD, LAST_ACCOUNTS_RUN: ago(75).toISOString() }, print)).toBe(true);
      const all = printed.join('\n') + readFileSync(GITHUB_STEP_SUMMARY, 'utf8');
      expect(all).toContain('Видалено акаунтів: 1');
      expect(all).toContain('Видалено документів: 1');
      expect(all).not.toMatch(new RegExp(`${localId}|person1|@|Нір|u1`));
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('the live project: only inside the workflow started by hand, with its own service account', () => {
    expect(LIVE_PROJECT).toBe('callofdungeons');
    expect(() => contextFrom({})).toThrow('вручну в GitHub Actions');
    expect(() => contextFrom({ GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'push' })).toThrow('вручну в GitHub Actions');
    // One emulator of the two: never half on the live project.
    expect(() => contextFrom({ FIRESTORE_EMULATOR_HOST: firestoreHost })).toThrow('обидва емулятори');
    const live = { GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch' };
    expect(() => contextFrom(live)).toThrow('Немає секрету');
    const other = JSON.stringify({ client_email: 'a@b', private_key: 'k', project_id: 'other' });
    expect(() => contextFrom({ ...live, SERVICE_ACCOUNT: other })).toThrow('з іншого проєкту');
    // The emulators win over everything else and never get the live project.
    expect(contextFrom({ ...live, FIREBASE_AUTH_EMULATOR_HOST: authHost, FIRESTORE_EMULATOR_HOST: firestoreHost }).project).toBe(PROJECT);
  });

  it('the last «accounts» run: only a successful one with this name, the newest end', () => {
    const at = (h) => `2026-12-24T${h}:00:00Z`;
    const ran = (display_title, conclusion, updated_at) => ({ display_title, conclusion, updated_at });
    expect(
      lastAccountsRunOf([
        ran('Чистий старт: data', 'success', at('15')),
        ran(ACCOUNTS_RUN_NAME, 'failure', at('14')),
        ran(ACCOUNTS_RUN_NAME, 'success', at('12')),
        ran(ACCOUNTS_RUN_NAME, 'success', at('13')),
      ]),
    ).toEqual(new Date(at('13')));
    expect(lastAccountsRunOf([])).toBeNull();
  });

  it('the workflow: by hand only, on main, the run name the script looks for', () => {
    const yml = readFileSync(new URL('../.github/workflows/clean-start.yml', import.meta.url), 'utf8');
    const triggers = yml.slice(yml.indexOf('\non:'), yml.indexOf('\npermissions:'));
    expect(triggers.match(/^ {2}\S+/gm)).toEqual(['  workflow_dispatch:']);
    expect(yml).toContain(`run-name: '${ACCOUNTS_RUN_NAME.replace('accounts', '${{ inputs.step }}')}'`);
    expect(yml).toContain("if: github.ref == 'refs/heads/main'");
    // Inputs never stand inside a command.
    expect(yml.slice(yml.indexOf('run: node'))).not.toContain('${{');
  });
});
