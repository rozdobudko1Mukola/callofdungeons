import { useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import field from '../../components/Field/Field.module.css';
import { cutNote, isBlank, NOTE_COUNTER, NOTE_LIMITS, type NoteText } from '../../domain/notes';
import { uk } from '../../strings/uk';
import styles from './Notes.module.css';

const t = uk.notes;
/** Autosave after this pause in typing. */
export const SAVE_PAUSE_MS = 800;

type Key = keyof NoteText;
const KEYS: Key[] = ['name', 'text'];
/** As written: the rules refuse edge spaces in a name (241); a text keeps them. */
const norm = (key: Key, value: string) => (key === 'name' ? value.trim() : value);

export type SaveState = {
  /** Typed and not written yet. */
  dirty: boolean;
  /** Written on the device, the server has not answered. */
  sending: boolean;
  /** Something was changed since the note was opened. */
  touched: boolean;
};
export const NOTHING_TYPED: SaveState = { dirty: false, sending: false, touched: false };

export type NoteEditorHandle = {
  /** Writes what is typed now and returns it; null when there was nothing to write. */
  flush: () => NoteText | null;
};

type Props = {
  ref?: Ref<NoteEditorHandle>;
  /** The stored note; null for a new one, which is not written until it has a character. */
  stored: NoteText | null;
  /** The creation date: stands for an empty name. */
  date: string;
  onCreate: (value: NoteText) => Promise<void>;
  onUpdate: (change: Partial<NoteText>) => Promise<void>;
  onState: (state: SaveState) => void;
};

/**
 * Name and text of one note (228), saved by itself: after a pause, on leaving
 * a field or the note, and when the app is hidden. Only changed fields are
 * written. A snapshot never rewrites the field with the cursor or what is
 * typed and not saved yet (241). Mounted with the note's id as its key.
 */
export function NoteEditor({ ref, stored, date, onCreate, onUpdate, onState }: Props) {
  const nameId = useId();
  const hintId = useId();
  const textId = useId();
  const [values, setValues] = useState<NoteText>(() => ({ name: stored?.name ?? '', text: stored?.text ?? '' }));
  const [state, setState] = useState(NOTHING_TYPED);
  const typed = useRef(values);
  /** What the fields come from: the last value read or written. */
  const base = useRef(values);
  const exists = useRef(stored !== null);
  /** Another device's value that waits until the cursor leaves the field. */
  const waiting = useRef<Partial<NoteText>>({});
  /** Values replaced by a write the server has not confirmed: seeing one again is not a change. */
  const replaced = useRef<Partial<NoteText>>({});
  const sending = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const inputs = { name: useRef<HTMLInputElement>(null), text: useRef<HTMLTextAreaElement>(null) };

  const isDirty = (key: Key) => norm(key, typed.current[key]) !== base.current[key];
  const anyDirty = () => (exists.current ? KEYS.some(isDirty) : !isBlank(typed.current));
  const report = (touched?: true) =>
    setState((s) => {
      const next = { dirty: anyDirty(), sending: sending.current > 0, touched: touched ?? s.touched };
      return next.dirty === s.dirty && next.sending === s.sending && next.touched === s.touched ? s : next;
    });
  const put = (key: Key, value: string) => {
    typed.current = { ...typed.current, [key]: value };
    setValues(typed.current);
  };

  const save = (): NoteText | null => {
    clearTimeout(timer.current);
    if (!anyDirty()) return null;
    const before = base.current;
    const value = { name: norm('name', typed.current.name), text: typed.current.text };
    const creating = !exists.current;
    const change = creating ? value : Object.fromEntries(KEYS.filter(isDirty).map((k) => [k, value[k]]));
    exists.current = true;
    base.current = value;
    for (const k of Object.keys(change) as Key[]) {
      delete waiting.current[k];
      if (!creating) replaced.current[k] ??= before[k];
    }
    sending.current += 1;
    report();
    // Offline the promise waits for the network: the device already has it.
    (creating ? onCreate(value) : onUpdate(change)).then(
      () => {
        sending.current -= 1;
        if (sending.current === 0) replaced.current = {};
        report();
      },
      () => {
        // Refused: what is typed stays in the fields and goes with the next save.
        sending.current -= 1;
        if (creating) exists.current = false;
        else base.current = { ...base.current, ...replaced.current };
        if (sending.current === 0) replaced.current = {};
        report();
      },
    );
    return value;
  };
  const latest = useRef(save);
  latest.current = save;
  useImperativeHandle(ref, () => ({ flush: () => latest.current() }), []);

  // Leaving the note and hiding the app: later there may be no chance.
  useEffect(() => {
    const flush = () => void latest.current();
    const onVisibility = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const change = (key: Key, raw: string) => {
    put(key, cutNote(raw, NOTE_LIMITS[key]));
    const dirty = anyDirty();
    if (dirty) report(true);
    else report();
    clearTimeout(timer.current);
    if (!dirty) return;
    // A new note appears with its first character (228).
    if (!exists.current) save();
    else timer.current = setTimeout(() => latest.current(), SAVE_PAUSE_MS);
  };

  const leave = (key: Key) => {
    // The window lost the focus, not the field: the cursor is still in it.
    if (document.activeElement === inputs[key].current) return;
    save();
    const other = waiting.current[key];
    delete waiting.current[key];
    if (other !== undefined && !isDirty(key)) {
      base.current = { ...base.current, [key]: other };
      put(key, other);
    } else if (key === 'name') put('name', typed.current.name.trim());
  };

  // A change from another device.
  const storedName = stored?.name;
  const storedText = stored?.text;
  useLayoutEffect(() => {
    const seen = { name: storedName, text: storedText };
    for (const key of KEYS) {
      const value = seen[key];
      if (value === undefined) continue;
      if (value === base.current[key]) delete waiting.current[key];
      else if (value === replaced.current[key]) continue;
      else if (isDirty(key) || document.activeElement === inputs[key].current) waiting.current[key] = value;
      else {
        base.current = { ...base.current, [key]: value };
        put(key, value);
      }
    }
    // oxlint-disable-next-line react/exhaustive-deps -- Runs for a new stored value only; the rest is read from refs.
  }, [storedName, storedText]);

  useEffect(() => onState(state), [state, onState]);

  const unnamed = values.name.trim() === '';
  return (
    <div className={styles.editor}>
      <div className={field.field}>
        <label className={field.label} htmlFor={nameId}>
          {t.name}
        </label>
        <input
          ref={inputs.name}
          id={nameId}
          type="text"
          className={field.input}
          maxLength={NOTE_LIMITS.name}
          autoComplete="off"
          enterKeyHint="next"
          placeholder={date}
          aria-describedby={unnamed ? hintId : undefined}
          value={values.name}
          onChange={(e) => change('name', e.target.value)}
          onBlur={() => leave('name')}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            inputs.text.current?.focus();
          }}
        />
        {/* The height stays, so the text below does not jump while a name is typed. */}
        <div className={styles.underName}>
          {unnamed && <span id={hintId}>{t.nameHint(date)}</span>}
          {values.name.length >= NOTE_COUNTER.name && (
            <span className={styles.counter}>{t.counter(values.name.length, NOTE_LIMITS.name)}</span>
          )}
        </div>
      </div>
      <div className={`${field.field} ${styles.textField}`}>
        <label className={field.label} htmlFor={textId}>
          {t.text}
        </label>
        <textarea
          ref={inputs.text}
          id={textId}
          className={`${field.input} ${styles.textarea}`}
          maxLength={NOTE_LIMITS.text}
          placeholder={t.textPlaceholder}
          value={values.text}
          onChange={(e) => change('text', e.target.value)}
          onBlur={() => leave('text')}
        />
        {values.text.length >= NOTE_COUNTER.text && (
          <span className={styles.counter}>{t.counter(values.text.length, NOTE_LIMITS.text)}</span>
        )}
      </div>
    </div>
  );
}
