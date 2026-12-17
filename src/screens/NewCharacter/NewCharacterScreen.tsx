import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { FormScreen, InfoBox } from '../../components/FormScreen/FormScreen';
import { actions } from '../../data/actions';
import { runCreate } from '../../data/createFlow';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { checkCharacterForm, LIMITS } from '../../domain/fields';
import { uk } from '../../strings/uk';
import { ownerName } from '../NewCampaign/NewCampaignScreen';
import styles from './NewCharacterScreen.module.css';

const t = uk.newCharacter;

/**
 * 21 «Новий персонаж» (spec розд. 16): only the name is required; the sheet
 * starts with the four system blocks at 0 and opens in «Збірка». Works offline.
 */
export default function NewCharacterScreen() {
  const session = useSession();
  const online = useOnline();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', className: '', level: '', race: '' });
  const [errors, setErrors] = useState<{ name?: string; level?: string }>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const levelRef = useRef<HTMLInputElement>(null);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || session.status !== 'signedIn') return;
    const check = checkCharacterForm(form);
    if (!check.ok) {
      const next = {
        name: check.errors.name ? t.errName : undefined,
        level:
          check.errors.level === 'levelNotInteger'
            ? uk.forms.errLevelInteger
            : check.errors.level
              ? uk.forms.errLevelRange
              : undefined,
      };
      setErrors(next);
      (next.name ? nameRef : levelRef).current?.focus();
      return;
    }
    setErrors({});
    setFailed(false);
    setBusy(true);
    const uid = session.user.uid;
    const created = actions.createCharacter({ uid, ownerDisplayName: ownerName(session), meta: check.value });
    const outcome = await runCreate(
      created.committed,
      { uid, kind: 'character', path: `characters/${created.id}`, name: check.value.name },
      online,
    );
    setBusy(false);
    if (outcome === 'refused') {
      setFailed(true);
      return;
    }
    navigate(paths.sheet.replace(':characterId', created.id), { replace: true, state: { mode: 'build' } });
  }

  return (
    <FormScreen
      title={t.title}
      closeTo={paths.characters}
      onSubmit={onSubmit}
      banner={
        !online && (
          <Banner kind="offline">
            <b>{t.offlineLead}</b> {t.offlineText}
          </Banner>
        )
      }
      footer={
        <>
          {failed && (
            <Banner kind="danger">
              <b>{t.errorLead}</b> {t.errorText}
            </Banner>
          )}
          <Button type="submit" block disabled={busy}>
            {busy ? uk.forms.creating : failed ? uk.forms.retry : t.submit}
          </Button>
        </>
      }
    >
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
      <p className={styles.hint}>{t.cardHint}</p>
      <InfoBox>{t.info}</InfoBox>
    </FormScreen>
  );
}
