import { useState } from 'react';
import { uk } from '../../strings/uk';
import styles from './HowTo.module.css';

const t = uk.howTo;

/**
 * «Як користуватися» (0.10, mockup «Steps»): steps for a player or a master and
 * how to install. One component for the landing and the profile; no router and
 * no data here, the landing is rendered without them.
 */
export function HowTo() {
  const [master, setMaster] = useState(false);
  const [device, setDevice] = useState(0);
  const steps = master ? t.masterSteps : t.playerSteps;

  return (
    <div className={styles.howTo}>
      <div role="group" aria-label={t.who} className={styles.who}>
        <button type="button" className={styles.choice} aria-pressed={!master} onClick={() => setMaster(false)}>
          {t.player}
        </button>
        <button type="button" className={styles.choice} aria-pressed={master} onClick={() => setMaster(true)}>
          {t.master}
        </button>
      </div>
      <ol className={styles.steps} aria-label={master ? t.master : t.player}>
        {steps.map(([title, text], i) => (
          <li key={title} className={styles.step}>
            <span className={styles.number} aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <p className={styles.stepTitle}>{title}</p>
              <p className={styles.text}>{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className={styles.install}>
        <p className={styles.stepTitle}>{t.installTitle}</p>
        <div role="group" aria-label={t.devices} className={styles.devices}>
          {t.install.map(([name], i) => (
            <button key={name} type="button" className={`${styles.choice} ${styles.device}`} aria-pressed={i === device} onClick={() => setDevice(i)}>
              {name}
            </button>
          ))}
        </div>
        <p className={styles.text} role="status">
          {t.install[device]![1]}
        </p>
      </div>
    </div>
  );
}
