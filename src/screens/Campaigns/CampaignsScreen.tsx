import { Check, Plus, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { HomeShell } from '../../app/HomeShell';
import { paths } from '../../app/paths';
import { Button } from '../../components/Button/Button';
import { Toast } from '../../components/Toast/Toast';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { SyncFailures } from '../../components/SyncFailures/SyncFailures';
import { useMyMemberships } from '../../data/hooks';
import { useListView } from '../../data/listView';
import { useSession } from '../../data/session';
import type { Membership } from '../../domain/types';
import { uk } from '../../strings/uk';
import { ListSkeleton, ListStrip, NoCopyError } from '../Home/HomeStates';
import type { RestoredCampaignState } from '../RestoreCampaign/RestoreCampaignScreen';
import { CampaignCard } from './CampaignCard';

/** Newest first; a campaign created on this device (no server time yet) on top. */
function byJoined(a: Membership, b: Membership) {
  return (b.joinedAt?.getTime() ?? Infinity) - (a.joinedAt?.getTime() ?? Infinity);
}

/** A toast without an action stays this long (DESIGN_SYSTEM Toast). */
const TOAST_MS = 3_000;

/** «Кампанію створено з копії» once after a restore; the history state is cleared. */
function useRestoredToast(): boolean {
  const location = useLocation();
  const navigate = useNavigate();
  const [shown, setShown] = useState(() => (location.state as RestoredCampaignState | null)?.restoredCampaign === true);
  useEffect(() => {
    if (!shown) return;
    navigate(location.pathname, { replace: true, state: null });
    const timer = setTimeout(() => setShown(false), TOAST_MS);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react/exhaustive-deps -- Once per arrival: a changed path must not restart the 5 s.
  }, [shown]);
  return shown;
}

/** 16 «Кампанії» (spec розд. 16). */
export default function CampaignsScreen() {
  const session = useSession();
  const uid = session.status === 'signedIn' ? session.user.uid : null;
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  const view = useListView(uid && `memberships:${uid}`, useMyMemberships(uid, attempt));
  const retry = () => setAttempt((n) => n + 1);
  const restored = useRestoredToast();
  const toast = restored && (
    <Toast anchored icon={<Check aria-hidden="true" />}>
      {uk.campaignBackup.done}
    </Toast>
  );
  const create = {
    primary: (
      <Button onClick={() => navigate(paths.newCampaign)} disabled={view.kind === 'loading'}>
        <Plus aria-hidden="true" />
        {uk.home.createCampaign}
      </Button>
    ),
    secondary: (
      <Button variant="secondary" onClick={() => navigate(paths.restoreCampaign)} disabled={view.kind === 'loading'}>
        <Upload aria-hidden="true" />
        {uk.campaignBackup.restore}
      </Button>
    ),
  };

  const failures = <SyncFailures kind="campaign" />;

  if (view.kind === 'loading') {
    return (
      <HomeShell title={uk.home.campaignsTab} actions={create} grid busy banners={failures} toast={toast}>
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
        fill
        toast={toast}
        banners={
          <>
            <ListStrip strip={view.strip} onRetry={retry} />
            {failures}
          </>
        }
      >
        <EmptyState fill title={uk.home.emptyCampaignsTitle} text={uk.home.emptyCampaignsText}>
          <Button block onClick={() => navigate(paths.newCampaign)}>
            <Plus aria-hidden="true" />
            {uk.home.createCampaign}
          </Button>
          <Button block variant="secondary" onClick={() => navigate(paths.restoreCampaign)}>
            <Upload aria-hidden="true" />
            {uk.campaignBackup.restore}
          </Button>
        </EmptyState>
      </HomeShell>
    );
  }
  return (
    <HomeShell
      title={uk.home.campaignsTab}
      actions={create}
      grid
      toast={toast}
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
