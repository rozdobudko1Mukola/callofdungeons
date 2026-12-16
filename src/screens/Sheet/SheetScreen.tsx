import { ArrowLeft, Check, RefreshCw, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Segmented } from '../../components/Segmented/Segmented';
import { useCampaign, useCharacter, usePrivateSheet, usePublicSheet } from '../../data/hooks';
import { useDocView } from '../../data/listView';
import { useOnline } from '../../data/useOnline';
import { conditionsData, groupTiles, sheetTabs, type TabView } from '../../domain/blocks';
import type { Character, PrivateSheet, PublicSheet, SystemBlocks } from '../../domain/types';
import { uk } from '../../strings/uk';
import { Conditions } from './Conditions';
import { DeathSaves } from './DeathSaves';
import { HitPoints } from './HitPoints';
import { RegularBlock } from './RegularBlock';
import { StatTiles } from './StatTiles';
import { SheetContext, useSheet, type SheetMode } from './sheetContext';
import styles from './SheetScreen.module.css';

const t = uk.sheet;

/** «Синхронізовано» stays this long (DESIGN_SYSTEM розд. 7). */
const SYNCED_MS = 3000;

/**
 * Player sheet, schemes 1 («Гра»), 2 («Збірка»), 31 (new character): spec
 * розд. 3, DESIGN_SYSTEM розд. 8. Works offline from the device copy.
 */
export default function SheetScreen() {
  const { characterId = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const character = useDocView(useCharacter(characterId, attempt));
  const pub = useDocView(usePublicSheet(characterId, attempt));
  const privState = usePrivateSheet(characterId, attempt);
  const [mode, setMode] = useState<SheetMode>(
    (location.state as { mode?: SheetMode } | null)?.mode === 'build' ? 'build' : 'play',
  );

  // ← goes back where the player came from (home list), or home.
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(paths.home, { replace: true });
  };

  if (character.kind === 'missing') {
    return (
      <Screen onBack={back}>
        <main className={styles.main}>
          <EmptyState title={t.goneTitle} text={t.goneText}>
            <Button onClick={() => navigate(paths.characters)}>{t.toHome}</Button>
          </EmptyState>
        </main>
      </Screen>
    );
  }

  if (character.kind === 'noCopy' || pub.kind === 'noCopy' || (character.kind === 'doc' && pub.kind === 'missing')) {
    return (
      <Screen onBack={back}>
        <main className={styles.main}>
          <div className={styles.error} role="alert">
            <TriangleAlert className={styles.errorIcon} aria-hidden="true" />
            <h2 className={styles.errorTitle}>{t.errorTitle}</h2>
            <p className={styles.errorText}>{t.errorText}</p>
            <div className={styles.errorActions}>
              <Button onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>
              <Button variant="secondary" onClick={() => navigate(paths.home)}>
                {t.toHome}
              </Button>
            </div>
          </div>
        </main>
      </Screen>
    );
  }

  if (character.kind !== 'doc' || pub.kind !== 'doc') {
    return (
      <Screen onBack={back}>
        <SheetSkeleton />
      </Screen>
    );
  }

  const priv = privState.status === 'ready' ? privState.data : null;
  return (
    <LoadedSheet
      character={character.data}
      pub={pub.data}
      priv={priv}
      strip={pub.strip ?? character.strip}
      synced={!pub.fromCache && !pub.pending}
      mode={mode}
      setMode={setMode}
      onBack={back}
      onRetry={() => setAttempt((n) => n + 1)}
    />
  );
}

/** Header with only ← and the title: loading and error states. */
function Screen({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <BackButton onBack={onBack} />
        <div className={styles.who}>
          <h1 className={styles.name}>{t.title}</h1>
        </div>
      </header>
      {children}
    </div>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" className={styles.headerButton} aria-label={t.back} onClick={onBack}>
      <ArrowLeft aria-hidden="true" />
    </button>
  );
}

function SheetSkeleton() {
  return (
    <main className={styles.main} aria-busy="true">
      <div className={styles.skeleton} role="status">
        <div className={`${styles.skelBlock} ${styles.skelHp}`} aria-hidden="true" />
        <div className={styles.skelTiles} aria-hidden="true">
          <div className={styles.skelBlock} />
          <div className={styles.skelBlock} />
          <div className={styles.skelBlock} />
        </div>
        <div className={`${styles.skelBlock} ${styles.skelCard}`} aria-hidden="true" />
        <p className={styles.skelText}>{t.loading}</p>
      </div>
    </main>
  );
}

type LoadedProps = {
  character: Character;
  pub: PublicSheet;
  priv: PrivateSheet | null;
  strip: 'offline' | 'server' | null;
  /** The server has confirmed the sheet and nothing is queued. */
  synced: boolean;
  mode: SheetMode;
  setMode: (m: SheetMode) => void;
  onBack: () => void;
  onRetry: () => void;
};

