import { Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Toast } from '../../components/Toast/Toast';
import type { Creature } from '../../domain/bestiary';
import { addNpcsUpdate, addPlayerUpdate, fitsInCombat, PARTICIPANTS_MAX, playersOut, undoRemoveUpdate, type Removed } from '../../domain/combat';
import { uk } from '../../strings/uk';
import { AddNpcSheet, AddSheet } from './CombatSheets';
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

/** «+» with «Повернути» for 5 s left of it; «+» stays tappable (decision 155). */
export function CombatFab({ state, removed, onAdd }: { state: CombatState; removed: RemovedState; onAdd: () => void }) {
  const { c, rows, write } = state;
  const { last } = removed;
  if (!c) return null;
  const entry = last?.entry;
  const name = entry?.kind === 'npc' ? entry.name : (rows.find((r) => r.member.uid === entry?.uid)?.character.name ?? '');
  return (
    <div className={styles.fabRow}>
      {last && (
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
      )}
      <button type="button" className={styles.fab} aria-label={t.add} aria-haspopup="dialog" onClick={onAdd}>
        <Plus aria-hidden="true" />
      </button>
    </div>
  );
}

export type AddStep = 'add' | 'pick' | 'addNpc';

/** «+» on every device (63, 181): «Додати в бій», then the NPC form, empty or filled «З бестіарію». */
export function AddToCombat({ state, step, onStep }: { state: CombatState; step: AddStep; onStep: (step: AddStep | null) => void }) {
  const { c, players, rows, write } = state;
  const [creature, setCreature] = useState<Creature | undefined>();
  if (!c) return null;
  const close = () => onStep(null);
  if (step === 'pick') {
    return (
      <PickCreatureSheet
        onPick={(picked) => {
          setCreature(picked);
          onStep('addNpc');
        }}
        onClose={close}
      />
    );
  }
  if (step === 'addNpc') {
    return (
      <AddNpcSheet
        creature={creature}
        onAdd={(input) => {
          if (!fitsInCombat(c, input.count)) return t.errTooMany(PARTICIPANTS_MAX, c.entries.length);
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
