import { ArrowLeft, Check, ChevronRight, LogOut, TriangleAlert, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { Divider } from '../../components/Ornament/Ornament';
import { actions } from '../../data/actions';
import { isAnalyticsOn, setAnalyticsOn } from '../../data/analytics';
import { hasUnsentWrites, signOutAndForget } from '../../data/authActions';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { EXAMPLES_CHANGES, EXAMPLES_SOURCE } from '../../domain/exampleCreatures';
import { LIMITS } from '../../domain/fields';
import { normalizeDisplayName } from '../../domain/text';
import { uk } from '../../strings/uk';
import styles from './ProfileScreen.module.css';

const t = uk.profile;

/**
 * 22 «Профіль» (spec розд. 18): the name (saved on blur, needs the network,
 * scenario 12), email and sign-in method shown only, «Вийти» always through
 * a confirmation; with unsent changes on the device the warning «Вийти без
 * мережі?» instead. No empty or loading state: the account is on the device.
 */
export default function ProfileScreen() {
  const session = useSession();
  const online = useOnline();
  const [sheet, setSheet] = useState<'confirm' | 'unsent' | 'sources' | null>(null);
  const [checking, setChecking] = useState(false);
  if (session.status !== 'signedIn') return null;

  const { user, profile } = session;
  const name = profile.status === 'ready' ? profile.profile.displayName : normalizeDisplayName(user.providerName);
  const email = profile.status === 'ready' && profile.profile.email ? profile.profile.email : (user.email ?? '');
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '';

  const askSignOut = () => {
    if (checking) return;
    setChecking(true);
    hasUnsentWrites()
      .catch(() => false)
      .then((unsent) => {
        setChecking(false);
        setSheet(unsent ? 'unsent' : 'confirm');
      });
  };

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Link to={paths.home} className={styles.back} aria-label={t.back}>
          <ArrowLeft aria-hidden="true" />
        </Link>
        <h1 className={styles.title}>{t.title}</h1>
      </header>
      <main className={styles.main}>
        {!online && (
          <Banner kind="offline">
            <b>{t.offlineLead}</b> {t.offlineText}
          </Banner>
        )}
        <div className={styles.head}>
          <span className={styles.avatar} aria-hidden="true">
            {letter}
          </span>
          <div className={styles.who}>
            <p className={styles.name}>{name}</p>
            <p className={styles.email}>{email}</p>
          </div>
        </div>
        <section className={styles.section} aria-labelledby="profile-account">
          <h2 id="profile-account" className={styles.sectionTitle}>
            {t.account}
          </h2>
          <div className={styles.group}>
            <NameField uid={user.uid} name={name} online={online && profile.status === 'ready'} />
            <div className={styles.row}>
              <span className={styles.rowLabel}>{t.email}</span>
              <span className={styles.rowValue}>{email}</span>
            </div>
            <div className={styles.row}>
              <span className={styles.rowLabel}>{t.method}</span>
              <span className={styles.rowValue}>{t.methods[user.method]}</span>
            </div>
          </div>
        </section>
        <section className={`${styles.section} ${styles.group}`}>
          <Link to={paths.howTo} className={`${styles.row} ${styles.rowButton}`}>
            <span className={styles.rowLabel}>{uk.howTo.title}</span>
            <ChevronRight aria-hidden="true" />
          </Link>
          <StatisticsSwitch />
          <button type="button" className={`${styles.row} ${styles.rowButton}`} aria-haspopup="dialog" onClick={() => setSheet('sources')}>
            <span className={styles.rowLabel}>{t.sources}</span>
            <ChevronRight aria-hidden="true" />
          </button>
        </section>
        <Divider className={styles.divider} />
        <section className={styles.signOut}>
          <Button block variant="secondary" onClick={askSignOut} disabled={checking}>
            <LogOut aria-hidden="true" />
            {checking ? t.checking : t.signOut}
          </Button>
          <p className={styles.hint}>{t.signOutHint}</p>
        </section>
      </main>
      {sheet === 'sources' && (
        <BottomSheet title={t.sources} onClose={() => setSheet(null)}>
          {/* The attribution is shown as written (CC BY 4.0). */}
          <p className={styles.source} lang="en">
            {EXAMPLES_SOURCE}
          </p>
          <p className={styles.source}>
            {t.sourcesWhat} {EXAMPLES_CHANGES}
          </p>
        </BottomSheet>
      )}
      {(sheet === 'confirm' || sheet === 'unsent') && <SignOutSheet unsent={sheet === 'unsent'} onClose={() => setSheet(null)} />}
    </div>
  );
}

