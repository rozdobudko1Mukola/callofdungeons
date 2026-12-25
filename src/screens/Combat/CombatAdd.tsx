import { Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { Toast } from '../../components/Toast/Toast';
import type { Creature } from '../../domain/bestiary';
import { addNpcsUpdate, addPlayerUpdate, fitsInCombat, PARTICIPANTS_MAX, playersOut, undoRemoveUpdate, type Removed } from '../../domain/combat';
import { uk } from '../../strings/uk';
import { AddNpcSheet, CreateNpcSheet, type NpcStart } from './AddNpc';
import { AddSheet } from './CombatSheets';
import { PickCreatureSheet } from './PickCreature';
import type { CombatState } from './useCombatState';
import styles from './Combat.module.css';

const t = uk.combat;
const UNDO_MS = 5_000;

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** The last card removed from combat: «Повернути» lasts 5 s. */
export function useRemoved(initial: Removed | null) {
  const [last, set] = useState<Removed | null>(initial);
  useEffect(() => {
    if (!last) return;
    const timer = setTimeout(() => set(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [last]);
  return useMemo(() => ({ last, set }), [last]);
}

export type RemovedState = ReturnType<typeof useRemoved>;

type UndoProps = { state: CombatState; removed: RemovedState };

/** «Повернути» for 5 s after a card is removed (69). */
function UndoToast({ state, removed }: UndoProps) {
  const { c, rows, write } = state;
  const { last } = removed;
  if (!c || !last) return null;
  const { entry } = last;
  const name = entry.kind === 'npc' ? entry.name : (rows.find((r) => r.member.uid === entry.uid)?.character.name ?? '');
  return (
    <Toast
      inline
      action={{
        label: t.undo,
        onClick: () => {
          write(undoRemoveUpdate(last, c));
          removed.set(null);
        },
      }}
    >
      {t.removed(name)}
    </Toast>
  );
}

/** Phone: the round «+» with «Повернути» left of it; «+» stays tappable (decision 155). */
export function CombatFab({ state, removed, onAdd }: UndoProps & { onAdd: () => void }) {
  if (!state.c) return null;
  return (
    <div className={styles.fabRow}>
      <UndoToast state={state} removed={removed} />
      <button type="button" className={styles.fab} aria-label={t.add} aria-haspopup="dialog" onClick={onAdd} data-icon>
        <Plus aria-hidden="true" />
      </button>
    </div>
  );
}

/** Tablet and desktop: «+ Додати» in the header (221). */
export function AddButton({ onAdd }: { onAdd: () => void }) {
  return (
    <Button variant="secondary" className={styles.addButton} aria-label={t.add} aria-haspopup="dialog" onClick={onAdd}>
      <Plus aria-hidden="true" />
      {t.addShort}
    </Button>
  );
}

/** Tablet and desktop: «Повернути» under the scrolled cards, in its own row: it covers no button (221). */
export function UndoRow(props: UndoProps) {
  if (!props.state.c || !props.removed.last) return null;
  return (
    <div className={styles.undoRow}>
      <UndoToast {...props} />
    </div>
  );
}

export type AddStep = 'add' | 'pick' | 'addNpc';

/** «+» on every device (63, 181): «Додати в бій», then the form of a new creature or the NPC form filled «З бестіарію». */
export function AddToCombat({ state, step, onStep }: { state: CombatState; step: AddStep; onStep: (step: AddStep | null) => void }) {
  const { c, players, rows, write, writeWithCreature } = state;
  const [creature, setCreature] = useState<Creature | undefined>();
  // «Взяти з бестіарію» after a name the bestiary has: the count, the initiative and, with several cards, the search.
  const [start, setStart] = useState<NpcStart & { query?: string }>();
  if (!c) return null;
  const close = () => onStep(null);
  if (step === 'pick') {
    return (
      <PickCreatureSheet
        query={start?.query}
        onPick={(picked) => {
          setCreature(picked);
          onStep('addNpc');
        }}
        onClose={close}
      />
    );
  }
  const refuse = (count: number) => (fitsInCombat(c, count) ? null : t.errTooMany(PARTICIPANTS_MAX, c.entries.length));
  if (step === 'addNpc' && !creature) {
    return (
      <CreateNpcSheet
        onCreate={(input, count, initiative) => {
          const refused = refuse(count);
          if (refused) return refused;
          const { name, hpMax, hpFormula, ac, acNote, speed } = input;
          writeWithCreature(input, (creatureId) => addNpcsUpdate(c, { name, count, hpMax, hpFormula, ac, acNote, initiative, speed, creatureId }, newId).update);
          close();
          return null;
        }}
        onTake={(found, typed) => {
          const one = found.length === 1 ? found[0] : undefined;
          setCreature(one);
          setStart({ ...typed, query: found[0]?.name });
          onStep(one ? 'addNpc' : 'pick');
        }}
        onClose={close}
      />
    );
  }
  if (step === 'addNpc' && creature) {
    return (
      <AddNpcSheet
        creature={creature}
        start={start}
        onAdd={(input) => {
          const refused = refuse(input.count);
          if (refused) return refused;
          write(addNpcsUpdate(c, input, newId).update);
          close();
          return null;
        }}
        onClose={close}
      />
    );
  }
  const out = playersOut(c, players)
    .map((uid) => rows.find((r) => r.member.uid === uid)?.character)
    .filter((x) => x !== undefined);
  return (
    <AddSheet
      out={out}
      onBestiary={() => onStep('pick')}
      onNpc={() => onStep('addNpc')}
      onPlayer={(ch) => {
        const row = rows.find((r) => r.character.id === ch.id);
        if (row) write(addPlayerUpdate(c, row.member.uid));
        close();
      }}
      onClose={close}
    />
  );
}
