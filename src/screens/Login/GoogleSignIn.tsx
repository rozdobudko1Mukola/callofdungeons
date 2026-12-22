import { useEffect, useRef, useState } from 'react';
import { googleClientId } from '../../data/config';
import { loadGoogleIdentity, renderGoogleButton } from '../../data/googleIdentity';
import { uk } from '../../strings/uk';
import styles from './LoginScreen.module.css';

type Props = {
  online: boolean;
  /** A sign-in by password is going on: Google's button takes no taps. */
  disabled: boolean;
  onCredential: (idToken: string) => void;
  onClick: () => void;
};

type LoadState = 'idle' | 'loading' | 'ready' | 'failed';

/**
 * Slot of the Google button (spec розд. 17, v22). Google's library draws the
 * button; offline or when the library is unavailable a note takes its place.
 */
export function GoogleSignIn({ online, disabled, onCredential, onClick }: Props) {
  const slotRef = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState<LoadState>(googleClientId ? 'idle' : 'failed');
  // Latest handlers without re-rendering Google's button on every render.
  const handlers = useRef({ onCredential, onClick });
  handlers.current = { onCredential, onClick };

  const loadRef = useRef(load);
  loadRef.current = load;

  // Load when online; a failed load is retried the next time the network returns.
  useEffect(() => {
    if (!online || !googleClientId) return;
    if (loadRef.current === 'loading' || loadRef.current === 'ready') return;
    let cancelled = false;
    setLoad('loading');
    loadGoogleIdentity()
      .then((gis) => {
        if (cancelled || !slotRef.current) return;
        renderGoogleButton(gis, slotRef.current, googleClientId, {
          onCredential: (token) => handlers.current.onCredential(token),
          onClick: () => handlers.current.onClick(),
        });
        setLoad('ready');
      })
      .catch(() => {
        if (!cancelled) setLoad('failed');
      });
    return () => {
      cancelled = true;
      if (loadRef.current === 'loading') setLoad('idle');
    };
  }, [online]);

  let note: string | null = null;
  if (!online) note = uk.login.googleOffline;
  else if (load === 'failed') note = uk.login.googleUnavailable;

  return (
    <div className={disabled ? `${styles.googleArea} ${styles.off}` : styles.googleArea} inert={disabled}>
      {/* Google renders into this node; hidden (not removed) while a note shows. */}
      <div ref={slotRef} className={styles.googleSlot} hidden={note !== null || load !== 'ready'} />
      {note === null && load === 'loading' && (
        <div className={styles.googlePlaceholder} role="status" aria-busy="true">
          <span className="visually-hidden">{uk.login.googleLoading}</span>
        </div>
      )}
      {note !== null && (
        <p className={styles.googleNote} data-testid="google-note">
          {note}
        </p>
      )}
    </div>
  );
}
