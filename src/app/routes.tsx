import { Navigate, type RouteObject } from 'react-router';
import { paths } from './paths';
import AppLayout from './AppLayout';
import RequireSession from './RequireSession';
import LoginScreen from '../screens/Login/LoginScreen';
import LoginNameScreen from '../screens/LoginName/LoginNameScreen';
import CampaignsScreen from '../screens/Campaigns/CampaignsScreen';
import CharactersScreen from '../screens/Characters/CharactersScreen';
import NewCampaignScreen from '../screens/NewCampaign/NewCampaignScreen';
import NewCharacterScreen from '../screens/NewCharacter/NewCharacterScreen';
import RestoreScreen from '../screens/Restore/RestoreScreen';
import RestoreCampaignScreen from '../screens/RestoreCampaign/RestoreCampaignScreen';
import SheetScreen from '../screens/Sheet/SheetScreen';
import DashboardScreen from '../screens/Dashboard/DashboardScreen';
import ReadSheetScreen from '../screens/ReadSheet/ReadSheetScreen';
import CampaignSettingsScreen from '../screens/CampaignSettings/CampaignSettingsScreen';
import { SettingsRoute } from '../screens/CampaignSettings/SettingsRoute';
import AddCharacterScreen from '../screens/AddCharacter/AddCharacterScreen';
import ProfileScreen from '../screens/Profile/ProfileScreen';
import CombatScreen from '../screens/Combat/CombatScreen';
import NpcScreen from '../screens/Combat/NpcScreen';
import CrashScreen from '../screens/Crash/CrashScreen';
import NotFoundScreen from '../screens/NotFound/NotFoundScreen';

// Bottom sheets (23 sheet menu, 25 block settings, 27 unlink notice,
// 28 delete confirmations) open over their screens and have no routes.
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    // A render error of any screen, header or the layout itself (0.5, decision 218).
    errorElement: <CrashScreen />,
    children: [
      { path: paths.login, element: <LoginScreen /> },
      { path: paths.loginName, element: <LoginNameScreen /> },
      {
        element: <RequireSession />,
        children: [
          // Home screen opens on «Персонажі» (owner's decision, 16.12.2026).
          { path: paths.home, element: <Navigate to={paths.characters} replace /> },
          { path: paths.campaigns, element: <CampaignsScreen /> },
          { path: paths.characters, element: <CharactersScreen /> },
          { path: paths.newCampaign, element: <NewCampaignScreen /> },
          { path: paths.newCharacter, element: <NewCharacterScreen /> },
          { path: paths.restore, element: <RestoreScreen /> },
          { path: paths.restoreCampaign, element: <RestoreCampaignScreen /> },
          { path: paths.sheet, element: <SheetScreen /> },
          { path: paths.dashboard, element: <DashboardScreen /> },
          { path: paths.readSheet, element: <ReadSheetScreen /> },
          { path: paths.campaignSettings, element: <CampaignSettingsScreen /> },
          { path: paths.players, element: <SettingsRoute pane="players" /> },
          { path: paths.campaignConditions, element: <SettingsRoute pane="conditions" /> },
          { path: paths.addCharacter, element: <AddCharacterScreen /> },
          { path: paths.profile, element: <ProfileScreen /> },
          { path: paths.combat, element: <CombatScreen /> },
          { path: paths.combatNpc, element: <NpcScreen /> },
        ],
      },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];
