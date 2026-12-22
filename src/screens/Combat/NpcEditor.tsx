import { ArrowLeft, EllipsisVertical, Minus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Field } from '../../components/Field/Field';
import { hpLevel } from '../../domain/blocks';
import { removeCondition } from '../../domain/conditions';
import {
  checkNpcName,
  DELETE,
  isDown,
  NPC_NAME_MAX,
  NPC_SPEED_MAX,
  npcHpStep,
  npcHpTyped,
  npcMaxUpdate,
  parseSmallInt,
  type NpcEntry,
} from '../../domain/combat';
import type { ConditionsData } from '../../domain/types';
import { uk } from '../../strings/uk';
import { AddConditionSheet } from '../Sheet/Conditions';
import { NpcCreature } from './NpcCreature';
import styles from './Combat.module.css';

const t = uk.combat;
const dash = '—';
export const NPC_NOTES_MAX = 1000;

type Data = Record<string, unknown>;

/**
 * NPC screen (54): everything editable at once and saved by itself — name,
 * HP «−/+» and a tap on «current / max» for the exact current HP (99), max
 * HP, AC, initiative, conditions, master's notes. An empty name shows an
 * error and keeps the stored one. The red trash «Прибрати з бою» (106) is in
 * the header. Used on the phone screen and in the tablet panel (55).
 */
export function NpcEditor({
  entry,
  conditionList,
  write,
  back,
  onMenu,
  onRemove,
  header = true,
}: {
  entry: NpcEntry;
  conditionList: string[];
  write: (update: Data) => void;
  /** Phone: «Назад» to the queue. The tablet panel has none. */
  back?: () => void;
  /** ⋮; none in preparation (194). */
  onMenu?: () => void;
  /** «Прибрати з бою» (106): the queue shows «Повернути» for 5 s. */
  onRemove: () => void;
  /** Off in the drawer of preparation: the sheet has its own title and trash. */
  header?: boolean;
}) {
  const field = (key: string) => `participants.${entry.id}.${key}`;
  const [nameError, setNameError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const down = isDown(entry);
  const minus = npcHpStep(entry, -1);
  const plus = npcHpStep(entry, 1);
  const bar = entry.hpMax !== null ? hpLevel(entry.hp ?? entry.hpMax, entry.hpMax) : null;
  const saveConditions = (c: ConditionsData) => write({ [field('conditions')]: c });

  return (
    <div className={styles.npc}>
      {header && (
        <header className={styles.npcHeader}>
          {back ? (
            <button type="button" className={styles.iconButton} aria-label={t.backToQueue} onClick={back}>
              <ArrowLeft aria-hidden="true" />
            </button>
          ) : (
            <span className={styles.npcHeaderPad} aria-hidden="true" />
          )}
          <div className={styles.heading}>
            <h1 className={styles.title}>{entry.name}</h1>
            <p className={styles.sub}>{t.npcSub(entry.initiative === null ? dash : String(entry.initiative))}</p>
          </div>
          <button type="button" className={`${styles.iconButton} ${styles.removeButton}`} aria-label={t.remove} onClick={onRemove}>
            <Trash2 aria-hidden="true" />
          </button>
          {onMenu && (
            <button type="button" className={styles.iconButton} aria-label={t.npcMenu} aria-haspopup="dialog" onClick={onMenu}>
              <EllipsisVertical aria-hidden="true" />
            </button>
          )}
        </header>
      )}
      <div className={header ? styles.npcBody : `${styles.npcBody} ${styles.npcInDrawer}`}>
        <AutoText
          key={`name:${entry.id}`}
          label={t.name}
          required
          value={entry.name}
          maxChars={NPC_NAME_MAX}
          error={nameError}
          onCommit={(text) => {
            const check = checkNpcName(text);
            if (!check.ok) {
              setNameError(check.reason === 'empty' ? t.errNameEmpty(entry.name) : t.errNameLong);
              return false;
            }
            setNameError(null);
            if (check.name !== entry.name) write({ [field('name')]: check.name });
            return true;
          }}
        />

        <section className={styles.hpBlock} aria-labelledby={`hp-${entry.id}`}>
          <div className={styles.hpHead}>
            <span id={`hp-${entry.id}`} className={styles.blockLabel}>
              {t.hp}
            </span>
            {down && <span className={`${styles.tag} ${styles.tagMuted}`}>{t.zeroHp}</span>}
          </div>
          <div className={styles.hpRow}>
            <button
              type="button"
              className={styles.hpButton}
              aria-label={t.hpMinus}
              disabled={minus === null}
              onClick={() => minus !== null && write({ [field('hp')]: minus })}
            >
              <Minus aria-hidden="true" />
            </button>
            <NpcHpValue key={`hp:${entry.id}`} entry={entry} onSave={(hp) => write({ [field('hp')]: hp })} />
            <button
              type="button"
              className={styles.hpButton}
              aria-label={t.hpPlus}
              disabled={plus === null}
              onClick={() => plus !== null && write({ [field('hp')]: plus })}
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

        <div className={styles.three}>
          <AutoNumber
            key={`max:${entry.id}`}
            label={t.hpMax}
            value={entry.hpMax}
            min={0}
            onCommit={(v) => write(npcMaxUpdate(entry, v))}
          />
          <AutoNumber key={`ac:${entry.id}`} label={t.ac} value={entry.ac} min={0} onCommit={(v) => write({ [field('ac')]: v })} />
          <AutoNumber
            key={`ini:${entry.id}`}
            label={t.initiative}
            value={entry.initiative}
            onCommit={(v) => write({ [field('initiative')]: v })}
          />
        </div>

        <AutoText
          key={`speed:${entry.id}`}
          label={t.speed}
          value={entry.speed ?? ''}
          maxChars={NPC_SPEED_MAX}
          placeholder={dash}
          error={null}
          onCommit={(text) => {
            const speed = text.trim();
            // An empty speed has no key, as in combats made before 0.5.
            if (speed !== (entry.speed ?? '')) write({ [field('speed')]: speed === '' ? DELETE : speed });
            return true;
          }}
        />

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

        <AutoArea key={`notes:${entry.id}`} label={t.notes} value={entry.notes} onCommit={(v) => write({ [field('notes')]: v })} />

        <p className={`${styles.hint} ${styles.center}`}>{t.autosave}</p>
        {entry.creatureId && <NpcCreature creatureId={entry.creatureId} />}
      </div>
      {adding && (
        <AddConditionSheet data={entry.conditions} list={conditionList} onAdd={saveConditions} onClose={() => setAdding(false)} />
      )}
    </div>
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
      <button type="button" className={styles.chipX} aria-label={t.removeCondition(name)} onClick={onRemove}>
        <X aria-hidden="true" />
      </button>
    </li>
  );
}

/**
 * A field with a draft while it has focus; saved on leaving it or Enter. When
 * not focused it follows the stored value (a change from another device).
 */
export function useDraft(stored: string) {
  const [draft, setDraft] = useState(stored);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(stored);
  }, [stored, focused]);
  return { draft, setDraft, focused, setFocused };
}

