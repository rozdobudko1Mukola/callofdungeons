import { useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { useBestiary } from '../../data/bestiary';
import { useOnline } from '../../data/useOnline';
import { challengeOf, findCreatures, NO_FILTER, type Creature, type CreatureFilter } from '../../domain/bestiary';
import { uk } from '../../strings/uk';
import { CreatureSearch, creatureSub } from '../Bestiary/CreatureSearch';
import styles from './Combat.module.css';

const t = uk.combat;
const b = uk.bestiary;

/**
 * «З бестіарію» (200, 214): search and the two filters of its own, empty on
 * every opening; a tap on a creature opens the NPC form filled in.
 */
export function PickCreatureSheet({
  onPick,
  onClose,
  query = '',
}: {
  onPick: (c: Creature) => void;
  onClose: () => void;
  /** Several creatures with the typed name: the search starts with it. */
  query?: string;
}) {
  const { view, retry } = useBestiary();
  const online = useOnline();
  const [filter, setFilter] = useState<CreatureFilter>({ ...NO_FILTER, query });
  const list = view.kind === 'list' ? view.data : [];
  const found = findCreatures(list, filter);
  const message = (text: string, hint?: string) => (
    <p className={styles.pickMessage}>
      {text}
      {hint && (
        <>
          <br />
          {hint}
        </>
      )}
    </p>
  );
  return (
    <BottomSheet title={t.fromBestiary} onClose={onClose}>
      {list.length > 0 && <CreatureSearch list={list} filter={filter} onChange={setFilter} />}
      <div className={styles.pickList}>
        {view.kind === 'loading' && (
          <p className={styles.pickMessage} role="status">
            {b.loadingLabel}
          </p>
        )}
        {view.kind === 'noCopy' && !online && message(t.pickNever, t.pickNeverHint)}
        {view.kind === 'noCopy' && online && (
          <>
            {message(t.pickError, t.pickNeverHint)}
            <Button variant="secondary" block onClick={retry}>
              {b.errorRetry}
            </Button>
          </>
        )}
        {view.kind === 'list' && list.length === 0 && message(t.pickEmpty, t.pickEmptyHint)}
        {list.length > 0 && found.length === 0 && (
          <>
            {message(b.noneTitle)}
            <Button variant="secondary" block onClick={() => setFilter(NO_FILTER)}>
              {b.noneReset}
            </Button>
          </>
        )}
        {found.map((c) => (
          <button key={c.id} type="button" className={styles.srow} onClick={() => onPick(c)}>
            <span className={styles.srowStack}>
              <span className={styles.srowText}>{c.name}</span> <span className={styles.srowSub}>{creatureSub(c, challengeOf(c))}</span>
            </span>{' '}
            <span className={styles.srowHint}>
              {b.hp} <b>{c.hpMax ?? '—'}</b> · {b.ac} <b>{c.ac ?? '—'}</b>
            </span>
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}
