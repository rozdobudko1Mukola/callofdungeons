import { useRef, useState, type FormEvent } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import {
  CharacterFields,
  checkCharacterFields,
  formFromMeta,
  type CharacterErrors,
  type CharacterForm,
} from '../../components/CharacterFields/CharacterFields';
import { track } from '../../data/analytics';
import type { CharacterMetaInput } from '../../domain/fields';
import { uk } from '../../strings/uk';
import styles from './CharacterData.module.css';

const t = uk.sheet;

type Props = {
  meta: CharacterMetaInput;
  /** Called with checked values only when something changed. */
  onSave: (meta: CharacterMetaInput) => void;
  onClose: () => void;
};

/**
 * «Дані персонажа» (spec/sheet.md, owner's decision 13): name, class, level
 * and race with the limits and checks of form 21. The button is always on
 * and checks on press; an error keeps what was typed in the other fields.
 */
export function CharacterDataSheet({ meta, onSave, onClose }: Props) {
  const [form, setForm] = useState<CharacterForm>(() => formFromMeta(meta));
  const [errors, setErrors] = useState<CharacterErrors>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const levelRef = useRef<HTMLInputElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = checkCharacterFields(form);
    if (!check.ok) {
      setErrors(check.errors);
      track('Помилка у формі', { форма: 'Дані персонажа', поле: check.errors.name ? "Ім'я" : 'Рівень' });
      (check.errors.name ? nameRef : levelRef).current?.focus();
      return;
    }
    const next = check.value;
    const same =
      next.name === meta.name && next.className === meta.className && next.level === meta.level && next.race === meta.race;
    if (!same) onSave(next);
    onClose();
  };

  return (
    <BottomSheet title={t.characterDataTitle} onClose={onClose}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <CharacterFields form={form} onChange={setForm} errors={errors} nameRef={nameRef} levelRef={levelRef} />
        <Button type="submit" block>
          {t.characterDataSave}
        </Button>
      </form>
    </BottomSheet>
  );
}
