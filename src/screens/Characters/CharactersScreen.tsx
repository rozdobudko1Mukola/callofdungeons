import { Check, Map as MapIcon, Plus, Upload, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { HomeShell } from '../../app/HomeShell';
import { paths } from '../../app/paths';
import { Button } from '../../components/Button/Button';
import { Card } from '../../components/Card/Card';
import { ClassLevel } from '../../components/ClassLevel/ClassLevel';
import { Toast } from '../../components/Toast/Toast';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { SyncFailures } from '../../components/SyncFailures/SyncFailures';
import { useCampaign, useMyCharacters } from '../../data/hooks';
import { useListView } from '../../data/listView';
import { useSession } from '../../data/session';
import type { Character } from '../../domain/types';
import { uk } from '../../strings/uk';
import { ListSkeleton, ListStrip, NoCopyError } from '../Home/HomeStates';
import type { RestoredState } from '../Restore/RestoreScreen';
import styles from './CharactersScreen.module.css';

const t = uk.home;

/** A toast without an action stays this long (DESIGN_SYSTEM Toast). */
const TOAST_MS = 3_000;

/**
 * «Персонажа створено з копії…» after a restore (схема 24): shown once, the
 * history state is cleared so that «назад» or a reload does not show it again.
 */
function useRestoredToast(): boolean {
  const location = useLocation();
  const navigate = useNavigate();
  const [shown, setShown] = useState(() => (location.state as RestoredState | null)?.restored === true);
  useEffect(() => {
    if (!shown) return;
    navigate(location.pathname, { replace: true, state: null });
    const timer = setTimeout(() => setShown(false), TOAST_MS);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react/exhaustive-deps -- Once per arrival: a changed path must not restart the 5 s.
  }, [shown]);
  return shown;
}

/** After «Гаразд» on an unlink notice (27B) that character comes first. */
export type UnlinkedState = { unlinked?: string };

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
  const restored = useRestoredToast();
  const location = useLocation();
  const [first] = useState(() => (location.state as UnlinkedState | null)?.unlinked ?? null);
  const toast = restored && (
    <Toast anchored icon={<Check aria-hidden="true" />}>
      {uk.restore.done}
    </Toast>
  );
  const actions = {
    primary: (
      <Button onClick={() => navigate(paths.newCharacter)} disabled={loading}>
        <Plus aria-hidden="true" />
        {t.createCharacter}
      </Button>
    ),
    extra: (
      <Button variant="secondary" onClick={() => navigate(paths.readyCharacters)} disabled={loading}>
        <Users aria-hidden="true" />
        {t.takeReady}
      </Button>
    ),
    secondary: (
      <Button variant="secondary" onClick={() => navigate(paths.restore)} disabled={loading}>
        <Upload aria-hidden="true" />
        {t.restore}
      </Button>
    ),
  };
  const failures = <SyncFailures kind="character" />;

  if (loading) {
    return (
      <HomeShell title={t.charactersTab} actions={actions} bottomOnPortrait grid busy banners={failures} toast={toast}>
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
  const list = [...view.data].sort((a, b) => Number(b.id === first) - Number(a.id === first) || byCreated(a, b));
  if (list.length === 0) {
    return (
      <HomeShell title={t.charactersTab} fill banners={banners} toast={toast}>
        <EmptyState fill title={t.emptyCharactersTitle} text={t.emptyCharactersText}>
          <Button block onClick={() => navigate(paths.newCharacter)}>
            <Plus aria-hidden="true" />
            {t.createCharacter}
          </Button>
          <Button block variant="secondary" onClick={() => navigate(paths.readyCharacters)}>
            <Users aria-hidden="true" />
            {t.takeReady}
          </Button>
          <Button block variant="secondary" onClick={() => navigate(paths.restore)}>
            <Upload aria-hidden="true" />
            {t.restore}
          </Button>
        </EmptyState>
      </HomeShell>
    );
  }
  return (
    <HomeShell title={t.charactersTab} actions={actions} bottomOnPortrait grid banners={banners} toast={toast}>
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
      lines={[
        <>
          <ClassLevel className={c.className} level={c.level} />{' '}
          {c.race && <span>· {c.race}</span>}
        </>,
        campaignLine,
      ]}
      free={c.campaignId === null}
      label={`${c.name}, ${meta}, ${campaignName}`}
    />
  );
}
