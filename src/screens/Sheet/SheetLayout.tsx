import { Plus } from 'lucide-react';
import { useId, useLayoutEffect, useRef } from 'react';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { splitColumns, tabUnits, type TabView, type Unit } from '../../domain/blocks';
import { canAddTab, mainTab } from '../../domain/tabs';
import { DEATH_SAVES_KEY } from '../../domain/readSheet';
import type { SystemBlocks } from '../../domain/types';
import { uk } from '../../strings/uk';
import { RowMenuButton } from '../../components/RowMenu/RowMenu';
import { DeathSaves } from './DeathSaves';
import { flipKey } from '../../app/useFlip';
import { DropColumn, SortableUnit, useDragLayout, type ContainerId } from './SheetDrag';
import { useSheet } from './sheetContext';
import { TabButton, TabDrag, type TabDragging } from './TabDrag';
import styles from './SheetScreen.module.css';
import { UnitView } from './UnitView';

// Parts shared by the player's sheet (1, 2, 31) and the master's read-only sheet (26).

const t = uk.sheet;

export function SheetSkeleton({ label = t.loading }: { label?: string } = {}) {
  return (
    <main className={styles.main} aria-busy="true">
      <div className={styles.skeleton} role="status">
        <div className={`${styles.skelBlock} ${styles.skelHp}`} aria-hidden="true" />
        <div className={styles.skelTiles} aria-hidden="true">
          <div className={styles.skelBlock} />
          <div className={styles.skelBlock} />
          <div className={styles.skelBlock} />
          <div className={styles.skelBlock} />
        </div>
        <div className={`${styles.skelBlock} ${styles.skelCard}`} aria-hidden="true" />
        <p className={styles.skelText}>{label}</p>
      </div>
    </main>
  );
}

/** «Збірка» (0.7, spec/tabs.md): «+» and the menu ⋯ of the open tab. */
export type TabBuild = {
  /** Every tab of the sheet, «Основна» too: the limit counts them all. */
  all: TabView[];
  menuOpen: boolean;
  onMenu: (tabId: string) => void;
  onAdd: () => void;
};

type TabListProps = { tabs: TabView[]; selected?: TabView; onSelect: (id: string) => void; build?: TabBuild; drag?: TabDragging };

/** Tabs of the sheet: all of them on a phone, all but «Бій» on a tablet. */
export function TabList({ drag, ...row }: TabListProps) {
  if (!drag) return <TabRow {...row} />;
  return (
    <TabDrag {...drag} tabs={row.tabs}>
      {(tabs, dragging) => <TabRow {...row} tabs={tabs} dragging={dragging} />}
    </TabDrag>
  );
}

