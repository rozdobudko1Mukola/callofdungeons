import { useEffect, useRef, useState } from 'react';
import { paths } from '../../app/paths';
import { openPage, reloadPage } from '../../app/reload';
import { Button } from '../../components/Button/Button';
import { BrokenVault } from '../../components/Ornament/Ornament';
import { track } from '../../data/analytics';
import { uk } from '../../strings/uk';
import { crashedAgain, markReload } from './crashMark';
import styles from './CrashScreen.module.css';

const t = uk.crash;

/**
 * «Щось зламалося» (0.5, decision 218): the code of a screen failed. No data
 * hooks and no router here, so it cannot crash with the rest of the app. The
 * error itself is written to the console by React.
 */
export default function CrashScreen() {
  const [again] = useState(() => crashedAgain());
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    track('Щось зламалося');
  }, []);

  return (
    <main className={styles.screen}>
      <BrokenVault />
      <h1 ref={heading} className={styles.title} tabIndex={-1}>
        {t.title}
      </h1>
      <p className={styles.text}>{t.text}</p>
      <Button
        block
        className={busy ? styles.busy : undefined}
        aria-disabled={busy || undefined}
        onClick={() => {
          if (busy) return;
          setBusy(true);
          markReload();
          reloadPage();
        }}
      >
        {busy ? t.reloading : t.reload}
      </Button>
      <Button variant="secondary" block onClick={() => openPage(paths.characters)}>
        {t.toHome}
      </Button>
      <p className={styles.again} role="status">
        {again && !busy ? t.again : ''}
      </p>
    </main>
  );
}
