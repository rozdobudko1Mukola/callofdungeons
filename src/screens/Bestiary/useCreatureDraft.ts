import { useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { draftOf, sameDraft, type Creature, type CreatureDraft } from '../../domain/bestiary';

export type OpenForm = {
  key: string;
  /** The creature being changed; none for a new one and a duplicate. */
  edited: Creature | null;
  initial: CreatureDraft;
  draft: CreatureDraft;
};

/**
 * What is typed in the creature form. The form takes its values once, when it
 * opens: a change or a removal on another device never touches them. Leaving
 * with unsaved changes asks first: ✕, «назад», the menu, another row.
 */
export function useCreatureDraft({
  formKey,
  isNew,
  source,
  known,
}: {
  /** One address of the form; `null` when no form is open. */
  formKey: string | null;
  isNew: boolean;
  /** The creature to change or to copy. */
  source: Creature | null;
  /** The list is loaded, or the form does not need it. */
  known: boolean;
}) {
  const [form, setForm] = useState<OpenForm | null>(null);
  if (formKey === null && form) setForm(null);
  if (formKey !== null && form?.key !== formKey && known && (isNew || source)) {
    const initial = draftOf(source);
    setForm({ key: formKey, edited: isNew ? null : source, initial, draft: initial });
  }
  const open = form?.key === formKey ? form : null;

  const saving = useRef(false);
  const dirty = open !== null && !sameDraft(open.initial, open.draft);
  const leaving = useBlocker(
    ({ currentLocation: a, nextLocation: b }) => dirty && !saving.current && (a.pathname !== b.pathname || a.search !== b.search),
  );
  useEffect(() => {
    saving.current = false;
  }, [formKey]);

  return {
    form: open,
    setDraft: (draft: CreatureDraft) => setForm((f) => (f ? { ...f, draft } : f)),
    /** The question about unsaved changes. */
    leaving,
    /** Saved: the next move does not ask. */
    saved: () => {
      saving.current = true;
    },
  };
}
