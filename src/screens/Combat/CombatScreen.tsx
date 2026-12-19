import { ArrowDownWideNarrow, ClipboardList, Plus, RotateCw, SkipForward, Swords, X } from 'lucide-react';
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
import { Segmented } from '../../components/Segmented/Segmented';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { Toast } from '../../components/Toast/Toast';
import { actions } from '../../data/actions';
import { useNow } from '../../data/useNow';
import { useOnline } from '../../data/useOnline';
import { toggleAppliedState } from '../../data/appliedToggle';
import type { RosterRow } from '../../data/useRoster';
import {
  addNpcsUpdate,
  addPlayerUpdate,
  canMove,
  currentEntry,
  dragUpdate,
  moveUpdate,
  nextTurnUpdate,
  playersOut,
  prepDragUpdate,
  queueRows,
  removeUpdate,
  sortResult,
  startFromPrepUpdate,
  undoRemoveUpdate,
  withInitiative,
  type Entry,
  type Removed,
} from '../../domain/combat';
import { plural } from '../../domain/presence';
import { DEFAULT_CONDITIONS } from '../../domain/sheet';
import { uk } from '../../strings/uk';
import { ReadSheetView } from '../ReadSheet/ReadSheetScreen';
import { ADD_SOURCES, AddNpcSheet, AddSheet, CardMenuSheet, EndSheet, NpcForm, StatesSheet } from './CombatSheets';
import { NpcEditor } from './NpcEditor';
import { CombatPreview } from './CombatPreview';
import { NpcQueueCard, PlayerQueueCard } from './QueueCard';
import { appliedOf, useCombatState, type CombatState } from './useCombatState';
import styles from './Combat.module.css';

const t = uk.combat;
const UNDO_MS = 5_000;

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** Combat manager (spec/combat.md, decisions 37–67; «Екрани 0.2»). Master only. */
export default function CombatScreen() {
  const { campaignId = '' } = useParams();
  const [attempt, setAttempt] = useState(0);
  const state = useCombatState(campaignId, attempt);
  const { campaign, combat, rows } = state;
  const navigate = useNavigate();
  const split = useLayout() === 'landscape';
  const online = useOnline();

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
  if (combat.kind === 'missing' || !state.c) {
    const empty = (
      <EmptyState title={t.emptyTitle} text={t.emptyText}>
        <Button
          block
          onClick={() => {
            // All players of the campaign join; anyone the cache does not know yet joins later (45).
            actions
              .startCombat(
                campaignId,
                rows.map((r) => ({ uid: r.member.uid })),
              )
              .catch(() => undefined);
          }}
        >
          <Swords aria-hidden="true" />
          {t.start}
        </Button>
        {/* Preparation (149): a fight with phase «prep», no round and no turn yet. */}
        <Button
          block
          variant="secondary"
          aria-describedby="prepare-caption"
          onClick={() => {
            actions
              .startCombat(
                campaignId,
                rows.map((r) => ({ uid: r.member.uid })),
                'prep',
              )
              .catch(() => undefined);
          }}
        >
          <ClipboardList aria-hidden="true" />
          {t.prepare}
        </Button>
        <p id="prepare-caption" className={styles.prepareCaption}>
          {t.prepareHint}
        </p>
      </EmptyState>
    );
    // Landscape tablet and desktop (147): «Бою немає» on the left, «Хто буде в бою» on the right.
    if (split) {
      return (
        <CampaignShell
          {...shell}
          title={t.title}
          sub={campaign.status === 'ready' ? campaign.data.name : null}
          split
          banners={
            !online && (
              <Banner kind="offline">
                <b>{t.offlineLead}</b> {t.offlineText}
              </Banner>
            )
          }
        >
          <div className={styles.emptyColumn}>{empty}</div>
          <CombatPreview roster={state.roster} />
        </CampaignShell>
      );
    }
    return (
      <CampaignShell {...shell} title={t.title} sub={null}>
        {empty}
      </CampaignShell>
    );
  }
  return (
    <Running
      campaignId={campaignId}
      state={state}
      shell={shell}
      onOpenNpc={(id) => navigate(paths.combatNpc.replace(':campaignId', campaignId).replace(':npcId', id))}
    />
  );
}

