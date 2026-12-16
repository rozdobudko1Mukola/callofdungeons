import { ScreenStub } from '../../components/ScreenStub/ScreenStub';
import { SyncFailures } from '../../components/SyncFailures/SyncFailures';
import { uk } from '../../strings/uk';

export default function CampaignsScreen() {
  return (
    <ScreenStub title={uk.screens.campaigns} scheme="16">
      <SyncFailures kind="campaign" />
    </ScreenStub>
  );
}
