import { ArrowLeft, Check, EllipsisVertical, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { useLayout } from '../../app/useLayout';
import { NumberedName } from '../../components/NumberedName/NumberedName';
import { hpLevel } from '../../domain/blocks';
import { isDown, npcHpStep, npcHpTyped, shownNumber, type NpcEntry } from '../../domain/combat';
import { removeCondition } from '../../domain/conditions';
import type { ConditionsData } from '../../domain/types';
import { uk } from '../../strings/uk';
import { CreatureSections, NumberBox, SpeedBox } from '../Bestiary/CreatureCard';
import { ShareCreature } from '../Bestiary/ShareCreature';
import { AddConditionSheet } from '../Sheet/Conditions';
import { NpcForm } from './NpcForm';
import { useNpcCreature } from './useNpcCreature';
import styles from './Combat.module.css';

const t = uk.combat;
const dash = '—';

type Data = Record<string, unknown>;

type HeadProps = {
  /** «Змінити» is open: the owner of the panel keeps it, so another card closes it. */
  editing: boolean;
  onEdit: () => void;
  onDone: () => void;
  /** «Прибрати з бою» (106): the queue shows «Повернути» for 5 s. */
  onRemove: () => void;
  /** ⋮; none in preparation (194). */
  onMenu?: () => void;
  failed: RefObject<boolean>;
};

/** Pencil, trash and ⋮ of the panel; «Готово» of the form. Also in the header of the preparation drawer. */
export function NpcActions({ editing, onEdit, onDone, onRemove, onMenu, failed }: HeadProps) {
  const pencil = useRef<HTMLButtonElement>(null);
  const was = useRef(editing);
  useEffect(() => {
    if (was.current && !editing) pencil.current?.focus();
    was.current = editing;
  }, [editing]);
  if (editing) {
    // Only an error that this very press brings up (it takes the focus out of the field) keeps the form open.
    const forget = () => {
      failed.current = false;
    };
    return (
      <button type="button" className={styles.doneButton} onPointerDown={forget} onKeyDown={forget} onClick={() => !failed.current && onDone()}>
        <Check aria-hidden="true" />
        {t.done}
      </button>
    );
  }
  return (
    <>
      <button ref={pencil} type="button" className={styles.iconButton} aria-label={t.edit} data-tip={t.edit} onClick={onEdit} data-icon>
        <Pencil aria-hidden="true" />
      </button>
      <button type="button" className={`${styles.iconButton} ${styles.removeButton}`} aria-label={t.remove} onClick={onRemove} data-icon>
        <Trash2 aria-hidden="true" />
      </button>
      {onMenu && (
        <button type="button" className={styles.iconButton} aria-label={t.npcMenu} aria-haspopup="dialog" onClick={onMenu} data-icon>
          <EllipsisVertical aria-hidden="true" />
        </button>
      )}
    </>
  );
}

/**
 * NPC screen (54, 223): a panel for reading. Only HP («−», «+», a tap on
 * «current / max», 99) and states change in place; the rest is in the form
 * «Змінити», which takes the place of the panel. One component for the phone
 * screen, the tablet panel (55) and the drawer of preparation (without `head`:
 * the sheet has its own header).
 */
export function NpcPanel({
  entry,
  conditionList,
  write,
  editing,
  failed,
  head,
  back,
}: {
  entry: NpcEntry;
  conditionList: string[];
  write: (update: Data) => void;
  editing: boolean;
  failed: RefObject<boolean>;
  head?: Omit<HeadProps, 'editing' | 'failed'>;
  /** Phone: «Назад» from the form to the panel, from the panel to the queue. The tablet panel has none. */
  back?: () => void;
}) {
  return (
    <div className={styles.npc}>
      {head && (
        <header className={styles.npcHeader}>
          {back ? (
            <button type="button" className={styles.iconButton} aria-label={t.backToQueue} onClick={back} data-icon>
              <ArrowLeft aria-hidden="true" />
            </button>
          ) : (
            <span className={styles.npcHeaderPad} aria-hidden="true" />
          )}
          <div className={styles.heading}>
            <h1 className={styles.title}><NumberedName name={entry.name} /></h1>
            <p className={styles.sub}>{t.npcSub(entry.initiative === null ? dash : shownNumber(entry.initiative))}</p>
          </div>
          <NpcActions {...head} editing={editing} failed={failed} />
        </header>
      )}
      <div className={head ? styles.npcBody : `${styles.npcBody} ${styles.npcInDrawer}`}>
        {editing ? (
          <NpcForm key={entry.id} entry={entry} write={write} failed={failed} />
        ) : (
          <NpcRead key={entry.id} entry={entry} conditionList={conditionList} write={write} />
        )}
      </div>
    </div>
  );
}

function NpcRead({ entry, conditionList, write }: { entry: NpcEntry; conditionList: string[]; write: (update: Data) => void }) {
  const field = (key: string) => `participants.${entry.id}.${key}`;
  const [adding, setAdding] = useState(false);
  const wide = useLayout() === 'landscape';
  const fromBestiary = useNpcCreature(entry.creatureId);
  const creature = fromBestiary.kind === 'creature' ? fromBestiary.creature : null;
  const down = isDown(entry);
  const minus = npcHpStep(entry, -1);
  const plus = npcHpStep(entry, 1);
  const bar = entry.hpMax !== null ? hpLevel(entry.hp ?? entry.hpMax, entry.hpMax) : null;
  const saveConditions = (c: ConditionsData) => write({ [field('conditions')]: c });

  return (
    <>
      <section className={styles.hpBlock} aria-labelledby={`hp-${entry.id}`}>
        <div className={styles.hpHead}>
          <span id={`hp-${entry.id}`} className={styles.blockLabel}>
            {t.hp}
          </span>
          {entry.hpFormula && <span className={styles.hpFormula}>{entry.hpFormula}</span>}
          {down && <span className={`${styles.tag} ${styles.tagMuted}`}>{t.zeroHp}</span>}
        </div>
        <div className={styles.hpRow}>
          <button
            type="button"
            className={styles.hpButton}
            aria-label={t.hpMinus}
            disabled={minus === null}
            onClick={() => minus !== null && write({ [field('hp')]: minus })}
            data-icon
          >
            <Minus aria-hidden="true" />
          </button>
          <NpcHpValue entry={entry} onSave={(hp) => write({ [field('hp')]: hp })} />
          <button
            type="button"
            className={styles.hpButton}
            aria-label={t.hpPlus}
            disabled={plus === null}
            onClick={() => plus !== null && write({ [field('hp')]: plus })}
            data-icon
          >
            <Plus aria-hidden="true" />
          </button>
        </div>
        {bar && (
          <span className={`${styles.bar} ${styles[bar.level] ?? ''}`} role="img" aria-label={t.hpLabel(Math.round(bar.percent))}>
            <i style={{ width: `${bar.percent}%` }} />
          </span>
        )}
        {down && <p className={styles.hint}>{t.zeroHint}</p>}
      </section>

      <div>
        <span className={styles.fieldLabel}>{t.conditions}</span>
        <ul className={styles.editChips}>
          {entry.conditions.exhaustion > 0 && (
            <ConditionChip
              name={uk.sheet.exhaustion(entry.conditions.exhaustion)}
              onRemove={() => saveConditions(removeCondition(entry.conditions, 'Виснаження'))}
            />
          )}
          {entry.conditions.items.map((name) => (
            <ConditionChip key={name} name={name} onRemove={() => saveConditions(removeCondition(entry.conditions, name))} />
          ))}
          <li>
            <button type="button" className={`${styles.chip} ${styles.chipAdd}`} onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              {t.addCondition}
            </button>
          </li>
        </ul>
      </div>

      <div className={styles.npcNumbers}>
        {/* The NPC's own note (291); one added before 0.10.4 shows the creature's, only while the AC is still the same (223). */}
        <NumberBox label={t.ac} value={entry.ac} note={entry.acNote ?? (creature && creature.ac === entry.ac ? creature.acNote : '')} />
        {entry.speed && <SpeedBox speed={entry.speed} />}
      </div>

      {creature && <ShareCreature key={creature.id} creature={creature} />}
      {creature && <CreatureSections creature={creature} wide={wide} />}
      {(fromBestiary.kind === 'gone' || fromBestiary.kind === 'wait') && (
        <p className={styles.creatureMessage}>{fromBestiary.kind === 'gone' ? t.creatureGone : t.creatureWait}</p>
      )}

      {entry.notes && (
        <section className={styles.npcNotes} aria-labelledby={`notes-${entry.id}`}>
          <h2 id={`notes-${entry.id}`} className={styles.fieldLabel}>
            {t.notes}
          </h2>
          <p className={styles.npcNotesText}>{entry.notes}</p>
        </section>
      )}

      {adding && (
        <AddConditionSheet data={entry.conditions} list={conditionList} onAdd={saveConditions} onClose={() => setAdding(false)} />
      )}
    </>
  );
}

/**
 * «current / max» of an NPC (99): a tap opens the current HP field (numeric
 * keyboard). More than the max becomes the max; empty or letters show the
 * error under the field and the stored value stays. No max: only shows.
 */
function NpcHpValue({ entry, onSave }: { entry: NpcEntry; onSave: (hp: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);
  const [text, setText] = useState('');
  const done = useRef(false);
  const id = useId();
  const current = entry.hp ?? entry.hpMax;
  const value = (
    <>
      <span className={styles.hpNow}>{entry.hpMax === null ? dash : current}</span>
      <span className={styles.hpMax}> / {entry.hpMax ?? dash}</span>
    </>
  );
  if (entry.hpMax === null) {
    return (
      <span className={styles.hpValue} aria-live="polite">
        {value}
      </span>
    );
  }
  const commit = () => {
    if (done.current) return;
    done.current = true;
    setEditing(false);
    const hp = npcHpTyped(entry, text);
    setError(hp === null);
    if (hp !== null && hp !== current) onSave(hp);
  };
  return (
    <span className={styles.hpValue} aria-live="polite">
      {editing ? (
        <span className={styles.hpField}>
          <label className="visually-hidden" htmlFor={id}>
            {t.hpCurrent}
          </label>
          <input
            id={id}
            className={styles.hpInput}
            inputMode="numeric"
            pattern="[0-9]*"
            enterKeyHint="done"
            autoComplete="off"
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened by a tap on the number itself (240).
            autoFocus
            value={text}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setText(e.target.value.slice(0, 4))}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              if (e.key === 'Escape') {
                // Only the field: the drawer around it stays open.
                e.stopPropagation();
                done.current = true;
                setEditing(false);
              }
            }}
          />
          <span className={styles.hpMax}> / {entry.hpMax}</span>
        </span>
      ) : (
        <button
          type="button"
          className={styles.hpTap}
          aria-label={t.hpValue(current ?? 0, entry.hpMax)}
          aria-describedby={error ? `${id}-error` : undefined}
          onClick={() => {
            done.current = false;
            setError(false);
            setText(String(current ?? ''));
            setEditing(true);
          }}
        >
          {value}
        </button>
      )}
      {error && (
        <span id={`${id}-error`} className={styles.hpError} role="alert">
          {t.errHp}
        </span>
      )}
    </span>
  );
}

function ConditionChip({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <li className={styles.chip}>
      <span className={styles.chipText}>
        {name}
      </span>
      <button type="button" className={styles.chipX} aria-label={t.removeCondition(name)} onClick={onRemove} data-icon>
        <X aria-hidden="true" />
      </button>
    </li>
  );
}
