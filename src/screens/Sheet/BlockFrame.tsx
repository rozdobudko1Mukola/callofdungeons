import { Eye, EyeOff, Lock } from 'lucide-react';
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
  /** Type name next to the title («ресурс ±», «числа»). */
  typeName: string;
  dashed?: boolean;
  children: ReactNode;
};

/** Block in «Збірка» (DESIGN_SYSTEM BuildBlock): title and type, then the value fields. */
export function BuildFrame({ title, typeName, dashed, children }: BuildProps) {
  return (
    <section className={`${styles.block} ${dashed ? styles.dashed : ''}`} aria-label={title}>
      <div className={styles.buildHead}>
        <h2 className={styles.buildName}>
          <b>{title}</b> <span className={styles.buildType}>{typeName}</span>
        </h2>
      </div>
      {children}
    </section>
  );
}
