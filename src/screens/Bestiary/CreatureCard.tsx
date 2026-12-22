import type { ReactNode } from 'react';
import { ABILITY_NAMES } from './fields';
import { creatureData, creatureWho, isBare, type CreatureInput } from '../../domain/bestiary';
import { uk } from '../../strings/uk';
import styles from './Bestiary.module.css';

const t = uk.bestiary;

/** What an NPC has of its own: not repeated from the creature. */
const OWN = new Set(['name', 'ac', 'acNote', 'hpMax', 'hpFormula', 'speed']);

/**
 * The body of a creature card, read-only (spec/bestiary.md «Картка істоти»):
 * AC, HP and speed first, then abilities, actions and the rest, the master's
 * notes last. An empty field is not shown.
 */
export function CreatureCardBody({
  creature: c,
  wide = false,
  top,
  bare = t.bare,
}: {
  creature: CreatureInput;
  wide?: boolean;
  /** Above the card: «Показати гравцям» (0.9). */
  top?: ReactNode;
  /** Only a name so far. */
  bare?: string;
}) {
  const numbers = [
    { label: t.ac, value: c.ac, note: c.acNote },
    { label: t.hp, value: c.hpMax, note: c.hpFormula },
  ].filter((n) => n.value !== null || n.note);

  return (
    <div className={styles.cardBody}>
      {top}
      <About creature={c} />
      {numbers.length > 0 && (
        <div className={styles.numbers}>
          {numbers.map((n) => (
            <NumberBox key={n.label} {...n} />
          ))}
        </div>
      )}
      {c.speed && <SpeedBox speed={c.speed} />}
      <Sections creature={c} wide={wide} />
      {isBare(c) && <p className={styles.dashed}>{bare}</p>}
    </div>
  );
}

/** «КЗ 15» with a note under it; also the AC of an NPC in combat. */
export function NumberBox({ label, value, note }: { label: string; value: number | null; note?: string }) {
  return (
    <section className={`${styles.box} ${styles.number}`} aria-label={label}>
      <div className={styles.boxLabel}>{label}</div>
      <div className={styles.numberValue}>{value ?? '—'}</div>
      {note && <div className={styles.numberNote}>{note}</div>}
    </section>
  );
}

export function SpeedBox({ speed }: { speed: string }) {
  return (
    <section className={`${styles.box} ${styles.speed}`} aria-label={t.speed}>
      <span className={styles.boxLabel}>{t.speed}</span>
      <span className={styles.speedValue}>{speed}</span>
    </section>
  );
}

/**
 * The sections of a creature under an NPC taken «З бестіарію» (200, 223),
 * read-only: without the name, AC, HP and speed, which are the NPC's own.
 */
export function CreatureSections({ creature: c, wide }: { creature: CreatureInput; wide: boolean }) {
  // Nothing but the name and the numbers: no empty region.
  if (Object.keys(creatureData(c)).every((k) => OWN.has(k))) return null;
  return (
    <section className={styles.cardBody} aria-label={uk.combat.creatureCard}>
      <About creature={c} />
      <Sections creature={c} wide={wide} notesTitle={uk.combat.creatureNotes} />
    </section>
  );
}

function About({ creature: c }: { creature: CreatureInput }) {
  const about = [creatureWho(c), c.challenge && t.cardChallenge(c.challenge)].filter(Boolean).join(' · ');
  return about ? <p className={styles.about}>{about}</p> : null;
}

function Sections({ creature: c, wide, notesTitle = t.notes }: { creature: CreatureInput; wide: boolean; notesTitle?: string }) {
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
    <>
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
          <h3 className={styles.boxTitle}>{notesTitle}</h3>
          <p className={styles.boxText}>{c.notes}</p>
        </section>
      )}
    </>
  );
}
