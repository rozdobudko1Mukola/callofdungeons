import { IconSpiral } from '@tabler/icons-react';
import { Check, Plus, Settings, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import {
  addCondition,
  CONDITION_NAME_MAX,
  CONDITIONS_MAX,
  conditionCount,
  EXHAUSTION,
  EXHAUSTION_MAX,
  removeCondition,
  setExhaustion,
} from '../../domain/conditions';
import { descriptionFor, type ConditionList } from '../../domain/campaignConditions';
import { DEFAULT_CONDITIONS } from '../../domain/sheet';
import type { ConditionsData } from '../../domain/types';
import { actions } from '../../data/actions';
import { track as tell } from '../../data/analytics';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { Segmented } from '../../components/Segmented/Segmented';
import { uk } from '../../strings/uk';
import { GripButton, JustChanged } from './BlockFrame';
import { useSheet } from './sheetContext';
import styles from './Blocks.module.css';

type Props = {
  data: ConditionsData;
  /** Campaign list from 0.2; in 0.1 always the standard list. */
  list?: string[];
};

const same = (a: string, b: string) => a.toLocaleLowerCase('uk') === b.toLocaleLowerCase('uk');

/**
 * Block «Стани» (spec розд. 3, DESIGN_SYSTEM Conditions). Collapsed to one
 * line without conditions; added and removed in «Гра» and «Збірка» alike.
 * Exhaustion is a chip with a level; a tap on other chips does nothing.
 */
export function Conditions({ data, list = DEFAULT_CONDITIONS }: Props) {
  const { characterId, mode, track, openSettings, openMove, lit, applied = [], conditionInfo = null } = useSheet();
  const [adding, setAdding] = useState(false);
  const [levelOpen, setLevelOpen] = useState(false);
  // A tapped plate name (73, 79, 125). Gone (removed here or by the master) → the sheet closes.
  const [openName, setOpenName] = useState<string | null>(null);
  const shownName = openName !== null && (applied.includes(openName) || data.items.includes(openName)) ? openName : null;
  const full = conditionCount(data) >= CONDITIONS_MAX;
  const empty = conditionCount(data) === 0 && applied.length === 0;
  const save = (next: ConditionsData) => track(actions.changeConditions(characterId, next));
  // The same state own and applied shows once, as applied (spec «Накладені стани»).
  const own = data.items.filter((name) => !applied.some((a) => same(a, name)));

  if (mode === 'read')
    return <ReadConditions data={data} applied={applied} lit={lit?.has('conditions') ?? false} conditionInfo={conditionInfo} />;

  const addButton = (
    <button
      type="button"
      className={`${styles.chip} ${styles.chipAdd} ${empty ? styles.addQuiet : ''}`}
      aria-label={uk.sheet.addConditionLabel}
      aria-describedby={full ? 'conditions-limit' : undefined}
      disabled={full}
      onClick={() => setAdding(true)}
    >
      <Plus aria-hidden="true" />
      {uk.sheet.addCondition.replace('+ ', '')}
    </button>
  );

  // «Збірка»: the same block with ⚙ (shown only, as other system blocks; spec розд. 3).
  const gear =
    mode === 'build' ? (
      <button
        type="button"
        className={styles.iconButton}
        aria-label={uk.sheet.settingsLabel(uk.sheet.conditions)}
        aria-haspopup="dialog"
        onClick={() => openSettings({ kind: 'system', keys: ['conditions'] })}
        data-icon
      >
        <Settings aria-hidden="true" />
      </button>
    ) : null;
  const grip =
    mode === 'build' ? (
      <GripButton title={uk.sheet.conditions} onClick={() => openMove({ kind: 'system', keys: ['conditions'] })} />
    ) : null;

  return (
    <section className={`${styles.block} ${empty ? styles.collapsed : ''}`} aria-labelledby="conditions-label">
      {empty ? (
        <div className={styles.collapsedRow}>
          {grip}
          <h2 id="conditions-label" className={styles.label}>
            {uk.sheet.conditions}
          </h2>
          <span className={styles.collapsedEnd}>
            {addButton}
            {gear}
          </span>
        </div>
      ) : (
        <>
          <div className={styles.head}>
            {grip}
            <h2 id="conditions-label" className={styles.label}>
              {uk.sheet.conditions}
            </h2>
            {gear}
          </div>
          <ul className={styles.chips}>
            {data.exhaustion > 0 && (
              <li className={styles.chip}>
                <button
                  type="button"
                  className={styles.chipMain}
                  aria-label={uk.sheet.exhaustionLabel(data.exhaustion)}
                  onClick={() => setLevelOpen(true)}
                >
                  {uk.sheet.exhaustion(data.exhaustion)}
                </button>
                <RemoveButton name={EXHAUSTION} onRemove={() => save(removeCondition(data, EXHAUSTION))} />
              </li>
            )}
            {own.map((name) => (
              <li key={name} className={styles.chip}>
                <OwnName name={name} onOpen={setOpenName} />
                <RemoveButton name={name} onRemove={() => save(removeCondition(data, name))} />
              </li>
            ))}
            <AppliedChips applied={applied} onOpen={setOpenName} />
            <li className={styles.chipSlot}>{addButton}</li>
          </ul>
        </>
      )}
      {full && (
        <p id="conditions-limit" className={styles.note}>
          {uk.sheet.conditionsLimit}
        </p>
      )}
      {shownName !== null && <ConditionInfoSheet name={shownName} list={conditionInfo} onClose={() => setOpenName(null)} />}
      {adding && <AddConditionSheet data={data} list={list} onAdd={save} onClose={() => setAdding(false)} />}
      {levelOpen && (
        <BottomSheet title={uk.sheet.exhaustionTitle} onClose={() => setLevelOpen(false)}>
          <Segmented
            label={uk.sheet.exhaustionTitle}
            stretch
            value={String(data.exhaustion)}
            options={Array.from({ length: EXHAUSTION_MAX }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
            onChange={(v) => {
              save(setExhaustion(data, Number(v)));
              setLevelOpen(false);
            }}
          />
        </BottomSheet>
      )}
    </section>
  );
}

/**
 * Read-only sheet (26): own conditions without ×, exhaustion with its level
 * and no picker; without conditions the line «Стани · немає».
 */
function ReadConditions({
  data,
  applied,
  lit,
  conditionInfo,
}: {
  data: ConditionsData;
  applied: string[];
  lit: boolean;
  conditionInfo: ConditionList | null;
}) {
  const [openName, setOpenName] = useState<string | null>(null);
  const shownName = openName !== null && (applied.includes(openName) || data.items.includes(openName)) ? openName : null;
  const empty = conditionCount(data) === 0 && applied.length === 0;
  const own = data.items.filter((name) => !applied.some((a) => same(a, name)));
  return (
    <section
      className={`${styles.block} ${empty ? styles.collapsed : ''} ${lit ? styles.lit : ''}`}
      aria-labelledby="conditions-label"
    >
      {empty ? (
        <div className={`${styles.collapsedRow} ${styles.readRow}`}>
          <h2 id="conditions-label" className={styles.label}>
            {uk.sheet.conditions}
          </h2>
          <span className={styles.noConditions}>{uk.sheet.noConditions}</span>
          {lit && <JustChanged />}
        </div>
      ) : (
        <>
          <div className={styles.head}>
            <h2 id="conditions-label" className={styles.label}>
              {uk.sheet.conditions}
            </h2>
            {lit && <JustChanged />}
          </div>
          <ul className={styles.chips}>
            {data.exhaustion > 0 && (
              <li className={`${styles.chip} ${styles.chipRead}`}>
                <span className={styles.chipName}>{uk.sheet.exhaustion(data.exhaustion)}</span>
              </li>
            )}
            {own.map((name) => (
              <li key={name} className={`${styles.chip} ${styles.chipRead}`}>
                <OwnName name={name} onOpen={setOpenName} />
              </li>
            ))}
            <AppliedChips applied={applied} onOpen={setOpenName} />
          </ul>
        </>
      )}
      {shownName !== null && <ConditionInfoSheet name={shownName} list={conditionInfo} onClose={() => setOpenName(null)} />}
    </section>
  );
}

/**
 * Applied by the master (⚑): filled `imposed`, icon `spiral`, no «×», nothing
 * to remove. A tap opens the state with its description (73, 79, 125), on the
 * player's sheet and on the master's read-only sheet.
 */
function AppliedChips({ applied, onOpen }: { applied: string[]; onOpen?: (name: string) => void }) {
  return (
    <>
      {applied.map((name) => (
        <li key={`applied:${name}`} className={`${styles.chip} ${styles.chipRead} ${styles.chipImposed}`}>
          {onOpen ? (
            <button type="button" className={styles.chipOpen} aria-haspopup="dialog" onClick={() => onOpen(name)}>
              <IconSpiral className={styles.chipIcon} stroke={1.75} aria-hidden="true" />
              <span className={styles.chipName}>{name}</span>
              <span className="visually-hidden">, {uk.combat.imposed}</span>
            </button>
          ) : (
            <>
              <IconSpiral className={styles.chipIcon} stroke={1.75} aria-hidden="true" />
              <span className={styles.chipName}>{name}</span>
              <span className="visually-hidden">, {uk.combat.imposed}</span>
            </>
          )}
        </li>
      ))}
    </>
  );
}

/** The name of an own plate: a tap opens its sheet (125); «×» stays a separate target. */
function OwnName({ name, onOpen }: { name: string; onOpen: (name: string) => void }) {
  return (
    <button type="button" className={styles.chipOpen} aria-haspopup="dialog" onClick={() => onOpen(name)}>
      <span className={styles.chipName}>{name}</span>
    </button>
  );
}

/**
 * A tapped plate (79, 125): the name and its description from the campaign
 * list (line breaks kept). Without a campaign, without the name in the list
 * or with an empty description — the name only. Read-only.
 */
function ConditionInfoSheet({ name, list, onClose }: { name: string; list: ConditionList | null; onClose: () => void }) {
  const description = descriptionFor(list, name);
  return (
    <BottomSheet title={name} onClose={onClose}>
      {description !== null ? <p className={styles.conditionDescription}>{description}</p> : null}
    </BottomSheet>
  );
}

function RemoveButton({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <button type="button" className={styles.chipX} aria-label={uk.sheet.removeCondition(name)} onClick={onRemove} data-icon>
      <X aria-hidden="true" />
    </button>
  );
}

type SheetProps = {
  data: ConditionsData;
  list: string[];
  onAdd: (next: ConditionsData) => void;
  onClose: () => void;
};

/** «Додати стан»: the list (present ones inactive, «вже є») and «Свій стан». */
export function AddConditionSheet({ data, list, onAdd, onClose }: SheetProps) {
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const present = (name: string) =>
    same(name, EXHAUSTION) ? data.exhaustion > 0 : data.items.some((x) => same(x, name));

  const add = (name: string) => {
    const result = addCondition(data, name);
    if (result.ok) {
      onAdd(result.value);
      onClose();
      return true;
    }
    return result;
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = custom.trim();
    // A custom «Виснаження» is not added: exhaustion comes from the list only.
    const result = same(name, EXHAUSTION) ? { ok: false as const, reason: 'repeat' as const } : add(name);
    if (result === true) return;
    tell('Помилка у формі', { форма: 'Свій стан', поле: 'Назва' });
    setError(result.reason === 'empty' ? uk.sheet.errConditionEmpty : result.reason === 'limit' ? uk.sheet.conditionsLimit : uk.sheet.errConditionRepeat);
    field.current?.focus();
  };

  return (
    <BottomSheet title={uk.sheet.addSheetTitle} onClose={onClose}>
      <ul className={styles.pickList}>
        {list.map((name) => {
          const has = present(name);
          return (
            <li key={name}>
              <button type="button" className={styles.pickRow} disabled={has} onClick={() => add(name)}>
                <span>{name}</span>
                {has && (
                  <span className={styles.pickHas}>
                    <Check aria-hidden="true" />
                    {uk.sheet.alreadyHave}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <form className={styles.customForm} onSubmit={submit} noValidate>
        <Field
          ref={field}
          label={uk.sheet.customCondition}
          placeholder={uk.sheet.customPlaceholder}
          value={custom}
          maxChars={CONDITION_NAME_MAX}
          counterFrom={CONDITION_NAME_MAX - 5}
          error={error}
          autoComplete="off"
          enterKeyHint="done"
          onValueChange={(v) => {
            setCustom(v);
            setError(null);
          }}
        />
        <Button type="submit" block>
          {uk.sheet.add}
        </Button>
      </form>
    </BottomSheet>
  );
}