/** How long the cards moved by «Сортувати» stay lit (105). */
const SORT_LIT_MS = 1500;

type Sheet =
  | { kind: 'menu'; id: string; from?: 'panel' }
  | { kind: 'states'; id: string }
  | { kind: 'add' }
  | { kind: 'addNpc' }
  | { kind: 'end' }
  | null;

function Running({
  campaignId,
  state,
  shell,
  onOpenNpc,
}: {
  campaignId: string;
  state: CombatState;
  shell: {
    campaignId: string;
    active: 'combat';
    back: { to: string; label: string };
  };
  onOpenNpc: (id: string) => void;
}) {
  const c = state.c!;
  const { visible, rows, write, roster, campaign, applied, sheetsOn } = state;
  // Preparation (149, 150): no round, no turn; «Почати бій» on top.
  const prep = c.phase === 'prep';
  const navigate = useNavigate();
  const layout = useLayout();
  const tablet = layout !== 'phone';
  useNoPageScroll(tablet);
  const now = useNow();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const location = useLocation();
  // Removed on the NPC screen: «Повернути» shows here.
  const [removed, setRemoved] = useState<Removed | null>(() => (location.state as { removed?: Removed } | null)?.removed ?? null);
  const [announce, setAnnounce] = useState('');
  // Sort (105): the cards that changed place are lit for a moment; no toast.
  const [sortLit, setSortLit] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (sortLit.size === 0) return;
    const id = setTimeout(() => setSortLit(new Set()), SORT_LIT_MS);
    return () => clearTimeout(id);
  }, [sortLit]);
  const sort = () => {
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

  // «Повернути» lasts 5 s.
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [removed]);

  const nameOf = (e: Entry) => (e.kind === 'npc' ? e.name : (rowByUid.get(e.uid)?.character.name ?? ''));
  const find = (id: string) => visible.find((e) => e.id === id) ?? null;

  // Tablet panel (51, 55): the selected card, or whose turn it is; a removed selection falls back to the turn.
  // In preparation there is no turn: without a selection the panel is «Додати в бій» (150).
  const panelEntry = (selected && find(selected)) || current;

  // «Почати бій» in preparation: sorted queue, round 1, turn to the first, in one write (150).
  const begin = () => {
    write(startFromPrepUpdate(c, visible));
    setSelected(null);
  };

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
    setRemoved(r.removed);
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
      if (row)
        navigate(paths.readSheet.replace(':campaignId', campaignId).replace(':characterId', row.character.id), {
          state: { from: 'combat' },
        });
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

  const outPlayers = playersOut(c, state.players)
    .map((uid) => rowByUid.get(uid)?.character)
    .filter((x): x is NonNullable<typeof x> => x !== undefined);

  const count = `${visible.length} ${plural(visible.length, ...t.participantWords)}`;
  const missingInitiative = visible.some((e) => e.kind === 'player' && e.initiative === null);
  const sub = prep
    ? `${count} · ${t.prepInitiative(withInitiative(visible), visible.length)}`
    : [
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
      onDrop={(ids, above) => write(prep ? prepDragUpdate(visible, ids) : dragUpdate(c, visible, ids, above))}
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

  // «Повернути» for 5 s, left of «+»; «+» stays tappable (decision 155).
  const fab = (
    <div className={styles.fabRow}>
      {removed && (
        <Toast
          inline
          action={{
            label: t.undo,
            onClick: () => {
              write(undoRemoveUpdate(removed, c));
              setRemoved(null);
            },
          }}
        >
          {t.removed(removed.entry.kind === 'npc' ? removed.entry.name : (rowByUid.get(removed.entry.uid)?.character.name ?? ''))}
        </Toast>
      )}
      <button type="button" className={styles.fab} aria-label={t.add} aria-haspopup="dialog" onClick={() => setSheet({ kind: 'add' })}>
        <Plus aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <CampaignShell
      {...shell}
      wide={tablet}
      title={prep ? t.prepTitle : t.round(c.round)}
      sub={sub}
      actions={
        <>
          <button type="button" className={styles.iconButton} aria-label={t.sort} onClick={sort}>
            <ArrowDownWideNarrow aria-hidden="true" />
          </button>
          <button type="button" className={styles.endButton} onClick={() => setSheet({ kind: 'end' })}>
            {prep ? (layout === 'landscape' ? t.prepCancelDesktop : t.prepCancel) : t.end}
          </button>
        </>
      }
      toolbar={
        prep ? (
          <div className={styles.prepStart}>
            <Button block className={styles.nextButton} onClick={begin} aria-describedby="prep-start-hint">
              <Swords aria-hidden="true" />
              {t.start}
            </Button>
            <p id="prep-start-hint" className={styles.prepHint}>
              {t.prepStartHint}
            </p>
          </div>
        ) : (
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
      fab={tablet ? undefined : fab}
    >
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
      {tablet ? (
        <div className={styles.split}>
          <div className={styles.queueColumn}>
            {queueList}
            {fab}
          </div>
          <section className={styles.panel} aria-label={prep && !panelEntry ? t.add : t.panel}>
            {prep && panelEntry && (
              <div className={styles.panelClose}>
                <Button variant="secondary" onClick={() => setSelected(null)}>
                  <X aria-hidden="true" />
                  {t.closePanel}
                </Button>
              </div>
            )}
            {prep && !panelEntry ? (
              <AddPanel onAdd={(input) => write(addNpcsUpdate(c, input, newId).update)} />
            ) : panelEntry?.kind === 'npc' ? (
              <NpcEditor
                key={panelEntry.id}
                entry={panelEntry}
                conditionList={conditionList}
                write={write}
                onMenu={() => setSheet({ kind: 'menu', id: panelEntry.id, from: 'panel' })}
                onRemove={() => remove(panelEntry.id)}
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
      {sheet?.kind === 'add' && (
        <AddSheet
          out={outPlayers}
          onNpc={() => setSheet({ kind: 'addNpc' })}
          onPlayer={(ch) => {
            const row = rows.find((r) => r.character.id === ch.id);
            if (row) write(addPlayerUpdate(c, row.member.uid));
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'addNpc' && (
        <AddNpcSheet
          onAdd={(input) => {
            write(addNpcsUpdate(c, input, newId).update);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'end' && (
        <EndSheet
          prep={prep}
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

/**
 * «Додати в бій» on the right of a landscape tablet and desktop in preparation
 * (150, 167): the switch of add sources; «З бестіарію» is grey until 0.5.
 */
function AddPanel({ onAdd }: { onAdd: Parameters<typeof NpcForm>[0]['onAdd'] }) {
  const [source, setSource] = useState<(typeof ADD_SOURCES)[number]['id']>('npc');
  // A fresh form after each «Додати N».
  const [added, setAdded] = useState(0);
  return (
    <div className={styles.addPanel}>
      <div className={styles.addPanelHead}>
        <h2 className={styles.addPanelTitle}>{t.add}</h2>
        <Segmented
          label={t.add}
          value={source}
          onChange={setSource}
          options={ADD_SOURCES.map((s) => ({
            value: s.id,
            label: s.id === 'npc' ? t.newNpc : s.label,
            later: s.later ? { tag: t.laterTag, label: uk.campaignNav.later(s.label, '0.5') } : undefined,
          }))}
        />
      </div>
      {source === 'npc' && (
        <NpcForm
          key={added}
          onAdd={(input) => {
            onAdd(input);
            setAdded((n) => n + 1);
          }}
        />
      )}
    </div>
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
    // Listeners live for one drag.
  }, [drag !== null]);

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
