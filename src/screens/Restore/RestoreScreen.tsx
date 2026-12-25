import { ArrowLeft, File as FileIcon, Info, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { actions } from '../../data/actions';
import { track } from '../../data/analytics';
import { useCreate } from '../../data/createFlow';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { BACKUP_MAX_BYTES, readBackup, type RestorePlan } from '../../domain/restore';
import { uk } from '../../strings/uk';
import { ownerName } from '../NewCampaign/NewCampaignScreen';
import styles from './RestoreScreen.module.css';

const t = uk.restore;

type Picked = { name: string; size: number };
type State =
  | { kind: 'idle' }
  | { kind: 'checking'; file: Picked }
  | { kind: 'bad' | 'newer'; file: Picked }
  | { kind: 'confirm'; file: Picked; plan: RestorePlan }
  /** Confirmation cancelled: the file stays shown, nothing created. */
  | { kind: 'picked'; file: Picked };

/** State passed to «Персонажі» after creating: shows the toast there. */
export type RestoredState = { restored: true };

const pad = (n: number) => String(n).padStart(2, '0');
/** «12.12.2026, 21:40» in local time. */
export function copyDate(d: Date): string {
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 24 «Відновити з файлу» (spec розд. 10, 18): pick a backup, check it, confirm,
 * create a new character without a campaign. Works offline without a state of
 * its own (DESIGN_SYSTEM розд. 7). The file on the device is never changed.
 */
export default function RestoreScreen() {
  const session = useSession();
  const online = useOnline();
  const navigate = useNavigate();
  const create = useCreate();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const creating = useRef(false);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    // Cleared so that the same file can be picked again (a second restore).
    e.target.value = '';
    if (!f) return;
    const file = { name: f.name, size: f.size };
    setFailed(false);
    setState({ kind: 'checking', file });
    let check: ReturnType<typeof readBackup>;
    try {
      check = f.size > BACKUP_MAX_BYTES ? { ok: false, reason: 'bad' } : readBackup(await f.text());
    } catch {
      check = { ok: false, reason: 'bad' };
    }
    setState(check.ok ? { kind: 'confirm', file, plan: check.plan } : { kind: check.reason, file });
  }

  async function onCreate(plan: RestorePlan) {
    if (creating.current || session.status !== 'signedIn') return;
    creating.current = true;
    setBusy(true);
    setFailed(false);
    const uid = session.user.uid;
    const id = await create(
      { uid, kind: 'character', name: plan.meta.name, source: `${plan.meta.name} ${plan.savedAt}` },
      () =>
        actions.createCharacter({
          uid,
          ownerDisplayName: ownerName(session),
          meta: plan.meta,
          publicSheet: plan.publicSheet,
          privateSheet: plan.privateSheet,
          creatures: plan.creatures,
        }),
      online,
    );
    if (id === null) {
      // Only a refusal frees the button: after success the screen is left.
      creating.current = false;
      setBusy(false);
      setFailed(true);
      return;
    }
    track('Персонажа створено', { як: 'з копії' });
    const restored: RestoredState = { restored: true };
    navigate(paths.characters, { replace: true, state: restored });
  }

  const pickLabel = state.kind === 'bad' || state.kind === 'newer' ? t.pickOther : t.pick;
  const file = state.kind === 'idle' ? null : state.file;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Link to={paths.characters} className={styles.back} aria-label={t.back}>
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
              <span className={styles.fileSize}>{t.size(Math.max(1, Math.round(file.size / 1024)))}</span>
            </span>
          </div>
        )}
        {state.kind === 'checking' ? (
          <div className={styles.checking} role="status">
            <span className={styles.spinner} aria-hidden="true" />
            {t.checking}
          </div>
        ) : (
          <>
            {state.kind === 'bad' && <Banner kind="danger">{t.bad}</Banner>}
            {state.kind === 'newer' && <Banner kind="danger">{t.newer}</Banner>}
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
          data-testid="restore-file"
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
        <Confirm
          plan={state.plan}
          busy={busy}
          failed={failed}
          onCancel={() => !busy && setState({ kind: 'picked', file: state.file })}
          onCreate={() => onCreate(state.plan)}
        />
      )}
    </div>
  );
}

function Confirm({
  plan,
  busy,
  failed,
  onCancel,
  onCreate,
}: {
  plan: RestorePlan;
  busy: boolean;
  failed: boolean;
  onCancel: () => void;
  onCreate: () => void;
}) {
  const { meta } = plan;
  const line = [uk.home.classLevel(meta.className, meta.level), meta.race, t.copyFrom(copyDate(plan.savedAt))]
    .filter(Boolean)
    .join(' · ');
  return (
    <BottomSheet title={t.confirmTitle} onClose={onCancel} closeButton={false}>
      <div className={styles.confirm}>
        <div className={styles.found}>
          <span className={styles.foundName}>{meta.name}</span>
          <span className={styles.foundMeta}>{line}</span>
        </div>
        <ul className={styles.points}>
          {t.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {failed && <Banner kind="danger">{t.errorText}</Banner>}
        <div className={styles.buttons}>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {t.cancel}
          </Button>
          <Button onClick={onCreate} disabled={busy}>
            {busy ? uk.forms.creating : failed ? uk.forms.retry : t.create}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
