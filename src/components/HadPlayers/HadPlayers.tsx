import { Info, X } from 'lucide-react';
import { uk } from '../../strings/uk';
import styles from './HadPlayers.module.css';

/**
 * «У копії були: Арін, Лілея» (decisions 131, 138): the players of a restored
 * copy, a hint only. With `onClose` — ✕ «Закрити підказку» (143).
 */
export function HadPlayers({ names, onClose }: { names: string[]; onClose?: () => void }) {
  return (
    <div className={styles.hint} role="status">
      <Info className={styles.icon} aria-hidden="true" />
      <p className={styles.text}>
        <b>{uk.campaignBackup.hadPlayers(names.join(', '))}.</b> {uk.campaignBackup.hadPlayersHint}
      </p>
      {onClose && (
        <button type="button" className={styles.close} aria-label={uk.campaignBackup.closeHint} onClick={onClose} data-icon>
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
