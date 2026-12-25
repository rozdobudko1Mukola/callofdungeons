import { IconSpiral } from '@tabler/icons-react';
import { ClassLevel } from '../../components/ClassLevel/ClassLevel';
import { Check, EllipsisVertical, GripVertical, LayoutGrid, Plus, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { CampaignShell } from '../../app/CampaignShell';
import { paths } from '../../app/paths';
import { flipKey, useFlip } from '../../app/useFlip';
import { useLayout } from '../../app/useLayout';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { actions } from '../../data/actions';
import { toggleAppliedState } from '../../data/appliedToggle';
import { useCardLayout, type CardLayout } from '../../data/dashboardLayout';
import { useCampaign, useCampaignAppliedStates } from '../../data/hooks';
import { dashboardRoster, markDashboardRosterShown } from '../../data/restoredRoster';
import { HadPlayers } from '../../components/HadPlayers/HadPlayers';
import { useRoster, type RosterRow } from '../../data/useRoster';
import { useJustChanged } from '../../data/useJustChanged';
import { useNow } from '../../data/useNow';
import { useOnline } from '../../data/useOnline';
import { appliedOf } from '../../domain/applied';
import { hpLevel } from '../../domain/blocks';
import { canMoveCard, dropIndex, moveCard, orderRows, type Box } from '../../domain/cardOrder';
import { DEFAULT_CONDITIONS } from '../../domain/sheet';
import { agoText, clockText, isOnlineAt, plural } from '../../domain/presence';
import type { Character, DistanceUnit } from '../../domain/types';
import { speedText } from '../../domain/speed';
import { uk } from '../../strings/uk';
import { CardMenuSheet, StatesSheet } from '../Combat/CombatSheets';
import styles from './DashboardScreen.module.css';

const t = uk.dashboard;

/** 3 «Дашборд майстра», 20B empty (spec розд. 5). Read-only cards, live. */
export default function DashboardScreen() {
  const { campaignId = '' } = useParams();
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const online = useOnline();
  const layout = useLayout();
  const now = useNow();
  const campaign = useCampaign(campaignId);
  const roster = useRoster(campaignId, attempt);
  // ⚑ on the cards (72): the master's query of the campaign's applied states; from the cache offline.
  const appliedState = useCampaignAppliedStates(campaignId);
  const applied = appliedState.status === 'ready' ? appliedState.data : [];
  const retry = () => setAttempt((n) => n + 1);
  // ⋮ of a card (81): the menu, then «Стани ⚑» — the same sheet as in combat.
  const [sheet, setSheet] = useState<{ kind: 'menu' | 'states' | 'layout'; characterId: string } | null>(null);
  // Layout of this device (21): the default follows the screen.
  const [chosenLayout, setLayout] = useCardLayout();
  const cardLayout: CardLayout = chosenLayout ?? (layout === 'phone' ? 'column' : 'grid');
  // «У копії були: …» once on a campaign restored from a file on this device (decision 131).
  const [hadPlayers] = useState(() => dashboardRoster(campaignId));
  useEffect(() => {
    if (hadPlayers.length > 0) markDashboardRosterShown(campaignId);
  }, [campaignId, hadPlayers]);
  const hadPlayersNote = hadPlayers.length > 0 && <HadPlayers names={hadPlayers} />;
  // «Арін: місце 2 з 5» for screen readers after a move.
  const [announce, setAnnounce] = useState('');

  // The master's order (129), shared through the campaign; new players first.
  const distanceUnit = (campaign.status === 'ready' && campaign.data.settings?.distanceUnit) || 'm';
  const cardOrder = campaign.status === 'ready' ? campaign.data.settings?.cardOrder : undefined;
  const rows = orderRows(roster.kind === 'list' ? roster.rows : [], Array.isArray(cardOrder) ? cardOrder : undefined, (r) => r.member.uid);
  const live = roster.kind === 'list' && roster.live;
  // Changes count only once the server answered: the cache → server step on opening lights nothing.
  const lit = useJustChanged(
    live ? rows.map((r) => ({ id: r.character.id, changedAt: r.character.lastChangedAt?.getTime() ?? null })) : [],
  );

  // The campaign is gone on the server (deleted on another device).
  if (campaign.status === 'missing' && !campaign.fromCache) return <Navigate to={paths.campaigns} replace />;

  const title = campaign.status === 'ready' ? campaign.data.name : uk.home.campaignLoading;
  const shell = { campaignId, title, active: 'players' as const };

  if (roster.kind === 'loading') {
    return (
      <CampaignShell {...shell} sub={`${t.master} · ${t.loading}`} busy grid>
        <Skeleton count={4} height="var(--player-card-min-h)" label={t.loadingLabel} />
      </CampaignShell>
    );
  }
  if (roster.kind === 'noCopy') {
    return (
      <CampaignShell {...shell} sub={t.master}>
        <div className={styles.error}>
          <Banner kind="danger">
            <b>{t.errorTitle}</b> {t.errorText}
          </Banner>
          <Button block onClick={retry}>
            <RotateCw aria-hidden="true" />
            {t.errorRetry}
          </Button>
          <Button block variant="secondary" onClick={() => navigate(paths.campaigns)}>
            {t.toHome}
          </Button>
        </div>
      </CampaignShell>
    );
  }

  const { strip, syncedAt } = roster;
  const count = `${rows.length} ${plural(rows.length, ...uk.home.playerWords)}`;
  // Not live: online as of the last sync of this device.
  const at = live ? now : (syncedAt ?? now);
  const onlineCount = rows.filter((r) => isOnlineAt(r.member.lastSeenAt, at)).length;
  const onlineText = live || syncedAt === null ? uk.home.online(onlineCount) : uk.home.onlineAgo(onlineCount, agoText(syncedAt, now));
  const pendingCampaign = campaign.status === 'ready' && campaign.pending;

  if (rows.length === 0) {
    const offline = !online;
    const sub = [t.master, count, offline && pendingCampaign ? t.notSynced : null].filter(Boolean).join(' · ');
    return (
      <CampaignShell
        {...shell}
        sub={sub}
        fill
        banners={
          <>
            {offline ? (
              <Banner kind="offline">
                <b>{t.offlineLead}</b> {t.offlineEmptyText}
              </Banner>
            ) : (
              strip === 'server' && <ServerStrip syncedAt={syncedAt} now={now} onRetry={retry} />
            )}
            {hadPlayersNote}
          </>
        }
      >
        <EmptyState fill title={t.emptyTitle} text={offline ? t.emptyOfflineText : t.emptyText}>
          <Button
            block
            disabled={offline}
            onClick={() => navigate(paths.addCharacter.replace(':campaignId', campaignId), { state: { from: 'dashboard' } })}
          >
            <Plus aria-hidden="true" />
            {t.addCharacter}
          </Button>
        </EmptyState>
      </CampaignShell>
    );
  }

  const sub = `${t.master} · ${count}${strip === 'server' ? '' : `, ${onlineText}`}`;
  // A player removed from the campaign: the card and its menu are gone together.
  const sheetRow: RosterRow | undefined = sheet ? rows.find((r) => r.character.id === sheet.characterId) : undefined;
  const uids = rows.map((r) => r.member.uid);
  const rowByUid = new Map(rows.map((r) => [r.member.uid, r]));
  // One write of the whole shown order; offline it waits in the queue (DO-05).
  const saveOrder = (next: string[], uid: string) => {
    if (next.join('|') === uids.join('|')) return;
    actions.updateCardOrder(campaignId, next).catch(() => undefined);
    const name = rowByUid.get(uid)?.character.name ?? '';
    setAnnounce(t.cardPlace(name, next.indexOf(uid) + 1, next.length));
  };
  const stored = campaign.status === 'ready' ? campaign.data.settings?.conditions : undefined;
  const conditionList = Array.isArray(stored) ? stored : DEFAULT_CONDITIONS;
  return (
    <CampaignShell
      {...shell}
      sub={sub}
      wide
      actions={
        <button
          type="button"
          className={styles.headerButton}
          aria-label={t.layout}
          aria-haspopup="dialog"
          data-tip={t.layout}
          onClick={() => setSheet({ kind: 'layout', characterId: '' })}
          data-icon
        >
          <LayoutGrid aria-hidden="true" />
        </button>
      }
      banners={
        <>
          {strip === 'offline' ? (
            <Banner kind="offline">
              <b>{t.offlineLead}</b> {t.offlineText}
            </Banner>
          ) : (
            strip === 'server' && <ServerStrip syncedAt={syncedAt} now={now} onRetry={retry} />
          )}
          {hadPlayersNote}
        </>
      }
    >
      <CardList
        layout={cardLayout}
        uids={uids}
        onDrop={(next, uid) => saveOrder(next, uid)}
        render={(uid, gripDown, dragging) => {
          const row = rowByUid.get(uid)!;
          const { member, character } = row;
          return (
            <PlayerCard
              campaignId={campaignId}
              character={character}
              lastSeenAt={member.lastSeenAt}
              live={live}
              at={at}
              now={now}
              syncedAt={syncedAt}
              justChanged={lit.has(character.id)}
              distanceUnit={distanceUnit}
              statusText={layout === 'phone' ? 'icon' : layout === 'landscape' ? 'landscape' : 'text'}
              applied={appliedOf(applied, character.id).map((a) => a.state)}
              onMenu={() => setSheet({ kind: 'menu', characterId: character.id })}
              onGripDown={gripDown}
              dragging={dragging}
            />
          );
        }}
      />
      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>
      {sheet?.kind === 'menu' && sheetRow && (
        <CardMenuSheet
          name={sheetRow.character.name}
          player
          canRemove={false}
          canUp={canMoveCard(uids, sheetRow.member.uid, -1)}
          canDown={canMoveCard(uids, sheetRow.member.uid, 1)}
          onUp={() => saveOrder(moveCard(uids, sheetRow.member.uid, -1), sheetRow.member.uid)}
          onDown={() => saveOrder(moveCard(uids, sheetRow.member.uid, 1), sheetRow.member.uid)}
          onStates={() => setSheet({ kind: 'states', characterId: sheetRow.character.id })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'states' && sheetRow && (
        <StatesSheet
          name={sheetRow.character.name}
          list={conditionList}
          applied={appliedOf(applied, sheetRow.character.id).map((a) => a.state)}
          onToggle={(state, on) =>
            toggleAppliedState({
              campaignId,
              masterUid: campaign.status === 'ready' ? campaign.data.masterUid : null,
              applied,
              characterId: sheetRow.character.id,
              ownerUid: sheetRow.member.uid,
              state,
              on,
            })
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'layout' && (
        <LayoutSheet
          value={cardLayout}
          onChange={(l) => {
            setLayout(l);
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </CampaignShell>
  );
}

function ServerStrip({ syncedAt, now, onRetry }: { syncedAt: number | null; now: number; onRetry: () => void }) {
  return (
    <Banner
      kind="danger"
      action={
        <Button variant="secondary" onClick={onRetry}>
          {t.retry}
        </Button>
      }
    >
      <b>{t.serverLead}</b> {syncedAt ? t.serverText(clockText(syncedAt, now)) : uk.home.serverText}
    </Banner>
  );
}

/**
 * PlayerCard (DESIGN_SYSTEM): name, class and level, online status; HP bar;
 * «ХП 24 / 31», «КЗ 16 · Пас. уваж. 13». The whole card opens the read-only
 * sheet (26). Grey when the player is offline or the state is not live.
 */
function PlayerCard({
  campaignId,
  character: c,
  lastSeenAt,
  live,
  at,
  now,
  syncedAt,
  justChanged,
  distanceUnit,
  statusText,
  applied,
  onMenu,
  onGripDown,
  dragging,
}: {
  campaignId: string;
  character: Character;
  lastSeenAt: Date | null;
  live: boolean;
  at: number;
  now: number;
  syncedAt: number | null;
  justChanged: boolean;
  distanceUnit: DistanceUnit;
  /**
   * Phone: icon only; portrait tablet: icon and text; any landscape screen
   * (tablet by touch too, desktop): online is the filled green circle alone,
   * offline the empty grey circle and the time, no words (decisions 154, 161,
   * 163). The card's label keeps the full text.
   */
  statusText: 'icon' | 'text' | 'landscape';
  /** Names of the states applied to this character (⚑), in the order applied. */
  applied: string[];
  /** ⋮ (81): a separate 44 px button next to the card link, not inside it. */
  onMenu: () => void;
  /** Grip ⠿ (130): always shown; pointer drag only, the menu has «Вище» / «Нижче». */
  onGripDown: (e: ReactPointerEvent<HTMLElement>) => void;
  dragging: boolean;
}) {
  const { hp, hpMax, ac, passivePerception } = c.summary;
  const speed = speedText(c.summary.speed, distanceUnit);
  const bar = hpLevel(hp, hpMax);
  const dying = hp <= 0;
  const playerOnline = isOnlineAt(lastSeenAt, at);
  const grey = !live || !playerOnline;
  // The time of the last known state: the last sync for a player who was online then.
  const lastMs = playerOnline ? (syncedAt ?? now) : (lastSeenAt?.getTime() ?? null);
  const time = lastMs !== null ? clockText(lastMs, now) : null;
  const classLine = uk.home.classLevel(c.className, c.level);
  const status = !grey ? t.online : time ? t.offlineAt(time) : t.offline;
  const label = [
    c.name,
    classLine,
    grey ? [t.offline, time ? t.lastStateAt(time) : null].filter(Boolean).join(', ') : t.online,
    `${t.hp} ${hp} / ${hpMax}${dying ? ` ${t.dying}` : ''}`,
    `${t.ac} ${ac}`,
    `${t.passivePerception} ${passivePerception}`,
    `${t.speedFull} ${speed}`,
    ...applied.map((name) => `${name}, ${uk.combat.imposed}`),
    justChanged ? t.justChanged : null,
  ]
    .filter(Boolean)
    .join(', ')
    .replace(/, · /g, ', ');
  const cls = [styles.card, grey ? styles.off : '', justChanged ? styles.lit : ''].join(' ');
  return (
    <div className={`${styles.cardWrap} ${dragging ? styles.dragging : ''}`}>
      <span className={styles.grip} aria-hidden="true" onPointerDown={onGripDown}>
        <GripVertical />
      </span>
      <Link to={paths.readSheet.replace(':campaignId', campaignId).replace(':characterId', c.id)} className={cls} aria-label={label}>
        <span className={styles.top}>
          <span className={styles.name}>{c.name}</span>
          <ClassLevel className={c.className} level={c.level} tone={styles.class} />
          <span className={styles.status}>
            <span className={`${styles.dot} ${grey ? styles.dotOff : ''}`} aria-hidden="true" data-tip={grey ? t.offline : t.online} />
            {statusText === 'text' ? status : grey && time}
          </span>
        </span>
        <span className={`${styles.bar} ${styles[bar.level] ?? ''}`} role="img" aria-label={t.hpLabel(Math.round(bar.percent))}>
          <i style={{ width: `${bar.percent}%` }} />
        </span>
        <span className={styles.bottom}>
          <span>
            <span className={styles.pair}>
              {t.hp} <span className={styles.value}>{`${hp} / ${hpMax}`}</span>
            </span>
            {dying && (
              <>
                {' '}
                <span className={`${styles.pair} ${styles.dying}`}>{t.dying}</span>
              </>
            )}
          </span>
          <span>
            <span className={styles.pair}>
              {t.ac} <span className={styles.value}>{ac}</span> ·
            </span>{' '}
            <span className={styles.pair}>
              {t.passivePerception} <span className={styles.value}>{passivePerception}</span> ·
            </span>{' '}
            <span className={styles.pair}>
              {t.speed} <span className={styles.value}>{speed}</span>
            </span>
          </span>
        </span>
        {applied.length > 0 && (
          <span className={styles.chips} aria-hidden="true">
            {applied.map((name) => (
              <span key={name} className={styles.chip}>
                <IconSpiral stroke={1.75} aria-hidden="true" />
                <span className={styles.chipText}>{name}</span>
              </span>
            ))}
          </span>
        )}
        {justChanged && !dying && <span className={styles.changed}>{t.justChanged}</span>}
      </Link>
      <button type="button" className={styles.more} aria-label={uk.combat.menu(c.name)} aria-haspopup="dialog" onClick={onMenu} data-icon>
        <EllipsisVertical aria-hidden="true" />
      </button>
    </div>
  );
}

type Drag = { uid: string; boxes: Map<string, Box>; order: string[] };

/**
 * The cards in the chosen layout (21) with drag by the grip ⠿ (130), as the
 * combat queue: the cards make room live, a drop writes the order once; an
 * interrupted drag (app in the background, call) keeps the old order.
 */
function CardList({
  layout,
  uids,
  onDrop,
  render,
}: {
  layout: CardLayout;
  uids: string[];
  onDrop: (order: string[], uid: string) => void;
  render: (uid: string, gripDown: (e: ReactPointerEvent<HTMLElement>) => void, dragging: boolean) => React.ReactNode;
}) {
  const refs = useRef(new Map<string, HTMLElement>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  const isDragging = drag !== null;
  const uidsRef = useRef(uids);
  uidsRef.current = uids;

  useEffect(() => {
    if (!drag) return;
    const move = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const others = d.order.filter((k) => k !== d.uid);
      const boxes = others.map((k) => d.boxes.get(k)).filter((b): b is Box => b !== undefined);
      const index = dropIndex(boxes, { x: ev.clientX, y: ev.clientY });
      const order = [...others.slice(0, index), d.uid, ...others.slice(index)];
      if (order.join('|') !== d.order.join('|')) setDrag({ ...d, order });
    };
    const up = () => {
      const d = dragRef.current;
      setDrag(null);
      if (d) onDrop(d.order, d.uid);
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

  const start = (uid: string) => (ev: ReactPointerEvent<HTMLElement>) => {
    ev.preventDefault();
    // Places are measured once, at the start: the cards move, the targets do not.
    const boxes = new Map<string, Box>();
    for (const k of uidsRef.current) {
      const r = refs.current.get(k)?.getBoundingClientRect();
      if (r) boxes.set(k, { x: r.left + r.width / 2, y: r.top + r.height / 2, halfH: r.height / 2 });
    }
    setDrag({ uid, boxes, order: uidsRef.current });
  };

  // A player gone during the drag drops out of it.
  const order = drag ? drag.order.filter((k) => uids.includes(k)) : uids;
  // Smooth move (165): «Вище» / «Нижче», a drop, the neighbours making room.
  const listRef = useRef<HTMLUListElement>(null);
  useFlip(listRef);
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- The row of cards scrolls sideways: the keyboard needs a stop on it.
    <ul ref={listRef} className={`${styles.cards} ${styles[layout]}`} aria-label={t.cards} tabIndex={layout === 'row' ? 0 : undefined}>
      {order.map((uid) => (
        <li
          key={uid}
          {...flipKey(uid)}
          className={styles.cardItem}
          ref={(el) => {
            if (el) refs.current.set(uid, el);
            else refs.current.delete(uid);
          }}
        >
          {render(uid, start(uid), drag?.uid === uid)}
        </li>
      ))}
    </ul>
  );
}

/** «Розкладка карток» (21, 130): three options, the chosen one marked; kept on this device. */
function LayoutSheet({ value, onChange, onClose }: { value: CardLayout; onChange: (l: CardLayout) => void; onClose: () => void }) {
  const options: CardLayout[] = ['column', 'grid', 'row'];
  return (
    <BottomSheet title={t.layout} onClose={onClose}>
      <div role="radiogroup" aria-label={t.layout} className={styles.layoutList}>
        {options.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={value === l} className={styles.layoutRow} onClick={() => onChange(l)}>
            <span>{t.layouts[l]}</span>
            {value === l && <Check aria-hidden="true" />}
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}

