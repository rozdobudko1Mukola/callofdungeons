import type { RefObject } from 'react';
import { Field } from '../Field/Field';
import { checkCharacterForm, LIMITS, type CharacterCheck, type CharacterMetaInput } from '../../domain/fields';
import { uk } from '../../strings/uk';
import styles from './CharacterFields.module.css';

const t = uk.newCharacter;

export type CharacterForm = { name: string; className: string; level: string; race: string };
export type CharacterErrors = { name?: string; level?: string };

/** Form values from saved meta (the sheet's «Дані персонажа»). */
export function formFromMeta(meta: CharacterMetaInput): CharacterForm {
  return { name: meta.name, className: meta.className, level: String(meta.level), race: meta.race };
}

/**
 * Check the four fields like form 21 (spec/home.md «Правила полів»): the
 * value to write, or the texts to show under the fields.
 */
export function checkCharacterFields(
  form: CharacterForm,
): { ok: true; value: CharacterMetaInput } | { ok: false; errors: CharacterErrors } {
  const check: CharacterCheck = checkCharacterForm(form);
  if (check.ok) return check;
  return {
    ok: false,
    errors: {
      name: check.errors.name ? t.errName : undefined,
      level:
        check.errors.level === 'levelNotInteger'
          ? uk.forms.errLevelInteger
          : check.errors.level
            ? uk.forms.errLevelRange
            : undefined,
    },
  };
}

type Props = {
  form: CharacterForm;
  onChange: (form: CharacterForm) => void;
  errors: CharacterErrors;
  nameRef?: RefObject<HTMLInputElement | null>;
  levelRef?: RefObject<HTMLInputElement | null>;
};

/** «Ім'я», «Клас» with «Рівень», «Раса»: form 21 and the sheet's «Дані персонажа». */
export function CharacterFields({ form, onChange, errors, nameRef, levelRef }: Props) {
  const set = (key: keyof CharacterForm) => (value: string) => onChange({ ...form, [key]: value });
  return (
    <>
      <Field
        ref={nameRef}
        label={t.name}
        required
        placeholder={t.namePlaceholder}
        value={form.name}
        onValueChange={set('name')}
        maxChars={LIMITS.characterName}
        error={errors.name}
        autoComplete="off"
      />
      <div className={styles.classRow}>
        <Field
          label={t.className}
          placeholder={uk.forms.optional}
          value={form.className}
          onValueChange={set('className')}
          maxChars={LIMITS.className}
          autoComplete="off"
        />
        <Field
          ref={levelRef}
          label={t.level}
          inputMode="numeric"
          pattern="[0-9]*"
          value={form.level}
          onValueChange={set('level')}
          maxChars={3}
          counterFrom={99}
          error={errors.level}
          placeholder="1"
          autoComplete="off"
        />
      </div>
      <Field
        label={t.race}
        placeholder={uk.forms.optional}
        value={form.race}
        onValueChange={set('race')}
        maxChars={LIMITS.race}
        autoComplete="off"
      />
    </>
  );
}
