import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { FormScreen, InfoBox } from '../../components/FormScreen/FormScreen';
import { actions } from '../../data/actions';
import { track } from '../../data/analytics';
import { useCreate } from '../../data/createFlow';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { checkCampaignForm, LIMITS } from '../../domain/fields';
import { normalizeDisplayName } from '../../domain/text';
import { uk } from '../../strings/uk';

const t = uk.newCampaign;

/** Name written into the master membership (rules need 1–40 characters). */
export function ownerName(session: ReturnType<typeof useSession>): string {
  if (session.status !== 'signedIn') return '';
  if (session.profile.status === 'ready') return session.profile.profile.displayName;
  return normalizeDisplayName(session.user.providerName ?? session.user.email?.split('@')[0]);
}

/** 20 «Нова кампанія» (spec розд. 16 «Форми створення»). Works offline. */
export default function NewCampaignScreen() {
  const session = useSession();
  const online = useOnline();
  const navigate = useNavigate();
  const create = useCreate();
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || session.status !== 'signedIn') return;
    const check = checkCampaignForm({ name });
    if (!check.ok) {
      setNameError(t.errName);
      track('Помилка у формі', { форма: 'Нова кампанія', поле: 'Назва' });
      inputRef.current?.focus();
      return;
    }
    setNameError(null);
    setFailed(false);
    setBusy(true);
    const uid = session.user.uid;
    // The first campaign since 0.5 brings the example creatures (216). A profile
    // not on this device yet: the next campaign brings them.
    const { profile } = session;
    const examples = profile.status === 'ready' && !profile.profile.examplesAdded;
    const id = await create(
      { uid, kind: 'campaign', name: check.value.name },
      () => actions.createCampaign({ uid, displayName: ownerName(session), name: check.value.name, examples }),
      online,
    );
    setBusy(false);
    if (id === null) {
      setFailed(true);
      return;
    }
    track('Кампанію створено', { як: 'нова' });
    // After creation the empty dashboard opens (spec розд. 16, 20B).
    navigate(paths.dashboard.replace(':campaignId', id), { replace: true });
  }

  return (
    <FormScreen
      title={t.title}
      closeTo={paths.campaigns}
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
        ref={inputRef}
        label={t.name}
        required
        placeholder={t.namePlaceholder}
        value={name}
        onValueChange={setName}
        maxChars={LIMITS.campaignName}
        error={nameError}
        autoComplete="off"
      />
      <InfoBox>{t.units}</InfoBox>
    </FormScreen>
  );
}
