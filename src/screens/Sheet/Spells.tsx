import { ChevronRight, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { actions } from '../../data/actions';
import type { BlockRef } from '../../domain/blocks';
import { EXAMPLE_SPELLS } from '../../domain/exampleSpells';
import { isBareSpell, SPELLS_MAX, spellGroups, spellsOf, type Spell } from '../../domain/spells';
import type { Block } from '../../domain/types';
import { uk } from '../../strings/uk';
import { useSheet } from './sheetContext';
import styles from './Spells.module.css';

const t = uk.spells;

/**
 * «Закляття» block (0.7, spec/spells.md, design/components.md SpellList):
 * groups by level, a tap on a row opens the card. «Збірка» also adds, changes
 * and deletes; «Гра» and the master's sheet only show.
 */
export function SpellsBody({ block, blockRef }: { block: Block; blockRef: BlockRef }) {
  const { characterId, mode, track, spells: owner } = useSheet();
  const [openId, setOpenId] = useState<string | null>(null);
  const list = spellsOf(block.data);
  // A spell deleted on another device closes its card.
  const open = list.find((s) => s.id === openId);
  const build = mode === 'build' && owner ? owner : null;

  if (list.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyText}>{mode === 'build' ? t.emptyBuild : t.emptyPlay}</p>
        {build && (
          <>
            <AddSpell primary blockId={blockRef.blockId} full={build.total >= SPELLS_MAX} onAdd={() => build.openForm(blockRef, null)} />
            <Examples
              full={build.total + EXAMPLE_SPELLS.length > SPELLS_MAX}
              // Fixed ids in one write: a second quick tap writes the same five.
              onAdd={() => track(actions.addSpells(characterId, blockRef, EXAMPLE_SPELLS))}
            />
          </>
        )}
        {mode === 'play' && owner && (
          <Button variant="secondary" block onClick={owner.toBuild}>
            {uk.sheet.toBuild}
          </Button>
        )}
      </div>
    );
  }

  return (
    <>
      {build && <AddSpell blockId={blockRef.blockId} full={build.total >= SPELLS_MAX} onAdd={() => build.openForm(blockRef, null)} />}
      {spellGroups(list).map((g) => (
        <section key={g.level ?? 'none'} aria-label={t.group(g.level)}>
          <h3 className={styles.group}>{t.group(g.level)}</h3>
          <ul className={styles.rows}>
            {g.spells.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={styles.row}
                  data-spell={s.id}
                  aria-haspopup="dialog"
                  aria-label={t.rowLabel(s.name, [...(s.concentration ? [t.concentrationWord] : []), ...(s.ritual ? [t.ritualWord] : [])])}
                  onClick={() => setOpenId(s.id)}
                >
                  <span className={styles.rowName}>{s.name}</span>
                  {s.concentration && <span className={styles.mark}>{t.concentrationMark}</span>}
                  {s.ritual && <span className={styles.mark}>{t.ritualMark}</span>}
                  <ChevronRight aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {list.some((s) => s.concentration || s.ritual) && <p className={styles.legend}>{t.legend}</p>}
      {open && (
        <SpellCard
          spell={open}
          onClose={() => setOpenId(null)}
          onEdit={
            build
              ? () => {
                  setOpenId(null);
                  build.openForm(blockRef, open);
                }
              : undefined
          }
          onRemove={
            build
              ? () => {
                  setOpenId(null);
                  build.remove(blockRef, open);
                }
              : undefined
          }
        />
      )}
    </>
  );
}

function AddSpell({ primary, blockId, full, onAdd }: { primary?: boolean; blockId: string; full: boolean; onAdd: () => void }) {
  const id = useId();
  return (
    <div className={styles.add}>
      <Button
        variant={primary ? 'primary' : 'secondary'}
        block
        data-spell-add={blockId}
        disabled={full}
        aria-describedby={full ? id : undefined}
        onClick={onAdd}
      >
        <Plus aria-hidden="true" />
        {t.add}
      </Button>
      {full && (
        <p id={id} className={styles.hint}>
          {t.limit}
        </p>
      )}
    </div>
  );
}

function Examples({ full, onAdd }: { full: boolean; onAdd: () => void }) {
  const id = useId();
  return (
    <div className={styles.add}>
      <Button variant="secondary" block disabled={full} aria-describedby={id} onClick={onAdd}>
        {t.addExamples}
      </Button>
      <p id={id} className={styles.hint}>
        {full ? t.limit : t.examplesHint}
      </p>
    </div>
  );
}

/** The card: only filled fields; «Видалити» and «Змінити» in «Збірка». */
function SpellCard({ spell: s, onClose, onEdit, onRemove }: { spell: Spell; onClose: () => void; onEdit?: () => void; onRemove?: () => void }) {
  const letters = (['v', 's', 'm'] as const).filter((k) => s.components[k]).map((k) => t.componentLetters[k]);
  const components = letters.join(', ') + (s.components.m && s.material ? ` (${s.material})` : '');
  const facts = (
    [
      [t.castingTime, s.castingTime],
      [t.range, s.range],
      [t.components, components],
      [t.duration, s.duration],
    ] as const
  ).filter(([, value]) => value);
  const sub = [s.level === null ? '' : t.level(s.level), s.school ? t.schools[s.school] : ''].filter(Boolean).join(' · ') || t.levelNone;
  return (
    <BottomSheet title={s.name} sub={sub} onClose={onClose}>
      <div className={styles.card}>
        {(s.concentration || s.ritual) && (
          <p className={styles.chips}>
            {s.concentration && <span className={styles.chip}>{t.concentration}</span>}{' '}
            {s.ritual && <span className={styles.chip}>{t.ritual}</span>}
          </p>
        )}
        {facts.length > 0 && (
          <dl className={styles.facts}>
            {facts.map(([name, value]) => (
              <div key={name} className={styles.fact}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {s.description && <p className={styles.text}>{s.description}</p>}
        {s.higherLevels && (
          <div>
            <h3 className={styles.label}>{t.higherLevels}</h3>
            <p className={styles.text}>{s.higherLevels}</p>
          </div>
        )}
        {isBareSpell(s) && <p className={styles.bare}>{t.bare}</p>}
      </div>
      {onEdit && onRemove && (
        <div className={styles.buttons}>
          <Button variant="danger" block onClick={onRemove}>
            {t.remove}
          </Button>
          <Button block onClick={onEdit}>
            {t.edit}
          </Button>
        </div>
      )}
    </BottomSheet>
  );
}
