import { useRef, useState, type RefObject } from 'react';
import { Field } from '../../components/Field/Field';
import { TextAreaField } from '../../components/Field/TextAreaField';
import { track } from '../../data/analytics';
import {
  DAMAGE_TYPES,
  EMPTY_WEAPON,
  normalizeWeapon,
  sameWeapon,
  WEAPON_LIMITS,
  WEAPON_PROPERTIES,
  type DamageType,
  type WeaponFields,
} from '../../domain/weapons';
import { uk } from '../../strings/uk';
import { RecordForm, Select, Toggle, Toggles, type RecordSaved } from './RecordForm';
import styles from './Spells.module.css';

const t = uk.weapons;

const fieldsOf = (w: WeaponFields): WeaponFields =>
  Object.fromEntries(Object.keys(EMPTY_WEAPON).map((k) => [k, w[k as keyof WeaponFields]])) as WeaponFields;

/**
 * «Нова зброя» / «Змінити зброю» (0.8, spec/weapons.md «Форма»), as the form
 * of a spell: only the name is required, the values are taken once, when it
 * opens. The place in the block is not a field.
 */
export function WeaponForm({
  weapon,
  onSave,
  onClose,
  onBack,
}: {
  /** None: a new weapon. */
  weapon?: WeaponFields;
  onSave: (value: WeaponFields) => RecordSaved;
  onClose: () => void;
  onBack: RefObject<(() => void) | null>;
}) {
  const [initial] = useState<WeaponFields>(() => fieldsOf(weapon ?? EMPTY_WEAPON));
  const [draft, setDraft] = useState<WeaponFields>(initial);
  const [error, setError] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  const set = (change: Partial<WeaponFields>) => setDraft((d) => ({ ...d, ...change }));

  const submit = () => {
    const value = normalizeWeapon(draft);
    if (value) return onSave(value);
    setError(true);
    track('Помилка у формі', { форма: 'Зброя', поле: 'Назва' });
    name.current?.focus();
    return null;
  };

  const text = (key: 'attack' | 'damage' | 'twoHanded' | 'range', label: string, placeholder: string) => (
    <Field
      label={label}
      value={draft[key]}
      maxChars={WEAPON_LIMITS[key]}
      placeholder={placeholder}
      autoComplete="off"
      onValueChange={(v) => set({ [key]: v })}
    />
  );

  return (
    <RecordForm title={weapon ? t.editTitle : t.newTitle} dirty={!sameWeapon(initial, draft)} onSubmit={submit} onClose={onClose} onBack={onBack} texts={t}>
      <Field
        ref={name}
        label={t.name}
        required
        value={draft.name}
        maxChars={WEAPON_LIMITS.name}
        counterFrom={50}
        error={error ? t.errName : null}
        autoComplete="off"
        onValueChange={(v) => {
          set({ name: v });
          setError(false);
        }}
      />
      <div className={styles.two}>
        {text('attack', t.attack, t.attackPlaceholder)}
        {text('damage', t.damage, t.damagePlaceholder)}
      </div>
      <Select label={t.damageType} value={draft.damageType ?? ''} onChange={(v) => set({ damageType: v === '' ? null : (v as DamageType) })}>
        {DAMAGE_TYPES.map((d) => (
          <option key={d} value={d}>
            {t.damageTypes[d]}
          </option>
        ))}
      </Select>
      {text('twoHanded', t.twoHandedField, t.twoHandedPlaceholder)}
      {text('range', t.range, t.rangePlaceholder)}
      <Toggles label={t.properties}>
        {WEAPON_PROPERTIES.map((p) => (
          <Toggle
            key={p}
            on={draft.properties.includes(p)}
            // Kept in the order of the list: on and off again is no change.
            onChange={(on) => set({ properties: WEAPON_PROPERTIES.filter((x) => (x === p ? on : draft.properties.includes(x))) })}
          >
            {t.propertyNames[p]}
          </Toggle>
        ))}
      </Toggles>
      <TextAreaField
        label={t.description}
        value={draft.description}
        maxChars={WEAPON_LIMITS.description}
        counterFrom={900}
        rows={5}
        onValueChange={(description) => set({ description })}
      />
    </RecordForm>
  );
}
