import { Check, ChevronRight, CloudAlert, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { CampaignShell, type CampaignShellProps } from '../../app/CampaignShell';
import { PaneContext } from '../../app/SubScreenShell';
import { useLayout } from '../../app/useLayout';
import { paths } from '../../app/paths';
import { useSession } from '../../data/session';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { Field } from '../../components/Field/Field';
import { Segmented } from '../../components/Segmented/Segmented';
import { forgetRestoredRoster } from '../../data/restoredRoster';
import { actions } from '../../data/actions';
import { useCampaign, useCampaignMembers } from '../../data/hooks';
import { useDocView } from '../../data/listView';
import { useOnline } from '../../data/useOnline';
import { conditionList, editableNames } from '../../domain/campaignConditions';
import { LIMITS, normalizeText } from '../../domain/fields';
import type { DistanceUnit, WeightUnit } from '../../domain/types';
import { uk } from '../../strings/uk';
import { DeleteCampaignSheet } from './DeleteCampaignSheet';
import { SaveCampaignCopy } from './SaveCampaignCopy';
import PlayersScreen from '../Players/PlayersScreen';
import CampaignConditionsScreen from '../CampaignConditions/CampaignConditionsScreen';
import styles from './CampaignSettingsScreen.module.css';

const t = uk.campaignSettings;

/** The sub-screen open in the right column on a landscape tablet and desktop (147). */
export type SettingsPane = 'players' | 'conditions';

/**
 * 4 «Налаштування кампанії» (spec розд. 4): name saved on blur, units,
 * grey rows of later versions, the delete button with 28C (no heading, decision 111). Works offline,
 * except deleting the campaign. On a landscape tablet and desktop (decision 147)
 * two columns: the settings on the left (400 px), the open sub-screen on the
 * right — «Гравці кампанії» by default or «Стани»; each column has its own
 * loading, error and empty states.
 */
export default function CampaignSettingsScreen({ pane = 'players' }: { pane?: SettingsPane }) {
  const { campaignId = '' } = useParams();
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const online = useOnline();
  const session = useSession();
  const campaignState = useCampaign(campaignId, attempt);
  const campaign = useDocView(campaignState);
  const members = useCampaignMembers(campaignId);
  const [confirm, setConfirm] = useState(false);
  // Set once the delete has started: the campaign vanishing then is expected.
  const [deleted, setDeleted] = useState(false);

  const split = useLayout() === 'landscape';
  const shell = { campaignId, title: t.title, active: 'campaign' as const, split };
  const toPlayers = paths.dashboard.replace(':campaignId', campaignId);
  // One frame for every state of the left column; the right one keeps its own states.
  const frame = (props: Omit<CampaignShellProps, keyof typeof shell | 'children'>, left: ReactNode) => (
    <CampaignShell {...shell} {...props}>
      {split ? (
        <>
          <div className={styles.left}>{left}</div>
          <div className={styles.right}>
            <PaneContext.Provider value={true}>
              {pane === 'conditions' ? <CampaignConditionsScreen /> : <PlayersScreen />}
            </PaneContext.Provider>
          </div>
        </>
      ) : (
        left
      )}
    </CampaignShell>
  );
  // The row of the open sub-screen is lit (aria-current); a tap swaps the right column.
  const current = (which: SettingsPane) =>
    split ? { 'aria-current': pane === which ? ('page' as const) : undefined, replace: true } : {};
  const rowClass = (which: SettingsPane) => `${styles.row} ${split && pane === which ? styles.rowCurrent : ''}`;

  if (deleted || campaign.kind === 'missing') return <Navigate to={paths.campaigns} replace />;
  if (campaign.kind === 'loading') {
    return frame(
      { sub: uk.home.campaignLoading, busy: true },
        <div className={styles.skeleton} role="status" aria-busy="true">
          <span className="visually-hidden">{t.loadingLabel}</span>
          {['general', 'units', 'lists'].map((k) => (
            <div key={k} className={styles.section} aria-hidden="true">
              <div className={styles.sklTitle} />
              <div className={`${styles.sklGroup} ${styles[k]}`} />
            </div>
          ))}
          <div className={`${styles.section} ${styles.bottom}`} aria-hidden="true">
            <div className={styles.sklTitle} />
            <div className={styles.sklButton} />
          </div>
        </div>,
    );
  }
  if (campaign.kind === 'noCopy') {
    return frame(
      { sub: '' },
        <div className={styles.error} role="alert">
          <CloudAlert className={styles.errorIcon} aria-hidden="true" />
          <h2 className={styles.errorTitle}>{t.errorTitle}</h2>
          <p className={styles.errorText}>{t.errorText}</p>
          <Button block onClick={() => setAttempt((n) => n + 1)}>
            <RotateCw aria-hidden="true" />
            {t.errorRetry}
          </Button>
          <Button block variant="secondary" onClick={() => navigate(toPlayers)}>
            {t.toPlayers}
          </Button>
        </div>,
    );
  }

  const data = campaign.data;
  const players =
    members.status === 'ready' ? members.data.filter((m) => m.role === 'player' && m.characterId).length : null;
  const conditionCount = editableNames(conditionList(data.settings)).length;
  const setDistance = (u: DistanceUnit) => {
    if (u !== data.settings.distanceUnit) actions.updateCampaign(campaignId, { distanceUnit: u }).catch(() => undefined);
  };
  const setWeight = (u: WeightUnit) => {
    if (u !== data.settings.weightUnit) actions.updateCampaign(campaignId, { weightUnit: u }).catch(() => undefined);
  };

  return frame(
    {
      sub: data.name,
      banners: !online && (
        <Banner kind="offline">
          <b>{t.offlineLead}</b> {t.offlineText}
        </Banner>
      ),
    },
    <>
      <div className={styles.page}>
        <section className={styles.section} aria-labelledby="cs-general">
          <h2 id="cs-general" className={styles.sectionTitle}>
            {t.general}
          </h2>
          <div className={styles.group}>
            <NameField campaignId={campaignId} name={data.name} online={online} />
            <Link
              to={paths.players.replace(':campaignId', campaignId)}
              {...current('players')}
              className={rowClass('players')}
              aria-label={players === null ? t.players : t.playersLabel(players)}
            >
              <span className={styles.rowLabel}>{t.players}</span>
              {players !== null && <span className={styles.rowValue}>{players}</span>}
              <ChevronRight className={styles.chevron} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="cs-units">
          <h2 id="cs-units" className={styles.sectionTitle}>
            {t.units}
          </h2>
          <div className={styles.group}>
            <div className={styles.row}>
              <span className={styles.rowLabel} aria-hidden="true">
                {t.distance}
              </span>
              <Segmented
                label={t.distance}
                options={[
                  { value: 'm', label: t.meters },
                  { value: 'ft', label: t.feet },
                ]}
                value={data.settings.distanceUnit}
                onChange={setDistance}
              />
            </div>
            <div className={styles.row}>
              <span className={styles.rowLabel} aria-hidden="true">
                {t.weight}
              </span>
              <Segmented
                label={t.weight}
                options={[
                  { value: 'kg', label: t.kg },
                  { value: 'lb', label: t.lb },
                ]}
                value={data.settings.weightUnit}
                onChange={setWeight}
              />
            </div>
          </div>
          <p className={styles.hint}>{t.unitsHint}</p>
        </section>

        <section className={styles.section} aria-labelledby="cs-lists">
          <h2 id="cs-lists" className={styles.sectionTitle}>
            {t.lists}
          </h2>
          <div className={styles.group}>
            <Link
              to={paths.campaignConditions.replace(':campaignId', campaignId)}
              {...current('conditions')}
              className={rowClass('conditions')}
              aria-label={t.conditionsLabel(conditionCount)}
            >
              <span className={styles.rowLabel}>{t.conditions}</span>
              <span className={styles.rowValue}>{conditionCount}</span>
              <ChevronRight className={styles.chevron} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <div className={`${styles.section} ${styles.bottom}`}>
          <SaveCampaignCopy
            campaignId={campaignId}
            name={data.name}
            distanceUnit={data.settings.distanceUnit}
            weightUnit={data.settings.weightUnit}
            conditions={conditionList(data.settings)}
          />
        </div>
        <div className={styles.section}>
          <Button block variant="danger" onClick={() => setConfirm(true)}>
            {t.deleteCampaign}
          </Button>
          <p className={styles.hint}>{t.deleteHint}</p>
        </div>
      </div>
      {confirm && session.status === 'signedIn' && (
        <DeleteCampaignSheet
          name={data.name}
          online={online}
          onDelete={() => actions.deleteCampaign(campaignId, session.user.uid)}
          onDeleted={() => {
            // Device data of the campaign goes with it (decision 138).
            forgetRestoredRoster(campaignId);
            setDeleted(true);
          }}
          onClose={() => setConfirm(false)}
        />
      )}
    </>,
  );
}

/**
 * «Назва»: saved when the field loses focus (spec розд. 4). Empty or only
 * spaces is not saved: the previous name stays and the error names it.
 */
function NameField({ campaignId, name, online }: { campaignId: string; name: string; online: boolean }) {
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const editing = useRef(false);
  // A change from another device shows up unless the master is typing here.
  useEffect(() => {
    if (!editing.current && error === null) setDraft(name);
  }, [name, error]);

  const save = () => {
    editing.current = false;
    const value = normalizeText(draft, LIMITS.campaignName);
    if (value === '') {
      setError(t.nameEmpty(name));
      return;
    }
    setError(null);
    setDraft(value);
    if (value !== name) actions.updateCampaign(campaignId, { name: value }).catch(() => undefined);
  };

  return (
    <div className={styles.nameRow}>
      <Field
        label={t.name}
        required
        value={draft}
        onValueChange={(v) => {
          setDraft(v);
          if (error && v.trim() !== '') setError(null);
        }}
        onFocus={() => {
          editing.current = true;
        }}
        onBlur={save}
        placeholder={t.namePlaceholder}
        maxChars={LIMITS.campaignName}
        error={error}
        autoComplete="off"
      />
      {!error && online && (
        <p className={styles.autosave}>
          <Check aria-hidden="true" />
          {t.autosave}
        </p>
      )}
    </div>
  );
}
