import { Check, Pin, PinOff, Plus, RefreshCw, RotateCw, Search, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useMatch, useNavigate, useParams } from 'react-router';
import { CampaignShell } from '../../app/CampaignShell';
import { paths } from '../../app/paths';
import { useLayout } from '../../app/useLayout';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { RowMenu, RowMenuAction, RowMenuButton, RowMenuLine } from '../../components/RowMenu/RowMenu';
import { Toast } from '../../components/Toast/Toast';
import { actions } from '../../data/actions';
import { useCampaign } from '../../data/hooks';
import { useNotes } from '../../data/notes';
import { useNow } from '../../data/useNow';
import { useOnline } from '../../data/useOnline';
import { changedText, dayText, findNotes, noteTitle, NOTES_MAX, type Note, type NoteText } from '../../domain/notes';
import { plural } from '../../domain/presence';
import { uk } from '../../strings/uk';
import { NOTHING_TYPED, NoteEditor, type NoteEditorHandle, type SaveState } from './NoteEditor';
import styles from './Notes.module.css';

const t = uk.notes;
const UNDO_MS = 5_000;

/** A new note has an address before it is written; the mark is dropped with its first character. */
type NewNote = { isNew?: boolean } | null;
type Removed = { note: Note; wasOpen: boolean };

/** The ⋯ button of a row. */
const moreButton = (list: HTMLElement | null, noteId: string | null) =>
  list?.querySelector<HTMLElement>(`[data-note="${noteId}"] [data-row-menu]`) ?? null;

/**
 * «Нотатки» (0.6; spec/notes.md): the master's session notes. On a phone and a
 * portrait tablet the list and the note are separate screens; from 1024 px
 * they stand side by side (231). The parts keep their places in the tree on
 * every layout, so turning the tablet does not lose the typed text.
 */
