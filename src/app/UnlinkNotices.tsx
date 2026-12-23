import { Unlink } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { BottomSheet } from '../components/BottomSheet/BottomSheet';
import { Button } from '../components/Button/Button';
import { actions } from '../data/actions';
import { useCampaign, useMyCharacters } from '../data/hooks';
import { maybeDeleted, trySelfUnlink } from '../data/selfUnlink';
import { useOnline } from '../data/useOnline';
import { justAdded } from '../domain/presence';
import { diffLinked, withCampaignName, type Linked, type UnlinkNotice } from '../domain/unlink';
import type { Character } from '../domain/types';
import type { UnlinkedState } from '../screens/Characters/CharactersScreen';
import { uk } from '../strings/uk';
import { paths } from './paths';
import styles from './UnlinkNotices.module.css';

const t = uk.unlink;

/** What this device saw linked, per user. */
export const LINKED_KEY = 'cod.linked.';
/** Notices not yet confirmed with «Гаразд» (survive a reload). */
export const NOTICES_KEY = 'cod.unlinkNotices.';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

/**
 * 27 «Персонажа відв'язано» (spec розд. 18, DATA_MODEL сценарій 14): watches
 * the player's own characters on every screen; a character this device saw
 * in a campaign and now sees unlinked by the master gets one notice. Only
 * «Гаразд» closes it, then «Персонажі» with that character first (27B).
 */
export function UnlinkNotices({ uid }: { uid: string }) {
  const characters = useMyCharacters(uid);
  const navigate = useNavigate();
  const linkedKey = LINKED_KEY + uid;
  const queueKey = NOTICES_KEY + uid;
  const [linked, setLinked] = useState<Linked>(() => read(linkedKey, {}));
  const [queue, setQueue] = useState<UnlinkNotice[]>(() => read(queueKey, []));

  useEffect(() => {
    if (characters.status !== 'ready') return;
    const { next, notices } = diffLinked(read(linkedKey, {}), characters.data);
    write(linkedKey, next);
    setLinked(next);
    if (notices.length > 0) {
      const all = [...read<UnlinkNotice[]>(queueKey, []), ...notices];
      write(queueKey, all);
      setQueue(all);
    }
  }, [characters, linkedKey, queueKey]);

  // «Онлайн» at once when the master adds a character (275). Here, because this
  // component already listens to the own characters on every screen.
  const seen = useRef<{ list: Character[]; fromCache: boolean } | null>(null);
  useEffect(() => {
    if (characters.status !== 'ready') return;
    const added = justAdded(seen.current, characters.data);
    seen.current = { list: characters.data, fromCache: characters.fromCache };
    if (added) void actions.sayOnline(uid);
  }, [characters, uid]);

  const rememberName = useCallback(
    (campaignId: string, name: string) => {
      const current = read<Linked>(linkedKey, {});
      const next = withCampaignName(current, campaignId, name);
      if (next === current) return;
      write(linkedKey, next);
      setLinked(next);
    },
    [linkedKey],
  );

  const confirm = (notice: UnlinkNotice) => {
    const rest = read<UnlinkNotice[]>(queueKey, []).filter((n) => n.characterId !== notice.characterId);
    write(queueKey, rest);
    setQueue(rest);
    navigate(paths.characters, { state: { unlinked: notice.characterId } satisfies UnlinkedState });
  };

  const campaignIds = [...new Set(Object.values(linked).map((l) => l.campaignId))];
  const notice = queue[0];
  return (
    <>
      {campaignIds.map((id) => (
        <CampaignName key={id} campaignId={id} onName={rememberName} />
      ))}
      {characters.status === 'ready' &&
        characters.data.map(
          (c) => c.campaignId && <SelfUnlink key={c.id} uid={uid} characterId={c.id} campaignId={c.campaignId} />,
        )}
      {notice && <NoticeSheet key={notice.characterId} notice={notice} onOk={() => confirm(notice)} />}
    </>
  );
}

/** Keeps the campaign's name while the player can still read it. */
function CampaignName({ campaignId, onName }: { campaignId: string; onName: (id: string, name: string) => void }) {
  const campaign = useCampaign(campaignId);
  const name = campaign.status === 'ready' ? campaign.data.name : null;
  useEffect(() => {
    if (name) onName(campaignId, name);
  }, [campaignId, name, onName]);
  return null;
}

/**
 * The campaign was deleted before its players were unlinked (0.4.1, decision
 * 187): with the network, the player's app unlinks the character itself. The
 * usual notice follows from the character's change.
 */
function SelfUnlink({ uid, characterId, campaignId }: { uid: string; characterId: string; campaignId: string }) {
  const online = useOnline();
  const gone = maybeDeleted(useCampaign(campaignId));
  useEffect(() => {
    if (online && gone) void trySelfUnlink({ uid, characterId, campaignId });
  }, [online, gone, uid, characterId, campaignId]);
  return null;
}

function NoticeSheet({ notice, onOk }: { notice: UnlinkNotice; onOk: () => void }) {
  const ok = useRef<HTMLButtonElement>(null);
  const { characterName: name, campaignName: campaign } = notice;
  const title =
    notice.reason === 'campaignDeleted'
      ? t.deletedTitle(campaign)
      : notice.reason === 'replaced'
        ? t.replacedTitle(name, campaign)
        : t.removedTitle(campaign);
  const text =
    notice.reason === 'campaignDeleted'
      ? t.deletedText(name)
      : notice.reason === 'replaced'
        ? t.replacedText(name)
        : t.removedText(name);
  return (
    <BottomSheet title={title} onClose={onOk} modal icon={<Unlink />} initialFocus={ok}>
      <div className={styles.body}>
        <p className={styles.text}>{text}</p>
        <Button ref={ok} block onClick={onOk}>
          {t.ok}
        </Button>
      </div>
    </BottomSheet>
  );
}
