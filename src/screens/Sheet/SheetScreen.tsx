import { ArrowLeft, Check, Menu, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { paths } from '../../app/paths';
import { saveTextFile } from '../../app/saveFile';
import { useLayout } from '../../app/useLayout';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Segmented } from '../../components/Segmented/Segmented';
import { Toast } from '../../components/Toast/Toast';
import { actions } from '../../data/actions';
import { useCampaign, useCharacter, usePrivateSheet, usePublicSheet } from '../../data/hooks';
import { useDocView } from '../../data/listView';
import { useOnline } from '../../data/useOnline';
import {
  conditionsData,
  endOrder,
  findTarget,
  groupTiles,
  moveToTab,
  newBlock,
  modeChange,
  publicTabKeepsBlocks,
  reorder,
  sheetTabs,
  tabMovePlan,
  type BlockRef,
  type MoveTarget,
  type Reorder,
  type SheetItem,
  type TabView,
  unlockedStatic,
} from '../../domain/blocks';
import { backupFileName, makeBackup } from '../../domain/backup';
import { COMBAT_TAB, newBlockId } from '../../domain/sheet';
import type { Block, BlockType, Character, PrivateSheet, PublicSheet, SystemBlocks } from '../../domain/types';
import { uk } from '../../strings/uk';
import { BlockSettingsSheet, SystemSettingsSheet } from './BlockSettings';
import { Conditions } from './Conditions';
import { DeathSaves } from './DeathSaves';
import { HitPoints } from './HitPoints';
import { MoveSheet } from './MoveSheet';
import { Palette } from './Palette';
import { RegularBlock } from './RegularBlock';
import { DeleteCharacterSheet, SheetMenu } from './SheetMenu';
import { StatTiles } from './StatTiles';
import { SheetContext, useSheet, type SettingsTarget, type SheetMode } from './sheetContext';
import styles from './SheetScreen.module.css';

const t = uk.sheet;

/** «Синхронізовано» stays this long (DESIGN_SYSTEM розд. 7). */
const SYNCED_MS = 3000;
/** «Повернути» after deleting a block stays this long (spec розд. 3, DESIGN_SYSTEM Toast). */
export const UNDO_MS = 5000;
/** A toast without an action stays this long (DESIGN_SYSTEM Toast). */
export const NOTICE_MS = 3000;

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
      privKnown={privState.status === 'ready' || privState.status === 'missing'}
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
  /** The private part is known on the device (a document or none): the copy is complete. */
  privKnown: boolean;
  strip: 'offline' | 'server' | null;
  /** The server has confirmed the sheet and nothing is queued. */
  synced: boolean;
  mode: SheetMode;
  setMode: (m: SheetMode) => void;
  onBack: () => void;
  onRetry: () => void;
};

