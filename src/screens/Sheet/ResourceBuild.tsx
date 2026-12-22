import { Plus } from 'lucide-react';
import { useId, useMemo } from 'react';
import { RowMenuButton } from '../../components/RowMenu/RowMenu';
import {
  addResourceRow,
  changeResourceRow,
  moveItemAt,
  removeItemAt,
  RESOURCE_LIMITS,
  resourceData,
  type RemovedRow,
  type ResourceRow,
} from '../../domain/blocks';
import { normalizeText } from '../../domain/fields';
import { flipKey, keysDeleted, keysInserted, keysMoved } from '../../app/useFlip';
import { uk } from '../../strings/uk';
import { BuildRowMenu, useBuildRows, useLocalRows, type MoveDir } from './buildRows';
import { NumberField } from './NumberField';
import styles from './Blocks.module.css';

const t = uk.sheet;

type Props = {
  data: Record<string, unknown>;
  onSave: (rows: ResourceRow[]) => void;
  /** «Повернути» for 5 s. */
  onRemoved: (row: RemovedRow) => void;
};

/**
 * «Ресурс ±» in «Збірка» (102, 116, 225): name as text, current «/» max and ⋯
 * on one line, column captions above; an empty max shows «∞». Name, place and
 * deletion are in the menu ⋯; the last row stays. A new row is written at
 * once, also without a name. «+ рядок» off at 20. One write per change.
 */
export function ResourceBuild({ data, onSave, onRemoved }: Props) {
  // The same data, the same array: rows keep their keys while the screen redraws.
  const stored = useMemo(() => resourceData(data).rows, [data]);
  const { rows: shown, latest, save } = useLocalRows(stored, onSave);
  const rows = useBuildRows(shown);
  const limitId = useId();
  const full = shown.length >= RESOURCE_LIMITS.rows;
  const nameOf = (r: ResourceRow, i: number) => r.name || t.rowLabel(i + 1);
  const change = (i: number, c: Partial<ResourceRow>) => save(changeResourceRow(latest.current, i, c));

  const add = () => {
    const at = latest.current.length;
    if (at >= RESOURCE_LIMITS.rows) return;
    const next = addResourceRow(latest.current);
    let key = '';
    rows.apply((keys) => {
      const all = keysInserted(at)(keys);
      key = all[at]!;
      return all;
    }, next);
    save(next);
    rows.openMenu(key);
  };

  const move = (i: number, dir: MoveDir) => {
    const next = moveItemAt(latest.current, i, dir);
    rows.apply(keysMoved(i, dir), next);
    save(next);
  };

  const remove = (i: number) => {
    const row = latest.current[i]!;
    const neighbour = rows.keys[i + 1] ?? rows.keys[i - 1] ?? null;
    const next = removeItemAt(latest.current, i);
    rows.apply(keysDeleted(i), next);
    save(next);
    onRemoved({ type: 'resource', index: i, row });
    rows.closeTo(neighbour);
  };

  const opened = shown[rows.open];
  return (
    <>
      <div className={`${styles.label} ${styles.resourceCaptions}`} aria-hidden="true">
        <span className={styles.buildText}>{t.resourceColumns.name}</span>
        <span className={styles.resourceColumn}>{t.resourceColumns.current}</span>
        <span className={styles.resourceSlash} />
        <span className={styles.resourceColumn}>{t.resourceColumns.max}</span>
      </div>
      <ul className={styles.rows} ref={rows.listRef}>
        {shown.map((r, i) => {
          const key = rows.keys[i]!;
          const label = nameOf(r, i);
          return (
            <li key={key} className={`${styles.buildRow} ${styles.resourceBuildRow}`} {...flipKey(key)}>
              <span className={styles.buildText}>{label}</span>
              <NumberField
                plain
                label={t.resourceCurrent(label)}
                className={styles.resourceInput}
                value={r.current}
                max={r.max}
                onCommit={(current) => change(i, { current })}
              />
              <span className={styles.resourceSlash} aria-hidden="true">
                /
              </span>
              <NumberField
                plain
                label={t.resourceMax(label)}
                className={styles.resourceInput}
                value={r.max}
                emptyZero={{ placeholder: t.noLimit }}
                onCommit={(max) => change(i, { max })}
              />
              <RowMenuButton name={label} open={rows.open === i} onOpen={() => rows.openMenu(key)} />
            </li>
          );
        })}
      </ul>
      <p className={`${styles.marksHint} ${styles.resourceHint}`}>{t.noLimitHint}</p>
      <button
        ref={rows.addRef}
        type="button"
        className={`${styles.addButton} ${styles.addWide}`}
        aria-label={t.addRowLabel}
        aria-describedby={full ? limitId : undefined}
        disabled={full}
        onClick={add}
      >
        <Plus aria-hidden="true" />
        {t.addRow}
      </button>
      {full && (
        <p id={limitId} className={styles.note}>
          {t.resourceLimit}
        </p>
      )}
      {opened && (
        <BuildRowMenu
          key={rows.keys[rows.open]}
          title={nameOf(opened, rows.open)}
          name={opened.name}
          maxChars={RESOURCE_LIMITS.name}
          onName={(text) => {
            const name = normalizeText(text, RESOURCE_LIMITS.name);
            if (name !== latest.current[rows.open]!.name) change(rows.open, { name });
            return name;
          }}
          index={rows.open}
          count={shown.length}
          onMove={(dir) => move(rows.open, dir)}
          onRemove={() => remove(rows.open)}
          keep={shown.length === 1 ? t.lastRow : undefined}
          anchor={rows.anchor}
          onClose={() => rows.closeTo(rows.keys[rows.open] ?? null)}
        />
      )}
    </>
  );
}
