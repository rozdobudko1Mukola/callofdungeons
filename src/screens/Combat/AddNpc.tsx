import { ChevronDown, Minus, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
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
import { batchNames, checkNpcName, NPC_BATCH_MAX, NPC_NAME_MAX, NPC_SPEED_MAX, parseSmallInt, type NpcInput } from '../../domain/combat';
import { uk } from '../../strings/uk';
import { CreatureCardBody } from '../Bestiary/CreatureCard';
import styles from './Combat.module.css';

const t = uk.combat;
const b = uk.bestiary;

/** What was typed before «Взяти з бестіарію»: it is not lost. */
export type NpcStart = { count: number; initiative: string };

type NumberError = 'number' | 'positive' | null;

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
        <button type="button" className={styles.stepButton} aria-label={t.less} disabled={count <= 1} onClick={() => onCount(count - 1)}>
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

/** «Додати НПС» (64, 200): the form filled in «З бестіарію». */
export function AddNpcSheet({
  onAdd,
  onClose,
  creature,
  start,
}: {
  onAdd: (input: NpcInput) => string | null;
  onClose: () => void;
  creature: Creature;
  start?: NpcStart;
}) {
  return (
    <BottomSheet title={t.addNpcTitle} onClose={onClose}>
      <NpcForm onAdd={onAdd} creature={creature} start={start} />
    </BottomSheet>
  );
}

/** The NPC form (64): «Додати N» always enabled, errors under the fields on press. */
function NpcForm({
  onAdd,
  creature,
  start,
}: {
  /** Returns why nothing was added, or `null`. */
  onAdd: (input: NpcInput) => string | null;
  creature: Creature;
  start?: NpcStart;
}) {
  const [name, setName] = useState(creature.name);
  const [count, setCount] = useState(start?.count ?? 1);
  const [hpMax, setHpMax] = useState(String(creature.hpMax ?? ''));
  const [ac, setAc] = useState(String(creature.ac ?? ''));
  const [initiative, setInitiative] = useState(start?.initiative ?? '');
  const [speed, setSpeed] = useState(creature.speed);
  const [refused, setRefused] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    hpMax: NumberError;
    ac: NumberError;
    initiative: NumberError;
  }>({
    hpMax: null,
    ac: null,
    initiative: null,
  });
  const nameRef = useRef<HTMLInputElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = checkNpcName(name);
    const hp = parseSmallInt(hpMax, 0);
    const armour = parseSmallInt(ac, 0);
    const ini = parseSmallInt(initiative);
    const next = {
      hpMax: hp === undefined ? ('positive' as const) : null,
      ac: armour === undefined ? ('positive' as const) : null,
      initiative: ini === undefined ? ('number' as const) : null,
    };
    setErrors(next);
    setNameError(check.ok ? null : check.reason === 'empty' ? t.errName : t.errNameLong);
    if (!check.ok) {
      nameRef.current?.focus();
      return;
    }
    if (hp === undefined || armour === undefined || ini === undefined) return;
    setRefused(
      onAdd({ name: check.name, count, hpMax: hp, ac: armour, initiative: ini, speed: speed.trim(), creatureId: creature.id }),
    );
  };

  const numberError = (e: NumberError) => (e === 'positive' ? t.errNumberPositive : e === 'number' ? t.errNumber : null);

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <p className={styles.fromCreature}>
        {t.fromCreatureLead} <b>{creature.name}</b>. {t.fromCreatureText}
      </p>
      <Field
        ref={nameRef}
        label={t.name}
        required
        value={name}
        maxChars={NPC_NAME_MAX}
        error={nameError}
        autoComplete="off"
        onValueChange={(v) => {
          setName(v);
          setNameError(null);
        }}
      />
      <CountStepper count={count} onCount={setCount} />
      <div className={styles.three}>
        <Field label={t.hpMax} inputMode="numeric" value={hpMax} onValueChange={setHpMax} error={numberError(errors.hpMax)} />
        <Field label={t.ac} inputMode="numeric" value={ac} onValueChange={setAc} error={numberError(errors.ac)} />
        <Field
          label={t.initiative}
          inputMode="numeric"
          value={initiative}
          onValueChange={setInitiative}
          error={numberError(errors.initiative)}
        />
      </div>
      <Field label={t.speed} value={speed} maxChars={NPC_SPEED_MAX} autoComplete="off" onValueChange={setSpeed} />
      <CreatureDetails creature={creature} />
      <p className={styles.hint}>{batchHint(name, count)}</p>
      {refused && (
        <p className={styles.refused} role="alert">
          {refused}
        </p>
      )}
      <Button type="submit" block>
        {t.addN(count)}
      </Button>
    </form>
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
  const [draft, setDraft] = useState<CreatureDraft>(() => draftOf(null));
  const [count, setCount] = useState(1);
  const [initiative, setInitiative] = useState('');
  const [tried, setTried] = useState(0);
  const [asked, setAsked] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const question = useRef<HTMLParagraphElement>(null);

  const check = checkCreature(draft);
  const ini = parseSmallInt(initiative);
  const errors = tried > 0 && !check.ok ? check.errors : {};
  const errorText = (e: CreatureError | undefined) =>
    !e ? null : e.kind === 'empty' ? t.errName : e.kind === 'number' ? t.errNumberPositive : b.errLong(e.over, e.max);
  const found = view.kind === 'list' ? sameNamed(view.data, draft.name) : [];
  const asking = asked && found.length > 0;
  const set = (change: Partial<CreatureDraft>) => {
    setDraft({ ...draft, ...change });
    setRefused(null);
  };

  useEffect(() => {
    if (tried > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [tried]);
  // The pressed «Додати N» is replaced by the question with two buttons.
  useEffect(() => {
    if (!asking) return;
    question.current?.focus();
    // On a low screen the two buttons would be under the edge.
    form.current?.scrollIntoView?.({ block: 'end' });
  }, [asking]);

  const create = (sure: boolean) => {
    if (!check.ok || ini === undefined) {
      setTried((n) => n + 1);
      return;
    }
    if (!sure && found.length > 0) {
      setAsked(true);
      return;
    }
    setRefused(onCreate(check.value, count, ini));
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
        <Field
          label={t.name}
          required
          value={draft.name}
          maxChars={CREATURE_LIMITS.name}
          error={errorText(errors.name)}
          autoComplete="off"
          onValueChange={(name) => {
            set({ name });
            setAsked(false);
          }}
        />
        <div className={styles.pairs}>
          {number('hpMax', t.hpMax)}
          {text('hpFormula', b.hpFormula, b.hpFormulaPlaceholder)}
          {number('ac', t.ac)}
          {text('acNote', b.acNote, b.acNotePlaceholder)}
        </div>
        {text('speed', t.speed, b.speedPlaceholder)}
        <div className={styles.countRow}>
          <CountStepper count={count} onCount={setCount} />
          <Field
            label={t.initiative}
            inputMode="numeric"
            value={initiative}
            error={tried > 0 && ini === undefined ? t.errNumber : null}
            autoComplete="off"
            onValueChange={setInitiative}
          />
        </div>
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
