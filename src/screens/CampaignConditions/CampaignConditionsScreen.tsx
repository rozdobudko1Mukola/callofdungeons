import { CloudAlert, Pencil, Plus, RotateCw, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { SubScreenShell, useInPane } from '../../app/SubScreenShell';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Field } from '../../components/Field/Field';
import { TextAreaField } from '../../components/Field/TextAreaField';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { actions } from '../../data/actions';
import { track } from '../../data/analytics';
import { useCampaign } from '../../data/hooks';
import { useDocView } from '../../data/listView';
import { useOnline } from '../../data/useOnline';
import {
  CONDITION_DESCRIPTION_MAX,
  checkListName,
  conditionList,
  editableNames,
  listFull,
  removeListCondition,
  saveListCondition,
  type ConditionList,
} from '../../domain/campaignConditions';
import { CONDITION_NAME_MAX } from '../../domain/conditions';
import { uk } from '../../strings/uk';
import styles from './CampaignConditionsScreen.module.css';

const t = uk.conditionsList;

/** The state in the sheet: a new one (`name` null) or one being changed. */
type Editing = { name: string | null };

/**
 * «Стани» of the campaign settings (spec/campaign.md «Список станів
 * кампанії», pattern of schema 29): names with ✎ and ✕, «+ Додати стан» at
 * the bottom, a sheet with «Назва» and «Опис». Only the master opens it (the
 * settings are the master's). Works offline: the write waits in the queue; a
 * write the server refuses later shows the error strip. ✕ removes at once,
 * as rows of a «Список» in «Збірка»: the list is the master's own and is
 * typed again in a moment.
 */
export default function CampaignConditionsScreen() {
  const { campaignId = '' } = useParams();
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const online = useOnline();
  // In the right column of the settings (147): the settings show the offline strip once.
  const pane = useInPane();
  const campaign = useDocView(useCampaign(campaignId, attempt));
  const [editing, setEditing] = useState<Editing | null>(null);
  const [failed, setFailed] = useState(false);

  const toSettings = paths.campaignSettings.replace(':campaignId', campaignId);
  const shell = { campaignId, title: t.title, active: null, back: { to: toSettings, label: t.back } };

  if (campaign.kind === 'missing') return <Navigate to={paths.campaigns} replace />;
  if (campaign.kind === 'loading') {
    return (
      <SubScreenShell {...shell} sub={uk.home.campaignLoading} busy>
        <Skeleton count={6} height="var(--tap-min)" label={t.loadingLabel} />
      </SubScreenShell>
    );
  }
  if (campaign.kind === 'noCopy') {
    return (
      <SubScreenShell {...shell} sub={null}>
        <div className={styles.error} role="alert">
          <CloudAlert className={styles.errorIcon} aria-hidden="true" />
          <h2 className={styles.errorTitle}>{t.errorTitle}</h2>
          <p className={styles.errorText}>{t.errorText}</p>
          <Button block onClick={() => setAttempt((n) => n + 1)}>
            <RotateCw aria-hidden="true" />
            {t.errorRetry}
          </Button>
          {!pane && (
            <Button block variant="secondary" onClick={() => navigate(toSettings)}>
              {t.back}
            </Button>
          )}
        </div>
      </SubScreenShell>
    );
  }

  const list = conditionList(campaign.data.settings);
  const names = editableNames(list);
  const full = listFull(list);
  const write = (next: ConditionList) => {
    setFailed(false);
    actions.updateConditionList(campaignId, next).catch(() => setFailed(true));
  };

  const footer = (
    <>
      <Button block disabled={full} aria-describedby={full ? 'conditions-list-limit' : undefined} onClick={() => setEditing({ name: null })}>
        <Plus aria-hidden="true" />
        {t.add.replace('+ ', '')}
      </Button>
      {full && (
        <p id="conditions-list-limit" className={styles.note}>
          {t.limit}
        </p>
      )}
    </>
  );

  return (
    <SubScreenShell
      {...shell}
      sub={pane ? t.paneSub(names.length) : campaign.data.name}
      footer={footer}
      banners={
        <>
          {!online && !pane && (
            <Banner kind="offline">
              <b>{t.offlineLead}</b> {t.offlineText}
            </Banner>
          )}
          {failed && <Banner kind="danger">{t.failed}</Banner>}
        </>
      }
    >
      {names.length === 0 ? (
        <EmptyState title={t.emptyTitle} text={t.emptyText} />
      ) : (
        <ul className={`${styles.list} ${pane ? styles.listPane : ''}`}>
          {names.map((name) => (
            <li key={name} className={styles.row}>
              <span className={styles.body}>
                <span className={styles.name}>{name}</span>
                {list.descriptions[name] && <span className={styles.meta}>{t.hasDescription}</span>}
              </span>
              <button
                type="button"
                className={styles.icon}
                aria-label={t.edit(name)}
                aria-haspopup="dialog"
                data-tip={t.edit(name)}
                onClick={() => setEditing({ name })}
                data-icon
              >
                <Pencil aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.icon}
                aria-label={t.remove(name)}
                data-tip={t.remove(name)}
                onClick={() => write(removeListCondition(list, name))}
                data-icon
              >
                <X aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (editing.name === null || list.conditions.includes(editing.name)) && (
        <ConditionSheet
          list={list}
          editing={editing.name}
          onSave={(next) => {
            write(next);
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </SubScreenShell>
  );
}

/** ✎ / «+ Додати стан»: «Назва» and «Опис», «Зберегти»; a wrong name keeps the typed description. */
function ConditionSheet({
  list,
  editing,
  onSave,
  onClose,
}: {
  list: ConditionList;
  editing: string | null;
  onSave: (next: ConditionList) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(editing ?? '');
  const stored = editing ? (list.descriptions[editing] ?? '') : '';
  const [description, setDescription] = useState(stored);
  // Until typed in, «Опис» follows the stored one: a write just made, or one from
  // another device, may reach the screen a moment after the sheet opens.
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current) setDescription(stored);
  }, [stored]);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = checkListName(list, name, editing);
    if (!check.ok) {
      track('Помилка у формі', { форма: 'Стан кампанії', поле: 'Назва' });
      setError(check.reason === 'empty' ? t.errEmpty : check.reason === 'repeat' ? t.errRepeat : t.errExhaustion);
      field.current?.focus();
      return;
    }
    // A full list: a new one cannot be added (the button is off; a list filled on another device meanwhile).
    if (editing === null && listFull(list)) {
      track('Помилка у формі', { форма: 'Стан кампанії', поле: 'Інше' });
      setError(t.limit);
      return;
    }
    onSave(saveListCondition(list, editing, check.name, description));
  };

  return (
    <BottomSheet title={editing ?? t.sheetNew} onClose={onClose}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <Field
          ref={field}
          label={t.name}
          required
          placeholder={t.namePlaceholder}
          value={name}
          maxChars={CONDITION_NAME_MAX}
          counterFrom={CONDITION_NAME_MAX - 5}
          error={error}
          autoComplete="off"
          onValueChange={(v) => {
            setName(v);
            setError(null);
          }}
        />
        <TextAreaField
          label={t.description}
          placeholder={t.descriptionPlaceholder}
          value={description}
          maxChars={CONDITION_DESCRIPTION_MAX}
          onValueChange={(v) => {
            typed.current = true;
            setDescription(v);
          }}
        />
        <Button type="submit" block>
          {t.save}
        </Button>
      </form>
    </BottomSheet>
  );
}
