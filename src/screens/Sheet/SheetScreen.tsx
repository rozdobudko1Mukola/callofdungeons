import { ArrowLeft, Check, Menu, Pencil, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useLocation, useNavigate, useParams } from 'react-router';
import { paths } from '../../app/paths';
import { saveTextFile } from '../../app/saveFile';
import { useLayout } from '../../app/useLayout';
import { useNoPageScroll } from '../../app/useNoPageScroll';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Segmented } from '../../components/Segmented/Segmented';
import { Toast } from '../../components/Toast/Toast';
import { actions } from '../../data/actions';
import { conditionList } from '../../domain/campaignConditions';
import { track as tell, type BlockName } from '../../data/analytics';
import { useCampaign, useCharacter, useMyAppliedStates, usePrivateSheet, usePublicSheet } from '../../data/hooks';
import { useDocView } from '../../data/listView';
import { useHasNewCard, usePlayerBestiary } from '../../data/playerBestiary';
import { useOnline } from '../../data/useOnline';
import {
  endOrder,
  findTarget,
  groupTiles,
  isRecordType,
  columnPlace,
  dropUnit,
  moveToColumn,
  moveToTab,
  newBlockColumn,
  reorderInColumn,
  newBlock,
  modeChange,
  publicTabKeepsBlocks,
  reorder,
  restoreRow,
  sheetTabs,
  tabMovePlan,
  type BlockRef,
  type MoveTarget,
  type RemovedRow,
  type Reorder,
  type SheetItem,
  type TabView,
  TILE_KEYS,
  withoutUnsetBonus,
} from '../../domain/blocks';
import { backupFileName, makeBackup } from '../../domain/backup';
import { COMBAT_TAB, newBlockId } from '../../domain/sheet';
import { countSpells, newSpellId, spellChanges, spellsOf, SPELLS_MAX, type Spell, type SpellData } from '../../domain/spells';
import { canAddTab, movableTabs, moveTab, newTabId, nextTabOrder, tabAfter, tabRemoval } from '../../domain/tabs';
import type { Block, BlockType, Character, Column, PrivateSheet, PublicSheet } from '../../domain/types';
import {
  countWeapons,
  newWeaponId,
  nextWeaponOrder,
  weaponChanges,
  weaponsOf,
  WEAPONS_MAX,
  type Weapon,
  type WeaponFields,
} from '../../domain/weapons';
import { useFlip } from '../../app/useFlip';
import { uk } from '../../strings/uk';
import type { TakenState } from '../ReadyCharacters/ReadyCharactersScreen';
import { CharacterDataSheet } from './CharacterData';
import { BlockSettingsSheet, SystemSettingsSheet } from './BlockSettings';
import { MoveSheet } from './MoveSheet';
import { Palette } from './Palette';
import { SheetDrag, type Drop } from './SheetDrag';
import { DeleteCharacterSheet, SheetMenu } from './SheetMenu';
import type { RecordSaved } from './RecordForm';
import { SpellForm } from './SpellForm';
import { WeaponForm } from './WeaponForm';
import { SheetSkeleton, TabBlocks, TabList } from './SheetLayout';
import { DeleteTabSheet, TabForm, TabMenu } from './TabSheets';
import { SheetContext, useSheet, type SettingsTarget, type SheetMode } from './sheetContext';
import { systemTitle } from './systemTitles';
import styles from './SheetScreen.module.css';

const t = uk.sheet;