/** «Анонімна статистика» (0.10.5, 295): acts at once, on this device only, and stays after «Вийти». */
function StatisticsSwitch() {
  const [on, setOn] = useState(isAnalyticsOn);
  const toggle = () => {
    setAnalyticsOn(!on);
    setOn(isAnalyticsOn());
  };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby="profile-statistics"
      aria-describedby="profile-statistics-hint"
      className={`${styles.row} ${styles.rowButton}`}
      onClick={toggle}
    >
      <span className={styles.switchText}>
        <span id="profile-statistics">{t.statistics}</span>
        <span id="profile-statistics-hint" className={styles.switchHint}>
          {t.statisticsHint}
        </span>
      </span>
      <span className={`${styles.track} ${on ? styles.trackOn : ''}`} aria-hidden="true">
        <i />
      </span>
    </button>
  );
}

/**
 * «Ім'я» (spec розд. 18, DATA_MODEL сценарій 12): saved when the field loses
 * focus, in one batch with the copies in memberships and codes. Empty or only
 * spaces is not saved; a refused write keeps the previous name.
 */
function NameField({ uid, name, online }: { uid: string; name: string; online: boolean }) {
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const editing = useRef(false);
  const saving = useRef(false);
  // A change from another device shows up unless the user is typing here.
  useEffect(() => {
    if (!editing.current && !saving.current && error === null) setDraft(name);
  }, [name, error]);

  const save = () => {
    editing.current = false;
    if (!online) return;
    const value = normalizeDisplayName(draft);
    if (value === '') {
      setError(t.nameEmpty(name));
      return;
    }
    setDraft(value);
    if (value === name) {
      setError(null);
      return;
    }
    setError(null);
    saving.current = true;
    actions.changeDisplayName(uid, value).then(
      () => {
        saving.current = false;
      },
      () => {
        saving.current = false;
        setError(t.nameFailed(name));
      },
    );
  };

  return (
    <div className={styles.nameRow}>
      <Field
        label={t.name}
        required
        value={draft}
        onValueChange={(v) => {
          setDraft(v);
          if (error && v.trim() !== '') setError(null);
        }}
        onFocus={() => {
          editing.current = true;
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        placeholder={t.namePlaceholder}
        maxChars={LIMITS.personName}
        error={error}
        disabled={!online}
        autoComplete="name"
        enterKeyHint="done"
        aria-describedby={online ? undefined : 'profile-name-offline'}
      />
      {!online ? (
        <p id="profile-name-offline" className={styles.note}>
          <WifiOff aria-hidden="true" />
          {t.nameOffline}
        </p>
      ) : (
        !error && (
          <p className={styles.autosave}>
            <Check aria-hidden="true" />
            {t.autosave}
          </p>
        )
      )}
    </div>
  );
}

/** «Вийти з акаунта?» or, with unsent changes, «Вийти без мережі?» (danger). */
function SignOutSheet({ unsent, onClose }: { unsent: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const run = () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    signOutAndForget().catch(() => {
      setBusy(false);
      setFailed(true);
    });
  };

  return (
    <BottomSheet title={unsent ? t.unsentTitle : t.confirmTitle} onClose={onClose} closeButton={false} initialFocus={cancel}>
      <div className={styles.confirm}>
        {unsent ? (
          <>
            <p>{t.unsentText}</p>
            <p>{t.unsentAdvice}</p>
          </>
        ) : (
          <p>{t.confirmText}</p>
        )}
        {failed && (
          <p className={styles.failed} role="alert">
            <TriangleAlert aria-hidden="true" />
            {t.signOutFailed}
          </p>
        )}
        <div className={styles.buttons}>
          <Button ref={cancel} variant="secondary" onClick={onClose} disabled={busy}>
            {t.cancel}
          </Button>
          <Button variant={unsent ? 'dangerSolid' : 'primary'} onClick={run} disabled={busy}>
            {busy ? t.signingOut : unsent ? t.confirmAnyway : t.confirm}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
