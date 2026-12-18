import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { Logo } from '../../components/Logo/Logo';
import { BrickWall, VaultArch } from '../../components/Ornament/Ornament';
import {
  RESEND_SECONDS,
  completeLinkSignIn,
  isSignInLink,
  sendSignInLink,
  signInWithGoogleIdToken,
  storedSentAt,
  storedSignInEmail,
  switchAccountWithLink,
  hasUnsentWrites,
} from '../../data/authActions';
import { authErrorKind } from '../../data/authErrors';
import { linkSignInEmail } from '../../data/linkEmail';
import { takeLinkSwitch } from '../../data/linkSwitch';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { checkEmail } from '../../domain/text';
import { uk } from '../../strings/uk';
import { GoogleSignIn } from './GoogleSignIn';
import styles from './LoginScreen.module.css';

const t = uk.login;

/** After the Google window closes, wait this long for the credential. */
export const GOOGLE_RETURN_GRACE_MS = 2000;
/** Safety net if the Google flow never reports back. */
export const GOOGLE_PENDING_MAX_MS = 90_000;

type View =
  | 'form' // 14
  | 'sent' // 15A
  | 'link' // «Увійти як <пошта>» (0.2.1, decision 77)
  | 'completing' // signing in after a tapped switch of account
  | 'linkFailed' // 15D
  | 'confirm'; // 15E

type GoogleState = 'idle' | 'pending' | 'signingIn';

