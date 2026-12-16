import { useRef, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { createProfile } from '../../data/authActions';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { DISPLAY_NAME_MAX, normalizeDisplayName } from '../../domain/text';
import { uk } from '../../strings/uk';
import styles from '../Login/LoginScreen.module.css';

const t = uk.loginName;

/**
 * «Як вас звати?» (15C): asked once on the first sign-in by email. The name
 * is seen by others and can be changed in the profile (22).
 */
export default function LoginNameScreen() {
  const session = useSession();
  const [name, setName] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const online = useOnline();
  const inputRef = useRef<HTMLInputElement>(null);

  if (session.status === 'signedOut') return <Navigate to={paths.login} replace />;
  // Online: wait for the server to accept the name, so a rejection is shown
  // here. Offline: the cached profile is enough, the write syncs later.
  if (session.status === 'signedIn' && session.profile.status === 'ready' && (!saving || !online)) {
    return <Navigate to={paths.home} replace />;
  }
  if (session.status === 'loading') {
    return (
      <main className={styles.screen}>
        <Skeleton count={1} label={uk.session.loading} />
      </main>
    );
  }
  const { user } = session;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = normalizeDisplayName(name);
    if (value === '') {
      setFieldError(t.errEmpty);
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    setSaveError(false);
    setSaving(true);
    createProfile(user.uid, user.email ?? '', value).then(
      () => setSaving(false),
      () => {
        setSaving(false);
        setSaveError(true);
      },
    );
  }

  return (
    <main className={styles.screen}>
      <form className={styles.form} noValidate onSubmit={onSubmit}>
        <h1 className={styles.title} id="login-name-title">
          {t.title}
        </h1>
        <p className={styles.tagline} id="login-name-note">
          {t.seenByOthers}
        </p>
        <Field
          ref={inputRef}
          aria-labelledby="login-name-title"
          aria-describedby="login-name-note"
          autoComplete="nickname"
          autoCapitalize="words"
          required
          value={name}
          onValueChange={setName}
          maxChars={DISPLAY_NAME_MAX}
          error={fieldError}
        />
        {saveError && <Banner kind="danger">{t.errSave}</Banner>}
        <Button type="submit" block disabled={saving}>
          {saving ? t.saving : t.next}
        </Button>
      </form>
    </main>
  );
}
