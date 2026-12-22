import { Plus } from 'lucide-react';
import { useId } from 'react';
import { Button } from '../../components/Button/Button';
import styles from './Spells.module.css';

/** «Додати закляття», «Додати зброю»: off at the limit, with the limit written under it (not only grey). */
export function AddRecord({
  primary,
  label,
  blockId,
  limit,
  onAdd,
}: {
  primary?: boolean;
  label: string;
  /** The focus comes back to this button from the form. */
  blockId: string;
  limit: string | null;
  onAdd: () => void;
}) {
  const id = useId();
  return (
    <div className={styles.add}>
      <Button
        variant={primary ? 'primary' : 'secondary'}
        block
        data-record-add={blockId}
        disabled={limit !== null}
        aria-describedby={limit ? id : undefined}
        onClick={onAdd}
      >
        <Plus aria-hidden="true" />
        {label}
      </Button>
      {limit && (
        <p id={id} className={styles.hint}>
          {limit}
        </p>
      )}
    </div>
  );
}
