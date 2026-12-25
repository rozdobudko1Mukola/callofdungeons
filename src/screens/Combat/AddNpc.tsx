import { ChevronDown, Minus, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { track } from '../../data/analytics';
import { useBestiary } from '../../data/bestiary';
import {
  checkCreature,
  CREATURE_LIMITS,
  draftOf,
  isBare,
  sameNamed,
  type Creature,
  type CreatureDraft,
  type CreatureError,
  type CreatureInput,
} from '../../domain/bestiary';
import { batchNames, NPC_BATCH_MAX, parseSmallInt, type NpcInput } from '../../domain/combat';
import { uk } from '../../strings/uk';
import { CreatureCardBody } from '../Bestiary/CreatureCard';
import { firstWrong } from '../Bestiary/fields';
import styles from './Combat.module.css';

const t = uk.combat;
const b = uk.bestiary;

/** What was typed before «Взяти з бестіарію»: it is not lost. */
export type NpcStart = { count: number; initiative: string };

function batchHint(name: string, count: number): string {
  const names = name.trim() ? batchNames(name.trim(), count) : [];
  return names.length > 3 ? t.batchHintMany(names[0]!, names.at(-1)!, names.length) : t.batchHint(names);
}

function CountStepper({ count, onCount }: { count: number; onCount: (n: number) => void }) {
  const id = useId();
  return (
    <div className={styles.stepperField}>
      <span className={styles.fieldLabel} id={id}>
        {t.count}
      </span>
      <div className={styles.stepper} role="group" aria-labelledby={id}>
        <button type="button" className={styles.stepButton} aria-label={t.less} disabled={count <= 1} onClick={() => onCount(count - 1)} data-icon>
          <Minus aria-hidden="true" />
        </button>
        <span className={styles.stepValue} aria-live="polite">
          {count}
        </span>
        <button
          type="button"
          className={styles.stepButton}
          aria-label={t.more}
          disabled={count >= NPC_BATCH_MAX}
          onClick={() => onCount(count + 1)}
          data-icon
        >
          <Plus aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** Everything the creature's card has, read-only and closed, so «Додати N» stays near (0.10.3). */
function CreatureDetails({ creature }: { creature: Creature }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (isBare(creature)) return null;
  return (
    <div className={styles.details}>
      <button type="button" className={styles.detailsHead} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>{t.creatureCard}</span>
        <ChevronDown className={open ? styles.detailsOpen : ''} aria-hidden="true" />
      </button>
      <div id={id} className={styles.detailsBody} hidden={!open}>
        {open && <CreatureCardBody creature={creature} />}
      </div>
    </div>
  );
}

/** What both forms hold: the short part of the creature card, the count and the initiative. */
function useNpcDraft(creature: CreatureInput | null, start?: NpcStart) {
  const [draft, setDraft] = useState<CreatureDraft>(() => draftOf(creature));
  const [count, setCount] = useState(start?.count ?? 1);
  const [initiative, setInitiative] = useState(start?.initiative ?? '');
  // Presses with an error: each one leads to the first wrong field.
  const [tried, setTried] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (tried > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [tried]);
  const check = checkCreature(draft);
  const ini = parseSmallInt(initiative);
  /** The values, or null with the errors shown. */
  const submit = () => {
    if (check.ok && ini !== undefined) return { value: check.value, count, initiative: ini };
    setTried((n) => n + 1);
    track('Помилка у формі', { форма: 'НПС', поле: check.ok ? 'Ініціатива' : firstWrong(check.errors) });
    return null;
  };
  return { draft, setDraft, count, setCount, initiative, setInitiative, tried, form, check, ini, submit };
}

/** The same fields in the same order for «Створити НПС або монстра» and «З бестіарію» (291). */
function NpcFields({ npc, onChange }: { npc: ReturnType<typeof useNpcDraft>; onChange: (changed: Partial<CreatureDraft>) => void }) {
  const { draft, setDraft, tried, check, ini } = npc;
  const errors = tried > 0 && !check.ok ? check.errors : {};
  const errorText = (e: CreatureError | undefined) =>
    !e ? null : e.kind === 'empty' ? t.errName : e.kind === 'number' ? t.errNumberPositive : b.errLong(e.over, e.max);
  const set = (change: Partial<CreatureDraft>) => {
    setDraft({ ...draft, ...change });
    onChange(change);
  };
  const text = (key: 'hpFormula' | 'acNote' | 'speed', label: string, placeholder: string) => (
    <Field
      label={label}
      value={draft[key]}
      maxChars={CREATURE_LIMITS[key]}
      placeholder={placeholder}
      error={errorText(errors[key])}
      autoComplete="off"
      onValueChange={(v) => set({ [key]: v })}
    />
  );
  const number = (key: 'hpMax' | 'ac', label: string) => (
    <Field
      label={label}
      inputMode="numeric"
      value={draft[key]}
      error={errorText(errors[key])}
      autoComplete="off"
      onValueChange={(v) => set({ [key]: v })}
    />
  );
  return (
    <>
      <Field
        label={t.name}
        required
        value={draft.name}
        maxChars={CREATURE_LIMITS.name}
        error={errorText(errors.name)}
        autoComplete="off"
        onValueChange={(name) => set({ name })}
      />
      <div className={styles.pairs}>
        {number('hpMax', t.hpMax)}
        {text('hpFormula', b.hpFormula, b.hpFormulaPlaceholder)}
        {number('ac', t.ac)}
        {text('acNote', b.acNote, b.acNotePlaceholder)}
      </div>
      {text('speed', t.speed, b.speedPlaceholder)}
      <div className={styles.countRow}>
        <CountStepper count={npc.count} onCount={npc.setCount} />
        <Field
          label={t.initiative}
          inputMode="numeric"
          value={npc.initiative}
          error={tried > 0 && ini === undefined ? t.errNumber : null}
          autoComplete="off"
          onValueChange={npc.setInitiative}
        />
      </div>
    </>
  );
}

/** «Додати НПС» (64, 200, 291): the form of «Створити», filled «З бестіарію». The bestiary does not change. */
export function AddNpcSheet({
  onAdd,
  onClose,
  creature,
  start,
}: {
  /** Returns why nothing was added, or `null`. */
  onAdd: (input: NpcInput) => string | null;
  onClose: () => void;
  creature: Creature;
  start?: NpcStart;
}) {
  const npc = useNpcDraft(creature, start);
  const [refused, setRefused] = useState<string | null>(null);
  return (
    <BottomSheet title={t.addNpcTitle} onClose={onClose}>
      <form
        ref={npc.form}
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const ready = npc.submit();
          if (!ready) return;
          const { name, hpMax, hpFormula, ac, acNote, speed } = ready.value;
          const { count, initiative } = ready;
          setRefused(onAdd({ name, count, hpMax, hpFormula, ac, acNote, initiative, speed, creatureId: creature.id }));
        }}
      >
        <NpcFields npc={npc} onChange={() => setRefused(null)} />
        <CreatureDetails creature={creature} />
        <p className={styles.hint}>
          {t.fromCreatureHint} {batchHint(npc.draft.name, npc.count)}
        </p>
        {refused && (
          <p className={styles.refused} role="alert">
            {refused}
          </p>
        )}
        <Button type="submit" block>
          {t.addN(npc.count)}
        </Button>
      </form>
    </BottomSheet>
  );
}

/**
 * «Створити НПС або монстра» (0.10.3): the short part of the creature form plus
 * the count and the initiative. The card goes to the bestiary and to the combat
 * together. A name the bestiary already has is asked about; equal names stay
 * allowed. Without a copy of the bestiary (offline) there is nothing to compare.
 */
export function CreateNpcSheet({
  onCreate,
  onTake,
  onClose,
}: {
  /** Returns why nothing was added, or `null`. */
  onCreate: (creature: CreatureInput, count: number, initiative: number | null) => string | null;
  onTake: (found: Creature[], start: NpcStart) => void;
  onClose: () => void;
}) {
  const { view } = useBestiary();
  const npc = useNpcDraft(null);
  const { draft, count, initiative, form } = npc;
  const [asked, setAsked] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const found = view.kind === 'list' ? sameNamed(view.data, draft.name) : [];
  const asking = asked && found.length > 0;

  // The pressed «Додати N» is replaced by the question with two buttons.
  useEffect(() => {
    if (!asking) return;
    question.current?.focus();
    // On a low screen the two buttons would be under the edge.
    form.current?.scrollIntoView?.({ block: 'end' });
  }, [asking, form]);

  const create = (sure: boolean) => {
    const ready = npc.submit();
    if (!ready) return;
    if (!sure && found.length > 0) {
      setAsked(true);
      return;
    }
    setRefused(onCreate(ready.value, ready.count, ready.initiative));
  };

  return (
    <BottomSheet title={t.addNpcRow} onClose={onClose}>
      <form
        ref={form}
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          create(false);
        }}
      >
        <NpcFields
          npc={npc}
          onChange={(change) => {
            setRefused(null);
            if (change.name !== undefined) setAsked(false);
          }}
        />
        {!asking && (
          <p className={styles.hint}>
            {t.createHint} {batchHint(draft.name, count)}
          </p>
        )}
        {refused && (
          <p className={styles.refused} role="alert">
            {refused}
          </p>
        )}
        {asking ? (
          <>
            <p ref={question} className={styles.sameName} role="alert" tabIndex={-1}>
              <TriangleAlert aria-hidden="true" />
              {t.sameName}
            </p>
            <div className={styles.sheetActions}>
              <Button block onClick={() => onTake(found, { count, initiative })}>
                {t.takeExisting}
              </Button>
              <Button variant="secondary" block onClick={() => create(true)}>
                {t.createAnyway}
              </Button>
            </div>
          </>
        ) : (
          <Button type="submit" block>
            {t.addN(count)}
          </Button>
        )}
      </form>
    </BottomSheet>
  );
}
