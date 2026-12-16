import { Map as MapIcon, Plus, Upload } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { HomeShell } from '../../app/HomeShell';
import { paths } from '../../app/paths';
import { Button } from '../../components/Button/Button';
import { Card } from '../../components/Card/Card';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { SyncFailures } from '../../components/SyncFailures/SyncFailures';
import { useCampaign, useMyCharacters } from '../../data/hooks';
import { useListView } from '../../data/listView';
import { useSession } from '../../data/session';
import type { Character } from '../../domain/types';
import { uk } from '../../strings/uk';
import { ListSkeleton, ListStrip, NoCopyError } from '../Home/HomeStates';
import styles from './CharactersScreen.module.css';

const t = uk.home;

function byCreated(a: Character, b: Character) {
  return (b.createdAt?.getTime() ?? Infinity) - (a.createdAt?.getTime() ?? Infinity);
}

/** 17 «Персонажі» (spec розд. 16). */
export default function CharactersScreen() {
  const session = useSession();
  const uid = session.status === 'signedIn' ? session.user.uid : null;
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const view = useListView(uid && `characters:${uid}`, useMyCharacters(uid, attempt));
  const retry = () => setAttempt((n) => n + 1);
  const loading = view.kind === 'loading';
  const actions = (
    <>
      <Button block onClick={() => navigate(paths.newCharacter)} disabled={loading}>
        <Plus aria-hidden="true" />
        {t.createCharacter}
      </Button>
      <Button block variant="secondary" onClick={() => navigate(paths.restore)} disabled={loading}>
        <Upload aria-hidden="true" />
        {t.restore}
      </Button>
    </>
  );
  const failures = <SyncFailures kind="character" />;

  if (loading) {
    return (
      <HomeShell title={t.charactersTab} pinned={actions} busy banners={failures}>
        <ListSkeleton label={t.loadingCharacters} />
      </HomeShell>
    );
  }
  if (view.kind === 'noCopy') {
    return (
      <HomeShell title={t.charactersTab}>
        <NoCopyError lead={t.errorCharactersLead} onRetry={retry} />
      </HomeShell>
    );
  }
  const banners = (
    <>
      <ListStrip strip={view.strip} onRetry={retry} />
      {failures}
    </>
  );
  const list = [...view.data].sort(byCreated);
  if (list.length === 0) {
    return (
      <HomeShell title={t.charactersTab} banners={banners}>
        <EmptyState title={t.emptyCharactersTitle} text={t.emptyCharactersText}>
          {actions}
        </EmptyState>
      </HomeShell>
    );
  }
  return (
    <HomeShell title={t.charactersTab} pinned={actions} banners={banners}>
      {list.map((c) => (
        <CharacterCard key={c.id} character={c} />
      ))}
      {list.some((c) => c.campaignId === null) && <p className={styles.hint}>{t.freeHint}</p>}
    </HomeShell>
  );
}

function CharacterCard({ character: c }: { character: Character }) {
  const campaign = useCampaign(c.campaignId);
  const meta = [t.classLevel(c.className, c.level), c.race].filter(Boolean).join(' · ');
  const campaignName = c.campaignId === null ? t.noCampaign : campaign.status === 'ready' ? campaign.data.name : t.campaignLoading;
  const campaignLine =
    c.campaignId === null ? (
      t.noCampaign
    ) : (
      <>
        <MapIcon aria-hidden="true" />
        <span>{campaignName}</span>
      </>
    );
  return (
    <Card
      to={paths.sheet.replace(':characterId', c.id)}
      title={c.name}
      lines={[meta, campaignLine]}
      free={c.campaignId === null}
      label={`${c.name}, ${meta}, ${campaignName}`}
    />
  );
}
