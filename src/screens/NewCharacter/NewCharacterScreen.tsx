import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import {
  CharacterFields,
  checkCharacterFields,
  type CharacterErrors,
  type CharacterForm,
} from '../../components/CharacterFields/CharacterFields';
import { FormScreen, InfoBox } from '../../components/FormScreen/FormScreen';
import { actions } from '../../data/actions';
import { track } from '../../data/analytics';
import { useCreate } from '../../data/createFlow';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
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
  const create = useCreate();
  const [form, setForm] = useState<CharacterForm>({ name: '', className: '', level: '', race: '' });
  const [errors, setErrors] = useState<CharacterErrors>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const levelRef = useRef<HTMLInputElement>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || session.status !== 'signedIn') return;
    const check = checkCharacterFields(form);
    if (!check.ok) {
      setErrors(check.errors);
      track('Помилка у формі', { форма: 'Новий персонаж', поле: check.errors.name ? "Ім'я" : 'Рівень' });
      (check.errors.name ? nameRef : levelRef).current?.focus();
      return;
    }
    setErrors({});
    setFailed(false);
    setBusy(true);
    const uid = session.user.uid;
    const id = await create(
      { uid, kind: 'character', name: check.value.name },
      () => actions.createCharacter({ uid, ownerDisplayName: ownerName(session), meta: check.value }),
      online,
    );
    setBusy(false);
    if (id === null) {
      setFailed(true);
      return;
    }
    track('Персонажа створено', { як: 'порожній' });
    navigate(paths.sheet.replace(':characterId', id), { replace: true, state: { mode: 'build' } });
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
      <CharacterFields form={form} onChange={setForm} errors={errors} nameRef={nameRef} levelRef={levelRef} />
      <p className={styles.hint}>{t.cardHint}</p>
      <InfoBox>{t.info}</InfoBox>
    </FormScreen>
  );
}