export default function NotesScreen() {
  const { campaignId = '' } = useParams();
  const id = useMatch(paths.note)?.params.noteId;
  const isNew = (useLocation().state as NewNote)?.isNew === true;
  const navigate = useNavigate();
  const layout = useLayout();
  const phone = layout === 'phone';
  const split = layout === 'landscape';
  const online = useOnline();
  const campaign = useCampaign(campaignId);
  const { view, settled, retry } = useNotes(campaignId, campaign);

  const [query, setQuery] = useState('');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  /** Written a moment ago (created, returned) and not in the list yet. */
  const [fresh, setFresh] = useState<Note | null>(null);
  /** Created here, not accepted by the server yet: a refusal must not close it. */
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>(NOTHING_TYPED);
  const [focusOn, setFocusOn] = useState<{ id: string | null } | null>(null);

  const editor = useRef<NoteEditorHandle>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // «сьогодні» becomes «вчора» on an open screen.
  const minute = useNow(60_000);
  const now = useMemo(() => new Date(minute), [minute]);
  const list = view.kind === 'list' ? view.data : null;
  const note = list?.find((n) => n.id === id) ?? (fresh?.id === id ? fresh : null);
  const editing = id !== undefined && (note !== null || isNew || unconfirmed === id);
  const gone = id !== undefined && !editing && settled;
  const menuNote = menuId === null ? null : (list?.find((n) => n.id === menuId) ?? null);

  useEffect(() => {
    if (fresh && list?.some((n) => n.id === fresh.id)) setFresh(null);
  }, [fresh, list]);
  useEffect(() => {
    if (menuId !== null && list && !menuNote) setMenuId(null);
  }, [menuId, list, menuNote]);
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [removed]);
  // Opening a note: the focus goes to its heading, never to a field (240).
  useEffect(() => {
    if (editing) heading.current?.focus({ preventScroll: true });
  }, [id, editing]);

  // After the sheet has given the focus back to its opener, which may be gone.
  useEffect(() => {
    if (focusOn) moreButton(listRef.current, focusOn.id)?.focus();
  }, [focusOn]);

  /** A refused write is told, except for a note that is not there any more. */
  const track = useCallback((noteId: string, write: Promise<void>) => {
    write.then(
      () => setFailedId((f) => (f === noteId ? null : f)),
      () => setFailedId(noteId),
    );
    return write;
  }, []);

  if (campaign.status === 'missing' && !campaign.fromCache) return <Navigate to={paths.campaigns} replace />;

  const to = (path: string, noteId = '') => path.replace(':campaignId', campaignId).replace(':noteId', noteId);
  const toList = to(paths.notes);
  const toPlayers = to(paths.dashboard);

  const count = list?.length ?? 0;
  const full = count >= NOTES_MAX;
  const found = list ? findNotes(list, query, now) : [];

  const add = () => {
    if (full) return;
    setQuery('');
    navigate(to(paths.note, actions.newNoteId(campaignId)), { state: { isNew: true } satisfies NewNote });
  };
  const create = (noteId: string, value: NoteText) => {
    const at = new Date();
    setFresh({ id: noteId, ...value, pinned: false, createdAt: at, updatedAt: at });
    setUnconfirmed(noteId);
    // Only while it is still open: saving on the way out must not lead back.
    if (id === noteId && isNew) navigate(to(paths.note, noteId), { replace: true, state: null });
    return track(noteId, actions.createNote(campaignId, noteId, value)).then(
      () => setUnconfirmed((u) => (u === noteId ? null : u)),
      (error: unknown) => {
        setFresh(null);
        throw error;
      },
    );
  };
  const closeMenu = (focus: string | null) => {
    setMenuId(null);
    setFocusOn({ id: focus });
  };
  const pin = (n: Note) => {
    track(n.id, actions.pinNote(campaignId, n.id, !n.pinned)).catch(() => undefined);
    closeMenu(n.id);
  };
  const remove = (n: Note) => {
    const wasOpen = n.id === id;
    // What is typed and not saved yet comes back too.
    const typed = wasOpen ? (editor.current?.flush() ?? null) : null;
    const at = found.findIndex((x) => x.id === n.id);
    closeMenu((found[at + 1] ?? found[at - 1])?.id ?? null);
    setFresh(null);
    setRemoved({ note: typed ? { ...n, ...typed, updatedAt: new Date() } : n, wasOpen });
    track(n.id, actions.deleteNote(campaignId, n.id)).catch(() => setRemoved(null));
    if (wasOpen) navigate(toList, { replace: true });
  };
  const undo = ({ note: n, wasOpen }: Removed) => {
    setRemoved(null);
    setFresh(n);
    track(n.id, actions.restoreNote(campaignId, n)).catch(() => setFresh(null));
    if (wasOpen && id === undefined) navigate(to(paths.note, n.id));
    else setFocusOn({ id: n.id });
  };

  // ---------- parts ----------

  const message = count === 0 && id === undefined;
  const failed = view.kind === 'noCopy';
  const showList = list !== null && !message && (split || id === undefined);
  const showNote = list !== null && !message && (split || id !== undefined);
  const writeFailed = failedId !== null && (failedId === unconfirmed || list?.some((n) => n.id === failedId));

  const status = editing && <SaveStatus state={saveState} online={online} />;
  const banners = list && (
    <>
      {!online ? (
        <Banner kind="offline">
          <b>{t.offlineLead}</b> {t.offlineText}
        </Banner>
      ) : (
        view.kind === 'list' &&
        view.strip === 'server' && (
          <Banner
            kind="danger"
            action={
              <Button variant="secondary" onClick={retry}>
                {uk.home.retry}
              </Button>
            }
          >
            <b>{uk.home.serverLead}</b> {uk.home.serverText}
          </Banner>
        )
      )}
      {writeFailed && (
        <Banner kind="danger">
          <b>{t.writeFailedLead}</b> {t.writeFailedText}
        </Banner>
      )}
    </>
  );
  const hasBanner = !online || writeFailed || (view.kind === 'list' && view.strip === 'server');

  const search = showList && count > 0 && (
    <div className={styles.search}>
      <Search className={styles.searchIcon} aria-hidden="true" />
      <input
        type="text"
        className={styles.searchInput}
        aria-label={t.search}
        placeholder={t.search}
        autoComplete="off"
        enterKeyHint="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {query !== '' && (
        <button type="button" className={styles.searchClear} aria-label={t.clearSearch} onClick={() => setQuery('')} data-icon>
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  );
  const addButton = (
    <Button block={phone} disabled={full} aria-describedby={full ? 'notes-limit' : undefined} onClick={add}>
      <Plus aria-hidden="true" />
      {t.add}
    </Button>
  );
  const limit = full && (
    <p id="notes-limit" className={styles.limit}>
      {t.limit}
    </p>
  );
  const toast = removed && (phone ? id === undefined : true) && (
    <Toast anchored icon={<Trash2 aria-hidden="true" />} action={{ label: t.undo, onClick: () => undo(removed) }}>
      <span className={styles.removed}>
        <span className={styles.removedName}>«{noteTitle(removed.note, now)}</span>
        <span className={styles.removedEnd}>» {t.removedEnd}</span>
      </span>
    </Toast>
  );
  const pinnedAdd = phone && showList;
  const noteOnly = !split && id !== undefined && list !== null;

  return (
    <CampaignShell
      campaignId={campaignId}
      title={noteOnly ? t.noteTitle : t.title}
      titleRef={noteOnly ? heading : undefined}
      sub={
        noteOnly
          ? status
          : campaign.status === 'ready' &&
            (count > 0 ? t.sub(campaign.data.name, `${count} ${plural(count, ...t.noteWords)}`) : campaign.data.name)
      }
      active={phone && id !== undefined ? null : 'notes'}
      back={noteOnly ? { to: toList, label: t.toList } : { to: toPlayers, label: t.back }}
      banners={(hasBanner && banners) || undefined}
      busy={view.kind === 'loading'}
      split={split && list !== null && !message}
      fill={list !== null && message}
      toolbar={(!split && search) || undefined}
      actions={
        !phone &&
        showList && (
          <div className={styles.headAdd}>
            {limit}
            {addButton}
          </div>
        )
      }
      footer={
        pinnedAdd && (
          <div className={styles.footer}>
            {toast && <div className={styles.overFooter}>{toast}</div>}
            {addButton}
            {limit}
          </div>
        )
      }
      fab={!pinnedAdd && toast && <div className={`${styles.overMenu} ${split && !message ? styles.overList : ''}`}>{toast}</div>}
    >
      {view.kind === 'loading' && <Loading />}
      {failed && (
        <Message title={t.errorTitle} text={t.errorText} alert>
          <Button block onClick={retry}>
            <RotateCw aria-hidden="true" />
            {t.errorRetry}
          </Button>
          <Button block variant="secondary" onClick={() => navigate(toPlayers)}>
            {t.back}
          </Button>
        </Message>
      )}
      {list && message && (
        <EmptyState title={t.emptyTitle} text={t.emptyText} fill>
          <Button onClick={add}>
            <Plus aria-hidden="true" />
            {t.add}
          </Button>
        </EmptyState>
      )}
      {showList && (
        <section className={split ? styles.left : styles.listOnly} aria-label={t.listPane}>
          {split && search && <div className={styles.leftSearch}>{search}</div>}
          <div className={split ? styles.leftList : undefined}>
            {count > 0 && found.length === 0 ? (
              <div className={styles.message} role="status">
                <h2 className={styles.messageTitle}>{t.noneTitle}</h2>
                <p className={styles.messageText}>{t.noneText}</p>
                <Button variant="secondary" onClick={() => setQuery('')}>
                  {t.clearSearch}
                </Button>
              </div>
            ) : (
              <ul ref={listRef} className={styles.list} aria-label={t.list}>
                {found.map((n) => (
                  <Row
                    key={n.id}
                    note={n}
                    now={now}
                    to={to(paths.note, n.id)}
                    current={split && n.id === id}
                    open={menuId === n.id}
                    onMenu={() => setMenuId(n.id)}
                  />
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
      {showNote && (
        <section className={split ? styles.right : styles.noteOnly} aria-label={t.noteTitle}>
          {split && editing && (
            <div className={styles.paneStatus}>
              <h2 ref={heading} tabIndex={-1} className="visually-hidden">
                {t.noteTitle}
              </h2>
              {status}
            </div>
          )}
          {editing ? (
            <NoteEditor
              key={id}
              ref={editor}
              stored={note}
              date={dayText(note?.createdAt ?? now, now)}
              onCreate={(value) => create(id, value)}
              onUpdate={(change) => track(id, actions.updateNote(campaignId, id, change))}
              onState={setSaveState}
            />
          ) : gone ? (
            <Message title={t.goneTitle} text={t.goneText} alert>
              <Button onClick={() => navigate(toList, { replace: true })}>{split ? t.goneOk : t.toList}</Button>
            </Message>
          ) : id !== undefined ? (
            <Loading />
          ) : (
            <p className={styles.pick}>{t.pick}</p>
          )}
        </section>
      )}
      {menuNote && (
        <RowMenu title={noteTitle(menuNote, now)} anchor={() => moreButton(listRef.current, menuNote.id)} onClose={() => closeMenu(menuNote.id)}>
          <RowMenuAction icon={menuNote.pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />} onClick={() => pin(menuNote)}>
            {menuNote.pinned ? t.unpin : t.pin}
          </RowMenuAction>
          <RowMenuLine />
          <RowMenuAction danger icon={<Trash2 aria-hidden="true" />} onClick={() => remove(menuNote)}>
            {uk.rowMenu.remove}
          </RowMenuAction>
        </RowMenu>
      )}
    </CampaignShell>
  );
}

type RowProps = { note: Note; now: Date; to: string; current: boolean; open: boolean; onMenu: () => void };

function Row({ note, now, to, current, open, onMenu }: RowProps) {
  const title = noteTitle(note, now);
  return (
    <li className={`${styles.row} ${current ? styles.rowCurrent : ''}`} data-note={note.id}>
      <Link to={to} className={styles.open} aria-current={current ? 'true' : undefined}>
        <span className={styles.rowMain}>
          <span className={styles.rowName}>{title}</span>{' '}
          <span className={styles.rowSub}>{t.changed(changedText(note.updatedAt ?? now, now))}</span>
        </span>
        {note.pinned && (
          <>
            {' '}
            <Pin className={styles.pin} aria-hidden="true" />
            <span className="visually-hidden">{t.pinned}</span>
          </>
        )}
      </Link>
      <RowMenuButton name={title} open={open} onOpen={onMenu} />
    </li>
  );
}

/** «Зберігається автоматично» → «Зберігаємо…» → «Збережено» (232). */
function SaveStatus({ state, online }: { state: SaveState; online: boolean }) {
  const saving = state.dirty || (online && state.sending);
  const saved = online ? t.saved : t.savedDevice;
  const idle = online ? t.autosave : t.autosaveDevice;
  return (
    <span className={styles.status}>
      {saving ? <RefreshCw aria-hidden="true" /> : <Check className={styles.statusDone} aria-hidden="true" />}
      {saving ? t.saving : state.touched ? saved : idle}
    </span>
  );
}

function Loading() {
  return (
    <div className={styles.loading} role="status" aria-busy="true">
      <span className="visually-hidden">{t.loadingLabel}</span>
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <div key={n} className={styles.skeleton} aria-hidden="true" />
      ))}
    </div>
  );
}

function Message({ title, text, alert, children }: { title: string; text: string; alert?: boolean; children?: ReactNode }) {
  return (
    <div className={`${styles.message} ${styles.middle}`} role={alert ? 'alert' : undefined}>
      <h2 className={styles.messageTitle}>{title}</h2>
      <p className={styles.messageText}>{text}</p>
      {children}
    </div>
  );
}
