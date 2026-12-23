// Clean start (0.10, decision 258; docs/spec/tech.md, «Чистий старт»): deletes
// every account, then every document of the database. Nothing can be restored.
//
// Only the owner runs it on the live project, by hand: the workflow «Чистий
// старт» (.github/workflows/clean-start.yml). Everywhere else it works with
// the emulators only. It is removed from the repository after that run.
//
//   node scripts/clean-start.mjs   with STEP=accounts|data and CONFIRM=<word>
//
// The repository is public, and so are the logs: counts only, never a name,
// an email, an id or an answer of the server.

import { createSign } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

/** The live project. Fixed here: no input and no variable can point the script at another one. */
export const LIVE_PROJECT = 'callofdungeons';
/** Emulator projects start with `demo-`: Firebase never sends them to the network. */
export const EMULATOR_PROJECT = 'demo-callofdungeons';
export const CONFIRM_WORD = 'ВИДАЛИТИ ВСЕ';
export const STEPS = ['accounts', 'data'];
/** A sign-in token lives up to an hour after its account is deleted; ten minutes to spare. */
export const WAIT_MINUTES = 70;
/** The run name in the workflow starts with it: this is how «data» finds the last «accounts». */
export const ACCOUNTS_RUN_NAME = 'Чистий старт: accounts';

const WORKFLOW = 'clean-start.yml';
const ACCOUNTS_PAGE = 1000;
const DOCS_PAGE = 200;

export const ROLES = {
  accounts: 'Firebase Authentication Admin (roles/firebaseauth.admin)',
  data: 'Cloud Datastore User (roles/datastore.user)',
};

/** A refusal or a failure with a text for the owner. */
export class Stop extends Error {}

// ---------- requests ----------

