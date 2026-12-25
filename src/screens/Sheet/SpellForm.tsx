import { useRef, useState, type RefObject } from 'react';
import { Field } from '../../components/Field/Field';
import { TextAreaField } from '../../components/Field/TextAreaField';
import { track } from '../../data/analytics';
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
import { RecordForm, Select, Toggle, Toggles, type RecordSaved } from './RecordForm';
import styles from './Spells.module.css';

const t = uk.spells;

/**
 * «Нове закляття» / «Змінити закляття» (0.7, spec/spells.md «Форма
 * закляття»). Extra characters are not entered; only the name is required.
 * The values are taken once, when it opens: changes from another device never
 * touch what is typed.
 */
export function SpellForm({
  spell,
  onSave,
  onClose,
  onBack,
}: {
  /** None: a new spell. */
  spell?: SpellData;
  onSave: (value: SpellData) => RecordSaved;
  onClose: () => void;
  onBack: RefObject<(() => void) | null>;
}) {
  const [initial] = useState<SpellData>(spell ?? EMPTY_SPELL);
  const [draft, setDraft] = useState<SpellData>(initial);
  const [error, setError] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  const set = (change: Partial<SpellData>) => setDraft((d) => ({ ...d, ...change }));

  const submit = () => {
    const value = normalizeSpell(draft);
    if (value) return onSave(value);
    setError(true);
    track('Помилка у формі', { форма: 'Закляття', поле: 'Назва' });
    name.current?.focus();
    return null;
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

  return (
    <RecordForm title={spell ? t.editTitle : t.newTitle} dirty={!sameSpell(initial, draft)} onSubmit={submit} onClose={onClose} onBack={onBack} texts={t}>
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
    </RecordForm>
  );
}
