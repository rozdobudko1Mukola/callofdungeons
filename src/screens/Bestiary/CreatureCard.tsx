import { ABILITY_NAMES } from './fields';
import { creatureWho, isBare, type CreatureInput } from '../../domain/bestiary';
import { uk } from '../../strings/uk';
import styles from './Bestiary.module.css';

const t = uk.bestiary;

/**
 * The body of a creature card, read-only (spec/bestiary.md «Картка істоти»):
 * AC, HP and speed first, then abilities, actions and the rest, the master's
 * notes last. An empty field is not shown. Also under the NPC in combat.
 */
export function CreatureCardBody({ creature: c, wide = false }: { creature: CreatureInput; wide?: boolean }) {
  const about = [creatureWho(c), c.challenge && t.cardChallenge(c.challenge)].filter(Boolean).join(' · ');
  const numbers = [
    { label: t.ac, value: c.ac, note: c.acNote },
    { label: t.hp, value: c.hpMax, note: c.hpFormula },
  ].filter((n) => n.value !== null || n.note);
  const parts = (['actions', 'traits', 'reactions', 'legendaryActions', 'lair'] as const).filter((k) => c[k]);
  const defence = (
    [
      'saves',
      'skills',
      'vulnerabilities',
      'resistances',
      'damageImmunities',
      'conditionImmunities',
      'senses',
      'languages',
    ] as const
  ).filter((k) => c[k]);

  return (
    <div className={styles.cardBody}>
      {about && <p className={styles.about}>{about}</p>}
      {numbers.length > 0 && (
        <div className={styles.numbers}>
          {numbers.map((n) => (
            <section key={n.label} className={`${styles.box} ${styles.number}`} aria-label={n.label}>
              <div className={styles.boxLabel}>{n.label}</div>
              <div className={styles.numberValue}>{n.value ?? '—'}</div>
              {n.note && <div className={styles.numberNote}>{n.note}</div>}
            </section>
          ))}
        </div>
      )}
      {c.speed && (
        <section className={`${styles.box} ${styles.speed}`}>
          <span className={styles.boxLabel}>{t.speed}</span>
          <span className={styles.speedValue}>{c.speed}</span>
        </section>
      )}
      {c.abilities.some(Boolean) && (
        <section className={`${styles.box} ${styles.abilities} ${wide ? styles.abilitiesWide : ''}`} aria-label={t.abilities}>
          {ABILITY_NAMES.map((name, i) =>
            c.abilities[i] ? (
              <div key={name}>
                <div className={styles.abilityName}>{name}</div>
                <div className={styles.abilityValue}>{c.abilities[i]}</div>
              </div>
            ) : null,
          )}
        </section>
      )}
      {parts.map((k) => (
        <section key={k} className={styles.box}>
          <h3 className={styles.boxTitle}>{t[k]}</h3>
          <p className={styles.boxText}>{c[k]}</p>
        </section>
      ))}
      {defence.length > 0 && (
        <section className={styles.box}>
          <h3 className={styles.boxTitle}>{t.defence}</h3>
          <dl className={styles.defence}>
            {defence.map((k) => (
              <div key={k}>
                <dt className={styles.defenceName}>{t[k]}</dt>
                <dd className={styles.boxText}>{c[k]}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {c.notes && (
        <section className={`${styles.box} ${styles.notes}`}>
          <h3 className={styles.boxTitle}>{t.notes}</h3>
          <p className={styles.boxText}>{c.notes}</p>
        </section>
      )}
      {isBare(c) && <p className={styles.dashed}>{t.bare}</p>}
    </div>
  );
}