function TabRow({ tabs, selected, onSelect, build, dragging }: Omit<TabListProps, 'drag'> & { dragging?: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const full = !!build && !canAddTab(build.all);
  const menuId = build && selected && selected.id !== mainTab(build.all)?.id ? selected.id : undefined;

  // Moved from its own menu (300); a drag leaves the row where the finger has scrolled it.
  const place = build?.menuOpen ? tabs.findIndex((x) => x.id === menuId) : -1;

  // The open tab with its ⋯ is always in sight: opened after «+», a deletion, «Лівіше» or a tap at the edge.
  useLayoutEffect(() => {
    const list = row.current;
    const open = list?.querySelector('[aria-selected="true"]');
    if (!list || !open) return;
    const box = list.getBoundingClientRect();
    const from = open.getBoundingClientRect().left - box.left;
    const to = (menuId ? list.querySelector('[data-tab-menu]')! : open).getBoundingClientRect().right - box.right;
    if (from < 0) list.scrollLeft += from;
    else if (to > 0) list.scrollLeft += Math.min(to, from);
  }, [selected?.id, selected?.title, menuId, place]);

  return (
    <nav className={styles.tabs} aria-label={t.tabsLabel}>
      <div className={styles.tabRow}>
        <div ref={row} className={styles.tabList} data-tab-row="">
          {/* Only tabs inside the tablist. ⋯ comes after it for screen readers and the
              keyboard; `order` puts it next to the open tab for the eye. */}
          <div role="tablist" className={styles.tabGroup}>
            {tabs.map((x, i) => (
              <TabButton
                key={x.id}
                tabId={x.id}
                id={`tab-${x.id}`}
                aria-selected={x.id === selected?.id}
                aria-controls="sheet-tabpanel"
                className={styles.tab}
                style={{ order: i }}
                onClick={() => onSelect(x.id)}
              >
                {x.title}
              </TabButton>
            ))}
          </div>
          {build && selected && menuId && (
            <span className={`${styles.tabMenu} ${dragging ? styles.tabMenuHidden : ''}`} style={{ order: tabs.findIndex((x) => x.id === menuId) }} data-tab-menu="">
              <RowMenuButton name={selected.title} open={build.menuOpen} onOpen={() => build.onMenu(menuId)} />
            </span>
          )}
        </div>
        {build && (
          <div className={styles.tabAdd}>
            <button
              type="button"
              className={styles.tabAddButton}
              aria-label={t.newTab}
              aria-describedby={full ? hintId : undefined}
              disabled={full}
              onClick={build.onAdd}
              data-icon
            >
              <Plus aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {full && (
        <p id={hintId} className={styles.tabHint}>
          {t.tabsLimit}
        </p>
      )}
    </nav>
  );
}

type TabBlocksProps = {
  tab: TabView;
  system: SystemBlocks;
  /**
   * Right part of a tablet and desktop: blocks in two columns by `column`
   * (landscape) or one (portrait); none on a phone and for «Бій» on the left.
   */
  columns?: 1 | 2;
  /** Container of a drag area: «Бій» on the left or the right part. */
  side?: 'left' | 'right';
  /** «Перейти в Збірку» on an empty tab in «Гра». */
  onBuild?: () => void;
};

export function TabBlocks({ tab, system, columns, side, onBuild }: TabBlocksProps) {
  const { mode, lit } = useSheet();
  const drag = useDragLayout();
  const units = tabUnits(tab);

  // The containers of this tab and their units: from the drag area while it is open.
  const ids: ContainerId[] = side === 'left' ? ['L'] : columns === 2 ? ['R1', 'R2'] : ['R'];
  const lists: Unit[][] =
    drag && side
      ? ids.map((id) => (drag.columns[id] ?? []).map((k) => drag.units.get(k)).filter((u): u is Unit => !!u))
      : columns === 2
        ? splitColumns(units)
        : [units];

  const renderList = (list: Unit[]) => {
    // Death saves follow HP and the row of tiles right after it (scheme 31).
    const hpIndex = list.findIndex((u) => u.row.kind === 'system' && u.row.key === 'hp');
    const deathAfter = hpIndex >= 0 && list[hpIndex + 1]?.row.kind === 'tiles' ? hpIndex + 1 : hpIndex;
    const hp = system.hp?.data;
    return list.map((unit, i) => {
      const body = (
        <>
          <UnitView unit={unit} system={system} />
          {mode !== 'build' && i === deathAfter && hp && hp.current === 0 && <DeathSaves hp={hp} lit={lit?.has(DEATH_SAVES_KEY)} />}
        </>
      );
      return drag && side ? (
        <SortableUnit key={unit.key} id={unit.key} flip={unit.key} className={styles.stack}>
          {body}
        </SortableUnit>
      ) : (
        <div key={unit.key} {...flipKey(unit.key, 'block')} className={styles.stack}>
          {body}
        </div>
      );
    });
  };

  const empty = lists.every((l) => l.length === 0);
  const emptyState = (
    <EmptyState title={t.emptyTabTitle(tab.title)} text={mode === 'build' ? t.emptyTabBuild : t.emptyTabText}>
      {mode === 'play' && onBuild && <Button onClick={onBuild}>{t.toBuild}</Button>}
    </EmptyState>
  );

  if (!(drag && side)) {
    if (empty) return emptyState;
    if (columns === 2) {
      return (
        <div className={styles.grid}>
          {lists.map((list, i) => (
            <div key={i} className={styles.column}>
              {renderList(list)}
            </div>
          ))}
        </div>
      );
    }
    return <div className={styles.stack}>{renderList(lists[0]!)}</div>;
  }

  // A drag area: every column takes drops, an empty tab too.
  return (
    <div className={columns === 2 ? styles.grid : styles.stack}>
      {ids.map((id, i) => (
        <DropColumn key={id} id={id} className={`${styles.column} ${styles.dropColumn}`}>
          {empty && i === 0 ? emptyState : renderList(lists[i]!)}
        </DropColumn>
      ))}
    </div>
  );
}