/** Errors carry the status only: the body may name an account or a document. */
async function call(ctx, service, url, body) {
  const maxTries = 4;
  for (let attempt = 1; ; attempt++) {
    let res = null;
    try {
      res = await ctx.fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${await ctx.token()}`, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
      });
    } catch {
      // No connection: tried again below.
    }
    if (res?.ok) return res.json();
    const status = res?.status ?? 0;
    if (status === 401 || status === 403) {
      throw new Stop(
        `Немає доступу (${status}). Сервісному акаунту потрібна роль «${ROLES[service]}». Нічого більше не видалено: додайте роль і запустіть цей крок ще раз.`,
      );
    }
    if (status === 429 && service === 'data') {
      throw new Stop(
        'Вичерпано денний ліміт безкоштовного тарифу (20 тисяч видалень на день). Запустіть крок «data» ще раз завтра: він видалить решту.',
      );
    }
    const temporary = status === 0 || status === 409 || status === 429 || status >= 500;
    if (!temporary || attempt === maxTries) {
      throw new Stop(`Запит не вдався (${status || 'немає зв\'язку'}). Запустіть цей крок ще раз: він видалить решту.`);
    }
    await sleep(ctx.retryDelay * 2 ** attempt);
  }
}

// ---------- accounts ----------

const accountsUrl = (ctx, action) => `${ctx.authBase}/v1/projects/${ctx.project}/accounts:${action}`;

async function accountPage(ctx, size) {
  const { users = [] } = await call(ctx, 'accounts', `${accountsUrl(ctx, 'batchGet')}?maxResults=${size}`);
  return users.map((u) => u.localId);
}

/** Deletes every account; returns how many. */
export async function deleteAccounts(ctx) {
  for (;;) {
    const localIds = await accountPage(ctx, ACCOUNTS_PAGE);
    if (localIds.length === 0) return ctx.deleted;
    const { errors = [] } = await call(ctx, 'accounts', accountsUrl(ctx, 'batchDelete'), { localIds, force: true });
    ctx.deleted += localIds.length - errors.length;
    // Nothing moves: stop instead of asking for the same page for ever.
    if (errors.length === localIds.length) throw new Stop('Акаунти не видаляються. Запустіть цей крок ще раз.');
  }
}

// ---------- data ----------

/** Any document of the base, at any depth, also under a parent that does not exist. */
async function documentPage(ctx, size) {
  const rows = await call(ctx, 'data', `${ctx.firestoreBase}/v1/${ctx.documents}:runQuery`, {
    structuredQuery: {
      select: { fields: [{ fieldPath: '__name__' }] },
      from: [{ allDescendants: true }],
      limit: size,
    },
  });
  return rows.flatMap((r) => (r.document ? [r.document.name] : []));
}

async function rootCollections(ctx) {
  const { collectionIds = [] } = await call(ctx, 'data', `${ctx.firestoreBase}/v1/${ctx.documents}:listCollectionIds`, {
    pageSize: 100,
  });
  return collectionIds.length;
}

/**
 * Deletes every document; returns how many. Refuses while an account exists or
 * too soon after the accounts: an open app could write its documents again.
 */
export async function deleteData(ctx) {
  if ((await accountPage(ctx, 1)).length > 0) {
    throw new Stop('Є хоча б один акаунт, тож дані не видалено. Спершу запустіть крок «accounts», потім зачекайте 70 хвилин.');
  }
  const last = await ctx.lastAccountsRun();
  if (!last) {
    throw new Stop('Не знайдено успішного запуску кроку «accounts», тож дані не видалено. Спершу запустіть його.');
  }
  const left = Math.ceil(WAIT_MINUTES - (ctx.now() - last.getTime()) / 60_000);
  if (left > 0) {
    throw new Stop(`Після кроку «accounts» має минути ${WAIT_MINUTES} хвилин, тож дані не видалено. Зачекайте ще ${left} хв.`);
  }
  for (;;) {
    const names = await documentPage(ctx, DOCS_PAGE);
    if (names.length === 0) break;
    // One commit deletes the whole page or nothing.
    await call(ctx, 'data', `${ctx.firestoreBase}/v1/${ctx.documents}:commit`, {
      writes: names.map((name) => ({ delete: name })),
    });
    ctx.deleted += names.length;
  }
  return ctx.deleted;
}

/** After «data»: what is left in the project. */
export async function countLeft(ctx) {
  const [accounts, collections] = [(await accountPage(ctx, ACCOUNTS_PAGE)).length, await rootCollections(ctx)];
  return { accounts, collections };
}

// ---------- one step ----------

/** Runs a step and returns the lines of the summary. Throws `Stop` with a text for the owner. */
export async function run(ctx, step, confirm) {
  if (confirm !== CONFIRM_WORD) {
    throw new Stop(`Слово-підтвердження не збіглося, нічого не видалено. Треба точно: ${CONFIRM_WORD}`);
  }
  if (!STEPS.includes(step)) throw new Stop('Невідомий крок, нічого не видалено. Є «accounts» і «data».');
  ctx.deleted = 0;
  if (step === 'accounts') {
    const deleted = await deleteAccounts(ctx);
    return [
      `Видалено акаунтів: ${deleted}`,
      'Лишилося акаунтів: 0',
      `Далі: зачекайте ${WAIT_MINUTES} хвилин, ніхто не входить. Потім запустіть крок «data».`,
    ];
  }
  const deleted = await deleteData(ctx);
  const left = await countLeft(ctx);
  const lines = [
    `Видалено документів: ${deleted}`,
    `Лишилося акаунтів: ${left.accounts}`,
    `Лишилося кореневих колекцій: ${left.collections}`,
  ];
  if (left.accounts > 0 || left.collections > 0) {
    throw new Stop([...lines, 'Під час видалення хтось увійшов або записав дані. Запустіть обидва кроки ще раз.'].join('\n'));
  }
  return [...lines, 'Готово: проєкт порожній. Можна створювати акаунти.'];
}

// ---------- where it works ----------

export function emulatorContext({ authHost, firestoreHost, lastAccountsRun, now = Date.now, fetch = globalThis.fetch }) {
  return {
    project: EMULATOR_PROJECT,
    authBase: `http://${authHost}/identitytoolkit.googleapis.com`,
    firestoreBase: `http://${firestoreHost}`,
    documents: `projects/${EMULATOR_PROJECT}/databases/(default)/documents`,
    token: async () => 'owner',
    lastAccountsRun,
    now,
    fetch,
    retryDelay: 1,
    deleted: 0,
  };
}

/** Access token of the service account (RFC 7523), renewed before its hour ends. */
function serviceAccountToken(json) {
  let account;
  try {
    account = JSON.parse(json);
  } catch {
    account = null;
  }
  if (!account?.client_email || !account.private_key) throw new Stop('Немає секрету сервісного акаунта, нічого не видалено.');
  if (account.project_id !== LIVE_PROJECT) throw new Stop('Сервісний акаунт з іншого проєкту, нічого не видалено.');
  const encode = (part) => Buffer.from(JSON.stringify(part)).toString('base64url');
  let current = null;
  return async () => {
    const now = Math.floor(Date.now() / 1000);
    if (current && current.until > now) return current.token;
    const claim = {
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    };
    const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claim)}`;
    const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url')}`;
    const res = await fetch(claim.aud, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    if (!res.ok) throw new Stop(`Сервісний акаунт не ввійшов (${res.status}). Запустіть цей крок ще раз.`);
    const { access_token, expires_in } = await res.json();
    current = { token: access_token, until: now + expires_in - 300 };
    return current.token;
  };
}