/** «Синхронізовано» stays this long (DESIGN_SYSTEM розд. 7). */
const SYNCED_MS = 3000;
/** «Повернути» after deleting a block stays this long (spec розд. 3, DESIGN_SYSTEM Toast). */
export const UNDO_MS = 5000;
/** For the statistics: the type only, never the title. */
const BLOCK_NAMES: Record<BlockType, BlockName> = {
  number: 'Число',
  resource: 'Ресурс ±',
  slots: 'Комірки',
  grid: 'Сітка',
  text: 'Текст',
  list: 'Список',
  spells: 'Закляття',
  weapons: 'Зброя',
};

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

  // ← goes back where the player came from (home list), or home; from the
  // bestiary (0.9) to the home list, not into the bestiary again.
  const back = () => {
    if ((location.state as { fromBestiary?: boolean } | null)?.fromBestiary) {
      navigate(paths.characters);
      return;
    }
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
      characterPending={character.pending}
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
    <button type="button" className={styles.headerButton} aria-label={t.back} onClick={onBack} data-icon>
      <ArrowLeft aria-hidden="true" />
    </button>
  );
}

type LoadedProps = {
  character: Character;
  /** The character has writes the server does not have yet. */
  characterPending: boolean;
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

function LoadedSheet({ character, characterPending, pub, priv, privKnown, strip, synced, mode, setMode, onBack, onRetry }: LoadedProps) {
  useEffect(() => tell(mode === 'build' ? 'Лист: Збірка' : 'Лист: Гра'), [mode]);
  const navigate = useNavigate();
  const online = useOnline();
  const tabs = useMemo(() => {
    const all = sheetTabs(pub, priv);
    return mode === 'build' ? all : withoutUnsetBonus(all, pub);
  }, [pub, priv, mode]);
  // Tablet and desktop: «Бій» always in the left column, the other tabs on
  // the right (spec розд. 3, DESIGN_SYSTEM розд. 8).
  const layout = useLayout();
  const tablet = layout !== 'phone';
  useNoPageScroll(tablet);
  const combat = tablet ? (tabs.find((x) => x.id === COMBAT_TAB) ?? tabs[0]) : undefined;
  const switchable = combat ? tabs.filter((x) => x !== combat) : tabs;
  const [tabId, setTabId] = useState(tabs[0]?.id ?? '');
  // A tab just added opens when its write shows (at once); until then the one before it stays.
  const shownTab = useRef('');
  const tab = switchable.find((x) => x.id === tabId) ?? switchable.find((x) => x.id === shownTab.current) ?? switchable[0];
  shownTab.current = tab?.id ?? '';
  const campaign = useCampaign(character.campaignId);
  // Descriptions of the campaign's conditions (125): a player of the campaign reads them, from the cache offline.
  const campaignSettings = character.campaignId !== null && campaign.status === 'ready' ? campaign.data.settings : null;
  const conditionInfo = useMemo(() => (campaignSettings ? conditionList(campaignSettings) : null), [campaignSettings]);
  // States the master applied (⚑, 0.2): read-only in «Стани».
  const appliedState = useMyAppliedStates(character.campaignId, character.ownerUid, character.id);
  const applied = useMemo(
    () => (appliedState.status === 'ready' ? appliedState.data.map((a) => a.state) : []),
    [appliedState],
  );
  const [failed, setFailed] = useState(false);
  const showSynced = useSyncedStrip(synced);

  const track = useCallback((write: Promise<unknown>) => {
    setFailed(false);
    write.catch(() => setFailed(true));
  }, []);
  // `isNew`: ⚙ opened by the palette for the block just added (decision 104).
  const [settings, setSettings] = useState<(SettingsTarget & { isNew?: boolean }) | null>(null);
  const [moving, setMoving] = useState<MoveTarget | null>(null);
  const deleted = useUndo();
  const notice = useNotice();
  // Sheet menu ≡ (схема 23) and its delete confirmation (28B).
  const [menu, setMenu] = useState<'menu' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState(false);
  // «Дані персонажа» (0.1.1): only in «Збірка».
  const [editingData, setEditingData] = useState(false);
  const inCampaign = character.campaignId !== null;
  // The player's bestiary (0.9): the dot on ≡, own creatures for the copy and the deletion.
  // From «Готові персонажі» (0.10): the notice once, not again after a reload or «Назад».
  const location = useLocation();
  const [taken] = useState(() => (location.state as TakenState | null)?.taken === true);
  const showNotice = notice.show;
  useEffect(() => {
    if (!taken) return;
    showNotice(uk.ready.taken);
    navigate(location.pathname, { replace: true, state: null });
    // oxlint-disable-next-line react/exhaustive-deps -- Once per arrival.
  }, [taken]);
  const bestiary = usePlayerBestiary(character, characterPending);
  const ownCreatures = bestiary.own;
  const newCard = useHasNewCard(character.id, bestiary.shared);
  const saveCopy = () => {
    if (!ownCreatures) return;
    const file = backupFileName(character.name);
    try {
      saveTextFile(file, JSON.stringify(makeBackup(character, pub, priv, new Date(), ownCreatures), null, 2));
      notice.show(t.copySaved(file));
    } catch {
      notice.show(t.copyNotSaved);
    }
  };
  // Deletion works offline like any write; the rules refuse it for a
  // character in a campaign, and the menu greys it out then (28A).
  const deleteCharacter = () => {
    if (deleting || inCampaign || !ownCreatures) return;
    setDeleting(true);
    actions
      .deleteCharacter({ id: character.id, characterCode: character.characterCode }, ownCreatures.map((c) => c.id))
      .catch(() => undefined);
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
  const rowRemoved = useCallback((ref: BlockRef, row: RemovedRow) => deleted.show({ ref, row }), [deleted]);
  // «Повернути»: the block comes back whole; a row goes into the block as it is now,
  // wherever the block stands, so other changes of these 5 s stay (225).
  const undo = (d: Deleted) => {
    deleted.clear();
    if ('block' in d) {
      track(actions.restoreBlock(character.id, d.ref, d.block));
      return;
    }
    const now = blockNow(tabs, d.ref.blockId);
    if (!now) return; // the block is deleted meanwhile
    if ('spell' in d) {
      if (spellsOf(now.block.data).some((x) => x.id === d.spell.id)) return;
      if (countSpells(tabs) >= SPELLS_MAX) notice.show(uk.spells.limit);
      else track(actions.addSpells(character.id, now.ref, [d.spell]));
      return;
    }
    if ('weapon' in d) {
      // With its own `order` it stands where it was.
      if (weaponsOf(now.block.data).some((x) => x.id === d.weapon.id)) return;
      if (countWeapons(tabs) >= WEAPONS_MAX) notice.show(uk.weapons.limit);
      else track(actions.addWeapon(character.id, now.ref, d.weapon));
      return;
    }
    const data = restoreRow(now.block, d.row);
    if (data) track(actions.changeBlockData(character.id, now.ref, data));
    else notice.show(d.row.type === 'list' ? t.listLimit : t.resourceLimit);
  };
  // «Закляття» (0.7), «Зброя» (0.8): the form covers the sheet; the block is found again when saving.
  const [form, setForm] = useState<RecordFormState | null>(null);
  const [focusOn, setFocusOn] = useState<string | null>(null);
  // «Назад» of the phone closes the form, not the sheet under it. The guard
  // belongs to the sheet: one made with the form would start a moment after it.
  const formBack = useRef<(() => void) | null>(null);
  const blocker = useBlocker(
    useCallback(({ currentLocation: a, nextLocation: b }) => formBack.current !== null && a.pathname !== b.pathname, []),
  );
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    blocker.reset();
    formBack.current?.();
  }, [blocker]);
  const saveSpell = (blockId: string, spell: Spell | null, value: SpellData): RecordSaved => {
    const now = blockNow(tabs, blockId);
    if (spell) {
      if (!now || !spellsOf(now.block.data).some((x) => x.id === spell.id)) return 'gone';
      const changes = spellChanges(spell, value);
      if (Object.keys(changes).length > 0) track(actions.changeSpell(character.id, now.ref, spell.id, changes));
      return 'saved';
    }
    if (!now) return 'blockGone';
    if (countSpells(tabs) >= SPELLS_MAX) return 'full';
    track(actions.addSpells(character.id, now.ref, [{ id: newSpellId(), ...value }]));
    return 'saved';
  };
  const saveWeapon = (blockId: string, weapon: Weapon | null, value: WeaponFields): RecordSaved => {
    const now = blockNow(tabs, blockId);
    if (!now) return 'blockGone';
    const list = weaponsOf(now.block.data);
    if (weapon) {
      if (!list.some((x) => x.id === weapon.id)) return 'gone';
      const changes = weaponChanges(weapon, value);
      if (Object.keys(changes).length > 0) track(actions.changeWeapon(character.id, now.ref, weapon.id, changes));
      return 'saved';
    }
    if (countWeapons(tabs) >= WEAPONS_MAX) return 'full';
    track(actions.addWeapon(character.id, now.ref, { id: newWeaponId(), ...value, order: nextWeaponOrder(list) }));
    return 'saved';
  };
  const closeForm = () => {
    if (form) setFocusOn(form.item ? `[data-${form.kind}="${form.item.id}"]` : `[data-record-add="${form.blockId}"]`);
    setForm(null);
  };
  // Back in the sheet: the keyboard and screen readers go on from the same place.
  useEffect(() => {
    if (focusOn === null) return;
    document.querySelector<HTMLElement>(focusOn)?.focus({ preventScroll: true });
    setFocusOn(null);
  }, [focusOn]);
  const spells = useMemo(
    () => ({
      total: countSpells(tabs),
      openForm: (ref: BlockRef, item: Spell | null) => {
        deleted.clear();
        setForm({ kind: 'spell', blockId: ref.blockId, item });
      },
      remove: (ref: BlockRef, spell: Spell) => {
        track(actions.deleteSpell(character.id, ref, spell.id));
        deleted.show({ ref, spell });
      },
      toBuild: () => setMode('build'),
    }),
    [tabs, deleted, track, character.id, setMode],
  );
  const weapons = useMemo(
    () => ({
      total: countWeapons(tabs),
      openForm: (ref: BlockRef, item: Weapon | null) => {
        deleted.clear();
        setForm({ kind: 'weapon', blockId: ref.blockId, item });
      },
      remove: (ref: BlockRef, weapon: Weapon) => {
        track(actions.deleteWeapon(character.id, ref, weapon.id));
        deleted.show({ ref, weapon });
      },
      toBuild: () => setMode('build'),
    }),
    [tabs, deleted, track, character.id, setMode],
  );
  // Palette: the new block goes to the end of the open tab, visible to the
  // master, and ⚙ opens at once to give it a name (owner's decision 17.12.2026).
  const addBlock = (tab: TabView, type: BlockType) => {
    const blockId = newBlockId();
    // Column with fewer blocks, equal → left (decision 92); «Бій» has none.
    const block = newBlock(type, t.newBlockTitles[type], endOrder(tab), newBlockColumn(tab));
    track(actions.addBlock(character.id, { sheet: 'public', tabId: tab.id, blockId }, { title: tab.title, order: tab.order }, block));
    tell('Лист: блок додано', { блок: BLOCK_NAMES[type] });
    setSettings({ kind: 'block', tabId: tab.id, blockId, isNew: true });
  };
  // Own tabs (0.7, spec/tabs.md): «+» and the menu ⋯ of the open tab.
  const [tabDialog, setTabDialog] = useState<TabDialog | null>(null);
  const [focusTab, setFocusTab] = useState<string | null>(null);
  // Screen readers and the keyboard go on from the open tab, or from the ⋯ that opened the menu.
  useEffect(() => {
    if (focusTab === null || (focusTab !== TAB_MENU && focusTab !== tab?.id)) return;
    const target = focusTab === TAB_MENU ? document.querySelector<HTMLElement>('[data-tab-menu] button') : document.getElementById(`tab-${focusTab}`);
    target?.focus({ preventScroll: true });
    setFocusTab(null);
  }, [focusTab, tab?.id]);
  const dialogTab = tabDialog && 'tabId' in tabDialog ? tabs.find((x) => x.id === tabDialog.tabId) : undefined;
  const removal = dialogTab ? tabRemoval(pub, priv, tabs, dialogTab.id) : null;
  const sheetsWith = (id: string) => [...(id in pub.tabs ? ['public' as const] : []), ...(priv && id in priv.tabs ? ['private' as const] : [])];
  const closeToMenu = () => {
    setTabDialog(null);
    setFocusTab(TAB_MENU);
  };
  const addTab = (title: string) => {
    setTabDialog(null);
    if (!canAddTab(tabs)) return; // the tenth came from another device meanwhile
    const id = newTabId();
    track(actions.createTab(character.id, id, { title, order: nextTabOrder(tabs) }));
    setTabId(id);
    setFocusTab(id);
  };
  const renameTab = (id: string, title: string) => {
    if (title !== dialogTab?.title) track(actions.renameTab(character.id, id, title, sheetsWith(id)));
    closeToMenu();
  };
  // «Лівіше», «Правіше» and a drag (0.10.7): the open tab stays open.
  const movable = movableTabs(tabs);
  const placeTab = (id: string, index: number) => {
    const changes = privKnown ? moveTab(tabs, id, index) : [];
    if (changes.length > 0) track(actions.orderTabs(character.id, changes.map((c) => ({ ...c, sheets: sheetsWith(c.tabId) }))));
  };
  const deleteTab = () => {
    if (!removal) return;
    const next = tabAfter(switchable, removal.tabId) ?? '';
    setTabDialog(null);
    // «Повернути» has nowhere to put a block of this tab.
    if (deleted.item?.ref.tabId === removal.tabId) deleted.clear();
    track(actions.deleteTab(character.id, removal, sheetsWith(removal.tabId)));
    setTabId(next);
    setFocusTab(next);
  };
  const askDeleteTab = () => {
    if (!removal) return;
    if (removal.blocks === 0 && removal.system.length === 0) deleteTab();
    else setTabDialog({ kind: 'delete', tabId: removal.tabId });
  };
  const tabBuild =
    mode === 'build'
      ? {
          all: tabs,
          menuOpen: tabDialog?.kind === 'menu',
          onMenu: (id: string) => setTabDialog({ kind: 'menu', tabId: id }),
          onAdd: () => setTabDialog({ kind: 'new' }),
        }
      : undefined;

  // «Перейти до гри» only switches the mode; nothing is written (decision 101).
  const toPlay = () => setMode('play');

  // A drop in «Збірка» (0.2.1): one batch, the same write as the menu; works offline.
  const dropBlock = ({ target, toTabId, column, index }: Drop) => {
    const found = findTarget(tabs, target);
    if (!found) return; // deleted on another device meanwhile
    const changes = dropUnit(tabs, target, toTabId, column, index);
    if (found.tab.id === toTabId) track(actions.placeBlocks(character.id, changes));
    else {
      const plan = tabMovePlan(pub, priv, tabs, changes, found.tab.id, toTabId);
      track(actions.placeBlocks(character.id, changes, { fromTabId: found.tab.id, toTabId, plan }));
    }
  };
  // Landscape tablet and desktop: the tabs of the right part stand in two columns.
  const twoColumns = (tabId: string) => layout === 'landscape' && tabId !== combat?.id;

  // Smooth move of blocks (165) by the ⠿ menu; a drag animates by itself.
  const screenRef = useRef<HTMLDivElement>(null);
  const { arm: armMove } = useFlip(screenRef, { group: 'block', armed: true });
  const context = useMemo(
    () => ({ characterId: character.id, distanceUnit: campaignSettings?.distanceUnit ?? 'm', mode, track, openSettings: setSettings, openMove: setMoving, armMove, removeBlock, rowRemoved, applied, conditionInfo, spells, weapons }),
    [character.id, campaignSettings, mode, track, armMove, removeBlock, rowRemoved, applied, conditionInfo, spells, weapons],
  );

  const classLevel = uk.home.classLevel(character.className, character.level);
  const sub =
    mode === 'build'
      ? [classLevel, t.buildSub]
      : [classLevel, character.race, campaign.status === 'ready' ? campaign.data.name : ''];

  return (
    <SheetContext.Provider value={context}>
      <div ref={screenRef} className={tablet ? `${styles.screen} ${styles.tabletScreen}` : styles.screen} style={form ? { visibility: 'hidden' } : undefined}>
        <header className={styles.header}>
          <BackButton onBack={onBack} />
          <button type="button" className={styles.headerButton} aria-label={newCard ? uk.playerBestiary.menuButtonNew : t.menu} onClick={() => setMenu('menu')}>
            <Menu aria-hidden="true" />
            {newCard && <span className={styles.headerDot} aria-hidden="true" />}
          </button>
          <div className={`${styles.who} ${styles.whoLoaded}`}>
            <h1 className={styles.nameRow}>
              <span className={styles.name}>{character.name}</span>
              {mode === 'build' && <Pencil className={styles.nameEdit} aria-hidden="true" />}
            </h1>
            <p className={styles.sub}>{sub.filter(Boolean).join(' · ')}</p>
            {/* «Збірка»: the whole name area opens «Дані персонажа» (0.1.1); not in «Гра». */}
            {mode === 'build' && (
              <button
                type="button"
                className={styles.whoButton}
                aria-label={`${character.name}. ${t.characterDataOpen}`}
                onClick={() => setEditingData(true)}
              />
            )}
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
          <SheetDrag
            enabled={mode === 'build'}
            layout={layout === 'landscape' ? 'landscape' : 'portrait'}
            combat={combat}
            right={tab}
            system={pub.system}
            onDrop={dropBlock}
          >
          <div className={`${styles.columns} ${styles[layout]}`}>
            {combat && (
              <section className={styles.left} aria-label={t.combatColumn(combat.title)}>
                {mode === 'build' && (
                  <p className={styles.columnLabel} aria-hidden="true">
                    {t.combatColumn(combat.title)}
                  </p>
                )}
                <TabBlocks tab={combat} system={pub.system} side="left" onBuild={() => setMode('build')} />
                {mode === 'build' && <Palette tabTitle={combat.title} onAdd={(type) => addBlock(combat, type)} />}
              </section>
            )}
            <div className={styles.right}>
              {(switchable.length > 0 || tabBuild) && <TabList tabs={switchable} selected={tab} onSelect={setTabId} build={tabBuild} drag={{ enabled: mode === 'build' && privKnown, onMove: placeTab }} />}
              <main
                className={styles.rightMain}
                id="sheet-tabpanel"
                role={tab ? 'tabpanel' : undefined}
                aria-labelledby={tab ? `tab-${tab.id}` : undefined}
              >
                {/* «+ Додати блок» at the top of the right part, above the tab's blocks (0.1.1). */}
                {tab && mode === 'build' && <Palette tabTitle={tab.title} onAdd={(type) => addBlock(tab, type)} />}
                {tab && (
                  <TabBlocks
                    tab={tab}
                    system={pub.system}
                    columns={layout === 'landscape' ? 2 : 1}
                    side="right"
                    onBuild={() => setMode('build')}
                  />
                )}
                {!tab && (
                  <EmptyState title={t.noOtherTabsTitle} text={t.noOtherTabsText} fill>
                    {mode === 'build' ? (
                      <Button onClick={() => setTabDialog({ kind: 'new' })}>{t.newTab}</Button>
                    ) : (
                      <Button onClick={() => setMode('build')}>{t.toBuild}</Button>
                    )}
                  </EmptyState>
                )}
              </main>
              {mode === 'build' && (
                <div className={styles.pinnedRight}>
                  <Button onClick={toPlay}>{t.toPlay}</Button>
                </div>
              )}
            </div>
          </div>
          </SheetDrag>
        ) : (
          <>
            <TabList tabs={switchable} selected={tab} onSelect={setTabId} build={tabBuild} />
            <main className={styles.main} id="sheet-tabpanel" role="tabpanel" aria-labelledby={tab ? `tab-${tab.id}` : undefined}>
              {tab && <TabBlocks tab={tab} system={pub.system} onBuild={() => setMode('build')} />}
              {tab && mode === 'build' && <Palette onAdd={(type) => addBlock(tab, type)} />}
            </main>
            {mode === 'build' && (
              <div className={styles.pinned}>
                <Button block onClick={toPlay}>
                  {t.toPlay}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      {form?.kind === 'spell' && (
        <SpellForm
          spell={form.item ?? undefined}
          onSave={(value) => saveSpell(form.blockId, form.item, value)}
          onClose={closeForm}
          onBack={formBack}
        />
      )}
      {form?.kind === 'weapon' && (
        <WeaponForm
          weapon={form.item ?? undefined}
          onSave={(value) => saveWeapon(form.blockId, form.item, value)}
          onClose={closeForm}
          onBack={formBack}
        />
      )}
      {mode === 'build' && settings && (
        <Settings
          target={settings}
          tabs={tabs}
          pub={pub}
          onClose={(title) => {
            setSettings(null);
            if (settings.isNew && title !== undefined) notice.show(t.added(title));
          }}
        />
      )}
      {mode === 'build' && moving && (
        <Move
          target={moving}
          twoColumns={twoColumns}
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
      {mode === 'build' && tabDialog?.kind === 'new' && <TabForm onSave={addTab} onClose={() => setTabDialog(null)} />}
      {mode === 'build' && tabDialog?.kind === 'menu' && dialogTab && (
        <TabMenu
          title={dialogTab.title}
          wait={!privKnown}
          index={movable.indexOf(dialogTab)}
          count={movable.length}
          onMove={(dir) => placeTab(dialogTab.id, movable.indexOf(dialogTab) + dir)}
          onRename={() => setTabDialog({ kind: 'rename', tabId: dialogTab.id })}
          onDelete={askDeleteTab}
          onClose={closeToMenu}
        />
      )}
      {mode === 'build' && tabDialog?.kind === 'rename' && dialogTab && (
        <TabForm title={dialogTab.title} onSave={(title) => renameTab(dialogTab.id, title)} onClose={closeToMenu} />
      )}
      {mode === 'build' && tabDialog?.kind === 'delete' && dialogTab && removal && (
        <DeleteTabSheet title={dialogTab.title} removal={removal} onConfirm={deleteTab} onClose={closeToMenu} />
      )}
      {mode === 'build' && editingData && (
        <CharacterDataSheet
          meta={character}
          onSave={(meta) => track(actions.updateCharacterMeta({ id: character.id, characterCode: character.characterCode }, meta))}
          onClose={() => setEditingData(false)}
        />
      )}
      {menu === 'menu' && (
        <SheetMenu
          name={character.name}
          code={character.characterCode}
          inCampaign={inCampaign}
          online={online}
          canSave={privKnown}
          creaturesKnown={ownCreatures !== null}
          newCard={newCard}
          onBestiary={() => navigate(paths.playerBestiary.replace(':characterId', character.id))}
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
            onClick: () => undo(deleted.item!),
          }}
        >
          {'block' in deleted.item
            ? t.deleted(deleted.item.block.title)
            : t.rowDeleted(deletedName(deleted.item))}
        </Toast>
      )}
    </SheetContext.Provider>
  );
}

type TabDialog = { kind: 'new' } | { kind: 'menu' | 'rename' | 'delete'; tabId: string };
/** `focusTab`: the ⋯ button instead of a tab. */
const TAB_MENU = '';

/** `item`: «Змінити»; `null`: a new one. */
type RecordFormState = { kind: 'spell'; blockId: string; item: Spell | null } | { kind: 'weapon'; blockId: string; item: Weapon | null };

type DeletedPart = { ref: BlockRef; row: RemovedRow } | { ref: BlockRef; spell: Spell } | { ref: BlockRef; weapon: Weapon };
type Deleted = { ref: BlockRef; block: Block } | DeletedPart;

function deletedName(d: DeletedPart): string {
  if ('spell' in d) return d.spell.name;
  if ('weapon' in d) return d.weapon.name;
  return d.row.row.name || t.rowLabel(d.row.index + 1);
}

/** The block where it stands now: moved, hidden or shown again meanwhile. */
const blockNow = (tabs: readonly TabView[], blockId: string) =>
  tabs.flatMap((x) => x.items).find((i): i is Extract<SheetItem, { kind: 'block' }> => i.kind === 'block' && i.ref.blockId === blockId);

/** The last deleted block or row, kept in memory for «Повернути» during 5 s (DATA_MODEL ризик 17). */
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

/**
 * ⚙ of the block it was opened for, found again in the live sheet: a block
 * deleted or moved on another device closes it or follows it.
 */
function Settings({
  target,
  tabs,
  pub,
  onClose,
}: {
  target: SettingsTarget & { isNew?: boolean };
  tabs: TabView[];
  pub: PublicSheet;
  /** `title`: the regular block's title at closing; none for a system block. */
  onClose: (title?: string) => void;
}) {
  const { characterId, track, removeBlock } = useSheet();

  if (target.kind === 'system') {
    const first = pub.system[target.keys[0]!];
    const tiles = target.keys.length > 1 || TILE_KEYS.includes(target.keys[0]!);
    return (
      <SystemSettingsSheet
        title={systemTitle(target.keys)}
        typeName={tiles ? t.tilesType : t.blockTypes[first?.type ?? 'list']}
        mode={first?.mode ?? (tiles ? 'static' : 'dynamic')}
        onClose={() => onClose()}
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
      mode={isRecordType(block.type) ? undefined : block.mode}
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
  /** Whether the tab stands in two columns now (landscape tablet and desktop, not «Бій»). */
  twoColumns: (tabId: string) => boolean;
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
function Move({ target, twoColumns, tabs, pub, priv, onMoved, onClose }: MoveProps) {
  const { characterId, track, armMove } = useSheet();
  const found = findTarget(tabs, target);
  if (!found) return null;
  const { tab, index, count } = found;
  const row = groupTiles(tab.items)[index]!;
  const title =
    row.kind === 'block'
      ? row.block.title
      : row.kind === 'tiles'
        ? systemTitle(row.keys)
        : systemTitle([row.key]);

  // In two columns «Вище» / «Нижче» / «На початок» / «В кінець» stay within the column (decision 88).
  const place = twoColumns(tab.id) ? columnPlace(tab, target) : null;
  const onReorder = (how: Reorder) => {
    armMove?.();
    track(actions.placeBlocks(characterId, place ? reorderInColumn(tab, target, how) : reorder(tab, target, how)));
    if (how === 'top' || how === 'bottom') onClose();
  };
  const onColumn = (column: Column) => {
    armMove?.();
    track(actions.placeBlocks(characterId, moveToColumn(tab, target, column)));
    onClose();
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
      index={place ? place.index : index}
      count={place ? place.count : count}
      column={place ? { current: place.column, onMove: onColumn } : undefined}
      tabTitle={tab.title}
      otherTabs={tabs
        .filter((x) => x.id !== tab.id)
        .map((x) => ({ id: x.id, title: x.title }))}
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
