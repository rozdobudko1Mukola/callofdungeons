import { ArrowDownWideNarrow, Check, Plus, RotateCw, SkipForward } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { CampaignShell } from '../../app/CampaignShell';
import { paths } from '../../app/paths';
import { flipKey, useFlip } from '../../app/useFlip';
import { useLayout } from '../../app/useLayout';
import { useNoPageScroll } from '../../app/useNoPageScroll';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { actions } from '../../data/actions';
import { useNow } from '../../data/useNow';
import { toggleAppliedState } from '../../data/appliedToggle';
import type { RosterRow } from '../../data/useRoster';
import {
  canMove,
  currentEntry,
  dragUpdate,
  moveUpdate,
  nextTurnUpdate,
  queueRows,
  removeUpdate,
  sortResult,
  type Entry,
  type Removed,
} from '../../domain/combat';
import { plural } from '../../domain/presence';
import { DEFAULT_CONDITIONS } from '../../domain/sheet';
import { uk } from '../../strings/uk';
import { ReadSheetView } from '../ReadSheet/ReadSheetScreen';
import { BeforeFight } from './BeforeFight';
import { AddButton, AddToCombat, CombatFab, UndoRow, useRemoved, type AddStep, type RemovedState } from './CombatAdd';
import { CardMenuSheet, EndSheet, StatesSheet } from './CombatSheets';
import { NpcPanel } from './NpcPanel';
import { NpcQueueCard, PlayerQueueCard } from './QueueCard';
import { appliedOf, useCombatState, type CombatState } from './useCombatState';
import styles from './Combat.module.css';

const t = uk.combat;

/** Combat manager (spec/combat.md, decisions 37–67; «Екрани 0.2»). Master only. */
export default function CombatScreen() {
  const { campaignId = '' } = useParams();
  const [attempt, setAttempt] = useState(0);
  const state = useCombatState(campaignId, attempt);
  const { campaign, combat } = state;
  const navigate = useNavigate();
  const location = useLocation();
  // Removed on the NPC screen or the read-only sheet: «Повернути» shows here.
  const removed = useRemoved((location.state as { removed?: Removed } | null)?.removed ?? null);

  // The campaign is gone on the server (deleted on another device): home screen.
  if (campaign.status === 'missing' && !campaign.fromCache) return <Navigate to={paths.campaigns} replace />;

  const shell = {
    campaignId,
    active: 'combat' as const,
    back: {
      to: paths.dashboard.replace(':campaignId', campaignId),
      label: t.back,
    },
  };

  if (combat.kind === 'loading') {
    return (
      <CampaignShell {...shell} title={t.title} sub={null} busy>
        <Skeleton count={4} height="var(--player-card-min-h)" label={t.loadingLabel} />
      </CampaignShell>
    );
  }
  if (combat.kind === 'noCopy') {
    return (
      <CampaignShell {...shell} title={t.title} sub={null}>
        <div className={styles.error} role="alert">
          <Banner kind="danger">
            <b>{t.errorTitle}</b> {t.errorText}
          </Banner>
          <Button block onClick={() => setAttempt((n) => n + 1)}>
            <RotateCw aria-hidden="true" />
            {t.errorRetry}
          </Button>
        </div>
      </CampaignShell>
    );
  }
  const common = {
    campaignId,
    state,
    shell,
    removed,
    onOpenNpc: (id: string) => navigate(paths.combatNpc.replace(':campaignId', campaignId).replace(':npcId', id)),
    onOpenPlayer: (characterId: string) =>
      navigate(paths.readSheet.replace(':campaignId', campaignId).replace(':characterId', characterId), {
        state: { from: 'combat' },
      }),
  };
  // «Підготувати бій» unlocks the same screen (178, 179): one component for both.
  if (!state.c || state.c.phase === 'prep') return <BeforeFight {...common} />;
  return <Running {...common} />;
}

/** How long the cards moved by «Сортувати» stay lit (105). */
const SORT_LIT_MS = 1500;
/** The sort icon turns into a check mark for this long, also when nothing moved (287). */
const SORT_DONE_MS = 1000;

type Sheet =
  | { kind: 'menu'; id: string; from?: 'panel' }
  | { kind: 'states'; id: string }
  | { kind: AddStep }
  | { kind: 'end' }
  | null;

export type CombatViewProps = {
  campaignId: string;
  state: CombatState;
  shell: {
    campaignId: string;
    active: 'combat';
    back: { to: string; label: string };
  };
  removed: RemovedState;
  /** Phone: the card's own screen. */
  onOpenNpc: (id: string) => void;
  onOpenPlayer: (characterId: string) => void;
};