function LoadedSheet({ character, pub, priv, privKnown, strip, synced, mode, setMode, onBack, onRetry }: LoadedProps) {
  const navigate = useNavigate();
  const online = useOnline();
  const tabs = useMemo(() => sheetTabs(pub, priv), [pub, priv]);
  // Tablet and desktop: «Бій» always in the left column, the other tabs on
  // the right (spec розд. 3, DESIGN_SYSTEM розд. 8).
  const layout = useLayout();
  const tablet = layout !== 'phone';
  const combat = tablet ? (tabs.find((x) => x.id === COMBAT_TAB) ?? tabs[0]) : undefined;
  const switchable = combat ? tabs.filter((x) => x !== combat) : tabs;
  const [tabId, setTabId] = useState(tabs[0]?.id ?? '');
  const tab = switchable.find((x) => x.id === tabId) ?? switchable[0];
  const campaign = useCampaign(character.campaignId);
  const [failed, setFailed] = useState(false);
  const showSynced = useSyncedStrip(synced);

  const track = useCallback((write: Promise<unknown>) => {
    setFailed(false);
    write.catch(() => setFailed(true));
  }, []);
  const [settings, setSettings] = useState<SettingsTarget | null>(null);
  const [moving, setMoving] = useState<MoveTarget | null>(null);
  const deleted = useUndo();
  const notice = useNotice();
  // Sheet menu ≡ (схема 23) and its delete confirmation (28B).
  const [menu, setMenu] = useState<'menu' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const inCampaign = character.campaignId !== null;
  const saveCopy = () => {
    const file = backupFileName(character.name);
    try {
      saveTextFile(file, JSON.stringify(makeBackup(character, pub, priv), null, 2));
      notice.show(t.copySaved(file));
    } catch {
      notice.show(t.copyNotSaved);
    }
  };
  // Deletion works offline like any write; the rules refuse it for a
  // character in a campaign, and the menu greys it out then (28A).
  const deleteCharacter = () => {
    if (deleting || inCampaign) return;
    setDeleting(true);
    actions.deleteCharacter({ id: character.id, characterCode: character.characterCode }).catch(() => undefined);
    navigate(paths.characters, { replace: true });
  };
  const removeBlock = useCallback(
    (ref: BlockRef, block: Block) => {
      setSettings(null);
      track(actions.deleteBlock(character.id, ref));
      deleted.show({ ref, block });
    },
    [character.id, track, deleted],
  );
  // Palette: the new block goes to the end of the open tab, visible to the
  // master, and ⚙ opens at once to give it a name (owner's decision 17.12.2026).
  const addBlock = (tab: TabView, type: BlockType) => {
    const blockId = newBlockId();
    const block = newBlock(type, t.newBlockTitles[type], endOrder(tab));
    track(actions.addBlock(character.id, { sheet: 'public', tabId: tab.id, blockId }, { title: tab.title, order: tab.order }, block));
    setSettings({ kind: 'block', tabId: tab.id, blockId });
  };
  // «Заблокувати статичні дані й перейти до гри»: one batch, then «Гра».
  const lockAndPlay = () => {
    track(actions.lockStatic(character.id, unlockedStatic(pub, priv)));
    setMode('play');
  };

  const context = useMemo(
    () => ({ characterId: character.id, mode, track, openSettings: setSettings, openMove: setMoving, removeBlock }),
    [character.id, mode, track, removeBlock],
  );

  const classLevel = uk.home.classLevel(character.className, character.level);
  const sub =
    mode === 'build'
      ? [classLevel, t.buildSub]
      : [classLevel, character.race, campaign.status === 'ready' ? campaign.data.name : ''];

  return (
    <SheetContext.Provider value={context}>
      <div className={tablet ? `${styles.screen} ${styles.tabletScreen}` : styles.screen}>
        <header className={styles.header}>
          <BackButton onBack={onBack} />
          <button type="button" className={styles.headerButton} aria-label={t.menu} onClick={() => setMenu('menu')}>
            <Menu aria-hidden="true" />
          </button>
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
        {tablet ? (
          <div className={`${styles.columns} ${styles[layout]}`}>
            {combat && (
              <section className={styles.left} aria-label={t.combatColumn(combat.title)}>
                {mode === 'build' && (
                  <p className={styles.columnLabel} aria-hidden="true">
                    {t.combatColumn(combat.title)}
                  </p>
                )}
                <TabBlocks tab={combat} system={pub.system} onBuild={() => setMode('build')} />
                {mode === 'build' && <Palette tabTitle={combat.title} onAdd={(type) => addBlock(combat, type)} />}
              </section>
            )}
            <div className={styles.right}>
              {switchable.length > 0 && <TabList tabs={switchable} selected={tab} onSelect={setTabId} />}
              <main
                className={styles.rightMain}
                id="sheet-tabpanel"
                role={tab ? 'tabpanel' : undefined}
                aria-labelledby={tab ? `tab-${tab.id}` : undefined}
              >
                {tab && <TabBlocks tab={tab} system={pub.system} grid onBuild={() => setMode('build')} />}
                {tab && mode === 'build' && <Palette tabTitle={tab.title} onAdd={(type) => addBlock(tab, type)} />}
              </main>
              {mode === 'build' && (
                <div className={styles.pinnedRight}>
                  <Button onClick={lockAndPlay}>{t.lockAll}</Button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <TabList tabs={switchable} selected={tab} onSelect={setTabId} />
            <main className={styles.main} id="sheet-tabpanel" role="tabpanel" aria-labelledby={tab ? `tab-${tab.id}` : undefined}>
              {tab && <TabBlocks tab={tab} system={pub.system} onBuild={() => setMode('build')} />}
              {tab && mode === 'build' && <Palette onAdd={(type) => addBlock(tab, type)} />}
            </main>
            {mode === 'build' && (
              <div className={styles.pinned}>
                <Button block onClick={lockAndPlay}>
                  {t.lockAll}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      {mode === 'build' && settings && (
        <Settings target={settings} tabs={tabs} pub={pub} onClose={() => setSettings(null)} />
      )}
      {mode === 'build' && moving && (
        <Move
          target={moving}
          tabs={tabs}
          pub={pub}
          priv={priv}
          onMoved={(title, tabTitle) => {
            setMoving(null);
            notice.show(t.moved(title, tabTitle));
          }}
          onClose={() => setMoving(null)}
        />
      )}
      {menu === 'menu' && (
        <SheetMenu
          name={character.name}
          code={character.characterCode}
          inCampaign={inCampaign}
          online={online}
          canSave={privKnown}
          onSave={() => {
            setMenu(null);
            saveCopy();
          }}
          onDelete={() => setMenu('delete')}
          onClose={() => setMenu(null)}
        />
      )}
      {menu === 'delete' && !inCampaign && (
        <DeleteCharacterSheet
          name={character.name}
          busy={deleting}
          onSaveFirst={saveCopy}
          onConfirm={deleteCharacter}
          onClose={() => setMenu(null)}
        />
      )}
      {notice.text && !deleted.item && (
        <Toast raised={mode === 'build'}>
          {notice.text}
        </Toast>
      )}
      {deleted.item && (
        <Toast
          raised={mode === 'build'}
          icon={<Trash2 aria-hidden="true" />}
          action={{
            label: t.undo,
            onClick: () => {
              const { ref, block } = deleted.item!;
              track(actions.restoreBlock(character.id, ref, block));
              deleted.clear();
            },
          }}
        >
          {t.deleted(deleted.item.block.title)}
        </Toast>
      )}
    </SheetContext.Provider>
  );
}

type Deleted = { ref: BlockRef; block: Block };

/** The last deleted block, kept in memory for «Повернути» during 5 s (DATA_MODEL ризик 17). */
function useUndo() {
  const [item, setItem] = useState<Deleted | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useMemo(
    () => ({
      item,
      show: (d: Deleted) => {
        clearTimeout(timer.current);
        setItem(d);
        timer.current = setTimeout(() => setItem(null), UNDO_MS);
      },
      clear: () => {
        clearTimeout(timer.current);
        setItem(null);
      },
    }),
    [item],
  );
}

/** A short notice in the toast strip, gone after 3 s. */
function useNotice() {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useMemo(
    () => ({
      text,
      show: (next: string) => {
        clearTimeout(timer.current);
        setText(next);
        timer.current = setTimeout(() => setText(null), NOTICE_MS);
      },
    }),
    [text],
  );
}

const SYSTEM_TITLES = { hp: t.hp, ac: t.ac, initiativeBonus: t.initiative, passivePerception: t.passive, conditions: t.conditions };

/**
 * ⚙ of the block it was opened for, found again in the live sheet: a block
 * deleted or moved on another device closes it or follows it.
 */
function Settings({ target, tabs, pub, onClose }: { target: SettingsTarget; tabs: TabView[]; pub: PublicSheet; onClose: () => void }) {
  const { characterId, track, removeBlock } = useSheet();

  if (target.kind === 'system') {
    const first = pub.system[target.keys[0]!];
    const tiles = target.keys.length > 1 || ['ac', 'initiativeBonus', 'passivePerception'].includes(target.keys[0]!);
    return (
      <SystemSettingsSheet
        title={target.keys.map((k) => SYSTEM_TITLES[k]).join(' · ')}
        typeName={tiles ? t.typeNames.tiles : t.blockTypes[first?.type ?? 'list']}
        mode={first?.mode ?? 'dynamic'}
        onClose={onClose}
      />
    );
  }

  const tab = tabs.find((x) => x.id === target.tabId);
  const item = tab?.items.find(
    (i): i is Extract<SheetItem, { kind: 'block' }> => i.kind === 'block' && i.ref.blockId === target.blockId,
  );
  if (!tab || !item) return null;
  const { ref, block } = item;

  return (
    <BlockSettingsSheet
      title={block.title}
      typeName={t.blockTypes[block.type]}
      mode={block.mode}
      visible={ref.sheet === 'public'}
      onRename={(title) => track(actions.changeBlockProps(characterId, ref, { title }))}
      onMode={(mode) => mode !== block.mode && track(actions.changeBlockProps(characterId, ref, modeChange(mode)))}
      onVisible={(visible) => {
        if (visible === (ref.sheet === 'public')) return;
        track(
          actions.moveBlock(characterId, {
            ref,
            block,
            tab: { title: tab.title, order: tab.order },
            dropPublicTab: ref.sheet === 'public' && !publicTabKeepsBlocks(pub, ref.tabId, ref.blockId),
          }),
        );
      }}
      onDelete={() => removeBlock(ref, block)}
      onClose={onClose}
    />
  );
}

type MoveProps = {
  target: MoveTarget;
  tabs: TabView[];
  pub: PublicSheet;
  priv: PrivateSheet | null;
  onMoved: (title: string, tabTitle: string) => void;
  onClose: () => void;
};

/**
 * Menu of the grip ⠿ for the block it was opened for, found again in the
 * live sheet (a block deleted on another device closes it). New places are
 * written in one batch; works offline (DATA_MODEL розд. 3: `order`, `tabId`).
 */
function Move({ target, tabs, pub, priv, onMoved, onClose }: MoveProps) {
  const { characterId, track } = useSheet();
  const found = findTarget(tabs, target);
  if (!found) return null;
  const { tab, index, count } = found;
  const row = groupTiles(tab.items)[index]!;
  const title =
    row.kind === 'block'
      ? row.block.title
      : row.kind === 'tiles'
        ? row.keys.map((k) => SYSTEM_TITLES[k]).join(' · ')
        : SYSTEM_TITLES[row.key];

  const onReorder = (how: Reorder) => {
    track(actions.placeBlocks(characterId, reorder(tab, target, how)));
    if (how === 'top' || how === 'bottom') onClose();
  };
  const onToTab = (toTabId: string) => {
    const changes = moveToTab(tabs, target, toTabId);
    const plan = tabMovePlan(pub, priv, tabs, changes, tab.id, toTabId);
    track(actions.placeBlocks(characterId, changes, { fromTabId: tab.id, toTabId, plan }));
    onMoved(title, tabs.find((x) => x.id === toTabId)?.title ?? '');
  };

  return (
    <MoveSheet
      title={title}
      index={index}
      count={count}
      tabTitle={tab.title}
      otherTabs={tabs.filter((x) => x.id !== tab.id).map((x) => ({ id: x.id, title: x.title }))}
      onReorder={onReorder}
      onToTab={onToTab}
      onClose={onClose}
    />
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

/** Tabs of the sheet: all of them on a phone, all but «Бій» on a tablet. */
function TabList({ tabs, selected, onSelect }: { tabs: TabView[]; selected?: TabView; onSelect: (id: string) => void }) {
  return (
    <nav className={styles.tabs} aria-label={t.tabsLabel}>
      <div role="tablist" className={styles.tabList}>
        {tabs.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            id={`tab-${x.id}`}
            aria-selected={x.id === selected?.id}
            aria-controls="sheet-tabpanel"
            className={styles.tab}
            onClick={() => onSelect(x.id)}
          >
            {x.title}
          </button>
        ))}
      </div>
    </nav>
  );
}

type TabBlocksProps = {
  tab: TabView;
  system: SystemBlocks;
  /** Right part of a tablet: blocks in columns (two in landscape, one in portrait). */
  grid?: boolean;
  onBuild: () => void;
};

function TabBlocks({ tab, system, grid = false, onBuild }: TabBlocksProps) {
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
    <div className={grid ? styles.grid : styles.stack}>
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