function formatSeconds(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const sameEmail = (a: string | null, b: string) => a !== null && a.trim().toLowerCase() === b.trim().toLowerCase();

/** A sign-in link opened on this page: its URL and the email that completes it (null → 15E). */
type OpenedLink = { href: string; email: string | null; switched: boolean };

function openedLink(): OpenedLink | null {
  const href = window.location.href;
  if (!isSignInLink(href)) return null;
  // A reload after a tapped switch of account carries the email (decision 77).
  const switched = takeLinkSwitch(href);
  if (switched) return { href, email: switched, switched: true };
  // The email in the link first, then the one stored here (0.1.1).
  return { href, email: linkSignInEmail(href, storedSignInEmail()), switched: false };
}

function emailError(reason: 'empty' | 'noAt'): string {
  return reason === 'empty' ? t.errEmailEmpty : t.errEmailNoAt;
}

/** Sign-in screen: schemes 14 and 15A, 15B, 15D, 15E (spec розд. 17). */
export default function LoginScreen() {
  const session = useSession();
  const online = useOnline();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  // Read once, before the first render: a signed-in redirect must not beat it.
  const [link] = useState(openedLink);
  const [view, setView] = useState<View>(() =>
    link === null ? 'form' : link.email === null ? 'confirm' : link.switched ? 'completing' : 'link',
  );
  const [unsentSheet, setUnsentSheet] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); // sending a link / completing 15E
  const [sentTo, setSentTo] = useState('');
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [google, setGoogle] = useState<GoogleState>('idle');
  const [googleError, setGoogleError] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const linkUrl = useRef<string | null>(link?.href ?? null);

  /** 15D: the link is used up; a new one goes to `email` (if known). */
  const showLinkFailed = useCallback((email: string | null) => {
    setSentTo(email ?? '');
    setSentAt(storedSentAt() ?? 0); // the 60 s timer of a link sent from this device
    setNow(Date.now());
    setView('linkFailed');
  }, []);

  // ---- Sign-in link: the code is spent only on «Увійти» (decision 77) ----
  const completeLink = useCallback(
    (email: string) => {
      const href = linkUrl.current;
      if (!href) return Promise.resolve();
      setActionError(null);
      setBusy(true);
      return completeLinkSignIn(href, email, false)
        .catch((error: unknown) => {
          const kind = authErrorKind(error);
          if (kind === 'network') {
            // The code is not spent: the same screen, try again with the network.
            setView('link');
            setActionError(t.errLinkNetwork);
          } else if (kind === 'invalidEmail') {
            setView('confirm');
          } else {
            showLinkFailed(email);
          }
        })
        .finally(() => setBusy(false));
    },
    [showLinkFailed],
  );

  // The reload after a tapped switch of account: complete at once.
  const switchHandled = useRef(false);
  useEffect(() => {
    if (switchHandled.current || !link?.switched || !link.email) return;
    switchHandled.current = true;
    void completeLink(link.email);
  }, [link, completeLink]);

  const clearLinkFromUrl = useCallback(() => {
    linkUrl.current = null;
    navigate(paths.login, { replace: true });
  }, [navigate]);

  // ---- Resend timer (15A) ----
  const secondsLeft = Math.max(0, RESEND_SECONDS - Math.floor((now - sentAt) / 1000));
  useEffect(() => {
    if ((view !== 'sent' && view !== 'linkFailed') || secondsLeft === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [view, secondsLeft]);

  // ---- Google ----
  const googleTimers = useRef<number[]>([]);
  const clearGoogleTimers = () => {
    googleTimers.current.forEach((id) => window.clearTimeout(id));
    googleTimers.current = [];
  };
  useEffect(() => clearGoogleTimers, []);

  // The Google window gives no signal when the person closes it. When the page
  // gets focus back and no credential follows, the sign-in was interrupted.
  useEffect(() => {
    if (google !== 'pending') return;
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      googleTimers.current.push(
        window.setTimeout(() => {
          setGoogle((g) => (g === 'pending' ? 'idle' : g));
          setGoogleError(true);
        }, GOOGLE_RETURN_GRACE_MS),
      );
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [google]);

  const onGoogleClick = useCallback(() => {
    clearGoogleTimers();
    setGoogleError(false);
    setActionError(null);
    setGoogle('pending');
    googleTimers.current.push(
      window.setTimeout(() => {
        setGoogle((g) => (g === 'pending' ? 'idle' : g));
        setGoogleError(true);
      }, GOOGLE_PENDING_MAX_MS),
    );
  }, []);

  const onGoogleCredential = useCallback((idToken: string) => {
    clearGoogleTimers();
    setGoogleError(false);
    setGoogle('signingIn');
    signInWithGoogleIdToken(idToken).then(
      () => setGoogle('idle'),
      () => {
        setGoogle('idle');
        setGoogleError(true);
      },
    );
  }, []);

  // Signed in as another account with a link open: «Увійти як …» stays (77).
  const otherAccount =
    view === 'link' &&
    link?.email != null &&
    session.status === 'signedIn' &&
    !sameEmail(session.user.email, link.email);
  const signedInHere = session.status === 'signedIn' && google !== 'signingIn' && !otherAccount && !switching;

  // ---- Signed in: leave the login screen ----
  if (signedInHere) {
    const p = session.profile.status;
    if (p === 'missing') return <Navigate to={paths.loginName} replace />;
    if (p === 'ready' || p === 'unknown') return <Navigate to={from ?? paths.home} replace />;
  }

  // ---- Form actions ----
  async function onSend(e: FormEvent) {
    e.preventDefault();
    setActionError(null);
    const check = checkEmail(email);
    if (!check.ok) {
      setFieldError(emailError(check.reason));
      emailRef.current?.focus();
      return;
    }
    setFieldError(null);
    setBusy(true);
    try {
      await sendSignInLink(check.email);
      setSentTo(check.email);
      setSentAt(Date.now());
      setNow(Date.now());
      setView('sent');
    } catch (error) {
      if (authErrorKind(error) === 'invalidEmail') {
        setFieldError(t.errEmailInvalid);
        emailRef.current?.focus();
      } else {
        setActionError(t.errSend);
      }
    } finally {
      setBusy(false);
    }
  }

  async function onResend() {
    setActionError(null);
    setBusy(true);
    try {
      await sendSignInLink(sentTo);
      setSentAt(Date.now());
      setNow(Date.now());
      if (view === 'linkFailed') {
        // From 15D: the used link leaves the address bar, 15A follows.
        clearLinkFromUrl();
        setView('sent');
      }
    } catch {
      setActionError(t.errSend);
    } finally {
      setBusy(false);
    }
  }

  async function onConfirm(e: FormEvent) {
    e.preventDefault();
    setActionError(null);
    const check = checkEmail(email);
    if (!check.ok) {
      setFieldError(emailError(check.reason));
      emailRef.current?.focus();
      return;
    }
    if (!linkUrl.current) return;
    setFieldError(null);
    setBusy(true);
    try {
      await completeLinkSignIn(linkUrl.current, check.email, true);
    } catch (error) {
      const kind = authErrorKind(error);
      if (kind === 'emailMismatch' || kind === 'invalidEmail') {
        setFieldError(t.errEmailMismatch);
        emailRef.current?.focus();
      } else if (kind === 'network') {
        setActionError(t.errLinkNetwork);
      } else {
        showLinkFailed(check.email);
      }
    } finally {
      setBusy(false);
    }
  }

  function switchAccount() {
    if (!linkUrl.current || !link?.email) return;
    setUnsentSheet(false);
    setSwitching(true);
    switchAccountWithLink(linkUrl.current, link.email).catch(() => {
      setSwitching(false);
      setActionError(t.errSwitch);
    });
  }

  function onLinkSignIn() {
    if (busy || !link?.email) return;
    if (!otherAccount) {
      void completeLink(link.email);
      return;
    }
    // Another account here: the sign-out rules for unsent writes apply.
    setBusy(true);
    hasUnsentWrites()
      .catch(() => false)
      .then((unsent) => {
        setBusy(false);
        if (unsent) setUnsentSheet(true);
        else switchAccount();
      });
  }

  const offlineBanner = !online && <Banner kind="offline">{t.offline}</Banner>;
  const errorBanner = actionError && <Banner kind="danger">{actionError}</Banner>;

  // ---- Views ----
  // Signed in, but the profile cannot be read (e.g. the database refused):
  // say so instead of waiting forever.
  if (signedInHere && session.profile.status === 'error') {
    return (
      <main className={styles.screen}>
        <Banner kind="danger">{uk.session.error}</Banner>
        <Button variant="secondary" block onClick={() => window.location.reload()}>
          {uk.session.retry}
        </Button>
      </main>
    );
  }

  if (view === 'completing' || switching || signedInHere) {
    return (
      <main className={styles.screen}>
        <p className={styles.hint} role="status">
          {t.completing}
        </p>
      </main>
    );
  }

  if (view === 'link' && link?.email) {
    return (
      <main className={styles.screen}>
        <h1 className={`${styles.title} ${styles.truncate}`}>{t.linkTitle(link.email)}</h1>
        {offlineBanner}
        {errorBanner}
        <Button block disabled={busy || !online} onClick={onLinkSignIn}>
          {busy ? t.completing : t.signIn}
        </Button>
        <Button
          variant="secondary"
          block
          onClick={() => {
            clearLinkFromUrl();
            setActionError(null);
            setView('form');
          }}
        >
          {t.backToLogin}
        </Button>
        {unsentSheet && <UnsentSheet onYes={switchAccount} onClose={() => setUnsentSheet(false)} />}
      </main>
    );
  }

  if (view === 'linkFailed') {
    return (
      <main className={styles.screen}>
        <h1 className={styles.title}>{t.linkFailedTitle}</h1>
        <p className={styles.text}>{t.linkFailedText}</p>
        {offlineBanner}
        {errorBanner}
        {sentTo !== '' && (
          <Button block disabled={secondsLeft > 0 || busy || !online} onClick={onResend}>
            {secondsLeft > 0 ? t.resendIn(formatSeconds(secondsLeft)) : t.resend}
          </Button>
        )}
        <Button
          variant={sentTo !== '' ? 'secondary' : 'primary'}
          block
          onClick={() => {
            clearLinkFromUrl();
            setActionError(null);
            setView('form');
          }}
        >
          {t.backToLogin}
        </Button>
      </main>
    );
  }

  if (view === 'confirm') {
    return (
      <main className={styles.screen}>
        <h1 className={styles.title}>{t.confirmTitle}</h1>
        <p className={styles.text}>{t.confirmText}</p>
        <form className={styles.form} noValidate onSubmit={onConfirm}>
          <Field
            ref={emailRef}
            label={t.emailLabel}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={t.emailPlaceholder}
            value={email}
            onValueChange={setEmail}
            error={fieldError}
          />
          {offlineBanner}
          {errorBanner}
          <Button type="submit" block disabled={busy || !online}>
            {busy ? t.completing : t.signIn}
          </Button>
        </form>
      </main>
    );
  }

  if (view === 'sent') {
    return (
      <main className={styles.screen}>
        <h1 className={styles.title}>{t.sentTitle}</h1>
        <p className={styles.text}>{t.sentText(sentTo)}</p>
        <p className={styles.hint}>{t.sentSpam}</p>
        {offlineBanner}
        {errorBanner}
        <Button variant="secondary" block disabled={secondsLeft > 0 || busy || !online} onClick={onResend}>
          {secondsLeft > 0 ? t.resendIn(formatSeconds(secondsLeft)) : t.resend}
        </Button>
        <Button
          variant="quiet"
          block
          onClick={() => {
            setActionError(null);
            setView('form');
          }}
        >
          {t.changeEmail}
        </Button>
      </main>
    );
  }

  const googleBusy = google !== 'idle';
  return (
    <div className={styles.page}>
      <BrickWall className={styles.wall} />
      <main className={`${styles.screen} ${styles.onOrnament}`}>
        <header className={styles.brand}>
          <div className={styles.vault}>
            <VaultArch className={styles.vaultArch} />
            <div className={styles.logoBox}>
              <Logo size={72} decorative />
            </div>
          </div>
          <h1 className={styles.appName}>{uk.appName}</h1>
          <p className={styles.tagline}>{t.tagline}</p>
        </header>

        {offlineBanner}
        {googleError && <Banner kind="danger">{t.googleError}</Banner>}
        {errorBanner}

        <GoogleSignIn online={online} onClick={onGoogleClick} onCredential={onGoogleCredential} />
        {googleBusy && (
          <div className={styles.googleProgress} role="status">
            <p className={styles.progressTitle}>{t.googleSigningIn}</p>
            <p className={styles.hint}>{t.googleHint}</p>
          </div>
        )}

        <div className={styles.divider} aria-hidden="true">
          <span>{t.or}</span>
        </div>

        <form className={styles.form} noValidate onSubmit={onSend}>
          <Field
            ref={emailRef}
            label={t.emailLabel}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={t.emailPlaceholder}
            value={email}
            onValueChange={setEmail}
            error={fieldError}
            disabled={googleBusy}
          />
          <Button type="submit" block disabled={busy || googleBusy || !online}>
            {busy ? t.sending : t.sendLink}
          </Button>
        </form>
        <p className={styles.hint}>{t.noPasswords}</p>
      </main>
    </div>
  );
}

/** Signed in as another account with unsent changes: the «Вийти без мережі?» warning (схема 22). */
function UnsentSheet({ onYes, onClose }: { onYes: () => void; onClose: () => void }) {
  const p = uk.profile;
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <BottomSheet title={p.unsentTitle} onClose={onClose} closeButton={false} initialFocus={cancel}>
      <div className={styles.confirm}>
        <p>{p.unsentText}</p>
        <p>{p.unsentAdvice}</p>
        <div className={styles.buttons}>
          <Button ref={cancel} variant="secondary" onClick={onClose}>
            {p.cancel}
          </Button>
          <Button variant="dangerSolid" onClick={onYes}>
            {p.confirmAnyway}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
