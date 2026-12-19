import { useId } from 'react';
import { ClassLevel } from '../../components/ClassLevel/ClassLevel';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { useNow } from '../../data/useNow';
import type { Roster } from '../../data/useRoster';
import { clockText, isOnlineAt, plural } from '../../domain/presence';
import { uk } from '../../strings/uk';
import styles from './Combat.module.css';

const t = uk.combat;

/**
 * «Хто буде в бою» (decision 147): without a fight, on a landscape tablet and
 * desktop, the campaign's players as read-only cards in two columns — name,
 * class and level, online, ХП, КЗ, пас. уваж. No actions.
 */
export function CombatPreview({ roster }: { roster: Roster }) {
  const id = useId();
  const now = useNow();
  const count = roster.kind === 'list' ? roster.rows.length : null;
  return (
    <section className={styles.preview} aria-labelledby={id}>
      <header className={styles.previewHead}>
        <h2 id={id} className={styles.previewTitle}>
          {t.whoTitle}
        </h2>
        {count !== null && count > 0 && (
          <p className={styles.previewSub}>{t.whoSub(`${count} ${plural(count, ...uk.home.playerWords)}`)}</p>
        )}
      </header>
      <div className={styles.previewMain}>
        {roster.kind === 'loading' ? (
          <Skeleton count={4} height="var(--player-row-min-h)" label={t.whoLoading} />
        ) : roster.kind === 'noCopy' ? (
          <p className={styles.previewNote} role="alert">
            {t.whoError}
          </p>
        ) : roster.rows.length === 0 ? (
          <p className={styles.previewNote}>{t.whoEmpty}</p>
        ) : (
          <ul className={styles.previewList}>
            {roster.rows.map(({ member, character: c }) => {
              const at = roster.live ? now : (roster.syncedAt ?? now);
              const playerOnline = isOnlineAt(member.lastSeenAt, at);
              const grey = !roster.live || !playerOnline;
              const lastMs = playerOnline ? (roster.syncedAt ?? now) : (member.lastSeenAt?.getTime() ?? null);
              const time = grey && lastMs !== null ? clockText(lastMs, now) : null;
              const { hp, hpMax, ac, passivePerception } = c.summary;
              const label = [
                c.name,
                uk.home.classLevel(c.className, c.level),
                grey ? [t.offline, time].filter(Boolean).join(' ') : t.online,
                `${t.hp} ${hp} / ${hpMax}`,
                `${t.ac} ${ac}`,
                `${uk.dashboard.passivePerception} ${passivePerception}`,
              ].join(', ');
              return (
                <li key={member.id} className={`${styles.previewCard} ${grey ? styles.previewOff : ''}`} aria-label={label}>
                  <span className={styles.previewTop} aria-hidden="true">
                    <span className={styles.nm}>{c.name}</span>
                    <ClassLevel className={c.className} level={c.level} tone={styles.classLevel} />
                    <span className={`${styles.cl} ${styles.status} ${styles.previewStatus}`}>
                      <span className={`${styles.dot} ${grey ? styles.dotOff : ''}`} />
                      {grey ? time : t.online}
                    </span>
                  </span>
                  <span className={styles.previewValues} aria-hidden="true">
                    {t.hp} <b>{`${hp} / ${hpMax}`}</b> · {t.ac} <b>{ac}</b> · {uk.dashboard.passivePerception.toLowerCase()} <b>{passivePerception}</b>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
