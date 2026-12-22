import { useBestiary } from '../../data/bestiary';
import type { Creature } from '../../domain/bestiary';

export type NpcCreature =
  | { kind: 'none' | 'loading' }
  /** Deleted from the bestiary. */
  | { kind: 'gone' }
  /** The bestiary is not on this device yet: not the same as deleted. */
  | { kind: 'wait' }
  | { kind: 'creature'; creature: Creature };

/** The creature of an NPC taken «З бестіарію» (200), as it is in the bestiary now. */
export function useNpcCreature(creatureId: string | undefined): NpcCreature {
  const { view } = useBestiary();
  if (!creatureId) return { kind: 'none' };
  if (view.kind === 'loading') return { kind: 'loading' };
  if (view.kind !== 'list') return { kind: 'wait' };
  const creature = view.data.find((c) => c.id === creatureId);
  return creature ? { kind: 'creature', creature } : { kind: 'gone' };
}
