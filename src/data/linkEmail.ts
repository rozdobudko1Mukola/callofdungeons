// The email a sign-in link was sent to (spec/login.md «Зміни 0.1.1»). The app
// puts it into the link's continue URL (`/login?email=…`), so the link works
// without typing the email again, also where the browser that opens it does
// not share storage with the one that asked (installed PWA → Safari on
// iPhone). No Firebase import here.

function parse(href: string): URL | null {
  try {
    return new URL(href);
  } catch {
    return null;
  }
}

/**
 * `email` from a sign-in link: on the page URL itself, or inside its nested
 * `continueUrl` / `link` (when the link arrives in Firebase's wrapped form).
 */
export function emailFromLink(href: string, depth = 0): string | null {
  const url = parse(href);
  if (!url) return null;
  const email = url.searchParams.get('email')?.trim();
  if (email) return email;
  if (depth >= 2) return null;
  for (const key of ['continueUrl', 'link']) {
    const nested = url.searchParams.get(key);
    const found = nested ? emailFromLink(nested, depth + 1) : null;
    if (found) return found;
  }
  return null;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Which email completes the link: the one in the link first, then the one
 * stored on this device. Null (ask for it, 15E) when neither exists or they
 * differ.
 */
export function linkSignInEmail(href: string, stored: string | null): string | null {
  const fromLink = emailFromLink(href);
  if (fromLink && stored && !same(fromLink, stored)) return null;
  return fromLink ?? stored ?? null;
}

/** Continue URL of a sign-in link sent to `email`. */
export function continueUrlFor(origin: string, email: string): string {
  return `${origin}/login?email=${encodeURIComponent(email)}`;
}
