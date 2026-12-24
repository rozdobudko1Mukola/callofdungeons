import { ArrowLeft, Eye, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { paths } from '../../app/paths';
import { useLayout } from '../../app/useLayout';
import { useNoPageScroll } from '../../app/useNoPageScroll';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { ClassLevel } from '../../components/ClassLevel/ClassLevel';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { useCampaign, useCampaignAppliedStates, useCharacter, usePublicSheet, type DocState } from '../../data/hooks';
import { conditionList, type ConditionList } from '../../domain/campaignConditions';
import { useDocView } from '../../data/listView';
import { useJustChangedBlocks } from '../../data/useJustChanged';
import { useNow } from '../../data/useNow';
import { useOnline } from '../../data/useOnline';
import { useRoster, type RosterRow } from '../../data/useRoster';
import { COMBAT_TAB } from '../../domain/sheet';
import { blockSignatures, readTabs } from '../../domain/readSheet';
import { removeUpdate } from '../../domain/combat';
import { clockText, isOnlineAt } from '../../domain/presence';
import type { Character, DistanceUnit, PublicSheet } from '../../domain/types';
import { uk } from '../../strings/uk';
import { RemovePlayer } from '../Combat/RemovePlayer';
import { useCombatState } from '../Combat/useCombatState';
import { SheetSkeleton, TabBlocks, TabList } from '../Sheet/SheetLayout';
import { SheetContext } from '../Sheet/sheetContext';
import sheetStyles from '../Sheet/SheetScreen.module.css';
import styles from './ReadSheetScreen.module.css';

const t = uk.readSheet;

/** Last time this device saw the sheet from the server: «Показано стан на 21:05». */
export const SHEET_SYNCED_AT = 'cod.sheetSyncedAt.';

/** The master lost read access: the character left the campaign (rules: `isMasterOf(campaignId)`). */
function denied(state: DocState<unknown>): boolean {
  return state.status === 'error' && (state.error as { code?: string } | null)?.code === 'permission-denied';
}

/**
 * 26 «Лист для читання» (spec розд. 18, DESIGN_SYSTEM розд. 7–8): the
 * master sees the public sheet live, with nothing that changes it. The private
 * part is never subscribed to (the rules refuse it anyway): hidden blocks and
 * tabs are absent, not greyed. ← leads to the dashboard, or to the combat queue when opened from it.
 */
export default function ReadSheetScreen() {
  const { campaignId = '', characterId = '' } = useParams();
  const location = useLocation();
  // Opened from a combat card (53): ← returns to the queue.
  const fromCombat = (location.state as { from?: string } | null)?.from === 'combat';
  const back = fromCombat ? paths.combat.replace(':campaignId', campaignId) : paths.dashboard.replace(':campaignId', campaignId);
  if (fromCombat) return <CombatReadSheet campaignId={campaignId} characterId={characterId} back={back} />;
  return <ReadSheetView campaignId={campaignId} characterId={characterId} back={back} />;
}

/**
 * Opened from a combat card on a phone. In preparation the sheet ends with
 * «Прибрати з бою» (182): there is no ⋮ on the cards; «Повернути» shows in the list.
 */
function CombatReadSheet({ campaignId, characterId, back }: { campaignId: string; characterId: string; back: string }) {
  const navigate = useNavigate();
  const { c, visible, rows, write } = useCombatState(campaignId, 0);
  const uid = rows.find((r) => r.character.id === characterId)?.member.uid;
  const entry = c?.phase === 'prep' ? visible.find((e) => e.kind === 'player' && e.uid === uid) : undefined;
  const remove = () => {
    const r = c && entry && removeUpdate(c, visible, entry.id);
    if (!r) return;
    write(r.update);
    navigate(back, { state: { removed: r.removed } });
  };
  return (
    <ReadSheetView
      campaignId={campaignId}
      characterId={characterId}
      back={back}
      footer={entry && <RemovePlayer onRemove={remove} />}
    />
  );
}

/**
 * The read-only sheet. `embedded`: in the combat panel on a tablet (55) —
 * the phone layout, no ←. `header` off: in the drawer of preparation, which
 * has its own title.
 */
export function ReadSheetView({
  campaignId,
  characterId,
  back: backTo,
  embedded = false,
  header = true,
  footer,
}: {
  campaignId: string;
  characterId: string;
  back: string;
  embedded?: boolean;
  header?: boolean;
  /** Under the blocks of the open tab. */
  footer?: ReactNode;
}) {
  const navigate = useNavigate();
  const online = useOnline();
  const now = useNow();
  const [attempt, setAttempt] = useState(0);
  const characterState = useCharacter(characterId, attempt);
  const pubState = usePublicSheet(characterId, attempt);
  const character = useDocView(characterState);
  const pub = useDocView(pubState);
  const roster = useRoster(campaignId, attempt);
  const dashboard = paths.dashboard.replace(':campaignId', campaignId);
  const back = embedded ? null : backTo;
  const appliedState = useCampaignAppliedStates(campaignId);
  const applied = useMemo(
    () =>
      appliedState.status === 'ready'
        ? appliedState.data.filter((a) => a.characterId === characterId).map((a) => a.state)
        : [],
    [appliedState, characterId],
  );
  // Descriptions of the campaign's conditions on the plates (125).
  const campaign = useCampaign(campaignId);
  const settings = campaign.status === 'ready' ? campaign.data.settings : null;
  const conditionInfo = useMemo(() => (settings ? conditionList(settings) : null), [settings]);
  const retry = () => setAttempt((n) => n + 1);

  const row = roster.kind === 'list' ? roster.rows.find((r) => r.character.id === characterId) : undefined;
  const live = online && pub.kind === 'doc' && !pub.fromCache;

  // Time of the last state the server gave this device.
  const syncedKey = SHEET_SYNCED_AT + characterId;
  useEffect(() => {
    if (live) localStorage.setItem(syncedKey, String(Date.now()));
  }, [live, syncedKey, pubState]);

  const signatures = useMemo(() => (live && pub.kind === 'doc' ? blockSignatures(pub.data) : null), [live, pub]);
  const lit = useJustChangedBlocks(signatures);

  // The last sheet shown. Once loaded, a snapshot update never brings back the
  // skeleton or the error screen and never re-mounts the sheet: a brief state
  // without both documents (re-subscribe after «Спробувати ще раз», a cache
  // answer without the document) keeps the last known sheet (decision 36).
  const shown = useRef<{ character: Character; pub: PublicSheet } | null>(null);
  if (character.kind === 'doc' && pub.kind === 'doc') shown.current = { character: character.data, pub: pub.data };
  const last = shown.current;

  // «Персонажа немає»: replaced or removed (also on another device of the master),
  // or deleted. Offline nothing of this is known: the last known sheet stays.
  const gone =
    denied(characterState) ||
    denied(pubState) ||
    character.kind === 'missing' ||
    (character.kind === 'doc' && !character.fromCache && character.data.campaignId !== campaignId) ||
    (roster.kind === 'list' && roster.live && !row);

  if (gone) {
    return (
      <Screen back={back} bare header={header}>
        <main className={sheetStyles.main}>
          <div role="alert">
            <EmptyState title={t.goneTitle} text={t.goneText}>
              <Button onClick={() => navigate(dashboard)}>{t.toDashboard}</Button>
            </EmptyState>
          </div>
        </main>
      </Screen>
    );
  }


  const known: Character | undefined = character.kind === 'doc' ? character.data : (last?.character ?? row?.character);
  const classLevel = known ? uk.home.classLevel(known.className, known.level) : '';

  if (!last && (character.kind === 'noCopy' || pub.kind === 'noCopy' || (character.kind === 'doc' && pub.kind === 'missing'))) {
    return (
      <Screen back={back} name={known?.name} sub={classLevel} header={header}>
        <main className={sheetStyles.main}>
          <div className={sheetStyles.error} role="alert">
            <TriangleAlert className={sheetStyles.errorIcon} aria-hidden="true" />
            <h2 className={sheetStyles.errorTitle}>{t.errorTitle}</h2>
            <p className={sheetStyles.errorText}>{t.errorText}</p>
            <div className={sheetStyles.errorActions}>
              <Button onClick={retry}>{t.errorRetry}</Button>
              <Button variant="secondary" onClick={() => navigate(dashboard)}>
                {t.toDashboard}
              </Button>
            </div>
          </div>
        </main>
      </Screen>
    );
  }

  if (!last) {
    return (
      <Screen back={back} name={known?.name} sub={[classLevel, t.loading].filter(Boolean).join(' · ')} header={header}>
        <SheetSkeleton label={t.loadingLabel} />
      </Screen>
    );
  }

  // Without a document now: the device has no answer it can show, so the strip says why.
  const both = character.kind === 'doc' && pub.kind === 'doc';
  const strip = both
    ? (pub.strip ?? character.strip)
    : !online
      ? 'offline'
      : character.kind === 'noCopy' || pub.kind === 'noCopy'
        ? 'server'
        : null;
  const syncedAt = Number(localStorage.getItem(syncedKey)) || (roster.kind === 'list' ? roster.syncedAt : null);
  return (
    <LoadedSheet
      character={character.kind === 'doc' ? character.data : last.character}
      pub={pub.kind === 'doc' ? pub.data : last.pub}
      back={back}
      embedded={embedded}
      header={header}
      footer={footer}
      applied={applied}
      conditionInfo={conditionInfo}
      distanceUnit={settings?.distanceUnit ?? 'm'}
      strip={strip}
      presence={roster.kind === 'list' && roster.live && live && row ? row : null}
      stateTime={syncedAt ? clockText(syncedAt, now) : null}
      now={now}
      lit={lit}
      onRetry={retry}
    />
  );
}

type ScreenProps = { back: string | null; name?: string; sub?: ReactNode; bare?: boolean; header: boolean; children: ReactNode };

/** Header of the read-only sheet: ←, name, the line under it and «лише читання». */
function Screen({ back, name, sub, bare, header, children }: ScreenProps) {
  return (
    <div className={header ? sheetStyles.screen : `${sheetStyles.screen} ${styles.inDrawer}`}>
      {header && <Header back={back} name={bare ? undefined : (name ?? uk.sheet.title)} sub={sub} />}
      {children}
    </div>
  );
}

/** Without `name` only ← (scheme «Персонажа немає»). */
function Header({ back, name, sub }: { back: string | null; name?: string; sub?: ReactNode }) {
  return (
    <header className={sheetStyles.header}>
      {back !== null && (
        <Link to={back} className={sheetStyles.headerButton} aria-label={t.back}>
          <ArrowLeft aria-hidden="true" />
        </Link>
      )}
      <div className={sheetStyles.who}>
        {name !== undefined && <h1 className={sheetStyles.name}>{name}</h1>}
        {sub && <p className={`${sheetStyles.sub} ${styles.sub}`}>{sub}</p>}
      </div>
      {name !== undefined && (
        <ReadOnlyTag />
      )}
    </header>
  );
}

export function ReadOnlyTag() {
  return (
    <span className={styles.readOnly}>
      <Eye aria-hidden="true" />
      {t.readOnly}
    </span>
  );
}

function Dot({ on, large }: { on: boolean; large?: boolean }) {
  return (
    <span
      className={`${styles.dot} ${on ? '' : styles.dotOff} ${large ? styles.dotLarge : ''}`}
      aria-hidden="true"
      data-tip={on ? uk.readSheet.online : uk.readSheet.offline}
    />
  );
}

type LoadedProps = {
  character: Character;
  pub: PublicSheet;
  back: string | null;
  embedded: boolean;
  header: boolean;
  footer?: ReactNode;
  /** States the master applied (⚑), shown in «Стани» (0.2). */
  applied: string[];
  conditionInfo: ConditionList | null;
  distanceUnit: DistanceUnit;
  strip: 'offline' | 'server' | null;
  /** Live roster row of this character: the player's online status. */
  presence: RosterRow | null;
  /** «21:05»: the last state this device has from the server. */
  stateTime: string | null;
  now: number;
  lit: Set<string>;
  onRetry: () => void;
};

function LoadedSheet({ character, pub, back, embedded, header, footer, applied, conditionInfo, distanceUnit, strip, presence, stateTime, now, lit, onRetry }: LoadedProps) {
  const tabs = useMemo(() => readTabs(pub), [pub]);
  // Tablet: «Бій» in the left column, the other tabs on the right, as on the player's sheet.
  const windowLayout = useLayout();
  const layout = embedded ? 'phone' : windowLayout;
  const tablet = layout !== 'phone';
  useNoPageScroll(tablet);
  const combat = tablet ? (tabs.find((x) => x.id === COMBAT_TAB) ?? tabs[0]) : undefined;
  const switchable = combat ? tabs.filter((x) => x !== combat) : tabs;
  const [tabId, setTabId] = useState(tabs[0]?.id ?? '');
  const tab = switchable.find((x) => x.id === tabId) ?? switchable[0];

  const context = useMemo(
    () => ({
      characterId: character.id,
      mode: 'read' as const,
      distanceUnit,
      track: () => undefined,
      openSettings: () => undefined,
      openMove: () => undefined,
      removeBlock: () => undefined,
      rowRemoved: () => undefined,
      lit,
      applied,
      conditionInfo,
    }),
    [character.id, distanceUnit, lit, applied, conditionInfo],
  );

  const lastSeen = presence?.member.lastSeenAt ?? null;
  const playerOnline = presence !== null && isOnlineAt(lastSeen, now);
  const seenTime = lastSeen ? clockText(lastSeen.getTime(), now) : null;
  let status: ReactNode = null;
  if (presence && playerOnline)
    status = (
      <>
        <Dot on />
        <span className={styles.cut}>{t.online}</span>
      </>
    );
  else if (presence)
    status = (
      <>
        <Dot on={false} />
        <span className={styles.cut}>{seenTime ? t.offlineAt(seenTime) : t.offline}</span>
      </>
    );
  else if (strip && stateTime)
    status = (
      <>
        <Dot on={false} />
        <span className={styles.cut}>{t.stateAt(stateTime)}</span>
      </>
    );
  const sub = (
    <>
      <ClassLevel className={character.className} level={character.level} tone={styles.class} read />{' '}
      {status && <span className={styles.status}>· {status}</span>}
    </>
  );

  const playerOffline = presence !== null && !playerOnline;
  return (
    <SheetContext.Provider value={context}>
      <div className={`${sheetStyles.screen} ${tablet ? sheetStyles.tabletScreen : ''} ${header ? '' : styles.inDrawer}`}>
        {header && <Header back={back} name={character.name} sub={sub} />}
        {(strip || playerOffline) && (
          <div className={sheetStyles.banners}>
            {strip === 'offline' && (
              <Banner kind="offline">
                <b>{t.offlineLead}</b> {t.offlineText(stateTime)}
              </Banner>
            )}
            {strip === 'server' && (
              <Banner
                kind="danger"
                action={
                  <Button variant="secondary" onClick={onRetry}>
                    <RefreshCw aria-hidden="true" />
                    {t.retry}
                  </Button>
                }
              >
                <b>{t.serverLead}</b> {t.serverText(stateTime)}
              </Banner>
            )}
            {!strip && playerOffline && (
              <Banner kind="offline" icon={<Dot on={false} large />}>
                <b>{t.playerOfflineLead(character.name)}</b> {t.playerOfflineText(seenTime)}
              </Banner>
            )}
          </div>
        )}
        {tablet ? (
          <div className={`${sheetStyles.columns} ${sheetStyles[layout]}`}>
            {combat && (
              <section className={sheetStyles.left} aria-label={uk.sheet.combatColumn(combat.title)}>
                <TabBlocks tab={combat} system={pub.system} />
              </section>
            )}
            <div className={sheetStyles.right}>
              {switchable.length > 0 && <TabList tabs={switchable} selected={tab} onSelect={setTabId} />}
              <main
                className={sheetStyles.rightMain}
                id="sheet-tabpanel"
                role={tab ? 'tabpanel' : undefined}
                aria-labelledby={tab ? `tab-${tab.id}` : undefined}
              >
                {tab && <TabBlocks tab={tab} system={pub.system} columns={layout === 'landscape' ? 2 : 1} />}
                {footer}
              </main>
            </div>
          </div>
        ) : (
          <>
            <TabList tabs={switchable} selected={tab} onSelect={setTabId} />
            <main
              className={sheetStyles.main}
              id="sheet-tabpanel"
              role="tabpanel"
              aria-labelledby={tab ? `tab-${tab.id}` : undefined}
            >
              {tab && <TabBlocks tab={tab} system={pub.system} />}
              {footer}
            </main>
          </>
        )}
      </div>
    </SheetContext.Provider>
  );
}
