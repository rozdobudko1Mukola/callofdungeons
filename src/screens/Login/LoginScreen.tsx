import { Mail } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { Logo } from '../../components/Logo/Logo';
import { BrickWall, VaultArch } from '../../components/Ornament/Ornament';
import { SIGN_IN_ERRORS, track, type FormName } from '../../data/analytics';
import { RESEND_SECONDS, sendPasswordReset, signInWithPassword, signUpWithPassword } from '../../data/authActions';
import { authErrorKind } from '../../data/authErrors';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { HERO_PARAM, isHeroId } from '../../domain/heroes';
import { charLength, checkEmail } from '../../domain/text';
import { uk } from '../../strings/uk';
import { GoogleSignIn } from './GoogleSignIn';
import { InAppHint } from './InAppHint';
import { PasswordField } from './PasswordField';
import { useGoogleFlow } from './useGoogleFlow';
import styles from './LoginScreen.module.css';

const t = uk.login;

/** Shortest new password (265). A person's old password is not checked. */
export const PASSWORD_MIN = 8;

type View = 'signIn' | 'signUp' | 'forgot';
type LocationState = { from?: string; view?: View } | null;

function formatSeconds(total: number): string {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** The typed email, or the error to show under the field. */
function readEmail(raw: string): { email: string; error: null } | { email: null; error: string } {
  const check = checkEmail(raw);
  if (check.ok) return { email: check.email, error: null };
  return { email: null, error: check.reason === 'empty' ? t.errEmailEmpty : t.errEmailNoAt };
}

const formError = (форма: FormName, email: string | null) =>
  track('Помилка у формі', { форма, поле: email === null ? 'Пошта' : 'Пароль' });

/**
 * 14 «Вхід», «Створити акаунт», «Забули пароль?» (spec/login.md). The three
 * views share one address, so the typed email goes with the person; «back» of
 * the device returns from the last two to the first.
 */
export default function LoginScreen() {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as LocationState;
  const view = state?.view ?? 'signIn';
  const [email, setEmail] = useState('');
  // The last letter sent: the 60 s run on while the person looks at the other views.
  const [letter, setLetter] = useState<{ email: string; at: number } | null>(null);
  // Signed in from this screen: the form stays with «Входимо…» until the profile is known.
  const [acting, setActing] = useState(false);

  // «Увійти й узяти» of the landing: `?hero=` leads to «Готові персонажі» with this one marked (268).
  // An email link sent before 0.10 is not used any more: its code leaves the address too.
  const { search } = location;
  const hero = new URLSearchParams(search).get(HERO_PARAM);
  const from = isHeroId(hero) ? `${paths.readyCharacters}?${HERO_PARAM}=${hero}` : state?.from;
  useEffect(() => {
    if (search !== '') navigate(paths.login, { replace: true, state: { ...state, from } });
  }, [search, navigate, state, from]);

  if (session.status === 'signedIn') {
    const p = session.profile.status;
    if (p === 'ready' || p === 'unknown') return <Navigate to={from ?? paths.characters} replace />;
    // The profile cannot be read or created: say so instead of waiting forever.
    if (p === 'error') {
      return (
        <main className={styles.screen}>
          <Banner kind="danger">{uk.session.error}</Banner>
          <Button variant="secondary" block onClick={() => window.location.reload()}>
            {uk.session.retry}
          </Button>
        </main>
      );
    }
    if (!acting) {
      return (
        <main className={styles.screen}>
          <p className={styles.hint} role="status">
            {t.signingIn}
          </p>
        </main>
      );
    }
  }

  const open = (next: View) => navigate(paths.login, { state: { ...state, view: next } });
  const back = () => navigate(-1);
  const shared = { email, onEmail: setEmail, signedIn: session.status === 'signedIn', onActing: setActing };
  if (view === 'signUp') return <SignUp {...shared} onSignIn={back} />;
  if (view === 'forgot') return <Forgot {...shared} letter={letter} onLetter={setLetter} onSignIn={back} />;
  return <SignIn {...shared} onSignUp={() => open('signUp')} onForgot={() => open('forgot')} />;
}

type Shared = {
  email: string;
  onEmail: (value: string) => void;
  /** The account is in, the profile is on its way: everything stays off. */
  signedIn: boolean;
  onActing: (value: boolean) => void;
};

function Page({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <BrickWall className={styles.wall} />
      <main className={`${styles.screen} ${styles.onOrnament}`}>{children}</main>
    </div>
  );
}

/** Heading of the second and third view; it takes the focus, so the change is announced. */
function Title({ children }: { children: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} className={styles.title} tabIndex={-1}>
      {children}
    </h1>
  );
}

