import { ArrowLeft, File as FileIcon, Info, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { actions } from '../../data/actions';
import { track } from '../../data/analytics';
import { useBestiary } from '../../data/bestiary';
import { useCreate } from '../../data/createFlow';
import { rememberRestoredRoster } from '../../data/restoredRoster';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { CAMPAIGN_BACKUP_MAX_BYTES, readCampaignBackup, type CampaignRestorePlan } from '../../domain/campaignBackup';
import { plural } from '../../domain/presence';
import { uk } from '../../strings/uk';
import { ownerName } from '../NewCampaign/NewCampaignScreen';
import { copyDate } from '../Restore/RestoreScreen';
import styles from '../Restore/RestoreScreen.module.css';

const t = uk.campaignBackup;

type Picked = { name: string; size: number };
type State =
  | { kind: 'idle' }
  | { kind: 'checking'; file: Picked }
  | { kind: 'bad' | 'newer' | 'character'; file: Picked }
  | { kind: 'confirm'; file: Picked; plan: CampaignRestorePlan }
  | { kind: 'picked'; file: Picked };

function creaturesPoint(missing: number, settled: boolean): string {
  if (!settled) return t.creaturesUnknown;
  return missing === 0 ? t.creaturesNone : t.creaturesAdded(missing, plural(missing, ...uk.bestiary.creatureWords));
}

/** State passed to «Кампанії» after creating: shows the toast there. */
export type RestoredCampaignState = { restoredCampaign: true };

/**
 * «Відновити кампанію з файлу» (spec/profile-backup.md, decision 131), as the
 * character restore (схема 24): pick, check, confirm, create a NEW campaign in
 * one batch. Works offline like creating a campaign. The file is never changed.
 */
export default function RestoreCampaignScreen() {
  const session = useSession();
  const online = useOnline();
  const navigate = useNavigate();
  const create = useCreate();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const creating = useRef(false);
  const { view: bestiary, settled, retry } = useBestiary();
  /** Pressed «Створити» while the bestiary is unknown: nothing is written (199). */
  const [unknown, setUnknown] = useState(false);
  const has = new Set(bestiary.kind === 'list' ? bestiary.data.map((c) => c.id) : []);
  const missing = (plan: CampaignRestorePlan) => plan.creatures.filter((c) => !has.has(c.id));

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const file = { name: f.name, size: f.size };
    setFailed(false);
    setUnknown(false);
    setState({ kind: 'checking', file });
    let check: ReturnType<typeof readCampaignBackup>;
    try {
      check = f.size > CAMPAIGN_BACKUP_MAX_BYTES ? { ok: false, reason: 'bad' } : readCampaignBackup(await f.text());
    } catch {
      check = { ok: false, reason: 'bad' };
    }
    setState(check.ok ? { kind: 'confirm', file, plan: check.plan } : { kind: check.reason, file });
  }

  async function onCreate(plan: CampaignRestorePlan) {
    if (creating.current || session.status !== 'signedIn') return;
    const withBestiary = plan.creatures.length > 0;
    if (withBestiary && !settled) {
      setUnknown(true);
      if (bestiary.kind === 'noCopy') retry();
      return;
    }
    setUnknown(false);
    creating.current = true;
    setBusy(true);
    setFailed(false);
    const uid = session.user.uid;
    const id = await create(
      { uid, kind: 'campaign', name: plan.name, source: `${plan.name} ${plan.savedAt}` },
      () => {
        const created = actions.createCampaignFromBackup({ uid, displayName: ownerName(session), plan, creatures: withBestiary ? missing(plan) : undefined });
        rememberRestoredRoster(created.id, plan.roster);
        return created;
      },
      online,
    );
    if (id === null) {
      creating.current = false;
      setBusy(false);
      setFailed(true);
      return;
    }
    track('Кампанію створено', { як: 'з копії' });
    const restored: RestoredCampaignState = { restoredCampaign: true };
    navigate(paths.campaigns, { replace: true, state: restored });
  }

  const pickLabel = state.kind === 'bad' || state.kind === 'newer' || state.kind === 'character' ? uk.restore.pickOther : uk.restore.pick;
  const file = state.kind === 'idle' ? null : state.file;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Link to={paths.campaigns} className={styles.back} aria-label={t.back}>
          <ArrowLeft aria-hidden="true" />
        </Link>
        <h1 className={styles.title}>{t.title}</h1>
      </header>
      <main className={styles.main}>
        {state.kind === 'idle' && <p className={styles.lead}>{t.lead}</p>}
        {file && (
          <div className={styles.file}>
            <FileIcon aria-hidden="true" />
            <span className={styles.fileText}>
              <span className={styles.fileName}>{file.name}</span>
              <span className={styles.fileSize}>{uk.restore.size(Math.max(1, Math.round(file.size / 1024)))}</span>
            </span>
          </div>
        )}
        {state.kind === 'checking' ? (
          <div className={styles.checking} role="status">
            <span className={styles.spinner} aria-hidden="true" />
            {uk.restore.checking}
          </div>
        ) : (
          <>
            {state.kind === 'bad' && <Banner kind="danger">{t.bad}</Banner>}
            {state.kind === 'newer' && <Banner kind="danger">{t.newer}</Banner>}
            {state.kind === 'character' && <Banner kind="danger">{t.character}</Banner>}
            <div className={styles.info}>
              <Info aria-hidden="true" />
              <span>
                {t.infoBefore}
                <b>{t.infoBold}</b>
                {t.infoAfter}
              </span>
            </div>
          </>
        )}
      </main>
      <div className={styles.pinned}>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className={styles.input}
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFile}
          data-testid="restore-campaign-file"
        />
        <Button
          block
          variant={state.kind === 'checking' ? 'secondary' : 'primary'}
          disabled={state.kind === 'checking'}
          onClick={() => input.current?.click()}
        >
          {state.kind !== 'checking' && <Upload aria-hidden="true" />}
          {pickLabel}
        </Button>
      </div>
      {state.kind === 'confirm' && (
        <BottomSheet title={t.confirmTitle} onClose={() => !busy && setState({ kind: 'picked', file: state.file })} closeButton={false}>
          <div className={styles.confirm}>
            <div className={styles.found}>
              <span className={styles.foundName}>{state.plan.name}</span>
              <span className={styles.foundMeta}>{uk.restore.copyFrom(copyDate(state.plan.savedAt))}</span>
            </div>
            <ul className={styles.points}>
              {t.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
              {state.plan.creatures.length > 0 && <li>{creaturesPoint(missing(state.plan).length, settled)}</li>}
            </ul>
            {unknown && !settled && <Banner kind="danger">{bestiary.kind === 'noCopy' ? t.restoreNeedsNetwork : t.restoreLoading}</Banner>}
            {failed && <Banner kind="danger">{t.errorText}</Banner>}
            <div className={styles.buttons}>
              <Button variant="secondary" onClick={() => setState({ kind: 'picked', file: state.file })} disabled={busy}>
                {t.cancel}
              </Button>
              <Button onClick={() => onCreate(state.plan)} disabled={busy}>
                {busy ? uk.forms.creating : failed ? uk.forms.retry : t.create}
              </Button>
            </div>
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
