import { IconSpiral } from '@tabler/icons-react';
import { ArrowDown, ArrowUp, Minus, Plus, Skull, UserMinus, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import {
  batchNames,
  checkNpcName,
  NPC_BATCH_MAX,
  NPC_NAME_MAX,
  parseSmallInt,
  type NpcInput,
} from '../../domain/combat';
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

/** «+» → «Додати в бій» (63): an NPC or monster; players out of combat, when any. */
export function AddSheet({
  out,
  onNpc,
  onPlayer,
  onClose,
}: {
  out: Character[];
  onNpc: () => void;
  onPlayer: (character: Character) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet title={t.add} onClose={onClose}>
      <button type="button" className={styles.srow} onClick={onNpc}>
        <Skull aria-hidden="true" />
        {t.addNpcRow}
      </button>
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

type NumberError = 'number' | 'positive' | null;

/** «Додати НПС» (64): «Додати N» always enabled, errors under the fields on press. */
export function AddNpcSheet({ onAdd, onClose }: { onAdd: (input: NpcInput) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [count, setCount] = useState(1);
  const [hpMax, setHpMax] = useState('');
  const [ac, setAc] = useState('');
  const [initiative, setInitiative] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    hpMax: NumberError;
    ac: NumberError;
    initiative: NumberError;
  }>({
    hpMax: null,
    ac: null,
    initiative: null,
  });
  const nameRef = useRef<HTMLInputElement>(null);
  const shown = name.trim() === '' ? '' : name.trim();
  const preview = shown ? batchNames(shown, count) : [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = checkNpcName(name);
    const hp = parseSmallInt(hpMax, 0);
    const armour = parseSmallInt(ac, 0);
    const ini = parseSmallInt(initiative);
    const next = {
      hpMax: hp === undefined ? ('positive' as const) : null,
      ac: armour === undefined ? ('positive' as const) : null,
      initiative: ini === undefined ? ('number' as const) : null,
    };
    setErrors(next);
    setNameError(check.ok ? null : check.reason === 'empty' ? t.errName : t.errNameLong);
    if (!check.ok) {
      nameRef.current?.focus();
      return;
    }
    if (hp === undefined || armour === undefined || ini === undefined) return;
    onAdd({ name: check.name, count, hpMax: hp, ac: armour, initiative: ini });
  };

  const numberError = (e: NumberError) => (e === 'positive' ? t.errNumberPositive : e === 'number' ? t.errNumber : null);
  const hint =
    preview.length > 3 ? t.batchHintMany(preview[0] ?? '', preview[preview.length - 1] ?? '', preview.length) : t.batchHint(preview);

  return (
    <BottomSheet title={t.addNpcTitle} onClose={onClose} initialFocus={nameRef}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <Field
          ref={nameRef}
          label={t.name}
          required
          value={name}
          maxChars={NPC_NAME_MAX}
          error={nameError}
          autoComplete="off"
          onValueChange={(v) => {
            setName(v);
            setNameError(null);
          }}
        />
        <div className={styles.stepperField}>
          <span className={styles.fieldLabel} id="npc-count-label">
            {t.count}
          </span>
          <div className={styles.stepper} role="group" aria-labelledby="npc-count-label">
            <button
              type="button"
              className={styles.stepButton}
              aria-label={t.less}
              disabled={count <= 1}
              onClick={() => setCount((n) => Math.max(1, n - 1))}
            >
              <Minus aria-hidden="true" />
            </button>
            <span className={styles.stepValue} aria-live="polite">
              {count}
            </span>
            <button
              type="button"
              className={styles.stepButton}
              aria-label={t.more}
              disabled={count >= NPC_BATCH_MAX}
              onClick={() => setCount((n) => Math.min(NPC_BATCH_MAX, n + 1))}
            >
              <Plus aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className={styles.three}>
          <Field label={t.hpMax} inputMode="numeric" value={hpMax} onValueChange={setHpMax} error={numberError(errors.hpMax)} />
          <Field label={t.ac} inputMode="numeric" value={ac} onValueChange={setAc} error={numberError(errors.ac)} />
          <Field
            label={t.initiative}
            inputMode="numeric"
            value={initiative}
            onValueChange={setInitiative}
            error={numberError(errors.initiative)}
          />
        </div>
        <p className={styles.hint}>{hint}</p>
        <Button type="submit" block>
          {t.addN(count)}
        </Button>
      </form>
    </BottomSheet>
  );
}

/** «Завершити бій?» (65): «Ні» / «Так, завершити». */
export function EndSheet({ onYes, onClose }: { onYes: () => void; onClose: () => void }) {
  return (
    <BottomSheet title={t.endTitle} onClose={onClose} closeButton={false}>
      <p className={styles.sheetText}>{t.endText}</p>
      <div className={styles.sheetActions}>
        <Button variant="secondary" block onClick={onClose}>
          {t.endNo}
        </Button>
        <Button variant="dangerSolid" block onClick={onYes}>
          {t.endYes}
        </Button>
      </div>
    </BottomSheet>
  );
}
