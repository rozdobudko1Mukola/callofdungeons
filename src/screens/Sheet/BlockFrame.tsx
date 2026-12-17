import { Eye, EyeOff, Lock, Settings, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { uk } from '../../strings/uk';
import styles from './Blocks.module.css';

export type FrameTag = 'visible' | 'static' | 'private';

type Props = {
  title: string;
  /** Static blocks have a dashed frame and the word «статичний» (not only the line). */
  dashed?: boolean;
  tags?: FrameTag[];
  /** Icon before the label (КЗ, слоти, смерть-рятунки). */
  icon?: ReactNode;
  danger?: boolean;
  /** Extra element on the right of the head (death saves «ХП = 0»). */
  aside?: ReactNode;
  children: ReactNode;
  labelId?: string;
};

const TAGS: Record<FrameTag, { icon: ReactNode; text: string }> = {
  visible: { icon: <Eye aria-hidden="true" />, text: uk.sheet.tagVisible },
  static: { icon: <Lock aria-hidden="true" />, text: uk.sheet.tagStatic },
  private: { icon: <EyeOff aria-hidden="true" />, text: uk.sheet.tagPrivate },
};

/** Block of the sheet in «Гра» (DESIGN_SYSTEM Block). */
export function BlockFrame({ title, dashed, tags = [], icon, danger, aside, children, labelId }: Props) {
  return (
    <section
      className={`${styles.block} ${dashed ? styles.dashed : ''} ${danger ? styles.danger : ''}`}
      aria-labelledby={labelId}
      aria-label={labelId ? undefined : title}
    >
      <div className={styles.head}>
        <h2 id={labelId} className={styles.label}>
          {icon}
          <span className={styles.labelText}>{title}</span>
        </h2>
        {tags.map((t) => (
          <span key={t} className={styles.tag}>
            {TAGS[t].icon}
            {TAGS[t].text}
          </span>
        ))}
        {aside}
      </div>
      {children}
    </section>
  );
}

type BuildProps = {
  title: string;
  /** Type and mode next to the title («список · статичний»). */
  typeName: string;
  dashed?: boolean;
  tags?: FrameTag[];
  /** ⚙: block settings (схема 25). */
  onSettings?: () => void;
  /** ×: deletes at once, «Повернути» in the toast. System blocks have none. */
  onDelete?: () => void;
  children: ReactNode;
};

/**
 * Block in «Збірка» (DESIGN_SYSTEM BuildBlock): title and type, ⚙ and ×,
 * then the value fields. Grip and lock come with reordering and locks (plan 3c).
 */
export function BuildFrame({ title, typeName, dashed, tags = [], onSettings, onDelete, children }: BuildProps) {
  return (
    <section className={`${styles.block} ${dashed ? styles.dashed : ''}`} aria-label={title}>
      <div className={styles.buildHead}>
        <h2 className={styles.buildName}>
          <b>{title}</b> <span className={styles.buildType}>{typeName}</span>
        </h2>
        {onSettings && (
          <button
            type="button"
            className={styles.iconButton}
            aria-label={uk.sheet.settingsLabel(title)}
            aria-haspopup="dialog"
            onClick={onSettings}
          >
            <Settings aria-hidden="true" />
          </button>
        )}
        {onDelete && (
          <button type="button" className={styles.iconButton} aria-label={uk.sheet.deleteLabel(title)} onClick={onDelete}>
            <X aria-hidden="true" />
          </button>
        )}
      </div>
      {tags.length > 0 && (
        <div className={styles.buildTags}>
          {tags.map((t) => (
            <span key={t} className={styles.tag}>
              {TAGS[t].icon}
              {TAGS[t].text}
            </span>
          ))}
        </div>
      )}
      {children}
    </section>
  );
}
