// Helpers for the Firebase Auth emulator (project demo-callofdungeons).
import type { APIRequestContext } from '@playwright/test';

const AUTH = 'http://localhost:9099/emulator/v1/projects/demo-callofdungeons';

export function uniqueEmail(tag: string) {
  return `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Password of every test account. */
export const PASSWORD = 'Підземелля-10';

const ACCOUNTS = 'http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts';

/** New account on the Auth emulator, as another device would make it; the profile is not created. */
export async function createAccount(request: APIRequestContext, email: string, password = PASSWORD) {
  const res = await request.post(`${ACCOUNTS}:signUp?key=demo-api-key`, { data: { email, password, returnSecureToken: true } });
  if (!res.ok()) throw new Error(`createAccount: ${res.status()} ${await res.text()}`);
  return ((await res.json()) as { localId: string }).localId;
}

/** Accounts with this email on the emulator, with the ways each one signs in. */
export async function accountsOf(request: APIRequestContext, email: string) {
  const res = await request.post(`${ACCOUNTS.replace('/accounts', '/projects/demo-callofdungeons/accounts')}:lookup`, {
    headers: { Authorization: 'Bearer owner' },
    data: { email: [email] },
  });
  if (!res.ok()) throw new Error(`accountsOf: ${res.status()} ${await res.text()}`);
  const { users = [] } = (await res.json()) as { users?: { localId: string; providerUserInfo?: { providerId: string }[] }[] };
  return users.map((u) => ({ uid: u.localId, providers: (u.providerUserInfo ?? []).map((p) => p.providerId).sort() }));
}

/** Letters «new password» the emulator has made for this email. */
export async function resetLetters(request: APIRequestContext, email: string) {
  const res = await request.get(`${AUTH}/oobCodes`);
  const { oobCodes } = (await res.json()) as { oobCodes: { email: string; oobCode: string; requestType: string }[] };
  return oobCodes.filter((c) => c.email === email && c.requestType === 'PASSWORD_RESET');
}

/** Sets the password from the letter, as Firebase's own page does. */
export async function resetPassword(request: APIRequestContext, oobCode: string, newPassword: string) {
  const res = await request.post(`${ACCOUNTS}:resetPassword?key=demo-api-key`, { data: { oobCode, newPassword } });
  if (!res.ok()) throw new Error(`resetPassword: ${res.status()} ${await res.text()}`);
}

/** Fills the sign-in form and presses «Увійти»; does not wait for the answer. */
export async function fillSignIn(page: import('@playwright/test').Page, email: string, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Пошта').fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Увійти', exact: true }).click();
}

/** Signs in with the password; ends on «Персонажі». Also a second device of the same account. */
export async function signIn(page: import('@playwright/test').Page, email: string, password = PASSWORD) {
  await fillSignIn(page, email, password);
  await page.waitForURL(/\/characters$/);
}

const FIRESTORE = 'http://localhost:8080/v1/projects/demo-callofdungeons/databases/(default)/documents';

/** New account with a profile named `name`, signed in on this page; ends on «Персонажі». */
export async function signUp(page: import('@playwright/test').Page, request: APIRequestContext, _baseURL: string, name: string) {
  const email = uniqueEmail('user');
  const uid = await createAccount(request, email);
  await writeDoc(request, `users/${uid}`, { displayName: name, email, createdAt: new Date(), schemaVersion: 1 });
  await signIn(page, email);
  return email;
}

/** Reads a document on the emulator as admin (bypasses rules); null if missing. */
export async function readDoc(request: APIRequestContext, path: string) {
  const res = await request.get(`${FIRESTORE}/${path}`, { headers: { Authorization: 'Bearer owner' } });
  if (res.status() === 404) return null;
  return (await res.json()) as { fields: Record<string, unknown> };
}

export type Plain = null | boolean | number | string | Date | Plain[] | { [key: string]: Plain };

function toValue(v: Plain): unknown {
  if (v === null) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
}

/**
 * Writes a document on the emulator as admin (bypasses rules): stands in for
 * another person's device (a player) in master tests. `mask` updates only
 * those fields.
 */
export async function writeDoc(request: APIRequestContext, path: string, data: Record<string, Plain>, mask?: string[]) {
  const params = mask ? '?' + mask.map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join('&') : '';
  const res = await request.patch(`${FIRESTORE}/${path}${params}`, {
    headers: { Authorization: 'Bearer owner' },
    data: { fields: Object.fromEntries(Object.entries(data).map(([k, x]) => [k, toValue(x)])) },
  });
  if (!res.ok()) throw new Error(`writeDoc ${path}: ${res.status()} ${await res.text()}`);
}

/** Deletes a document on the emulator as admin (bypasses rules): another person's device. */
export async function deleteDoc(request: APIRequestContext, path: string) {
  const res = await request.delete(`${FIRESTORE}/${path}`, { headers: { Authorization: 'Bearer owner' } });
  if (!res.ok()) throw new Error(`deleteDoc ${path}: ${res.status()} ${await res.text()}`);
}

/**
 * Unique document id for one test run: the phone and tablet projects share
 * one emulator and run in parallel, so fixed ids would collide.
 */
export function uniqueId(tag: string) {
  return `${tag}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A random character code (stored form, no dash) for one test run. */
export function uniqueCode() {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
}

/** The code as the app shows it: `N4RX-K7QM`. */
export const shownCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/**
 * Waits until the service worker has cached the app shell and controls the
 * page, so the next launch works offline. If the worker activated without
 * taking over this page, one reload hands the page to it.
 */
export async function waitForServiceWorker(page: import('@playwright/test').Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  const controlled = () => page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 5000 });
  try {
    await controlled();
  } catch {
    await page.reload();
    await controlled();
  }
}

/**
 * Stands in for Google Identity Services: the next pages get a fake
 * `window.google` whose button («Google (тест)») signs in as `email` on the
 * Auth emulator, which accepts an unsigned ID token.
 */
export async function fakeGoogle(page: import('@playwright/test').Page, email: string, name = 'Гугл Тест') {
  await page.addInitScript(
    ({ email, name }) => {
      const token = JSON.stringify({ sub: `google-${email}`, email, email_verified: true, name });
      let callback: ((r: { credential?: string }) => void) | null = null;
      (window as unknown as { google: unknown }).google = {
        accounts: {
          id: {
            initialize(o: { callback: (r: { credential?: string }) => void }) {
              callback = o.callback;
            },
            renderButton(parent: HTMLElement, o: { click_listener?: () => void }) {
              const b = document.createElement('button');
              b.type = 'button';
              b.textContent = 'Google (тест)';
              b.onclick = () => {
                o.click_listener?.();
                callback?.({ credential: token });
              };
              parent.appendChild(b);
            },
          },
        },
      };
    },
    { email, name },
  );
}
