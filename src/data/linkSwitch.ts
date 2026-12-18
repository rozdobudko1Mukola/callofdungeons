// Switching account through a sign-in link (spec/login.md «Зміни 0.2.1»,
// decision 77). Signed in as another account, «Увійти» signs out and clears
// this device like «Вийти», then reloads the same link with this one-shot
// mark, so the fresh page completes the sign-in the person already tapped.
// sessionStorage: this tab only, so a link preview never carries the mark.
// No Firebase import here.

const KEY = 'linkSwitch';

type Mark = { href: string; email: string };

export function markLinkSwitch(href: string, email: string): void {
  sessionStorage.setItem(KEY, JSON.stringify({ href, email } satisfies Mark));
}

/** The email to sign in with when this page is the reload after a tapped switch; the mark is used up. */
export function takeLinkSwitch(href: string): string | null {
  const raw = sessionStorage.getItem(KEY);
  if (raw === null) return null;
  sessionStorage.removeItem(KEY);
  try {
    const mark = JSON.parse(raw) as Partial<Mark>;
    return mark.href === href && typeof mark.email === 'string' && mark.email !== '' ? mark.email : null;
  } catch {
    return null;
  }
}
