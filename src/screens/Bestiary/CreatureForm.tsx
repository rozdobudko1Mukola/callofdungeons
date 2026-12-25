import { ChevronDown, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { TextAreaField } from '../../components/Field/TextAreaField';
import {
  ABILITY_COUNT,
  ABILITY_MAX,
  checkCreature,
  CREATURE_LIMITS,
  type CreatureDraft,
  type CreatureError,
  type CreatureErrors,
  type CreatureInput,
} from '../../domain/bestiary';
import { track } from '../../data/analytics';
import { uk } from '../../strings/uk';
import { ABILITY_NAMES, firstWrong, GROUPS, type FormGroup } from './fields';
import styles from './Bestiary.module.css';

const t = uk.bestiary;

const errorText = (e: CreatureError | undefined): string | null =>
  !e ? null : e.kind === 'empty' ? t.errName : e.kind === 'number' ? t.errNumber : t.errLong(e.over, e.max);

const filled = (g: FormGroup, d: CreatureDraft) =>
  g.kind === 'abilities' ? d.abilities.filter((a) => a.trim()).length : g.fields.filter((f) => d[f.key].trim()).length;

/**
 * The creature form: the short part, then «Докладніше» as five closed groups;
 * «Зберегти» is pinned and always enabled. Long texts are never cut: over the
 * limit the field shows an error and the group opens by itself. The draft
 * lives in the screen, so turning a tablet keeps the text.
 */
export function CreatureForm({
  title,
  draft,
  onDraft,
  onSave,
  closeTo,
  pane = false,
  notes = true,
  problem,
}: {
  title: string;
  draft: CreatureDraft;
  onDraft: (d: CreatureDraft) => void;
  /** `false`: not saved, the form stays open. */
  onSave: (value: CreatureInput) => boolean | void;
  closeTo: string;
  /** The right column on a landscape tablet and desktop. */
  pane?: boolean;
  /** «Нотатки майстра»: not in the player's own creature (0.9). */
  notes?: boolean;
  /** Why «Зберегти» did not save, besides the fields. */
  problem?: string | null;
}) {
  const [tried, setTried] = useState(0);
  const [open, setOpen] = useState<string[]>([]);
  const saved = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const groups = notes ? GROUPS : GROUPS.filter((g) => g.id !== 'notes');
  const check = checkCreature(draft);
  const all: CreatureErrors = check.ok ? {} : check.errors;
  // Too long is shown at once, the rest after the first «Зберегти».
  const errors = tried > 0 ? all : (Object.fromEntries(Object.entries(all).filter(([, e]) => e.kind === 'tooLong')) as CreatureErrors);
  const set = (change: Partial<CreatureDraft>) => onDraft({ ...draft, ...change });

  // After a failed «Зберегти» the first wrong field gets the focus.
  useEffect(() => {
    if (tried > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [tried]);

  const hasError = (g: FormGroup, e: CreatureErrors) => (g.kind === 'abilities' ? !!e.abilities : g.fields.some((f) => e[f.key]));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // A double tap saves one creature.
    if (saved.current) return;
    if (!check.ok) {
      setOpen((ids) => [...new Set([...ids, ...groups.filter((g) => hasError(g, check.errors)).map((g) => g.id)])]);
      setTried((n) => n + 1);
      track('Помилка у формі', { форма: 'Істота', поле: firstWrong(check.errors) });
      return;
    }
    saved.current = onSave(check.value) !== false;
  };

  const short = (key: 'hpFormula' | 'acNote' | 'speed', label: string, placeholder: string) => (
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
  const Title = pane ? 'h2' : 'h1';

  return (
    <form ref={form} className={pane ? styles.pane : styles.formScreen} noValidate onSubmit={submit} aria-label={title}>
      <header className={styles.paneHeader}>
        <Link to={closeTo} className={styles.iconButton} aria-label={t.close}>
          <X aria-hidden="true" />
        </Link>
        <Title className={styles.paneTitle}>{title}</Title>
      </header>
      <div className={styles.formBody}>
        <Field
          label={t.name}
          required
          value={draft.name}
          maxChars={CREATURE_LIMITS.name}
          error={errorText(errors.name)}
          autoComplete="off"
          onValueChange={(v) => set({ name: v })}
        />
        <div className={styles.stats}>
          <Field
            label={t.hpMax}
            inputMode="numeric"
            value={draft.hpMax}
            error={errorText(errors.hpMax)}
            autoComplete="off"
            onValueChange={(v) => set({ hpMax: v })}
          />
          {short('hpFormula', t.hpFormula, t.hpFormulaPlaceholder)}
          <Field
            label={t.ac}
            inputMode="numeric"
            value={draft.ac}
            error={errorText(errors.ac)}
            autoComplete="off"
            onValueChange={(v) => set({ ac: v })}
          />
          {short('acNote', t.acNote, t.acNotePlaceholder)}
        </div>
        {short('speed', t.speed, t.speedPlaceholder)}
        <section className={styles.more} aria-labelledby="creature-more">
          <h2 id="creature-more" className={styles.moreTitle}>
            {t.more}
          </h2>
          <p className={styles.hint}>{t.moreHint}</p>
          {groups.map((g) => (
            <Group
              key={g.id}
              title={g.title}
              count={filled(g, draft)}
              total={g.kind === 'abilities' ? ABILITY_COUNT : g.fields.length}
              bad={hasError(g, errors)}
              open={open.includes(g.id)}
              onToggle={() => setOpen((ids) => (ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id]))}
            >
              <div className={`${styles.groupFields} ${g.kind === 'short' ? styles.two : g.kind === 'abilities' ? styles.threeCols : ''}`}>
                {g.kind === 'abilities'
                  ? ABILITY_NAMES.map((name, i) => (
                      <Field
                        key={name}
                        label={name}
                        value={draft.abilities[i] ?? ''}
                        maxChars={ABILITY_MAX}
                        counterFrom={Infinity}
                        placeholder={i === 0 ? t.abilityPlaceholder : undefined}
                        autoComplete="off"
                        onValueChange={(v) => set({ abilities: draft.abilities.map((a, j) => (j === i ? v : a)) })}
                      />
                    ))
                  : g.fields.map((f) => {
                      const max = CREATURE_LIMITS[f.key];
                      return g.kind === 'short' ? (
                        <Field
                          key={f.key}
                          label={f.label}
                          value={draft[f.key]}
                          maxChars={max}
                          placeholder={f.placeholder}
                          autoComplete="off"
                          onValueChange={(v) => set({ [f.key]: v })}
                        />
                      ) : (
                        <TextAreaField
                          key={f.key}
                          label={f.label}
                          value={draft[f.key]}
                          maxChars={max}
                          counterFrom={max * 0.8 + 1}
                          rows={f.rows}
                          cut={false}
                          error={errorText(errors[f.key])}
                          onValueChange={(v) => set({ [f.key]: v })}
                        />
                      );
                    })}
              </div>
            </Group>
          ))}
        </section>
      </div>
      <div className={styles.formFooter}>
        {tried > 0 && !check.ok && (
          <p className={styles.notSaved} role="alert">
            {t.notSaved}
          </p>
        )}
        {problem && (
          <p className={styles.notSaved} role="alert">
            {problem}
          </p>
        )}
        <Button type="submit" block>
          {t.save}
        </Button>
      </div>
    </form>
  );
}

function Group({
  title,
  count,
  total,
  bad,
  open,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  total: number;
  bad: boolean;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={`${styles.group} ${bad ? styles.groupBad : ''}`}>
      <button type="button" className={styles.groupHead} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className={styles.groupTitle}>{title}</span>{' '}
        {count > 0 && <span className={styles.hint}>{total > 1 ? t.groupCount(count, total) : t.groupHasText}</span>}
        <ChevronDown className={open ? styles.turned : ''} aria-hidden="true" />
      </button>
      <div id={id} hidden={!open}>
        {open && children}
      </div>
    </div>
  );
}
