import { CloudAlert, Plus, RotateCw, TriangleAlert, WifiOff } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { SubScreenShell, useInPane } from '../../app/SubScreenShell';
import { paths } from '../../app/paths';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { ClassLevel } from '../../components/ClassLevel/ClassLevel';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { HadPlayers } from '../../components/HadPlayers/HadPlayers';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { actions } from '../../data/actions';
import { useCampaign } from '../../data/hooks';
import { useNow } from '../../data/useNow';
import { useOnline } from '../../data/useOnline';
import { closeRestoredRoster, matchRestoredRoster } from '../../data/restoredRoster';
import { useRoster, type RosterRow } from '../../data/useRoster';
import { clockText, isOnlineAt, plural } from '../../domain/presence';
import { uk } from '../../strings/uk';
import styles from './PlayersScreen.module.css';

const t = uk.players;

/**
 * 10 «Гравці кампанії» (spec розд. 4): rows of players with «Прибрати»,
 * «+ Додати персонажа за кодом» pinned at the bottom. Adding and removing
 * need the network (they read and change other people's data).
 */
export default function PlayersScreen() {
  const { campaignId = '' } = useParams();
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const online = useOnline();
  // In the right column of the settings (147): the settings show the offline strip once.
  const pane = useInPane();
  const now = useNow();
  const campaign = useCampaign(campaignId);
  const roster = useRoster(campaignId, attempt);
  const [removing, setRemoving] = useState<RosterRow | null>(null);
  const [failed, setFailed] = useState(false);
  const hadPlayers = useHadPlayers(campaignId, roster.kind === 'list' ? roster.rows : null);

  if (campaign.status === 'missing' && !campaign.fromCache) return <Navigate to={paths.campaigns} replace />;

  const toSettings = paths.campaignSettings.replace(':campaignId', campaignId);
  const toAdd = paths.addCharacter.replace(':campaignId', campaignId);
  const shell = {
    campaignId,
    title: t.title,
    active: null,
    back: { to: toSettings, label: t.back },
  };
  const addButton = (
    <Button block disabled={!online} onClick={() => navigate(toAdd)}>
      <Plus aria-hidden="true" />
      {t.add}
    </Button>
  );
  const footer = (
    <>
      {addButton}
      {!online && (
        <p className={styles.note}>
          <WifiOff aria-hidden="true" />
          {t.needsNetwork}
        </p>
      )}
    </>
  );

  if (roster.kind === 'loading') {
    return (
      <SubScreenShell {...shell} sub={uk.home.campaignLoading} busy footer={footer}>
        <Skeleton count={4} height="var(--player-row-min-h)" label={t.loadingLabel} />
      </SubScreenShell>
    );
  }
  if (roster.kind === 'noCopy') {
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

  const { rows, live, syncedAt } = roster;
  const sub = `${rows.length} ${plural(rows.length, ...uk.home.playerWords)}`;
  // The row being removed is gone (removed here or elsewhere): close the sheet.
  const open = removing && rows.some((r) => r.member.id === removing.member.id) ? removing : null;

  const remove = (row: RosterRow) => {
    setRemoving(null);
    setFailed(false);
    actions
      .removePlayer({
        campaignId,
        uid: row.member.uid,
        characterId: row.character.id,
        characterCode: row.character.characterCode,
      })
      .catch(() => setFailed(true));
  };

  return (
    <SubScreenShell
      {...shell}
      sub={sub}
      footer={footer}
      banners={
        <>
          {!online && !pane && (
            <Banner kind="offline">
              <b>{t.offlineLead}</b> {t.offlineText}
            </Banner>
          )}
          {failed && (
            <Banner kind="danger">
              {t.removeFailed}
            </Banner>
          )}
        </>
      }
    >
      {hadPlayers.names.length > 0 && <HadPlayers names={hadPlayers.names} onClose={hadPlayers.close} />}
      {rows.length === 0 ? (
        <EmptyState title={t.emptyTitle} text={t.emptyText} />
      ) : (
        <ul className={`${styles.list} ${pane ? styles.listPane : ''}`}>
          {rows.map((row) => (
            <PlayerRow
              key={row.member.id}
              row={row}
              live={live}
              now={now}
              syncedAt={syncedAt}
              canRemove={online}
              onRemove={() => setRemoving(row)}
            />
          ))}
        </ul>
      )}
      {open && <RemoveSheet row={open} online={online} onConfirm={() => remove(open)} onClose={() => setRemoving(null)} />}
    </SubScreenShell>
  );
}

/**
 * «У копії були: …» (decision 138): on the device where the campaign was
 * restored, until every name is matched by a character added here (letter
 * case ignored) or ✕ closes it. Works offline on the cached roster.
 */
function useHadPlayers(campaignId: string, rows: RosterRow[] | null) {
  const [closed, setClosed] = useState(false);
  // Matching writes only the device list and gives the same answer when repeated.
  const names = useMemo(
    () => (rows === null ? [] : matchRestoredRoster(campaignId, rows.map((r) => ({ id: r.character.id, name: r.character.name })))),
    [campaignId, rows],
  );
  const close = () => {
    closeRestoredRoster(campaignId);
    setClosed(true);
  };
  return { names: closed ? [] : names, close };
}

/** Row (DESIGN_SYSTEM PlayerRow): a tap on it opens nothing (spec розд. 4). */
function PlayerRow({
  row: { member, character: c },
  live,
  now,
  syncedAt,
  canRemove,
  onRemove,
}: {
  row: RosterRow;
  live: boolean;
  now: number;
  syncedAt: number | null;
  canRemove: boolean;
  onRemove: () => void;
}) {
  const at = live ? now : (syncedAt ?? now);
  const playerOnline = isOnlineAt(member.lastSeenAt, at);
  const grey = !live || !playerOnline;
  const lastMs = playerOnline ? (syncedAt ?? now) : (member.lastSeenAt?.getTime() ?? null);
  const time = grey && lastMs !== null ? clockText(lastMs, now) : null;
  const classLine = uk.home.classLevel(c.className, c.level);
  const d = uk.dashboard;
  const status = grey ? [d.offline, time ? d.lastStateAt(time) : null].filter(Boolean).join(', ') : d.online;
  return (
    <li className={`${styles.row} ${grey ? styles.off : ''}`} aria-label={t.rowLabel(c.name, classLine, member.displayName, status)}>
      <span className={styles.body} aria-hidden="true">
        <span className={styles.name}>{c.name}</span>
        <span className={styles.meta}>
          <span className={`${styles.dot} ${grey ? styles.dotOff : ''}`} />
          {time && <span className={styles.time}>{time} ·</span>}
          <ClassLevel className={c.className} level={c.level} />{' '}
          <span className={styles.line}>· {t.player(member.displayName)}</span>
        </span>
      </span>
      <Button variant="secondary" className={styles.remove} disabled={!canRemove} onClick={onRemove} aria-label={t.removeLabel(c.name)}>
        {t.remove}
      </Button>
    </li>
  );
}

/** «Прибрати …з кампанії?»: the character stays with the player (spec розд. 4). */
function RemoveSheet({
  row,
  online,
  onConfirm,
  onClose,
}: {
  row: RosterRow;
  online: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <BottomSheet title={t.removeTitle(row.character.name)} onClose={onClose} closeButton={false} initialFocus={cancel}>
      <div className={styles.confirm}>
        <ul className={styles.points}>
          <li>
            {t.removeStaysBefore}
            <b className={styles.player}>{row.member.displayName}</b>
            {t.removeStaysAfter}
          </li>
          {t.removePoints.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {!online && (
          <p className={styles.note}>
            <TriangleAlert aria-hidden="true" />
            {t.needsNetwork}
          </p>
        )}
        <div className={styles.buttons}>
          <Button ref={cancel} variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button variant={online ? 'dangerSolid' : 'secondary'} disabled={!online} onClick={onConfirm}>
            {t.confirmRemove}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
