import { RotateCw } from 'lucide-react';
import { useLayout } from '../../app/useLayout';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { uk } from '../../strings/uk';

/** Strip above a list shown from the device copy (offline or silent server). */
export function ListStrip({ strip, onRetry }: { strip: 'offline' | 'server' | null; onRetry: () => void }) {
  if (strip === 'offline') {
    return (
      <Banner kind="offline">
        <b>{uk.home.offlineLead}</b> {uk.home.offlineText}
      </Banner>
    );
  }
  if (strip === 'server') {
    return (
      <Banner
        kind="danger"
        action={
          <Button variant="secondary" onClick={onRetry}>
            {uk.home.retry}
          </Button>
        }
      >
        <b>{uk.home.serverLead}</b> {uk.home.serverText}
      </Banner>
    );
  }
  return null;
}

/** Full-screen error: only when the device has no copy of the list. */
export function NoCopyError({ lead, onRetry }: { lead: string; onRetry: () => void }) {
  return (
    <>
      <Banner kind="danger">
        <b>{lead}</b> {uk.home.errorText}
      </Banner>
      <Button variant="secondary" block onClick={onRetry}>
        <RotateCw aria-hidden="true" />
        {uk.home.retry}
      </Button>
    </>
  );
}

/** Card skeletons: three on the phone, two rows of the grid on tablet and desktop («Екрани 0.4»). */
export function ListSkeleton({ label }: { label: string }) {
  const layout = useLayout();
  return <Skeleton count={layout === 'phone' ? 3 : layout === 'portrait' ? 4 : 6} label={label} />;
}
