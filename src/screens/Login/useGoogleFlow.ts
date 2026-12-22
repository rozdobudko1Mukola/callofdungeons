import { useCallback, useEffect, useRef, useState } from 'react';
import { signInWithGoogleIdToken } from '../../data/authActions';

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
  const [failed, setFailed] = useState(false);
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  // The Google window gives no signal when the person closes it. When the page
  // gets focus back and no credential follows, the sign-in was interrupted.
  useEffect(() => {
    if (state !== 'pending') return;
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      timers.current.push(
        window.setTimeout(() => {
          setState((g) => (g === 'pending' ? 'idle' : g));
          setFailed(true);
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
    setFailed(false);
    setState('pending');
    timers.current.push(
      window.setTimeout(() => {
        setState((g) => (g === 'pending' ? 'idle' : g));
        setFailed(true);
      }, GOOGLE_PENDING_MAX_MS),
    );
  }, []);

  const onCredential = useCallback((idToken: string) => {
    clearTimers();
    setFailed(false);
    setState('signingIn');
    signInWithGoogleIdToken(idToken).then(
      () => setState('idle'),
      () => {
        setState('idle');
        setFailed(true);
      },
    );
  }, []);

  const forget = useCallback(() => setFailed(false), []);
  return { state, failed, onClick, onCredential, forget };
}
