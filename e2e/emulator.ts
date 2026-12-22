// Helpers for the Firebase Auth emulator (project demo-callofdungeons).
import type { APIRequestContext } from '@playwright/test';

const AUTH = 'http://localhost:9099/emulator/v1/projects/demo-callofdungeons';

export function uniqueEmail(tag: string) {
  return `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/**
 * Sign-in link for `email` as the app would receive it (latest code): the
 * app's continue URL (with `email`, 0.1.1) plus the link's parameters.
 * `withEmail: false` drops the email, as in links sent before 0.1.1.
 */
export async function signInLink(
  request: APIRequestContext,
  baseURL: string,
  email: string,
  { withEmail = true }: { withEmail?: boolean } = {},
) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const res = await request.get(`${AUTH}/oobCodes`);
    const { oobCodes } = (await res.json()) as {
      oobCodes: { email: string; oobCode: string; requestType: string; oobLink: string }[];
    };
    const code = oobCodes.filter((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN').at(-1);
    if (code) {
      const params = `apiKey=demo-api-key&oobCode=${code.oobCode}&mode=signIn&lang=uk`;
      const continueUrl = new URL(code.oobLink).searchParams.get('continueUrl');
      if (withEmail && continueUrl?.includes('?')) return `${continueUrl}&${params}`;
      return `${baseURL}/login?${params}`;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No sign-in link for ${email}`);
}

/**
 * Opens a sign-in link and confirms «Увійти як …» (0.2.1, decision 77): the
 * code is spent only on «Увійти».
 */
export async function openSignInLink(page: import('@playwright/test').Page, link: string) {
  await page.goto(link);
  await page.getByRole('heading', { level: 1, name: /^Увійти як / }).waitFor();
  await page.getByRole('button', { name: 'Увійти', exact: true }).click();
}

const FIRESTORE = 'http://localhost:8080/v1/projects/demo-callofdungeons/databases/(default)/documents';

/** New account through the email link and «Як вас звати?»; ends on «Персонажі». */
export async function signUp(page: import('@playwright/test').Page, request: APIRequestContext, baseURL: string, name: string) {
  const email = uniqueEmail('user');
  await page.goto('/login');
  await page.getByLabel('Пошта').fill(email);
  await page.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await page.getByRole('heading', { level: 1, name: 'Перевірте пошту' }).waitFor();
  await openSignInLink(page, await signInLink(request, baseURL, email));
  await page.getByRole('textbox', { name: 'Як вас звати?' }).fill(name);
  await page.getByRole('button', { name: 'Далі' }).click();
  await page.waitForURL(/\/characters$/);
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
