// Helpers for the Firebase Auth emulator (project demo-callofdungeons).
import type { APIRequestContext } from '@playwright/test';

const AUTH = 'http://localhost:9099/emulator/v1/projects/demo-callofdungeons';

export function uniqueEmail(tag: string) {
  return `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Sign-in link for `email` as the app would receive it (latest code). */
export async function signInLink(request: APIRequestContext, baseURL: string, email: string) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const res = await request.get(`${AUTH}/oobCodes`);
    const { oobCodes } = (await res.json()) as {
      oobCodes: { email: string; oobCode: string; requestType: string }[];
    };
    const code = oobCodes.filter((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN').at(-1);
    if (code) {
      return `${baseURL}/login?apiKey=demo-api-key&oobCode=${code.oobCode}&mode=signIn&lang=uk`;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No sign-in link for ${email}`);
}

const FIRESTORE = 'http://localhost:8080/v1/projects/demo-callofdungeons/databases/(default)/documents';

/** New account through the email link and «Як вас звати?»; ends on «Персонажі». */
export async function signUp(page: import('@playwright/test').Page, request: APIRequestContext, baseURL: string, name: string) {
  const email = uniqueEmail('user');
  await page.goto('/login');
  await page.getByLabel('Пошта').fill(email);
  await page.getByRole('button', { name: 'Надіслати посилання для входу' }).click();
  await page.getByRole('heading', { level: 1, name: 'Перевірте пошту' }).waitFor();
  await page.goto(await signInLink(request, baseURL, email));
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
