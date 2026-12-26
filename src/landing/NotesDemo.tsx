import { ArrowLeft, Check, Pin, Plus, RefreshCw, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { changedText, cutNote, dayText, findNotes, isBlank, NOTE_LIMITS, noteTitle, type NoteText } from '../domain/notes';
import { uk } from '../strings/uk';
import { DEMO_NOTES, type DemoNote } from './demoData';
import styles from './Landing.module.css';

const t = uk.landing.notes;
const app = uk.notes;
/** As in the app: saved after a pause in typing. */
const SAVE_PAUSE_MS = 800;
type Save = 'idle' | 'typing' | 'saved';

/**
 * «Нотатки» of the master (spec/notes.md) in memory: the list and the note side
 * by side; on a phone one of them at a time, as in the app. The order, the search
 * and the limits are the app's own functions.
 */
export function NotesDemo() {
  const ids = useId();
  const [notes, setNotes] = useState<DemoNote[]>(DEMO_NOTES);
  const [query, setQuery] = useState('');
  const [currentId, setCurrentId] = useState<string | null>(DEMO_NOTES[0]!.id);
  /** Phone only: the note has taken the place of the list. */
  const [opened, setOpened] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [removed, setRemoved] = useState<DemoNote | null>(null);
  const [save, setSave] = useState<Save>('idle');
  const nextId = useRef(1);
  const back = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const focusBack = useRef(false);

  useEffect(() => {
    if (save !== 'typing') return;
    const timer = setTimeout(() => setSave('saved'), SAVE_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [save, notes]);

  // On a phone the pressed button is hidden now: the focus goes to the shown side.
  // On a wide screen «До нотаток» is hidden and takes no focus.
  useEffect(() => {
    if (opened) back.current?.focus();
    else if (focusBack.current) {
      focusBack.current = false;
      list.current?.querySelector<HTMLElement>('[aria-current]')?.focus();
    }
  }, [opened, currentId]);

  const [now] = useState(() => new Date());
  // A new note is in the list from its first character (228).
  const written = notes.filter((n) => !n.draft || !isBlank(n));
  const found = findNotes(written, query, now) as DemoNote[];
  const current = notes.find((n) => n.id === currentId) ?? null;

  const open = (id: string) => {
    setCurrentId(id);
    setOpened(true);
    setMenuId(null);
    setSave('idle');
  };
  const add = () => {
    const at = new Date();
    const id = `new-${nextId.current++}`;
    setNotes([...written, { id, name: '', text: '', pinned: false, createdAt: at, updatedAt: at, when: changedText(at, at), draft: true }]);
    setQuery('');
    setRemoved(null);
    open(id);
  };
  const edit = (change: Partial<NoteText>) => {
    const at = new Date();
    setNotes(notes.map((n) => (n.id === currentId ? { ...n, ...change, updatedAt: at, when: changedText(at, at) } : n)));
    setSave('typing');
  };
  const pin = (n: DemoNote) => {
    setNotes(notes.map((x) => (x.id === n.id ? { ...x, pinned: !x.pinned } : x)));
    setMenuId(null);
  };
  const remove = (n: DemoNote) => {
    setNotes(notes.filter((x) => x.id !== n.id));
    if (n.id === currentId) setCurrentId(null);
    setRemoved(n);
    setMenuId(null);
  };
  const undo = (n: DemoNote) => {
    setNotes([...notes, n]);
    setRemoved(null);
  };

  return (
    <div className={styles.stackWide}>
      <div className={`${styles.two} ${styles.notes} ${opened ? styles.noteOpened : ''}`}>
        <div ref={list} role="group" aria-label={app.listPane} className={`${styles.stack} ${styles.noteList}`}>
          <div className={styles.noteSearch}>
            <Search aria-hidden="true" />
            <input
              type="text"
              className={styles.input}
              aria-label={app.search}
              placeholder={app.search}
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <ul className={styles.stack} aria-label={app.list}>
            {found.map((n) => {
              const title = noteTitle(n, now);
              return (
                <li key={n.id} className={`${styles.note} ${n.id === currentId ? styles.noteCurrent : ''}`}>
                  <div className={styles.noteRow}>
                    <button type="button" className={styles.noteOpen} aria-current={n.id === currentId ? 'true' : undefined} onClick={() => open(n.id)}>
                      <span className={styles.noteMain}>
                        <span className={styles.noteName}>{title}</span>{' '}
                        <span className={styles.caption}>{app.changed(n.when)}</span>
                      </span>
                      {n.pinned && (
                        <>
                          {' '}
                          <Pin className={styles.notePin} aria-hidden="true" />
                          <span className="visually-hidden">{app.pinned}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className={styles.noteMore}
                      aria-label={uk.rowMenu.label(title)}
                      aria-expanded={menuId === n.id}
                      onClick={() => setMenuId(menuId === n.id ? null : n.id)}
                    >
                      <span aria-hidden="true">⋯</span>
                    </button>
                  </div>
                  {menuId === n.id && (
                    <div className={styles.noteActions}>
                      <button type="button" className={styles.button} onClick={() => pin(n)}>
                        {n.pinned ? app.unpin : app.pin}
                      </button>
                      <button type="button" className={styles.button} onClick={() => remove(n)}>
                        {uk.rowMenu.remove}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div role="status">
            {removed ? (
              <div className={styles.noteRemoved}>
                <span>
                  «{noteTitle(removed, now)}» {app.removedEnd}
                </span>
                <button type="button" className={`${styles.button} ${styles.link}`} onClick={() => undo(removed)}>
                  {app.undo}
                </button>
              </div>
            ) : (
              found.length === 0 && (
                <p className={`${styles.block} ${styles.static} ${styles.nothing}`}>{written.length === 0 ? app.emptyTitle : `${app.noneTitle}. ${app.noneText}`}</p>
              )
            )}
          </div>
          <button type="button" className={`${styles.button} ${styles.main}`} onClick={add}>
            <Plus className={styles.noteIcon} aria-hidden="true" />
            {app.add}
          </button>
        </div>
        <div role="group" aria-label={app.noteTitle} className={`${styles.block} ${styles.stackWide} ${styles.notePane}`}>
          <button
            ref={back}
            type="button"
            className={`${styles.button} ${styles.noteBack}`}
            onClick={() => {
              focusBack.current = true;
              setOpened(false);
            }}
          >
            <ArrowLeft className={styles.noteIcon} aria-hidden="true" />
            {app.toList}
          </button>
          {current ? (
            <>
              <p className={styles.noteStatus} role="status">
                {save === 'typing' ? <RefreshCw aria-hidden="true" /> : <Check aria-hidden="true" />}
                {save === 'typing' ? app.saving : save === 'saved' ? app.saved : app.autosave}
              </p>
              <label className={styles.label} htmlFor={`${ids}-name`}>
                {app.name}
              </label>
              <input
                id={`${ids}-name`}
                type="text"
                className={styles.input}
                autoComplete="off"
                maxLength={NOTE_LIMITS.name}
                placeholder={dayText(current.createdAt ?? now, now)}
                value={current.name}
                onChange={(e) => edit({ name: cutNote(e.target.value, NOTE_LIMITS.name) })}
              />
              <label className={styles.label} htmlFor={`${ids}-text`}>
                {app.text}
              </label>
              <textarea
                id={`${ids}-text`}
                className={`${styles.input} ${styles.noteText}`}
                maxLength={NOTE_LIMITS.text}
                placeholder={app.textPlaceholder}
                value={current.text}
                onChange={(e) => edit({ text: cutNote(e.target.value, NOTE_LIMITS.text) })}
              />
            </>
          ) : (
            <p className={styles.nothing}>{app.pick}</p>
          )}
        </div>
      </div>
      <p className={styles.muted}>{t.example}</p>
    </div>
  );
}
