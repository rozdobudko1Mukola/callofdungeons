import { IconSpiral } from '@tabler/icons-react';
import { EllipsisVertical, Plus, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { CampaignShell } from '../../app/CampaignShell';
import { paths } from '../../app/paths';
import { useLayout } from '../../app/useLayout';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { toggleAppliedState } from '../../data/appliedToggle';
import { useCampaign, useCampaignAppliedStates } from '../../data/hooks';
import { useRoster, type RosterRow } from '../../data/useRoster';
import { useJustChanged } from '../../data/useJustChanged';
import { useNow } from '../../data/useNow';
import { useOnline } from '../../data/useOnline';
import { appliedOf } from '../../domain/applied';
import { hpLevel } from '../../domain/blocks';
import { DEFAULT_CONDITIONS } from '../../domain/sheet';
import { agoText, clockText, isOnlineAt, plural } from '../../domain/presence';
import type { Character } from '../../domain/types';
import { uk } from '../../strings/uk';
import { CardMenuSheet, StatesSheet } from '../Combat/CombatSheets';
import styles from './DashboardScreen.module.css';

const t = uk.dashboard;

/** 3 «Дашборд майстра», 20B empty (spec розд. 5). Read-only cards, live. */
export default function DashboardScreen() {
  const { campaignId = '' } = useParams();
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const online = useOnline();
  const layout = useLayout();
  const now = useNow();
  const campaign = useCampaign(campaignId);
  const roster = useRoster(campaignId, attempt);
  // ⚑ on the cards (72): the master's query of the campaign's applied states; from the cache offline.
  const appliedState = useCampaignAppliedStates(campaignId);
  const applied = appliedState.status === 'ready' ? appliedState.data : [];
  const retry = () => setAttempt((n) => n + 1);
  // ⋮ of a card (81): the menu, then «Стани ⚑» — the same sheet as in combat.
  const [sheet, setSheet] = useState<{ kind: 'menu' | 'states'; characterId: string } | null>(null);

  const rows = roster.kind === 'list' ? roster.rows : [];
  const live = roster.kind === 'list' && roster.live;
  // Changes count only once the server answered: the cache → server step on opening lights nothing.
  const lit = useJustChanged(
    live ? rows.map((r) => ({ id: r.character.id, changedAt: r.character.lastChangedAt?.getTime() ?? null })) : [],
  );

  // The campaign is gone on the server (deleted on another device).
  if (campaign.status === 'missing' && !campaign.fromCache) return <Navigate to={paths.campaigns} replace />;

  const title = campaign.status === 'ready' ? campaign.data.name : uk.home.campaignLoading;
  const shell = { campaignId, title, active: 'players' as const };

  if (roster.kind === 'loading') {
    return (
      <CampaignShell {...shell} sub={`${t.master} · ${t.loading}`} busy grid>
        <Skeleton count={4} height="var(--player-card-min-h)" label={t.loadingLabel} />
      </CampaignShell>
    );
  }
  if (roster.kind === 'noCopy') {
    return (
      <CampaignShell {...shell} sub={t.master}>
        <div className={styles.error}>
          <Banner kind="danger">
            <b>{t.errorTitle}</b> {t.errorText}
          </Banner>
          <Button block onClick={retry}>
            <RotateCw aria-hidden="true" />
            {t.errorRetry}
          </Button>
          <Button block variant="secondary" onClick={() => navigate(paths.campaigns)}>
            {t.toHome}
          </Button>
        </div>
      </CampaignShell>
    );
  }

  const { strip, syncedAt } = roster;
  const count = `${rows.length} ${plural(rows.length, ...uk.home.playerWords)}`;
  // Not live: online as of the last sync of this device.
  const at = live ? now : (syncedAt ?? now);
  const onlineCount = rows.filter((r) => isOnlineAt(r.member.lastSeenAt, at)).length;
  const onlineText = live || syncedAt === null ? uk.home.online(onlineCount) : uk.home.onlineAgo(onlineCount, agoText(syncedAt, now));
  const pendingCampaign = campaign.status === 'ready' && campaign.pending;

  if (rows.length === 0) {
    const offline = !online;
    const sub = [t.master, count, offline && pendingCampaign ? t.notSynced : null].filter(Boolean).join(' · ');
    return (
      <CampaignShell
        {...shell}
        sub={sub}
        banners={
          offline ? (
            <Banner kind="offline">
              <b>{t.offlineLead}</b> {t.offlineEmptyText}
            </Banner>
          ) : (
            strip === 'server' && <ServerStrip syncedAt={syncedAt} now={now} onRetry={retry} />
          )
        }
      >
        <EmptyState title={t.emptyTitle} text={offline ? t.emptyOfflineText : t.emptyText}>
          <Button
            block
            disabled={offline}
            onClick={() => navigate(paths.addCharacter.replace(':campaignId', campaignId), { state: { from: 'dashboard' } })}
          >
            <Plus aria-hidden="true" />
            {t.addCharacter}
          </Button>
        </EmptyState>
      </CampaignShell>
    );
  }

  const sub = `${t.master} · ${count}${strip === 'server' ? '' : `, ${onlineText}`}`;
  // A player removed from the campaign: the card and its menu are gone together.
  const sheetRow: RosterRow | undefined = sheet ? rows.find((r) => r.character.id === sheet.characterId) : undefined;
  const stored = campaign.status === 'ready' ? campaign.data.settings?.conditions : undefined;
  const conditionList = Array.isArray(stored) ? stored : DEFAULT_CONDITIONS;
  return (
    <CampaignShell
      {...shell}
      sub={sub}
      grid
      banners={
        strip === 'offline' ? (
          <Banner kind="offline">
            <b>{t.offlineLead}</b> {t.offlineText}
          </Banner>
        ) : (
          strip === 'server' && <ServerStrip syncedAt={syncedAt} now={now} onRetry={retry} />
        )
      }
    >
      {rows.map(({ member, character }) => (
        <PlayerCard
          key={member.id}
          campaignId={campaignId}
          character={character}
          lastSeenAt={member.lastSeenAt}
          live={live}
          at={at}
          now={now}
          syncedAt={syncedAt}
          justChanged={lit.has(character.id)}
          withText={layout !== 'phone'}
          applied={appliedOf(applied, character.id).map((a) => a.state)}
          onMenu={() => setSheet({ kind: 'menu', characterId: character.id })}
        />
      ))}
      {sheet?.kind === 'menu' && sheetRow && (
        <CardMenuSheet
          name={sheetRow.character.name}
          player
          canRemove={false}
          onStates={() => setSheet({ kind: 'states', characterId: sheetRow.character.id })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'states' && sheetRow && (
        <StatesSheet
          name={sheetRow.character.name}
          list={conditionList}
          applied={appliedOf(applied, sheetRow.character.id).map((a) => a.state)}
          onToggle={(state, on) =>
            toggleAppliedState({
              campaignId,
              masterUid: campaign.status === 'ready' ? campaign.data.masterUid : null,
              applied,
              characterId: sheetRow.character.id,
              ownerUid: sheetRow.member.uid,
              state,
              on,
            })
          }
          onClose={() => setSheet(null)}
        />
      )}
    </CampaignShell>
  );
}

function ServerStrip({ syncedAt, now, onRetry }: { syncedAt: number | null; now: number; onRetry: () => void }) {
  return (
    <Banner
      kind="danger"
      action={
        <Button variant="secondary" onClick={onRetry}>
          {t.retry}
        </Button>
      }
    >
      <b>{t.serverLead}</b> {syncedAt ? t.serverText(clockText(syncedAt, now)) : uk.home.serverText}
    </Banner>
  );
}

/**
 * PlayerCard (DESIGN_SYSTEM): name, class and level, online status; HP bar;
 * «ХП 24 / 31», «КЗ 16 · Пас. уваж. 13». The whole card opens the read-only
 * sheet (26). Grey when the player is offline or the state is not live.
 */
function PlayerCard({
  campaignId,
  character: c,
  lastSeenAt,
  live,
  at,
  now,
  syncedAt,
  justChanged,
  withText,
  applied,
  onMenu,
}: {
  campaignId: string;
  character: Character;
  lastSeenAt: Date | null;
  live: boolean;
  at: number;
  now: number;
  syncedAt: number | null;
  justChanged: boolean;
  withText: boolean;
  /** Names of the states applied to this character (⚑), in the order applied. */
  applied: string[];
  /** ⋮ (81): a separate 44 px button next to the card link, not inside it. */
  onMenu: () => void;
}) {
  const { hp, hpMax, ac, passivePerception } = c.summary;
  const bar = hpLevel(hp, hpMax);
  const dying = hp <= 0;
  const playerOnline = isOnlineAt(lastSeenAt, at);
  const grey = !live || !playerOnline;
  // The time of the last known state: the last sync for a player who was online then.
  const lastMs = playerOnline ? (syncedAt ?? now) : (lastSeenAt?.getTime() ?? null);
  const time = lastMs !== null ? clockText(lastMs, now) : null;
  const classLine = uk.home.classLevel(c.className, c.level);
  const status = !grey ? t.online : time ? t.offlineAt(time) : t.offline;
  const label = [
    c.name,
    classLine,
    grey ? [t.offline, time ? t.lastStateAt(time) : null].filter(Boolean).join(', ') : t.online,
    `${t.hp} ${hp} / ${hpMax}${dying ? ` ${t.dying}` : ''}`,
    `${t.ac} ${ac}`,
    `${t.passivePerception} ${passivePerception}`,
    ...applied.map((name) => `${name}, ${uk.combat.imposed}`),
    justChanged ? t.justChanged : null,
  ]
    .filter(Boolean)
    .join(', ')
    .replace(/, · /g, ', ');
  const cls = [styles.card, grey ? styles.off : '', justChanged ? styles.lit : ''].join(' ');
  return (
    <div className={styles.cardWrap}>
      <Link to={paths.readSheet.replace(':campaignId', campaignId).replace(':characterId', c.id)} className={cls} aria-label={label}>
        <span className={styles.top}>
          <span className={styles.name}>{c.name}</span>
          <span className={styles.class}>{classLine}</span>
          <span className={styles.status}>
            <span className={`${styles.dot} ${grey ? styles.dotOff : ''}`} aria-hidden="true" data-tip={grey ? t.offline : t.online} />
            {withText ? status : grey && time}
          </span>
        </span>
        <span className={`${styles.bar} ${styles[bar.level] ?? ''}`} role="img" aria-label={t.hpLabel(Math.round(bar.percent))}>
          <i style={{ width: `${bar.percent}%` }} />
        </span>
        <span className={styles.bottom}>
          <span>
            {t.hp} <span className={styles.value}>{`${hp} / ${hpMax}`}</span>
            {dying ? (
              <span className={styles.dying}> {t.dying}</span>
            ) : (
              justChanged && <span className={styles.changed}> {t.justChanged}</span>
            )}
          </span>
          <span>
            {t.ac} <span className={styles.value}>{ac}</span> · {t.passivePerception}{' '}
            <span className={styles.value}>{passivePerception}</span>
          </span>
        </span>
        {applied.length > 0 && (
          <span className={styles.chips} aria-hidden="true">
            {applied.map((name) => (
              <span key={name} className={styles.chip}>
                <IconSpiral stroke={1.75} aria-hidden="true" />
                <span className={styles.chipText}>{name}</span>
              </span>
            ))}
          </span>
        )}
      </Link>
      <button type="button" className={styles.more} aria-label={uk.combat.menu(c.name)} aria-haspopup="dialog" onClick={onMenu}>
        <EllipsisVertical aria-hidden="true" />
      </button>
    </div>
  );
}