/** When the last successful «accounts» run of the workflow ended; null if there was none. */
export function lastAccountsRunOf(runs) {
  const ends = runs
    .filter((r) => r.conclusion === 'success' && r.display_title === ACCOUNTS_RUN_NAME)
    .map((r) => Date.parse(r.updated_at));
  return ends.length > 0 ? new Date(Math.max(...ends)) : null;
}

function liveContext(env) {
  const token = serviceAccountToken(env.SERVICE_ACCOUNT ?? '');
  return {
    project: LIVE_PROJECT,
    authBase: 'https://identitytoolkit.googleapis.com',
    firestoreBase: 'https://firestore.googleapis.com',
    documents: `projects/${LIVE_PROJECT}/databases/(default)/documents`,
    token,
    now: Date.now,
    fetch: globalThis.fetch,
    retryDelay: 1000,
    deleted: 0,
    async lastAccountsRun() {
      const res = await fetch(
        `https://api.github.com/repos/${env.GITHUB_REPOSITORY}/actions/workflows/${WORKFLOW}/runs?status=success&per_page=100`,
        { headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' } },
      );
      if (!res.ok) throw new Stop(`Не вдалося прочитати попередні запуски (${res.status}), дані не видалено. Запустіть крок ще раз.`);
      return lastAccountsRunOf((await res.json()).workflow_runs);
    },
  };
}

/**
 * The emulators when both addresses are set; the live project only inside the
 * workflow. One address without the other is a mistake, not a half-live run.
 */
export function contextFrom(env) {
  const authHost = env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreHost = env.FIRESTORE_EMULATOR_HOST;
  if (authHost && firestoreHost) {
    const at = env.LAST_ACCOUNTS_RUN ? new Date(env.LAST_ACCOUNTS_RUN) : null;
    return emulatorContext({ authHost, firestoreHost, lastAccountsRun: async () => at });
  }
  if (authHost || firestoreHost) throw new Stop('Потрібні обидва емулятори, Auth і Firestore. Нічого не видалено.');
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch') {
    throw new Stop('На справжньому проєкті це запускає лише власник, вручну в GitHub Actions. Нічого не видалено.');
  }
  return liveContext(env);
}

export async function main(env, print = console.log) {
  let ctx = null;
  let lines;
  let ok = false;
  try {
    // The word first: a wrong one stops before any request.
    if (env.CONFIRM !== CONFIRM_WORD) await run({}, env.STEP, env.CONFIRM);
    ctx = contextFrom(env);
    lines = await run(ctx, env.STEP, env.CONFIRM);
    ok = true;
  } catch (e) {
    // An unknown error may quote the data: only its kind is shown.
    lines = [e instanceof Stop ? e.message : `Неочікувана помилка (${e?.name ?? 'Error'}). Запустіть цей крок ще раз.`];
    if (ctx?.deleted > 0) lines.push(`До зупинки видалено: ${ctx.deleted}`);
  }
  const text = lines.join('\n');
  print(text);
  if (env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, `### ${ok ? 'Виконано' : 'Зупинено'}\n\n${text.split('\n').map((l) => `- ${l}`).join('\n')}\n`);
  }
  return ok;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = (await main(process.env)) ? 0 : 1;
}
