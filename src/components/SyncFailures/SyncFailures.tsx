import { Banner } from '../Banner/Banner';
import { useSyncFailures, type CreatedKind } from '../../data/syncFailures';
import { uk } from '../../strings/uk';

/**
 * 20C on the home screen: what the server refused and the device removed.
 * Campaigns on «Кампанії», characters on «Персонажі».
 */
export function SyncFailures({ kind }: { kind: CreatedKind }) {
  const failures = useSyncFailures(kind);
  if (failures.length === 0) return null;
  const t = uk.syncFailed;
  return (
    <>
      {failures.map((f) => (
        <Banner key={f.id} kind="danger">
          <b>{kind === 'campaign' ? t.campaignTitle(f.name) : t.characterTitle(f.name)}</b>{' '}
          {kind === 'campaign' ? t.campaignText : t.characterText}
        </Banner>
      ))}
    </>
  );
}
