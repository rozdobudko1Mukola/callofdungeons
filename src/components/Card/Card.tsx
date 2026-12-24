import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import styles from './Card.module.css';

type Props = {
  to: string;
  title: string;
  /** Role tag: «Майстер» (accent) or «Гравець». */
  tag?: { text: string; accent?: boolean };
  lines: ReactNode[];
  /** Character without a campaign: transparent, dashed frame. */
  free?: boolean;
  /** Full text for screen readers (visible text may be cut with an ellipsis). */
  label: string;
};

/** List card (DESIGN_SYSTEM розд. 6, Card): the whole card is a link. */
export function Card({ to, title, tag, lines, free = false, label }: Props) {
  return (
    <Link to={to} className={`${styles.card} ${free ? styles.free : ''}`} aria-label={label}>
      <span className={styles.body}>
        <span className={styles.row1}>
          <span className={styles.title}>{title}</span>
          {tag && <span className={`${styles.tag} ${tag.accent ? styles.accent : ''}`}>{tag.text}</span>}
        </span>
        {lines.map((line, i) => (
          <span key={i} className={styles.meta}>
            {typeof line === 'string' ? <span className={styles.text}>{line}</span> : line}
          </span>
        ))}
      </span>
      <ChevronRight className={styles.chevron} aria-hidden="true" />
    </Link>
  );
}