function AutoText({
  label,
  value,
  required,
  maxChars,
  error,
  placeholder,
  onCommit,
}: {
  label: string;
  value: string;
  placeholder?: string;
  required?: boolean;
  maxChars: number;
  error: string | null;
  /** false keeps the draft (shown with the error). */
  onCommit: (text: string) => boolean;
}) {
  const d = useDraft(value);
  const commit = () => {
    d.setFocused(false);
    if (!onCommit(d.draft)) return;
  };
  return (
    <Field
      label={label}
      required={required}
      placeholder={placeholder}
      value={d.draft}
      maxChars={maxChars}
      error={error}
      autoComplete="off"
      enterKeyHint="done"
      onFocus={() => d.setFocused(true)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      onValueChange={d.setDraft}
    />
  );
}

function AutoNumber({
  label,
  value,
  min,
  onCommit,
}: {
  label: string;
  value: number | null;
  min?: number;
  onCommit: (v: number | null) => void;
}) {
  const d = useDraft(value === null ? '' : String(value));
  const [error, setError] = useState<string | null>(null);
  const commit = () => {
    d.setFocused(false);
    const v = parseSmallInt(d.draft, min);
    if (v === undefined) {
      setError(min === 0 ? t.errNumberPositive : t.errNumber);
      d.setDraft(value === null ? '' : String(value));
      return;
    }
    setError(null);
    if (v !== value) onCommit(v);
  };
  return (
    <Field
      label={label}
      inputMode="numeric"
      enterKeyHint="done"
      value={d.draft}
      error={error}
      placeholder={dash}
      onFocus={() => d.setFocused(true)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      onValueChange={d.setDraft}
    />
  );
}

function AutoArea({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }): ReactNode {
  const id = useId();
  const d = useDraft(value);
  return (
    <div className={styles.notes}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className={styles.textarea}
        value={d.draft}
        maxLength={NPC_NOTES_MAX}
        onFocus={() => d.setFocused(true)}
        onChange={(e) => d.setDraft(e.target.value)}
        onBlur={() => {
          d.setFocused(false);
          const next = d.draft.trim();
          if (next !== value) onCommit(next);
        }}
      />
    </div>
  );
}