function SignIn({ email, onEmail, signedIn, onActing, onSignUp, onForgot }: Shared & { onSignUp: () => void; onForgot: () => void }) {
  const online = useOnline();
  const google = useGoogleFlow();
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const byPassword = sending || (signedIn && google.state === 'idle');
  const busy = byPassword || google.state !== 'idle';

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || !online) return;
    google.forget();
    setError(null);
    const read = readEmail(email);
    setEmailError(read.error);
    setPasswordError(password === '' ? t.errPasswordEmpty : null);
    if (read.email === null || password === '') formError('Вхід', read.email);
    if (read.email === null) return emailRef.current?.focus();
    if (password === '') return passwordRef.current?.focus();
    setSending(true);
    onActing(true);
    signInWithPassword(read.email, password)
      .then(() => track('Вхід: вдалося', { спосіб: 'пошта' }))
      .catch((reason: unknown) => {
        onActing(false);
        const kind = authErrorKind(reason);
        track('Вхід: помилка', { спосіб: 'пошта', помилка: SIGN_IN_ERRORS[kind] });
        if (kind === 'invalidEmail') {
          setEmailError(t.errEmailInvalid);
          emailRef.current?.focus();
        } else {
          setError(kind === 'wrong' ? t.errWrong : kind === 'tooMany' ? t.errTooMany : kind === 'network' ? t.offline : t.errSignIn);
        }
      })
      .finally(() => setSending(false));
  };

  return (
    <Page>
      <header className={styles.brand}>
        <div className={styles.vault}>
          <VaultArch className={styles.vaultArch} />
          <div className={styles.logoBox}>
            <Logo size={72} decorative />
          </div>
        </div>
        <h1 className={styles.appName}>{uk.appName}</h1>
      </header>

      {!online && <Banner kind="offline">{t.offline}</Banner>}
      {google.failed && <Banner kind="danger">{t.googleError}</Banner>}

      <InAppHint />
      <GoogleSignIn
        online={online}
        disabled={byPassword}
        onClick={() => {
          setError(null);
          google.onClick();
        }}
        onCredential={(token) => {
          onActing(true);
          google.onCredential(token);
        }}
      />
      {google.state !== 'idle' && (
        <p className={styles.hint} role="status">
          {google.state === 'pending' ? t.googleHint : t.signingIn}
        </p>
      )}

      <div className={styles.divider} aria-hidden="true">
        <span>{t.or}</span>
      </div>

      {/* Under «або»: the text speaks of the Google button above (268). */}
      {error && <Banner kind="danger">{error}</Banner>}
      <form className={styles.form} noValidate onSubmit={onSubmit}>
        <Field
          ref={emailRef}
          label={t.emailLabel}
          type="email"
          name="email"
          inputMode="email"
          autoComplete="username"
          placeholder={t.emailPlaceholder}
          value={email}
          onValueChange={onEmail}
          error={emailError}
          disabled={busy}
        />
        <PasswordField
          ref={passwordRef}
          value={password}
          onValueChange={setPassword}
          error={passwordError}
          disabled={busy}
          autoComplete="current-password"
        />
        <Button type="submit" block disabled={busy || !online}>
          {byPassword ? t.signingIn : t.signIn}
        </Button>
      </form>
      <div className={styles.links}>
        <Button variant="quiet" disabled={busy} onClick={onSignUp}>
          {t.toSignUp}
        </Button>
        <Button variant="quiet" disabled={busy} onClick={onForgot}>
          {t.toForgot}
        </Button>
      </div>
    </Page>
  );
}