function Running({
  campaignId,
  state,
  shell,
  removed,
  onOpenNpc,
  onOpenPlayer,
}: CombatViewProps) {
  const c = state.c!;
  const { visible, rows, write, roster, campaign, applied, sheetsOn } = state;
  const layout = useLayout();
  const tablet = layout !== 'phone';
  useNoPageScroll(tablet);
  const now = useNow();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  // Sort (105): the cards that changed place are lit for a moment; no toast.
  const [sortLit, setSortLit] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (sortLit.size === 0) return;
    const id = setTimeout(() => setSortLit(new Set()), SORT_LIT_MS);
    return () => clearTimeout(id);
  }, [sortLit]);
  // The count of presses: a new press starts the second again.
  const [sorts, setSorts] = useState(0);
  const [sortDone, setSortDone] = useState(false);
  useEffect(() => {
    if (sorts === 0) return;
    setSortDone(true);
    const id = setTimeout(() => setSortDone(false), SORT_DONE_MS);
    return () => clearTimeout(id);
  }, [sorts]);
  const sort = () => {
    setSorts((n) => n + 1);
    const r = sortResult(c, visible);
    write(r.update);
    setSortLit(new Set(r.moved));
    // The same words also when nothing moved, so the press is not silent.
    setAnnounce(t.sorted);
  };

  const rowByUid = useMemo(() => new Map(rows.map((r) => [r.member.uid, r])), [rows]);
  const live = roster.kind === 'list' && roster.live;
  const syncedAt = roster.kind === 'list' ? roster.syncedAt : null;
  const at = live ? now : (syncedAt ?? now);
  const queue = queueRows(c, visible);
  const current = currentEntry(c, visible);
  const conditionList = campaign.status === 'ready' ? campaign.data.settings.conditions : DEFAULT_CONDITIONS;

  const nameOf = (e: Entry) => (e.kind === 'npc' ? e.name : (rowByUid.get(e.uid)?.character.name ?? ''));
  const find = (id: string) => visible.find((e) => e.id === id) ?? null;

  // Tablet panel (51, 55): the selected card, or whose turn it is; a removed selection falls back to the turn.
  const panelEntry = (selected && find(selected)) || current;

  // «Змінити» (223) is open in the panel; another card in the panel closes it.
  const [editing, setEditing] = useState<string | null>(null);
  const failed = useRef(false);
  useEffect(() => setEditing(null), [panelEntry?.id]);

  const next = () => {
    const update = nextTurnUpdate(c, visible);
    if (!update) return;
    write(update);
    const e = find(String(update.turn));
    if (e) setAnnounce(t.turnNow(nameOf(e)));
  };

  // «Вище» / «Нижче» in ⋮: the menu stays open, the card slides under it (165).
  const moveBy = (e: Entry, dir: -1 | 1) => {
    write(moveUpdate(visible, e.id, dir));
    const at = visible.findIndex((v) => v.id === e.id) + dir;
    setAnnounce(uk.dashboard.cardPlace(nameOf(e), at + 1, visible.length));
  };

  const remove = (id: string) => {
    const r = removeUpdate(c, visible, id);
    setSheet(null);
    if (!r) return;
    write(r.update);
    removed.set(r.removed);
    if (selected === id) setSelected(null);
  };

  const open = (e: Entry) => {
    if (tablet) {
      setSelected(e.id);
      return;
    }
    if (e.kind === 'npc') onOpenNpc(e.id);
    else {
      const row = rowByUid.get(e.uid);
      if (row) onOpenPlayer(row.character.id);
    }
  };

  const toggleState = (row: RosterRow, stateName: string, on: boolean) =>
    toggleAppliedState({
      campaignId,
      masterUid: campaign.status === 'ready' ? campaign.data.masterUid : null,
      applied,
      characterId: row.character.id,
      ownerUid: row.member.uid,
      state: stateName,
      on,
    });

  const count = `${visible.length} ${plural(visible.length, ...t.participantWords)}`;
  const missingInitiative = visible.some((e) => e.kind === 'player' && e.initiative === null);
  const sub = [
    count,
    tablet && panelEntry && selected ? t.selected(nameOf(panelEntry)) : null,
    !tablet && c.round === 1 && missingInitiative ? t.enterInitiative : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const menuEntry = sheet && (sheet.kind === 'menu' || sheet.kind === 'states') ? find(sheet.id) : null;
  const menuRow = menuEntry?.kind === 'player' ? rowByUid.get(menuEntry.uid) : undefined;

  const queueList = (
    <QueueList
      rows={queue}
      onDrop={(ids, above) => write(dragUpdate(c, visible, ids, above))}
      render={(e, turn, gripDown, dragging) => {
        const common = {
          turn,
          selected: tablet && panelEntry?.id === e.id && selected !== null,
          onOpen: () => open(e),
          onMenu: () => setSheet({ kind: 'menu', id: e.id }),
          onGripDown: gripDown,
          dragging,
          lit: sortLit.has(e.id),
        };
        if (e.kind === 'npc') return <NpcQueueCard entry={e} {...common} />;
        const row = rowByUid.get(e.uid);
        if (!row) return null;
        return (
          <PlayerQueueCard
            entry={e}
            row={row}
            applied={appliedOf(applied, row.character.id)}
            live={live}
            at={at}
            now={now}
            syncedAt={syncedAt}
            sheetsOn={sheetsOn}
            onInitiative={(v) => write({ [`participants.${e.id}.initiative`]: v })}
            {...common}
          />
        );
      }}
    />
  );

  const add = () => setSheet({ kind: 'add' });
  // Everyone was removed (289): the combat goes on, the round stays. While the players load, the queue only looks empty.
  const nobody = visible.length === 0 && (c.entries.length === 0 || roster.kind === 'list');

  return (
    <CampaignShell
      {...shell}
      wide={tablet}
      title={t.round(c.round)}
      sub={sub}
      actions={
        <>
          {tablet && !nobody && <AddButton onAdd={add} />}
          {!nobody && (
            <button type="button" className={`${styles.iconButton} ${sortDone ? styles.sortDone : ''}`} aria-label={t.sort} data-tip={t.sort} data-icon onClick={sort}>
              {sortDone ? <Check aria-hidden="true" /> : <ArrowDownWideNarrow aria-hidden="true" />}
            </button>
          )}
          {!nobody && (
            <button type="button" className={styles.endButton} onClick={() => setSheet({ kind: 'end' })}>
              {t.end}
            </button>
          )}
        </>
      }
      toolbar={
        !nobody && (
          <Button block className={styles.nextButton} onClick={next} disabled={visible.length === 0}>
            <SkipForward aria-hidden="true" />
            {t.next}
          </Button>
        )
      }
      banners={
        <>
          {state.combat.kind === 'doc' && state.combat.strip === 'offline' && (
            <Banner kind="offline">
              <b>{t.offlineLead}</b> {t.offlineText}
            </Banner>
          )}
          {state.writeFailed && (
            <Banner
              kind="danger"
              action={
                <Button variant="secondary" onClick={state.clearWriteFailed}>
                  {uk.sheet.close}
                </Button>
              }
            >
              <b>{t.writeFailedLead}</b> {t.writeFailedText}
            </Banner>
          )}
        </>
      }
      fab={!tablet && !nobody && <CombatFab state={state} removed={removed} onAdd={add} />}
      footer={nobody && removed.last && <UndoRow state={state} removed={removed} />}
    >
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
      {nobody ? (
        <EmptyState title={t.nobodyTitle} fill={tablet}>
          <Button block={!tablet} onClick={add}>
            <Plus aria-hidden="true" />
            {t.nobodyAdd}
          </Button>
          <Button block={!tablet} variant="danger" onClick={() => setSheet({ kind: 'end' })}>
            {t.end}
          </Button>
        </EmptyState>
      ) : tablet ? (
        <div className={styles.split}>
          <div className={styles.queueColumn}>
            <div className={styles.queueScroll}>{queueList}</div>
            <UndoRow state={state} removed={removed} />
          </div>
          <section className={styles.panel} aria-label={t.panel}>
            {panelEntry?.kind === 'npc' ? (
              <NpcPanel
                key={panelEntry.id}
                entry={panelEntry}
                conditionList={conditionList}
                write={write}
                editing={editing === panelEntry.id}
                failed={failed}
                head={{
                  onEdit: () => setEditing(panelEntry.id),
                  onDone: () => setEditing(null),
                  onRemove: () => remove(panelEntry.id),
                  onMenu: () => setSheet({ kind: 'menu', id: panelEntry.id, from: 'panel' }),
                }}
              />
            ) : panelEntry?.kind === 'player' && rowByUid.get(panelEntry.uid) ? (
              <ReadSheetView
                key={panelEntry.id}
                campaignId={campaignId}
                characterId={rowByUid.get(panelEntry.uid)!.character.id}
                back={paths.combat.replace(':campaignId', campaignId)}
                embedded
              />
            ) : (
              <p className={styles.panelEmpty}>{t.panelEmpty}</p>
            )}
          </section>
        </div>
      ) : (
        queueList
      )}

      {sheet?.kind === 'menu' && menuEntry && (
        <CardMenuSheet
          name={nameOf(menuEntry)}
          player={menuEntry.kind === 'player'}
          canUp={canMove(visible, menuEntry.id, -1)}
          canDown={canMove(visible, menuEntry.id, 1)}
          onStates={() => setSheet({ kind: 'states', id: menuEntry.id })}
          onUp={() => moveBy(menuEntry, -1)}
          onDown={() => moveBy(menuEntry, 1)}
          canRemove={sheet.from !== 'panel'}
          onRemove={() => remove(menuEntry.id)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'states' && menuRow && (
        <StatesSheet
          name={menuRow.character.name}
          list={conditionList}
          applied={appliedOf(applied, menuRow.character.id).map((a) => a.state)}
          onToggle={(s, on) => toggleState(menuRow, s, on)}
          onClose={() => setSheet(null)}
        />
      )}
      {(sheet?.kind === 'add' || sheet?.kind === 'pick' || sheet?.kind === 'addNpc') && (
        <AddToCombat state={state} step={sheet.kind} onStep={(kind) => setSheet(kind && { kind })} />
      )}
      {sheet?.kind === 'end' && (
        <EndSheet
          onYes={() => {
            setSheet(null);
            actions.endCombat(campaignId).catch(() => undefined);
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </CampaignShell>
  );
}

type Drag = { id: string; mids: Map<string, number>; order: string[] };
const SEP = '__separator__';

/**
 * The rotating queue (61, 62) with drag by the handle (49). The separator
 * is part of the list: a card dropped above it acts this round. An
 * interrupted drag (app in the background) keeps the previous order.
 */
function QueueList({
  rows,
  onDrop,
  render,
}: {
  rows: ReturnType<typeof queueRows>;
  onDrop: (ids: string[], above: number) => void;
  render: (e: Entry, turn: boolean, gripDown: (ev: ReactPointerEvent<HTMLElement>) => void, dragging: boolean) => React.ReactNode;
}) {
  const refs = useRef(new Map<string, HTMLElement>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  const isDragging = drag !== null;
  const keys = rows.map((r) => (r.kind === 'separator' ? SEP : r.entry.id));
  const byKey = new Map(rows.map((r) => [r.kind === 'separator' ? SEP : r.entry.id, r]));

  useEffect(() => {
    if (!drag) return;
    const move = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const y = ev.clientY;
      const others = d.order.filter((k) => k !== d.id);
      const index = others.filter((k) => (d.mids.get(k) ?? 0) < y).length;
      const order = [...others.slice(0, index), d.id, ...others.slice(index)];
      setDrag({ ...d, order });
    };
    const up = () => {
      const d = dragRef.current;
      setDrag(null);
      if (!d) return;
      const original = keys.join('|');
      if (d.order.join('|') === original) return;
      const ids = d.order.filter((k) => k !== SEP);
      onDrop(ids, d.order.indexOf(SEP));
    };
    const cancel = () => setDrag(null);
    const hidden = () => document.visibilityState === 'hidden' && cancel();
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('blur', cancel);
    };
    // oxlint-disable-next-line react/exhaustive-deps -- Listeners live for one drag; its current state is in `dragRef`.
  }, [isDragging]);

  const start = (id: string) => (ev: ReactPointerEvent<HTMLElement>) => {
    ev.preventDefault();
    const mids = new Map<string, number>();
    for (const k of keys) {
      const el = refs.current.get(k);
      if (el) {
        const r = el.getBoundingClientRect();
        mids.set(k, r.top + r.height / 2);
      }
    }
    setDrag({ id, mids, order: keys });
  };

  const order = drag ? drag.order : keys;
  // Smooth move (165): «Вище» / «Нижче», a drop, the neighbours making room, a
  // removed card's gap closing. «Сортувати» keeps its highlight too (105).
  const listRef = useRef<HTMLOListElement>(null);
  useFlip(listRef);
  return (
    <ol ref={listRef} className={styles.queue} aria-label={t.queue}>
      {order.map((k) => {
        const r = byKey.get(k);
        if (!r) return null;
        const setRef = (el: HTMLElement | null) => {
          if (el) refs.current.set(k, el);
          else refs.current.delete(k);
        };
        if (r.kind === 'separator')
          return (
            <li
              key={SEP}
              ref={setRef}
              {...flipKey(SEP)}
              className={styles.separator}
              role="separator"
              aria-label={t.separatorLabel(r.round)}
            >
              {t.separator(r.round)}
            </li>
          );
        return (
          <li key={k} ref={setRef} {...flipKey(k)} className={styles.queueItem}>
            {render(r.entry, r.turn, start(r.entry.id), drag?.id === k)}
          </li>
        );
      })}
    </ol>
  );
}
