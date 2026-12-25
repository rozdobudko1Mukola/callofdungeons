import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Field } from '../../components/Field/Field';
import {
  checkNpcName,
  DELETE,
  NPC_NAME_MAX,
  NPC_SPEED_MAX,
  npcMaxUpdate,
  parseSmallInt,
  shownNumber,
  type NpcEntry,
} from '../../domain/combat';
import { CREATURE_LIMITS } from '../../domain/bestiary';
import { uk } from '../../strings/uk';
import styles from './Combat.module.css';

const t = uk.combat;
const dash = '—';
const NPC_NOTES_MAX = 1000;

type Data = Record<string, unknown>;

/**
 * «Змінити» (223): name, max HP and its formula, AC and its note, initiative, speed, master's notes. Each
 * field saves itself on leaving it, only when it changed. An empty name shows
 * an error and keeps the stored one. The pencil is gone while the form is
 * open, so focus goes to the form itself, not to a field (240).
 */
export function NpcForm({
  entry,
  write,
  failed,
}: {
  entry: NpcEntry;
  write: (update: Data) => void;
  /** Set when a field refuses its value: «Готово» then stays to show the error. */
  failed: RefObject<boolean>;
}) {
  const field = (key: string) => `participants.${entry.id}.${key}`;
  const [nameError, setNameError] = useState<string | null>(null);
  const fail = () => {
    failed.current = true;
  };
  const form = useRef<HTMLDivElement>(null);
  useEffect(() => form.current?.focus(), []);
  // Own copies of the NPC (291): an emptied one stays empty, the creature's text does not come back.
  const ownText = (key: 'hpFormula' | 'acNote', label: string) => (
    <AutoText
      label={label}
      value={entry[key] ?? ''}
      maxChars={CREATURE_LIMITS[key]}
      placeholder={dash}
      error={null}
      onCommit={(text) => {
        if (text.trim() !== (entry[key] ?? '')) write({ [field(key)]: text.trim() });
      }}
    />
  );
  return (
    <div ref={form} className={styles.npcForm} role="group" aria-label={t.edit} tabIndex={-1}>
      <AutoText
        label={t.name}
        required
        value={entry.name}
        maxChars={NPC_NAME_MAX}
        error={nameError}
        onCommit={(text) => {
          const check = checkNpcName(text);
          if (!check.ok) {
            setNameError(check.reason === 'empty' ? t.errNameEmpty(entry.name) : t.errNameLong);
            fail();
            return;
          }
          setNameError(null);
          if (check.name !== entry.name) write({ [field('name')]: check.name });
        }}
      />
      <div className={styles.pairs}>
        <AutoNumber label={t.hpMax} value={entry.hpMax} min={0} onCommit={(v) => write(npcMaxUpdate(entry, v))} onFail={fail} />
        {ownText('hpFormula', uk.bestiary.hpFormula)}
        <AutoNumber label={t.ac} value={entry.ac} min={0} onCommit={(v) => write({ [field('ac')]: v })} onFail={fail} />
        {ownText('acNote', uk.bestiary.acNote)}
      </div>
      <AutoNumber label={t.initiative} value={entry.initiative} onCommit={(v) => write({ [field('initiative')]: v })} onFail={fail} />
      <AutoText
        label={t.speed}
        value={entry.speed ?? ''}
        maxChars={NPC_SPEED_MAX}
        placeholder={dash}
        error={null}
        onCommit={(text) => {
          const speed = text.trim();
          // An empty speed has no key, as in combats made before 0.5.
          if (speed !== (entry.speed ?? '')) write({ [field('speed')]: speed === '' ? DELETE : speed });
        }}
      />
      <AutoArea label={t.notes} value={entry.notes} onCommit={(v) => write({ [field('notes')]: v })} />
      <p className={`${styles.hint} ${styles.center}`}>{t.autosave}</p>
    </div>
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
  onCommit: (text: string) => void;
}) {
  const d = useDraft(value);
  const commit = () => {
    d.setFocused(false);
    onCommit(d.draft);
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
  onFail,
}: {
  label: string;
  value: number | null;
  min?: number;
  onCommit: (v: number | null) => void;
  onFail: () => void;
}) {
  const d = useDraft(value === null ? '' : shownNumber(value));
  const [error, setError] = useState<string | null>(null);
  const commit = () => {
    d.setFocused(false);
    const v = parseSmallInt(d.draft, min);
    if (v === undefined) {
      onFail();
      setError(min === 0 ? t.errNumberPositive : t.errNumber);
      d.setDraft(value === null ? '' : shownNumber(value));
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
