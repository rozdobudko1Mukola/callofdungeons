import { UserMinus } from 'lucide-react';
import { useId } from 'react';
import { Button } from '../../components/Button/Button';
import { uk } from '../../strings/uk';
import styles from './Combat.module.css';

const t = uk.combat;

/** «Прибрати з бою» under a player's read-only sheet in preparation (182). */
export function RemovePlayer({ onRemove }: { onRemove: () => void }) {
  const hint = useId();
  return (
    <div className={styles.removePlayer}>
      <Button block variant="danger" aria-describedby={hint} onClick={onRemove}>
        <UserMinus aria-hidden="true" />
        {t.remove}
      </Button>
      <p id={hint} className={`${styles.hint} ${styles.center}`}>
        {t.removeHintPlayer}
      </p>
    </div>
  );
}
