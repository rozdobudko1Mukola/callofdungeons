import { Users } from 'lucide-react';
import { useEffect } from 'react';
import { paths } from '../../app/paths';
import { Card } from '../../components/Card/Card';
import { useCampaign, useCampaignMembers, useCharacter } from '../../data/hooks';
import { useNow } from '../../data/useNow';
import { MEMBERS_SYNCED_AT } from '../../data/useRoster';
import { agoText, isOnlineAt, plural } from '../../domain/presence';
import type { Membership } from '../../domain/types';
import { uk } from '../../strings/uk';
import styles from './CampaignsScreen.module.css';

const t = uk.home;
const SYNCED_AT = MEMBERS_SYNCED_AT;

export function CampaignCard({ membership, offline }: { membership: Membership; offline: boolean }) {
  const campaign = useCampaign(membership.campaignId);
  if (campaign.status === 'missing' && !campaign.fromCache) return null;
  const name = campaign.status === 'ready' ? campaign.data.name : t.campaignLoading;
  return membership.role === 'master' ? (
    <MasterCard membership={membership} name={name} offline={offline} />
  ) : (
    <PlayerCard membership={membership} name={name} />
  );
}

function MasterCard({ membership, name, offline }: { membership: Membership; name: string; offline: boolean }) {
  const members = useCampaignMembers(membership.campaignId);
  const now = useNow();
  const key = SYNCED_AT + membership.campaignId;
  const live = members.status === 'ready' && !members.fromCache && !offline;

  useEffect(() => {
    if (live) localStorage.setItem(key, String(Date.now()));
  }, [live, key, members]);

  const players = members.status === 'ready' ? members.data.filter((m) => m.role === 'player') : [];
  const count = `${players.length} ${plural(players.length, ...t.playerWords)}`;
  // Offline: the last known count, as of the last sync of this device.
  const syncedAt = Number(localStorage.getItem(key)) || null;
  const at = live ? now : (syncedAt ?? now);
  const online = players.filter((p) => isOnlineAt(p.lastSeenAt, at)).length;
  const onlineText = live || syncedAt === null ? t.online(online) : t.onlineAgo(online, agoText(syncedAt, now));

  const line = (
    <>
      <Users aria-hidden="true" />
      <span>{count}</span>
      {players.length > 0 && (
        <>
          <span aria-hidden="true">·</span>
          <span className={`${styles.dot} ${live && online > 0 ? '' : styles.dotOff}`} aria-hidden="true" />
          <span>{onlineText}</span>
        </>
      )}
    </>
  );
  const label = [name, t.master, count, players.length > 0 ? onlineText : null].filter(Boolean).join(', ');
  return (
    <Card
      to={paths.dashboard.replace(':campaignId', membership.campaignId)}
      title={name}
      tag={{ text: t.master, accent: true }}
      lines={[line]}
      label={label}
    />
  );
}

function PlayerCard({ membership, name }: { membership: Membership; name: string }) {
  const character = useCharacter(membership.characterId);
  const c = character.status === 'ready' ? character.data : null;
  const text = c ? t.yourCharacter(`${c.name}, ${t.classLevel(c.className, c.level)}`) : t.noCharacterYet;
  const to = membership.characterId ? paths.sheet.replace(':characterId', membership.characterId) : paths.campaigns;
  return <Card to={to} title={name} tag={{ text: t.player }} lines={[text]} label={`${name}, ${t.player}, ${text}`} />;
}
