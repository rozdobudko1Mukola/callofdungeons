import { Plus } from 'lucide-react';
import { useId } from 'react';
import { PALETTE_TYPES } from '../../domain/blocks';
import type { BlockType } from '../../domain/types';
import { uk } from '../../strings/uk';
import styles from './Blocks.module.css';

const t = uk.sheet;

/**
 * «Додати блок» in «Збірка» (spec розд. 3, artboard «Збірка»), the same types
 * in every tab (245); «Список записів» shows as a later version (0.8), grey
 * and not a button. On a tablet two tabs are open at once (left column
 * and right part), so the title names the tab (artboard «Збірка на планшеті»).
 */
export function Palette({ tabTitle, onAdd }: { tabTitle?: string; onAdd: (type: BlockType) => void }) {
  const id = useId();
  return (
    <section className={`${styles.block} ${styles.dashed} ${styles.paletteBlock}`} aria-labelledby={id}>
      <div className={styles.head}>
        <h2 id={id} className={styles.label}>
          <span className={styles.labelText}>{tabTitle ? t.addBlockTo(tabTitle) : t.addBlockTitle}</span>
        </h2>
      </div>
      <ul className={styles.palette}>
        {PALETTE_TYPES.map((type) => (
          <li key={type}>
            <button
              type="button"
              className={styles.chip}
              aria-label={t.addBlockLabel(t.paletteChips[type], tabTitle)}
              onClick={() => onAdd(type)}
            >
              <Plus aria-hidden="true" />
              {t.paletteChips[type]}
            </button>
          </li>
        ))}
        <li>
          <span className={`${styles.chip} ${styles.chipLater}`}>{t.recordsLater}</span>
        </li>
      </ul>
    </section>
  );
}
