import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { conditionsData, groupTiles, type TabView } from '../../domain/blocks';
import { DEATH_SAVES_KEY } from '../../domain/readSheet';
import type { SystemBlocks } from '../../domain/types';
import { uk } from '../../strings/uk';
import { Conditions } from './Conditions';
import { DeathSaves } from './DeathSaves';
import { HitPoints } from './HitPoints';
import { RegularBlock } from './RegularBlock';
import { StatTiles } from './StatTiles';
import { useSheet } from './sheetContext';
import styles from './SheetScreen.module.css';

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
  /** Right part of a tablet: blocks in columns (two in landscape, one in portrait). */
  grid?: boolean;
  /** «Перейти в Збірку» on an empty tab in «Гра». */
  onBuild?: () => void;
};

export function TabBlocks({ tab, system, grid = false, onBuild }: TabBlocksProps) {
  const { mode, lit } = useSheet();
  const rows = groupTiles(tab.items);
  const hp = system.hp?.data;
  // Death saves follow HP and the row of tiles right after it (scheme 31).
  const hpIndex = rows.findIndex((r) => r.kind === 'system' && r.key === 'hp');
  const deathAfter = hpIndex >= 0 && rows[hpIndex + 1]?.kind === 'tiles' ? hpIndex + 1 : hpIndex;

  if (rows.length === 0) {
    return (
      <EmptyState title={t.emptyTabTitle(tab.title)} text={mode === 'build' ? t.emptyTabBuild : t.emptyTabText}>
        {mode === 'play' && onBuild && <Button onClick={onBuild}>{t.toBuild}</Button>}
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
            {mode !== 'build' && i === deathAfter && hp && hp.current === 0 && <DeathSaves hp={hp} lit={lit?.has(DEATH_SAVES_KEY)} />}
          </div>
        );
      })}
    </div>
  );
}
