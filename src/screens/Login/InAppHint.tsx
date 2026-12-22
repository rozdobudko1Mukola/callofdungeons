import { useEffect, useRef, useState } from 'react';
import { isStandalone } from '../../app/standalone';
import { Button } from '../../components/Button/Button';
import { isInAppBrowser } from '../../domain/inAppBrowser';
import { uk } from '../../strings/uk';
import styles from './LoginScreen.module.css';

const COPIED_MS = 2000;

/** The page is open inside a messenger, where Google may refuse to sign in (266). */
export function InAppHint() {
  const [show] = useState(() => isInAppBrowser(navigator.userAgent, isStandalone()));
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!show) return null;

  const address = window.location.origin;
  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(address);
      setState('copied');
      timer.current = setTimeout(() => setState('idle'), COPIED_MS);
    } catch {
      setState('failed');
    }
  };

  return (
    <div className={styles.inApp}>
      <p>{uk.login.inApp}</p>
      <Button variant="secondary" block onClick={copy} aria-live="polite">
        {state === 'copied' ? uk.login.linkCopied : uk.login.copyLink}
      </Button>
      {/* The built-in browser may forbid copying: the address to copy by hand. */}
      {state === 'failed' && (
        <p className={styles.address} role="alert">
          {address}
        </p>
      )}
    </div>
  );
}
