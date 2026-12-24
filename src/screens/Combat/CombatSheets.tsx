import { IconSpiral } from '@tabler/icons-react';
import { ArrowDown, ArrowUp, BookOpen, Skull, UserMinus, UserPlus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import type { Character } from '../../domain/types';
import { uk } from '../../strings/uk';
import styles from './Combat.module.css';

const t = uk.combat;

/**
 * ⋮ of a card (49, 53, 54, 56): «Стани ⚑» (players), «Вище», «Нижче», «Прибрати з бою».
 * The NPC screen and the tablet panel have no «Прибрати з бою» here: it is
 * the trash icon in their header (106).
 * «Вище» / «Нижче» keep the sheet open; the master closes it (76). When the
 * pressed button becomes disabled at the edge, focus moves to the other one.
 */
export function CardMenuSheet({
  name,
  player,
  canUp,
  canDown,
  onStates,
  onUp,
  onDown,
  onRemove,
  onClose,
  canRemove = true,
}: {
  name: string;
  player: boolean;
  canRemove?: boolean;
  canUp?: boolean;
  canDown?: boolean;
  onStates: () => void;
  /** Without «Вище» / «Нижче» when not given (the dashboard before 0.3-dashboard-order). */
  onUp?: () => void;
  onDown?: () => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);
  const pressed = useRef<'up' | 'down' | null>(null);
  useEffect(() => {
    if (pressed.current === 'up' && !canUp && canDown) downRef.current?.focus();
    if (pressed.current === 'down' && !canDown && canUp) upRef.current?.focus();
  }, [canUp, canDown]);
  return (
    <BottomSheet title={name} onClose={onClose}>
      {player && (
        <button type="button" className={styles.srow} onClick={onStates}>
          <IconSpiral stroke={1.75} aria-hidden="true" />
          {t.states}
        </button>
      )}
      {onUp && (
        <>
          <button
            ref={upRef}
            type="button"
            className={styles.srow}
            disabled={!canUp}
            onClick={() => {
              pressed.current = 'up';
              onUp();
            }}
          >
            <ArrowUp aria-hidden="true" />
            {t.up}
          </button>
          <button
            ref={downRef}
            type="button"
            className={styles.srow}
            disabled={!canDown}
            onClick={() => {
              pressed.current = 'down';
              onDown?.();
            }}
          >
            <ArrowDown aria-hidden="true" />
            {t.down}
          </button>
        </>
      )}
      {canRemove && onRemove && (
        <button type="button" className={`${styles.srow} ${styles.srowDanger}`} onClick={onRemove}>
          <UserMinus aria-hidden="true" />
          {t.remove}
        </button>
      )}
      {canRemove && onRemove && player && <p className={styles.hint}>{t.removeHintPlayer}</p>}
    </BottomSheet>
  );
}

/**
 * «Стани ⚑ · Борін» (56): the campaign's states as checkboxes. A state applied
 * earlier but no longer in the campaign list stays here until removed (19).
 */
export function StatesSheet({
  name,
  list,
  applied,
  onToggle,
  onClose,
}: {
  name: string;
  list: string[];
  applied: string[];
  onToggle: (state: string, on: boolean) => void;
  onClose: () => void;
}) {
  const lower = (s: string) => s.toLocaleLowerCase('uk');
  const on = new Set(applied.map(lower));
  const extra = applied.filter((a) => !list.some((l) => lower(l) === lower(a)));
  const rows = [...list, ...extra];
  return (
    <BottomSheet title={t.statesTitle(name)} onClose={onClose}>
      <div className={styles.sheetList}>
        {rows.map((state) => {
          const checked = on.has(lower(state));
          return (
            <button
              key={state}
              type="button"
              role="checkbox"
              aria-checked={checked}
              className={styles.srow}
              onClick={() => onToggle(state, !checked)}
            >
              <span className={`${styles.check} ${checked ? styles.checkOn : ''}`} aria-hidden="true">
                {checked && <IconSpiral stroke={1.75} />}
              </span>
              <span className={styles.srowText}>{state}</span>
            </button>
          );
        })}
      </div>
      <p className={styles.hint}>{t.statesHint(name)}</p>
    </BottomSheet>
  );
}

/** Where a new NPC card comes from (167): one entry per source. */
const ADD_SOURCES: { id: 'bestiary' | 'npc'; label: string; hint: string; icon: typeof Skull }[] = [
  { id: 'bestiary', label: t.fromBestiary, hint: t.fromBestiaryHint, icon: BookOpen },
  { id: 'npc', label: t.addNpcRow, hint: t.addNpcRowHint, icon: Skull },
];

/** «+» → «Додати в бій» (63): the add sources; players out of combat, when any. */
export function AddSheet({
  out,
  onBestiary,
  onNpc,
  onPlayer,
  onClose,
}: {
  out: Character[];
  onBestiary: () => void;
  onNpc: () => void;
  onPlayer: (character: Character) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet title={t.add} onClose={onClose}>
      {ADD_SOURCES.map((source) => (
        // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- The name is `source.label` inside.
        <button
          key={source.id}
          type="button"
          className={styles.srow}
          aria-describedby={`add-source-${source.id}`}
          onClick={source.id === 'bestiary' ? onBestiary : onNpc}
        >
          <source.icon aria-hidden="true" />
          <span className={styles.srowStack}>
            <span className={styles.srowText}>{source.label}</span>
            <span className={styles.srowSub} id={`add-source-${source.id}`} aria-hidden="true">
              {source.hint}
            </span>
          </span>
        </button>
      ))}
      {out.length > 0 && (
        <>
          <h3 className={styles.sheetLabel}>{t.playersOut}</h3>
          {out.map((c) => (
            <button key={c.id} type="button" className={styles.srow} onClick={() => onPlayer(c)}>
              <UserPlus aria-hidden="true" />
              <span className={styles.srowText}>{c.name}</span>
              <span className={styles.srowHint}>{uk.home.classLevel(c.className, c.level)}</span>
            </button>
          ))}
          <p className={styles.hint}>{t.playersOutHint}</p>
        </>
      )}
    </BottomSheet>
  );
}

/** «Завершити бій?» (65): «Ні» / «Так, завершити»; in preparation «Скасувати підготовку?» (149). */
export function EndSheet({ onYes, onClose, prep = false }: { onYes: () => void; onClose: () => void; prep?: boolean }) {
  return (
    <BottomSheet title={prep ? t.prepCancelTitle : t.endTitle} onClose={onClose} closeButton={false}>
      <p className={styles.sheetText}>{prep ? t.prepCancelText : t.endText}</p>
      <div className={styles.sheetActions}>
        <Button variant="secondary" block onClick={onClose}>
          {t.endNo}
        </Button>
        <Button variant="dangerSolid" block onClick={onYes}>
          {prep ? t.prepCancelYes : t.endYes}
        </Button>
      </div>
    </BottomSheet>
  );
}
