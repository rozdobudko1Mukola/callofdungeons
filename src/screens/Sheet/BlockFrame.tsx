import { Eye, EyeOff, GripVertical, Lock, LockOpen, Settings, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { uk } from '../../strings/uk';
import { useDragHandle } from './dragHandle';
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
  /** Read-only sheet (26): the player has just changed it, for 5 s (DESIGN_SYSTEM Block). */
  lit?: boolean;
};

const TAGS: Record<FrameTag, { icon: ReactNode; text: string }> = {
  visible: { icon: <Eye aria-hidden="true" />, text: uk.sheet.tagVisible },
  static: { icon: <Lock aria-hidden="true" />, text: uk.sheet.tagStatic },
  private: { icon: <EyeOff aria-hidden="true" />, text: uk.sheet.tagPrivate },
};

/** Block of the sheet in «Гра» (DESIGN_SYSTEM Block). */
export function BlockFrame({ title, dashed, tags = [], icon, danger, aside, children, labelId, lit }: Props) {
  return (
    <section
      className={`${styles.block} ${dashed ? styles.dashed : ''} ${danger ? styles.danger : ''} ${lit ? styles.lit : ''}`}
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
        {lit && <JustChanged />}
        {aside}
      </div>
      {children}
    </section>
  );
}

/** «щойно змінилось» in the head of a block the player has just changed (26). */
export function JustChanged() {
  return <span className={styles.justChanged}>{uk.sheet.justChanged}</span>;
}

type BuildProps = {
  title: string;
  /** Type and mode next to the title («список · статичний»). */
  typeName: string;
  dashed?: boolean;
  tags?: FrameTag[];
  /** Grip ⠿: opens the move menu (plan 3c). */
  onMove?: () => void;
  /** ⚙: block settings (схема 25). */
  onSettings?: () => void;
  /** ×: deletes at once, «Повернути» in the toast. System blocks have none. */
  onDelete?: () => void;
  /** Lock icon: only a static block has one (spec розд. 3). */
  lock?: { locked: boolean; onToggle: () => void };
  children: ReactNode;
};

/**
 * Block in «Збірка» (DESIGN_SYSTEM BuildBlock): title and type, ⚙ and ×,
 * then the value fields. The lock icon shows the state
 * (`lock` locked, `lock-open` unlocked); a tap toggles it. The grip ⠿
 * opens the move menu; on a tablet it also lifts the block (0.2.1).
 */
export function BuildFrame({ title, typeName, dashed, tags = [], onMove, onSettings, onDelete, lock, children }: BuildProps) {
  return (
    <section className={`${styles.block} ${dashed ? styles.dashed : ''}`} aria-label={title}>
      <div className={styles.buildHead}>
        {onMove && <GripButton title={title} onClick={onMove} />}
        <h2 className={styles.buildName}>
          <b>{title}</b> <span className={styles.buildType}>{typeName}</span>
        </h2>
        {lock && (
          <button
            type="button"
            className={`${styles.iconButton} ${lock.locked ? styles.lockOn : ''}`}
            aria-label={lock.locked ? uk.sheet.unlockBlock(title) : uk.sheet.lockBlock(title)}
            onClick={lock.onToggle}
          >
            {lock.locked ? <Lock aria-hidden="true" /> : <LockOpen aria-hidden="true" />}
          </button>
        )}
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

/**
 * Grip ⠿ of a block in «Збірка» (Lucide `grip-vertical`): a tap opens the
 * move menu; on a tablet and desktop holding it lifts the block (0.2.1,
 * design/layout.md «Перетягування»).
 */
export function GripButton({ title, onClick }: { title: string; onClick: () => void }) {
  const handle = useDragHandle();
  return (
    <button
      type="button"
      ref={handle?.setActivatorNodeRef}
      className={styles.grip}
      aria-label={uk.sheet.moveLabel(title)}
      aria-haspopup="dialog"
      aria-describedby={handle?.attributes['aria-describedby']}
      {...handle?.listeners}
      onClick={() => {
        if (handle?.clickBlocked()) return;
        onClick();
      }}
    >
      <GripVertical aria-hidden="true" />
    </button>
  );
}
