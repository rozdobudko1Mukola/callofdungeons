import { useLayout } from '../../app/useLayout';
import { useBestiary } from '../../data/bestiary';
import { uk } from '../../strings/uk';
import { CreatureCardBody } from '../Bestiary/CreatureCard';
import styles from './Combat.module.css';

const t = uk.combat;

/**
 * The creature card under an NPC taken «З бестіарію» (200): read-only, always
 * as it is in the bestiary now. The NPC's own values stay above it.
 */
export function NpcCreature({ creatureId }: { creatureId: string }) {
  const { view } = useBestiary();
  const wide = useLayout() === 'landscape';
  if (view.kind === 'loading') return null;
  const creature = view.kind === 'list' ? view.data.find((c) => c.id === creatureId) : undefined;
  if (!creature) {
    // Not on this device yet is not the same as deleted.
    return <p className={styles.creatureMessage}>{view.kind === 'list' ? t.creatureGone : t.creatureWait}</p>;
  }
  return (
    <section className={styles.creature} aria-label={t.creatureCard}>
      <header className={styles.creatureHead}>
        <h2 className={styles.creatureName}>{creature.name}</h2>
        <span className={`${styles.tag} ${styles.tagMuted}`}>{t.creatureTag}</span>
      </header>
      <CreatureCardBody creature={creature} wide={wide} />
    </section>
  );
}
