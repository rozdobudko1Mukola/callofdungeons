import { useCallback, useEffect, useRef, useState } from 'react';
import { SIGN_IN_ERRORS, track } from '../../data/analytics';
import { signInWithGoogleIdToken } from '../../data/authActions';
import { authErrorKind } from '../../data/authErrors';

/** After the Google window closes, wait this long for the credential. */
export const GOOGLE_RETURN_GRACE_MS = 2000;
/** Safety net if the Google flow never reports back. */
export const GOOGLE_PENDING_MAX_MS = 90_000;

/**
 * Sign-in through Google's own button: `pending` while its window is open,
 * `signingIn` while Firebase checks the answer.
 */
export function useGoogleFlow() {
  const [state, setState] = useState<'idle' | 'pending' | 'signingIn'>('idle');
  const [failed, setFailed] = useState<keyof typeof SIGN_IN_ERRORS | null>(null);
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);
  // Once for each error shown: several timers may report the same closed window.
  useEffect(() => {
    if (failed) track('Вхід: помилка', { спосіб: 'Google', помилка: SIGN_IN_ERRORS[failed] });
  }, [failed]);

  // The Google window gives no signal when the person closes it. When the page
  // gets focus back and no credential follows, the sign-in was interrupted.
  useEffect(() => {
    if (state !== 'pending') return;
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      timers.current.push(
        window.setTimeout(() => {
          setState((g) => (g === 'pending' ? 'idle' : g));
          setFailed('unfinished');
        }, GOOGLE_RETURN_GRACE_MS),
      );
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [state]);

  const onClick = useCallback(() => {
    clearTimers();
    setFailed(null);
    setState('pending');
    timers.current.push(
      window.setTimeout(() => {
        setState((g) => (g === 'pending' ? 'idle' : g));
        setFailed('unfinished');
      }, GOOGLE_PENDING_MAX_MS),
    );
  }, []);

  const onCredential = useCallback((idToken: string) => {
    clearTimers();
    setFailed(null);
    setState('signingIn');
    signInWithGoogleIdToken(idToken).then(
      () => {
        track('Вхід: вдалося', { спосіб: 'Google' });
        setState('idle');
      },
      (reason: unknown) => {
        setState('idle');
        setFailed(authErrorKind(reason));
      },
    );
  }, []);

  const forget = useCallback(() => setFailed(null), []);
  return { state, failed: failed !== null, onClick, onCredential, forget };
}
