import { useLayout } from '../../app/useLayout';
import CampaignConditionsScreen from '../CampaignConditions/CampaignConditionsScreen';
import PlayersScreen from '../Players/PlayersScreen';
import CampaignSettingsScreen, { type SettingsPane } from './CampaignSettingsScreen';

/**
 * Deep links `/…/players` and `/…/settings/conditions` (decision 147): on a
 * landscape tablet and desktop the settings with that sub-screen on the right;
 * narrower — the sub-screen alone, so resizing keeps what is open.
 */
export function SettingsRoute({ pane }: { pane: SettingsPane }) {
  if (useLayout() === 'landscape') return <CampaignSettingsScreen pane={pane} />;
  return pane === 'conditions' ? <CampaignConditionsScreen /> : <PlayersScreen />;
}
