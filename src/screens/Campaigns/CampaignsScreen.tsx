import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { HomeShell } from '../../app/HomeShell';
import { paths } from '../../app/paths';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { SyncFailures } from '../../components/SyncFailures/SyncFailures';
import { useMyMemberships } from '../../data/hooks';
import { useListView } from '../../data/listView';
import { useSession } from '../../data/session';
import type { Membership } from '../../domain/types';
import { uk } from '../../strings/uk';
import { ListSkeleton, ListStrip, NoCopyError } from '../Home/HomeStates';
import { CampaignCard } from './CampaignCard';

/** Newest first; a campaign created on this device (no server time yet) on top. */
function byJoined(a: Membership, b: Membership) {
  return (b.joinedAt?.getTime() ?? Infinity) - (a.joinedAt?.getTime() ?? Infinity);
}

/** 16 «Кампанії» (spec розд. 16). */
export default function CampaignsScreen() {
  const session = useSession();
  const uid = session.status === 'signedIn' ? session.user.uid : null;
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const view = useListView(uid && `memberships:${uid}`, useMyMemberships(uid, attempt));
  const retry = () => setAttempt((n) => n + 1);
  const create = (
    <Button block onClick={() => navigate(paths.newCampaign)} disabled={view.kind === 'loading'}>
      <Plus aria-hidden="true" />
      {uk.home.createCampaign}
    </Button>
  );

  const failures = <SyncFailures kind="campaign" />;

  if (view.kind === 'loading') {
    return (
      <HomeShell title={uk.home.campaignsTab} pinned={create} busy banners={failures}>
        <ListSkeleton label={uk.home.loadingCampaigns} />
      </HomeShell>
    );
  }
  if (view.kind === 'noCopy') {
    return (
      <HomeShell title={uk.home.campaignsTab}>
        <NoCopyError lead={uk.home.errorCampaignsLead} onRetry={retry} />
      </HomeShell>
    );
  }
  const list = [...view.data].sort(byJoined);
  if (list.length === 0) {
    return (
      <HomeShell
        title={uk.home.campaignsTab}
        banners={
          <>
            <ListStrip strip={view.strip} onRetry={retry} />
            {failures}
          </>
        }
      >
        <EmptyState title={uk.home.emptyCampaignsTitle} text={uk.home.emptyCampaignsText}>
          {create}
        </EmptyState>
      </HomeShell>
    );
  }
  return (
    <HomeShell
      title={uk.home.campaignsTab}
      pinned={create}
      banners={
        <>
          <ListStrip strip={view.strip} onRetry={retry} />
          {failures}
        </>
      }
    >
      {list.map((m) => (
        <CampaignCard key={m.id} membership={m} offline={view.strip !== null} />
      ))}
    </HomeShell>
  );
}
