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
