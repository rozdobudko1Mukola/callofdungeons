import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { splitColumns, tabUnits, type TabView, type Unit } from '../../domain/blocks';
import { DEATH_SAVES_KEY } from '../../domain/readSheet';
import type { SystemBlocks } from '../../domain/types';
import { uk } from '../../strings/uk';
import { DeathSaves } from './DeathSaves';
import { flipKey } from '../../app/useFlip';
import { DropColumn, SortableUnit, useDragLayout, type ContainerId } from './SheetDrag';
import { useSheet } from './sheetContext';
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

/** Tabs of the sheet: all of them on a phone, all but «Бій» on a tablet. */
export function TabList({ tabs, selected, onSelect }: { tabs: TabView[]; selected?: TabView; onSelect: (id: string) => void }) {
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
