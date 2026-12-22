import { Check, ChevronDown, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { TextAreaField } from '../../components/Field/TextAreaField';
import {
  EMPTY_SPELL,
  normalizeSpell,
  sameSpell,
  SPELL_LEVELS,
  SPELL_LIMITS,
  SPELL_SCHOOLS,
  type SpellData,
  type SpellSchool,
} from '../../domain/spells';
import { uk } from '../../strings/uk';
import styles from './Spells.module.css';

const t = uk.spells;

/** What «Зберегти» met: written, the spell or its block is deleted elsewhere, 100 spells already. */
export type SpellSaved = 'saved' | 'gone' | 'blockGone' | 'full';

/**
 * «Нове закляття» / «Змінити закляття» (0.7, spec/spells.md «Форма
 * закляття»): the full screen over the sheet, a 560 px column. Extra
 * characters are not entered; only the name is required. The values are taken
 * once, when it opens: changes from another device never touch what is typed.
 */
export function SpellForm({
  spell,
  onSave,
  onClose,
  onBack,
}: {
  /** None: a new spell. */
  spell?: SpellData;
  onSave: (value: SpellData) => SpellSaved;
  onClose: () => void;
  /** «Назад» of the phone: while the form is open the sheet calls this instead of leaving. */
  onBack: RefObject<(() => void) | null>;
}) {
  const [initial] = useState<SpellData>(spell ?? EMPTY_SPELL);
  const [draft, setDraft] = useState<SpellData>(initial);
  const [error, setError] = useState(false);
  const [ask, setAsk] = useState<'leave' | 'gone' | 'blockGone' | null>(null);
  const [full, setFull] = useState(false);
  const saved = useRef(false);
  const name = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const set = (change: Partial<SpellData>) => setDraft((d) => ({ ...d, ...change }));
  const dirty = !sameSpell(initial, draft);

  // The screen itself gets the focus, not a field (240).
  useEffect(() => heading.current?.focus(), []);

  const close = () => (dirty ? setAsk('leave') : onClose());
  useLayoutEffect(() => {
    onBack.current = close;
    return () => {
      onBack.current = null;
    };
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (saved.current || ask) return; // a double tap saves one spell
    const value = normalizeSpell(draft);
    if (!value) {
      setError(true);
      name.current?.focus();
      return;
    }
    const result = onSave(value);
    if (result === 'gone' || result === 'blockGone') setAsk(result);
    else if (result === 'full') setFull(true);
    else {
      saved.current = true;
      onClose();
    }
  };

  const text = (key: 'castingTime' | 'range' | 'duration' | 'material', label: string, placeholder?: string) => (
    <Field
      label={label}
      value={draft[key]}
      maxChars={SPELL_LIMITS[key]}
      placeholder={placeholder}
      autoComplete="off"
      onValueChange={(v) => set({ [key]: v })}
    />
  );
  const title = spell ? t.editTitle : t.newTitle;

  return (
    <>
      <form className={styles.screen} noValidate onSubmit={submit} aria-label={title}>
        <header className={styles.header}>
          <button type="button" className={styles.close} aria-label={t.close} onClick={close}>
            <X aria-hidden="true" />
          </button>
          <h1 ref={heading} tabIndex={-1} className={styles.title}>
            {title}
          </h1>
        </header>
        <div className={styles.scroll}>
          <div className={styles.fields}>
            <Field
              ref={name}
              label={t.name}
              required
              value={draft.name}
              maxChars={SPELL_LIMITS.name}
              counterFrom={50}
              error={error ? t.errName : null}
              autoComplete="off"
              onValueChange={(v) => {
                set({ name: v });
                setError(false);
              }}
            />
            <div className={styles.two}>
              <Select label={t.levelField} value={draft.level === null ? '' : String(draft.level)} onChange={(v) => set({ level: v === '' ? null : Number(v) })}>
                {SPELL_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {t.level(l)}
                  </option>
                ))}
              </Select>
              <Select label={t.schoolField} value={draft.school ?? ''} onChange={(v) => set({ school: v === '' ? null : (v as SpellSchool) })}>
                {SPELL_SCHOOLS.map((s) => (
                  <option key={s} value={s}>
                    {t.schools[s]}
                  </option>
                ))}
              </Select>
            </div>
            {text('castingTime', t.castingTime, t.castingTimePlaceholder)}
            <div className={styles.two}>
              {text('range', t.range, t.rangePlaceholder)}
              {text('duration', t.duration, t.durationPlaceholder)}
            </div>
            <Toggles label={t.components}>
              {(['v', 's', 'm'] as const).map((k) => (
                <Toggle key={k} on={draft.components[k]} onChange={(on) => set({ components: { ...draft.components, [k]: on } })}>
                  {t.componentNames[k]}
                </Toggle>
              ))}
            </Toggles>
            {draft.components.m && text('material', t.material)}
            <Toggles label={t.features}>
              <Toggle on={draft.concentration} onChange={(concentration) => set({ concentration })}>
                {t.concentration}
              </Toggle>
              <Toggle on={draft.ritual} onChange={(ritual) => set({ ritual })}>
                {t.ritual}
              </Toggle>
            </Toggles>
            <TextAreaField
              label={t.description}
              value={draft.description}
              maxChars={SPELL_LIMITS.description}
              counterFrom={1350}
              rows={7}
              onValueChange={(description) => set({ description })}
            />
            <TextAreaField
              label={t.higherLevels}
              value={draft.higherLevels}
              maxChars={SPELL_LIMITS.higherLevels}
              counterFrom={450}
              rows={3}
              onValueChange={(higherLevels) => set({ higherLevels })}
            />
          </div>
        </div>
        <div className={styles.footer}>
          {full && (
            <p className={styles.full} role="alert">
              {t.limit}
            </p>
          )}
          <Button type="submit" block>
            {t.save}
          </Button>
        </div>
      </form>
      {ask === 'leave' && (
        <BottomSheet title={t.leaveTitle} onClose={() => setAsk(null)} closeButton={false}>
          <p className={styles.askText}>{t.leaveText}</p>
          <div className={styles.buttons}>
            <Button variant="secondary" block onClick={() => setAsk(null)}>
              {t.leaveStay}
            </Button>
            <Button block onClick={onClose}>
              {t.leaveGo}
            </Button>
          </div>
        </BottomSheet>
      )}
      {(ask === 'gone' || ask === 'blockGone') && (
        <BottomSheet title={ask === 'gone' ? t.goneTitle : t.blockGoneTitle} onClose={onClose} modal>
          <p className={styles.askText}>{ask === 'gone' ? t.goneText : t.blockGoneText}</p>
          <Button block onClick={onClose}>
            {t.ok}
          </Button>
        </BottomSheet>
      )}
    </>
  );
}

/** A native list of choices; the first one is «Не вказано». */
function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className={styles.selectField}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {label}
      </label>
      <span className={styles.selectBox}>
        <select id={id} className={styles.select} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.notSet}</option>
          {children}
        </select>
        <ChevronDown aria-hidden="true" />
      </span>
    </div>
  );
}

function Toggles({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={styles.toggles}>
      <span id={id} className={styles.fieldLabel}>
        {label}
      </span>
      <div className={styles.toggleRow}>{children}</div>
    </div>
  );
}

/** On: accent border and ground, and a tick (not only the color). */
function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" className={styles.toggle} aria-pressed={on} onClick={() => onChange(!on)}>
      {on && <Check aria-hidden="true" />}
      {children}
    </button>
  );
}