function LoadedSheet({ character, pub, priv, strip, synced, mode, setMode, onBack, onRetry }: LoadedProps) {
  const tabs = useMemo(() => sheetTabs(pub, priv), [pub, priv]);
  const [tabId, setTabId] = useState(tabs[0]?.id ?? '');
  const tab = tabs.find((x) => x.id === tabId) ?? tabs[0];
  const campaign = useCampaign(character.campaignId);
  const [failed, setFailed] = useState(false);
  const showSynced = useSyncedStrip(synced);

  const track = useCallback((write: Promise<unknown>) => {
    setFailed(false);
    write.catch(() => setFailed(true));
  }, []);
  const context = useMemo(() => ({ characterId: character.id, mode, track }), [character.id, mode, track]);

  const classLevel = uk.home.classLevel(character.className, character.level);
  const sub =
    mode === 'build'
      ? [classLevel, t.buildSub]
      : [classLevel, character.race, campaign.status === 'ready' ? campaign.data.name : ''];

  return (
    <SheetContext.Provider value={context}>
      <div className={styles.screen}>
        <header className={styles.header}>
          <BackButton onBack={onBack} />
          <div className={styles.who}>
            <h1 className={styles.name}>{character.name}</h1>
            <p className={styles.sub}>{sub.filter(Boolean).join(' · ')}</p>
          </div>
          <Segmented
            label={t.modeLabel}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'play', label: t.play },
              { value: 'build', label: t.build },
            ]}
          />
        </header>
        {(strip || failed || showSynced) && (
          <div className={styles.banners}>
            {strip === 'offline' && (
              <Banner kind="offline">
                <b>{t.offlineLead}</b> {t.offlineText}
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
                <b>{t.serverLead}</b> {t.serverText}
              </Banner>
            )}
            {failed && (
              <Banner kind="danger">
                <b>{t.writeFailedLead}</b> {t.writeFailedText}
              </Banner>
            )}
            {showSynced && !strip && (
              <p className={styles.synced} role="status">
                <Check aria-hidden="true" />
                {t.synced}
              </p>
            )}
          </div>
        )}
        <nav className={styles.tabs} aria-label={t.tabsLabel}>
          <div role="tablist" className={styles.tabList}>
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                id={`tab-${x.id}`}
                aria-selected={x.id === tab?.id}
                aria-controls="sheet-tabpanel"
                className={styles.tab}
                onClick={() => setTabId(x.id)}
              >
                {x.title}
              </button>
            ))}
          </div>
        </nav>
        <main className={styles.main} id="sheet-tabpanel" role="tabpanel" aria-labelledby={tab ? `tab-${tab.id}` : undefined}>
          {tab && <TabBlocks tab={tab} system={pub.system} onBuild={() => setMode('build')} />}
        </main>
      </div>
    </SheetContext.Provider>
  );
}

/** «Синхронізовано» for 3 s after the device comes back online and the queue is sent. */
function useSyncedStrip(synced: boolean): boolean {
  const online = useOnline();
  const wasOffline = useRef(!online);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!online) wasOffline.current = true;
  }, [online]);

  useEffect(() => {
    if (!online || !synced || !wasOffline.current) return;
    wasOffline.current = false;
    setShow(true);
    const timer = setTimeout(() => setShow(false), SYNCED_MS);
    return () => clearTimeout(timer);
  }, [online, synced]);

  return show;
}

function TabBlocks({ tab, system, onBuild }: { tab: TabView; system: SystemBlocks; onBuild: () => void }) {
  const { mode } = useSheet();
  const rows = groupTiles(tab.items);
  const hp = system.hp?.data;
  // Death saves follow HP and the row of tiles right after it (scheme 31).
  const hpIndex = rows.findIndex((r) => r.kind === 'system' && r.key === 'hp');
  const deathAfter = hpIndex >= 0 && rows[hpIndex + 1]?.kind === 'tiles' ? hpIndex + 1 : hpIndex;

  if (rows.length === 0) {
    return (
      <EmptyState title={t.emptyTabTitle(tab.title)} text={mode === 'build' ? t.emptyTabBuild : t.emptyTabText}>
        {mode === 'play' && <Button onClick={onBuild}>{t.toBuild}</Button>}
      </EmptyState>
    );
  }

  return (
    <div className={styles.stack}>
      {rows.map((row, i) => {
        let node;
        if (row.kind === 'tiles') node = <StatTiles keys={row.keys} system={system} />;
        else if (row.kind === 'block') node = <RegularBlock block={row.block} blockRef={row.ref} />;
        else if (row.key === 'hp') node = hp ? <HitPoints hp={hp} /> : null;
        else if (row.key === 'conditions') node = <Conditions data={conditionsData(system)} />;
        const key = row.kind === 'tiles' ? 'tiles' + i : row.kind === 'block' ? row.ref.blockId : row.key;
        return (
          <div key={key} className={styles.stack}>
            {node}
            {mode === 'play' && i === deathAfter && hp && hp.current === 0 && <DeathSaves hp={hp} />}
          </div>
        );
      })}
    </div>
  );
}
