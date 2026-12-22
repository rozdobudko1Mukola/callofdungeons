import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { actions } from '../../data/actions';
import type { BlockRef } from '../../domain/blocks';
import type { Block } from '../../domain/types';
import { isBareWeapon, moveWeapon, WEAPONS_MAX, weaponsOf, type Weapon } from '../../domain/weapons';
import { uk } from '../../strings/uk';
import { AddRecord } from './AddRecord';
import { useSheet } from './sheetContext';
import shared from './Spells.module.css';
import styles from './Weapons.module.css';

const t = uk.weapons;

/**
 * «Зброя» block (0.8, spec/weapons.md, design/components.md WeaponList): name,
 * attack and damage in even columns, a tap on a row opens the card. «Збірка»
 * also adds, and from the card orders, deletes and changes; «Гра» and the
 * master's sheet only show.
 */
export function WeaponsBody({ block, blockRef }: { block: Block; blockRef: BlockRef }) {
  const { characterId, mode, track, weapons: owner } = useSheet();
  const [openId, setOpenId] = useState<string | null>(null);
  const list = weaponsOf(block.data);
  const place = list.findIndex((w) => w.id === openId);
  const open = list[place];
  // Deleted on another device: the card closes, and stays closed if the weapon comes back.
  useEffect(() => {
    if (openId !== null && !open) setOpenId(null);
  }, [openId, open]);
  const build = mode === 'build' && owner ? owner : null;
  const add = build && (
    <AddRecord primary={list.length === 0} label={t.add} blockId={blockRef.blockId} limit={build.total >= WEAPONS_MAX ? t.limit : null} onAdd={() => build.openForm(blockRef, null)} />
  );

  if (list.length === 0) {
    return (
      <div className={shared.empty}>
        <p className={shared.emptyText}>{mode === 'build' ? t.emptyBuild : t.emptyPlay}</p>
        {add}
        {mode === 'play' && owner && (
          <Button variant="secondary" block onClick={owner.toBuild}>
            {uk.sheet.toBuild}
          </Button>
        )}
      </div>
    );
  }

  const move = (dir: -1 | 1) => {
    if (!open) return;
    const orders = moveWeapon(list, open.id, dir);
    if (Object.keys(orders).length > 0) track(actions.orderWeapons(characterId, blockRef, orders));
  };

  return (
    <>
      {add && <div className={styles.addTop}>{add}</div>}
      <ul className={styles.list}>
        {list.map((w) => (
          <li key={w.id}>
            <button
              type="button"
              className={styles.row}
              data-weapon={w.id}
              aria-haspopup="dialog"
              aria-label={t.rowLabel(w.name, w.attack, w.damage)}
              onClick={() => setOpenId(w.id)}
            >
              <span className={styles.name}>{w.name}</span>
              <span className={`${styles.attack} ${w.attack ? '' : styles.none}`}>{w.attack || '—'}</span>
              <span className={`${styles.damage} ${w.damage ? '' : styles.none}`}>{w.damage || '—'}</span>
              <ChevronRight aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <WeaponCard
          weapon={open}
          onClose={() => setOpenId(null)}
          build={
            build
              ? {
                  place,
                  count: list.length,
                  onMove: move,
                  onEdit: () => {
                    setOpenId(null);
                    build.openForm(blockRef, open);
                  },
                  onRemove: () => {
                    setOpenId(null);
                    build.remove(blockRef, open);
                  },
                }
              : undefined
          }
        />
      )}
    </>
  );
}

type BuildTools = { place: number; count: number; onMove: (dir: -1 | 1) => void; onEdit: () => void; onRemove: () => void };

/** The card: only filled fields; order, «Видалити» and «Змінити» in «Збірка». */
function WeaponCard({ weapon: w, onClose, build }: { weapon: Weapon; onClose: () => void; build?: BuildTools }) {
  const facts = (
    [
      [t.twoHanded, w.twoHanded],
      [t.range, w.range],
    ] as const
  ).filter(([, value]) => value);
  return (
    <BottomSheet title={w.name} onClose={onClose}>
      <div className={shared.card}>
        {(w.attack || w.damage || w.damageType) && (
          <dl className={styles.tiles}>
            {w.attack && (
              <div className={styles.tile}>
                <dt>{t.attack}</dt>
                <dd>{w.attack}</dd>
              </div>
            )}
            {(w.damage || w.damageType) && (
              <div className={`${styles.tile} ${styles.tileWide}`}>
                <dt>{t.damage}</dt>
                <dd>{w.damage || '—'}</dd>
                {w.damageType && <dd className={styles.type}>{t.damageTypes[w.damageType].toLocaleLowerCase('uk')}</dd>}
              </div>
            )}
          </dl>
        )}
        {facts.length > 0 && (
          <dl className={shared.facts}>
            {facts.map(([name, value]) => (
              <div key={name} className={shared.fact}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {w.properties.length > 0 && (
          <ul className={styles.properties} aria-label={t.properties}>
            {w.properties.map((p) => (
              <li key={p} className={shared.chip}>
                {t.propertyNames[p]}
              </li>
            ))}
          </ul>
        )}
        {w.description && <p className={shared.text}>{w.description}</p>}
        {isBareWeapon(w) && <p className={shared.bare}>{t.bare}</p>}
      </div>
      {build && <CardTools {...build} />}
    </BottomSheet>
  );
}

/** «Вище» and «Нижче» keep the card open; the place follows the live sheet. */
function CardTools({ place, count, onMove, onEdit, onRemove }: BuildTools) {
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  // At an end the pressed button goes off and would lose the focus: the other one takes it.
  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (place === 0) down.current?.focus();
    else if (place === count - 1) up.current?.focus();
  }, [place, count]);
  const move = (dir: -1 | 1) => {
    moved.current = true;
    onMove(dir);
  };
  return (
    <div className={shared.buttons}>
      <p className={styles.place} role="status">
        {uk.sheet.rowPlace(place + 1, count)}
      </p>
      <Button ref={up} variant="secondary" block disabled={place === 0} onClick={() => move(-1)}>
        <ChevronUp aria-hidden="true" />
        {uk.sheet.moveUp}
      </Button>
      <Button ref={down} variant="secondary" block disabled={place === count - 1} onClick={() => move(1)}>
        <ChevronDown aria-hidden="true" />
        {uk.sheet.moveDown}
      </Button>
      <Button variant="danger" block onClick={onRemove}>
        {t.remove}
      </Button>
      <Button block onClick={onEdit}>
        {t.edit}
      </Button>
    </div>
  );
}