function SignUp({ email, onEmail, signedIn, onActing, onSignIn }: Shared & { onSignIn: () => void }) {
  const s = uk.signUp;
  const online = useOnline();
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const busy = sending || signedIn;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || !online) return;
    setError(null);
    const read = readEmail(email);
    const short = charLength(password) < PASSWORD_MIN;
    setEmailError(read.error);
    setPasswordError(short ? s.passwordRule : null);
    if (read.email === null || short) formError('Новий акаунт', read.email);
    if (read.email === null) return emailRef.current?.focus();
    if (short) return passwordRef.current?.focus();
    setSending(true);
    onActing(true);
    signUpWithPassword(read.email, password)
      .then(() => track('Вхід: вдалося', { спосіб: 'новий акаунт поштою' }))
      .catch((reason: unknown) => {
        onActing(false);
        const kind = authErrorKind(reason);
        track('Вхід: помилка', { спосіб: 'новий акаунт поштою', помилка: SIGN_IN_ERRORS[kind] });
        if (kind === 'invalidEmail') {
          setEmailError(t.errEmailInvalid);
          emailRef.current?.focus();
        } else if (kind === 'weakPassword') {
          setPasswordError(s.passwordRule);
          passwordRef.current?.focus();
        } else {
          setError(kind === 'taken' ? s.errTaken : kind === 'tooMany' ? s.errTooMany : kind === 'network' ? t.offline : s.errOther);
        }
      })
      .finally(() => setSending(false));
  };

  return (
    <Page>
      <Title>{s.title}</Title>
      {!online && <Banner kind="offline">{t.offline}</Banner>}
      {error && <Banner kind="danger">{error}</Banner>}
      <form className={styles.form} noValidate onSubmit={onSubmit}>
        <Field
          ref={emailRef}
          label={t.emailLabel}
          type="email"
          name="email"
          inputMode="email"
          autoComplete="username"
          placeholder={t.emailPlaceholder}
          hint={s.emailHint}
          value={email}
          onValueChange={onEmail}
          error={emailError}
          disabled={busy}
        />
        <PasswordField
          ref={passwordRef}
          value={password}
          onValueChange={setPassword}
          hint={s.passwordRule}
          error={passwordError}
          disabled={busy}
          autoComplete="new-password"
        />
        <Button type="submit" block disabled={busy || !online}>
          {busy ? s.creating : s.submit}
        </Button>
      </form>
      <p className={styles.haveAccount}>
        {s.haveAccount}{' '}
        <Button variant="quiet" disabled={busy} onClick={onSignIn}>
          {s.signIn}
        </Button>
      </p>
    </Page>
  );
}

type Letter = { email: string; at: number };

function Forgot({
  email,
  onEmail,
  letter,
  onLetter,
  onSignIn,
}: Shared & { letter: Letter | null; onLetter: (letter: Letter) => void; onSignIn: () => void }) {
  const f = uk.forgot;
  const online = useOnline();
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const emailRef = useRef<HTMLInputElement>(null);
  const secondsLeft = letter ? Math.max(0, RESEND_SECONDS - Math.floor((now - letter.at) / 1000)) : 0;
  // Opened again within the 60 s for the same address: the letter is still on its way.
  const [sent, setSent] = useState(() => secondsLeft > 0 && letter?.email === email.trim());

  useEffect(() => {
    if (secondsLeft === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [secondsLeft]);

  const send = (to: string) => {
    setError(null);
    setSending(true);
    sendPasswordReset(to)
      .then(() => {
        const at = Date.now();
        onLetter({ email: to, at });
        setNow(at);
        setSent(true);
      })
      .catch((reason: unknown) => {
        const kind = authErrorKind(reason);
        if (kind === 'invalidEmail') {
          setEmailError(t.errEmailInvalid);
          emailRef.current?.focus();
        } else {
          setError(kind === 'tooMany' ? f.errLimit : kind === 'network' ? t.offline : f.errOther);
        }
      })
      .finally(() => setSending(false));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (sending || !online || secondsLeft > 0) return;
    const read = readEmail(email);
    setEmailError(read.error);
    if (read.email === null) {
      formError('Новий пароль', null);
      return emailRef.current?.focus();
    }
    send(read.email);
  };

  const wait = secondsLeft > 0 ? f.resendIn(formatSeconds(secondsLeft)) : null;
  return (
    <Page>
      <Title>{f.title}</Title>
      {!online && <Banner kind="offline">{t.offline}</Banner>}
      {error && <Banner kind="danger">{error}</Banner>}
      {sent && letter ? (
        <>
          <Banner kind="offline" icon={<Mail className={styles.letterIcon} aria-hidden="true" />}>
            {f.sent}
          </Banner>
          <p className={styles.sentTo}>{f.sentTo(letter.email)}</p>
          <Button variant="secondary" block disabled={wait !== null || sending || !online} onClick={() => send(letter.email)}>
            {sending ? f.sending : (wait ?? f.resend)}
          </Button>
        </>
      ) : (
        <form className={styles.form} noValidate onSubmit={onSubmit}>
          <Field
            ref={emailRef}
            label={t.emailLabel}
            type="email"
            name="email"
            inputMode="email"
            autoComplete="username"
            placeholder={t.emailPlaceholder}
            value={email}
            onValueChange={onEmail}
            error={emailError}
            disabled={sending}
          />
          <Button type="submit" block disabled={sending || !online || wait !== null}>
            {sending ? f.sending : (wait ?? f.submit)}
          </Button>
        </form>
      )}
      <Button variant="quiet" onClick={onSignIn}>
        {f.back}
      </Button>
    </Page>
  );
}
