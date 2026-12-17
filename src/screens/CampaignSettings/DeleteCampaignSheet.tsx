import { TriangleAlert, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { LIMITS } from '../../domain/fields';
import { uk } from '../../strings/uk';
import styles from './CampaignSettingsScreen.module.css';

const t = uk.campaignSettings;

type Props = {
  name: string;
  online: boolean;
  /** Runs the delete (scenario 6); a repeated call finishes an interrupted one. */
  onDelete: () => Promise<void>;
  onDeleted: () => void;
  onClose: () => void;
};

/**
 * Confirmation 28C (spec розд. 18): «Видалити» works only when the typed name
 * matches exactly (edge spaces trimmed, case kept) and the device is online.
 */
export function DeleteCampaignSheet({ name, online, onDelete, onDeleted, onClose }: Props) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const done = useRef(onDeleted);
  done.current = onDeleted;

  // The network dropped mid-delete: the master may try again once it is back.
  useEffect(() => {
    if (!online && busy) {
      setBusy(false);
      setFailed(true);
    }
  }, [online, busy]);

  const matches = typed.trim() === name;
  const ready = matches && online && !busy;
  const run = () => {
    if (!ready) return;
    setBusy(true);
    setFailed(false);
    onDelete().then(
      () => done.current(),
      () => {
        setBusy(false);
        setFailed(true);
      },
    );
  };

  return (
    <BottomSheet title={t.deleteTitle(name)} onClose={onClose} closeButton={false} initialFocus={cancel}>
      <div className={styles.confirm}>
        <ul className={styles.points}>
          {t.deletePoints.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <Field
          label={t.confirmLabel}
          value={typed}
          onValueChange={setTyped}
          placeholder={name}
          maxChars={LIMITS.campaignName + 10}
          counterFrom={Infinity}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={busy}
        />
        {!online && (
          <p className={styles.note}>
            <WifiOff aria-hidden="true" />
            {t.deleteNeedsNetwork}
          </p>
        )}
        {failed && online && (
          <p className={`${styles.note} ${styles.failed}`} role="alert">
            <TriangleAlert aria-hidden="true" />
            {t.deleteFailed}
          </p>
        )}
        <div className={styles.buttons}>
          <Button ref={cancel} variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button variant={ready ? 'dangerSolid' : 'secondary'} disabled={!ready} onClick={run}>
            {busy ? t.deleting : t.confirmDelete}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
