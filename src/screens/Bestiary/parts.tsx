// Parts of the master's bestiary (0.5) that the player's one (0.9) has too.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { challengeOf, type Creature } from '../../domain/bestiary';
import { uk } from '../../strings/uk';
import { creatureSub } from './CreatureSearch';
import styles from './Bestiary.module.css';

const t = uk.bestiary;

/** A row of a creature list; `label` and `badge` in the player's bestiary (0.9). */
export function CreatureRow({
  creature: c,
  to,
  current,
  label,
  badge,
}: {
  creature: Creature;
  to: string;
  current: boolean;
  /** Name for screen readers instead of the text of the row. */
  label?: string;
  /** «нове» after the name. */
  badge?: string;
}) {
  return (
    <Link
      to={to}
      className={`${styles.row} ${current ? styles.rowCurrent : ''}`}
      aria-current={current ? 'true' : undefined}
      aria-label={label}
    >
      <span className={styles.rowMain}>
        {badge ? (
          <span className={styles.rowHead}>
            <span className={styles.rowName}>{c.name}</span>
            <span className={styles.badge}>{badge}</span>
          </span>
        ) : (
          <span className={styles.rowName}>{c.name}</span>
        )}{' '}
        <span className={styles.rowSub}>{creatureSub(c, challengeOf(c))}</span>
      </span>{' '}
      <span className={styles.rowStats}>
        <span>
          {t.hp} <b>{c.hpMax ?? '—'}</b>
        </span>{' '}
        <span>
          {t.ac} <b>{c.ac ?? '—'}</b>
        </span>
      </span>
    </Link>
  );
}

/** Skeleton of the list. */
export function ListLoading() {
  return (
    <div className={styles.list} role="status" aria-busy="true">
      <span className="visually-hidden">{t.loadingLabel}</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <div key={n} className={styles.skeleton} aria-hidden="true" />
      ))}
    </div>
  );
}

export function Message({ title, text, alert, children }: { title: string; text: string; alert?: boolean; children?: ReactNode }) {
  return (
    <div className={`${styles.message} ${styles.middle}`} role={alert ? 'alert' : undefined}>
      <h2 className={styles.messageTitle}>{title}</h2>
      <p className={styles.messageText}>{text}</p>
      {children}
    </div>
  );
}

/** Two buttons: the safe one first and focused. */
export function AskSheet({
  title,
  text,
  more,
  no,
  yes,
  danger = false,
  onNo,
  onYes,
}: {
  title: string;
  text: string;
  /** More paragraphs; `false` is left out. */
  more?: (string | false)[];
  no: string;
  yes: string;
  danger?: boolean;
  onNo: () => void;
  onYes: () => void;
}) {
  return (
    <BottomSheet title={title} onClose={onNo} closeButton={false}>
      <p className={styles.sheetText}>{text}</p>
      {more?.map(
        (line) =>
          line && (
            <p key={line} className={styles.sheetText}>
              {line}
            </p>
          ),
      )}
      <div className={styles.sheetButtons}>
        <Button variant="secondary" block onClick={onNo}>
          {no}
        </Button>
        <Button variant={danger ? 'dangerSolid' : 'primary'} block onClick={onYes}>
          {yes}
        </Button>
      </div>
    </BottomSheet>
  );
}
