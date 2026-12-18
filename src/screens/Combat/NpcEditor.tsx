import { ArrowLeft, EllipsisVertical, Minus, Plus, X } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Field } from '../../components/Field/Field';
import { hpLevel } from '../../domain/blocks';
import { removeCondition } from '../../domain/conditions';
import {
  checkNpcName,
  isDown,
  NPC_NAME_MAX,
  npcHpStep,
  npcMaxUpdate,
  parseSmallInt,
  type NpcEntry,
} from '../../domain/combat';
import type { ConditionsData } from '../../domain/types';
import { uk } from '../../strings/uk';
import { AddConditionSheet } from '../Sheet/Conditions';
import styles from './Combat.module.css';

const t = uk.combat;
const dash = '—';
export const NPC_NOTES_MAX = 1000;

type Data = Record<string, unknown>;

/**
 * NPC screen (54): everything editable at once and saved by itself — name,
 * HP «−/+», max HP, AC, initiative, conditions, master's notes. An empty name
 * shows an error and keeps the stored one. Used on the phone screen and in the
 * tablet panel (55).
 */
export function NpcEditor({
  entry,
  conditionList,
  write,
  back,
  onMenu,
}: {
  entry: NpcEntry;
  conditionList: string[];
  write: (update: Data) => void;
  /** Phone: «Назад» to the queue. The tablet panel has none. */
  back?: () => void;
  onMenu: () => void;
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
        <button type="button" className={styles.iconButton} aria-label={t.npcMenu} aria-haspopup="dialog" onClick={onMenu}>
          <EllipsisVertical aria-hidden="true" />
        </button>
      </header>
      <div className={styles.npcBody}>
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
            <span className={styles.hpValue} aria-live="polite">
              <span className={styles.hpNow}>{entry.hpMax === null ? dash : (entry.hp ?? entry.hpMax)}</span>
              <span className={styles.hpMax}> / {entry.hpMax ?? dash}</span>
            </span>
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
      </div>
      {adding && (
        <AddConditionSheet data={entry.conditions} list={conditionList} onAdd={saveConditions} onClose={() => setAdding(false)} />
      )}
    </div>
  );
}

function ConditionChip({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <li className={styles.chip}>
      <span className={styles.chipText} title={name}>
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
function useDraft(stored: string) {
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
  onCommit,
}: {
  label: string;
  value: string;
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
