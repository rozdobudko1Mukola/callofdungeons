import { lazy, Suspense } from 'react';
import { Navigate, type RouteObject } from 'react-router';
import { Skeleton } from '../components/Skeleton/Skeleton';
import { uk } from '../strings/uk';
import { loadChunk } from './loadChunk';
import { paths } from './paths';
import AppLayout from './AppLayout';
import HomeRoute from './HomeRoute';
import RequireSession from './RequireSession';
import { BestiaryProvider } from '../data/bestiary';
import LoginScreen from '../screens/Login/LoginScreen';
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
import HowToScreen from '../screens/HowTo/HowToScreen';
import CombatScreen from '../screens/Combat/CombatScreen';
import NpcScreen from '../screens/Combat/NpcScreen';
import BestiaryScreen from '../screens/Bestiary/BestiaryScreen';
import PlayerBestiaryScreen from '../screens/PlayerBestiary/PlayerBestiaryScreen';
import NotesScreen from '../screens/Notes/NotesScreen';
import CrashScreen from '../screens/Crash/CrashScreen';
import NotFoundScreen from '../screens/NotFound/NotFoundScreen';

// The four sheets are loaded only here; the service worker has them for offline.
const ReadyCharactersScreen = lazy(() =>
  loadChunk('ready', () => import('../screens/ReadyCharacters/ReadyCharactersScreen')),
);

// Bottom sheets (23 sheet menu, 25 block settings, 27 unlink notice,
// 28 delete confirmations) open over their screens and have no routes.
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    // A render error of any screen, header or the layout itself (0.5, decision 218).
    errorElement: <CrashScreen />,
    children: [
      { path: paths.home, element: <HomeRoute /> },
      { path: paths.login, element: <LoginScreen /> },
      // «Як вас звати?» before 0.10.
      { path: '/login/name', element: <Navigate to={paths.login} replace /> },
      {
        element: <RequireSession />,
        children: [
          { path: paths.campaigns, element: <CampaignsScreen /> },
          { path: paths.characters, element: <CharactersScreen /> },
          { path: paths.newCampaign, element: <NewCampaignScreen /> },
          { path: paths.newCharacter, element: <NewCharacterScreen /> },
          { path: paths.restore, element: <RestoreScreen /> },
          {
            path: paths.readyCharacters,
            element: (
              <Suspense fallback={<Skeleton label={uk.session.loading} />}>
                <ReadyCharactersScreen />
              </Suspense>
            ),
          },
          { path: paths.sheet, element: <SheetScreen /> },
          // One screen for the list, the card and the form, as the master's bestiary.
          {
            path: paths.playerBestiary,
            element: <PlayerBestiaryScreen />,
            children: [
              { path: paths.newOwnCreature, element: null },
              { path: paths.ownCreature, element: null },
              { path: paths.editOwnCreature, element: null },
            ],
          },
          { path: paths.profile, element: <ProfileScreen /> },
          { path: paths.howTo, element: <HowToScreen /> },
          {
            // The master's campaign: the bestiary stays subscribed while it is open,
            // so that creature cards open offline in combat (0.5).
            element: <BestiaryProvider />,
            children: [
              { path: paths.restoreCampaign, element: <RestoreCampaignScreen /> },
              { path: paths.dashboard, element: <DashboardScreen /> },
              { path: paths.readSheet, element: <ReadSheetScreen /> },
              { path: paths.campaignSettings, element: <CampaignSettingsScreen /> },
              { path: paths.players, element: <SettingsRoute pane="players" /> },
              { path: paths.campaignConditions, element: <SettingsRoute pane="conditions" /> },
              { path: paths.addCharacter, element: <AddCharacterScreen /> },
              { path: paths.combat, element: <CombatScreen /> },
              { path: paths.combatNpc, element: <NpcScreen /> },
              // One screen for the list and the note: typed text survives turning the tablet.
              { path: paths.notes, element: <NotesScreen />, children: [{ path: paths.note, element: null }] },
              // One screen for the list, the card and the form: the search survives.
              {
                path: paths.bestiary,
                element: <BestiaryScreen />,
                children: [
                  { path: paths.newCreature, element: null },
                  { path: paths.creature, element: null },
                  { path: paths.editCreature, element: null },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];
