import { ChevronDown, Eye, EyeOff, GripVertical, Lock, Settings, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { uk } from '../../strings/uk';
import { useDragHandle } from './dragHandle';
import styles from './Blocks.module.css';

export type FrameTag = 'visible' | 'static' | 'private';

/** A block with more than 10 rows (рішення 16): collapsed to the head with the count. */
export type Collapse = { collapsed: boolean; count: number; onToggle: () => void };

type Props = {
  title: string;
  /** Static blocks have a dashed frame and the lock mark (not only the line). */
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
  collapse?: Collapse;
  /** Number of spells or weapons, always in the head («Закляття · 8», 0.7). */
  count?: number;
};

const TAGS: Record<FrameTag, { icon: ReactNode; text: string }> = {
  visible: { icon: <Eye aria-hidden="true" />, text: uk.sheet.tagVisible },
  static: { icon: <Lock aria-hidden="true" />, text: uk.sheet.tagStatic },
  private: { icon: <EyeOff aria-hidden="true" />, text: uk.sheet.tagPrivate },
};

/**
 * A header mark: an icon only, no words (decision 107). The screen reader
 * reads the text; on desktop the same text is the hover tooltip.
 */
function FrameMark({ tag }: { tag: FrameTag }) {
  return (
    <span className={styles.tagIcon} role="img" aria-label={TAGS[tag].text} data-tip={TAGS[tag].text}>
      {TAGS[tag].icon}
    </span>
  );
}

/** Block of the sheet in «Гра» (DESIGN_SYSTEM Block). */
export function BlockFrame({ title, dashed, tags = [], icon, danger, aside, children, labelId, lit, collapse, count }: Props) {
  const shut = collapse?.collapsed === true;
  const total = shut ? collapse.count : count;
  return (
    <section
      className={`${styles.block} ${dashed ? styles.dashed : ''} ${danger ? styles.danger : ''} ${lit ? styles.lit : ''}`}
      aria-labelledby={labelId}
      aria-label={labelId ? undefined : title}
    >
      <div className={styles.head}>
        <h2 id={labelId} className={styles.label}>
          {icon}
          <span className={styles.labelText}>{total ? uk.sheet.collapsedTitle(title, total) : title}</span>
        </h2>
        {tags.map((t) => (
          <FrameMark key={t} tag={t} />
        ))}
        {lit && <JustChanged />}
        {aside}
        {collapse && <CollapseButton title={title} collapse={collapse} />}
      </div>
      {!shut && children}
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
  typeName?: string;
  /** Number of spells or weapons, always in the head («Закляття · 8», 0.7). */
  count?: number;
  dashed?: boolean;
  tags?: FrameTag[];
  /** Grip ⠿: opens the move menu (plan 3c). */
  onMove?: () => void;
  /** ⚙: block settings (схема 25). */
  onSettings?: () => void;
  /** ×: deletes at once, «Повернути» in the toast. System blocks have none. */
  onDelete?: () => void;
  children: ReactNode;
  collapse?: Collapse;
};

/**
 * Block in «Збірка» (DESIGN_SYSTEM BuildBlock): title and type, ⚙ and ×,
 * then the value fields. No lock toggle since 0.3 (decision 101). The grip ⠿
 * opens the move menu; on a tablet it also lifts the block (0.2.1).
 */
export function BuildFrame({ title, typeName, dashed, tags = [], onMove, onSettings, onDelete, children, collapse, count }: BuildProps) {
  const shut = collapse?.collapsed === true;
  const total = shut ? collapse.count : count;
  return (
    <section className={`${styles.block} ${dashed ? styles.dashed : ''}`} aria-label={title}>
      <div className={styles.buildHead}>
        {onMove && <GripButton title={title} onClick={onMove} />}
        <h2 className={styles.buildName}>
          <b>{total ? uk.sheet.collapsedTitle(title, total) : title}</b> {typeName && <span className={styles.buildType}>{typeName}</span>}
        </h2>
        {collapse && <CollapseButton title={title} collapse={collapse} />}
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
      {!shut && tags.length > 0 && (
        <div className={styles.buildTags}>
          {tags.map((t) => (
            <FrameMark key={t} tag={t} />
          ))}
        </div>
      )}
      {!shut && children}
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

/** Chevron ˅ in the head of a long block (рішення 16): 44 px, `aria-expanded`. */
function CollapseButton({ title, collapse }: { title: string; collapse: Collapse }) {
  const label = collapse.collapsed ? uk.sheet.expandLabel(title) : uk.sheet.collapseLabel(title);
  return (
    <button
      type="button"
      className={`${styles.chevron} ${collapse.collapsed ? styles.chevronShut : ''}`}
      aria-label={label}
      aria-expanded={!collapse.collapsed}
      data-tip={label}
      onClick={collapse.onToggle}
    >
      <ChevronDown aria-hidden="true" />
    </button>
  );
}
