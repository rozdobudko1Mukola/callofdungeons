import { useEffect, useSyncExternalStore } from 'react';
import { matchRoutes, type createBrowserRouter } from 'react-router';
import { setSignedIn, trackScreen, type ScreenName } from '../data/analytics';
import { useSession } from '../data/session';
import { paths } from './paths';

/** Every route has a name for the statistics; `null`: it only leads elsewhere. The landing names itself (landing/show.ts). */
const NAMES: Record<keyof typeof paths, ScreenName | null> = {
  home: null,
  login: 'Вхід',
  campaigns: 'Кампанії',
  characters: 'Персонажі',
  newCampaign: 'Нова кампанія',
  newCharacter: 'Новий персонаж',
  restore: 'Відновити персонажа',
  restoreCampaign: 'Відновити кампанію',
  readyCharacters: 'Готові персонажі',
  sheet: 'Лист',
  playerBestiary: 'Бестіарій гравця',
  newOwnCreature: 'Бестіарій гравця',
  ownCreature: 'Бестіарій гравця',
  editOwnCreature: 'Бестіарій гравця',
  dashboard: 'Дашборд',
  readSheet: 'Лист для читання',
  campaignSettings: 'Налаштування кампанії',
  players: 'Гравці кампанії',
  campaignConditions: 'Стани кампанії',
  addCharacter: 'Додати персонажа',
  profile: 'Профіль',
  howTo: 'Як користуватися',
  combat: 'Бій',
  combatNpc: 'НПС у бою',
  notes: 'Записи сесій',
  note: 'Записи сесій',
  bestiary: 'Бестіарій',
  newCreature: 'Бестіарій',
  creature: 'Бестіарій',
  editCreature: 'Бестіарій',
};

const PATTERNS = [
  ...(Object.keys(paths) as (keyof typeof paths)[]).map((id) => ({ id, path: paths[id] as string, name: NAMES[id] })),
  { id: 'oldName', path: '/login/name', name: null },
];

/** The name of the matched route pattern; the address itself, with its ids, goes nowhere. */
export function screenName(pathname: string): ScreenName | null {
  const match = matchRoutes(PATTERNS, pathname)?.at(-1);
  return match ? match.route.name : 'Не знайдено';
}

/**
 * Tells the statistics which screen is open. Before the router in the tree: its
 * effect runs first, so events of the screen itself already carry the name, also
 * when that screen crashes at once.
 */
export function ScreenReporter({ router }: { router: ReturnType<typeof createBrowserRouter> }) {
  const { status } = useSession();
  const pathname = useSyncExternalStore(router.subscribe, () => router.state.location.pathname);

  useEffect(() => {
    if (status === 'loading') return;
    setSignedIn(status === 'signedIn');
    const name = screenName(pathname);
    if (name === null) return;
    // A screen that is about to redirect is not opened: a private one without a session, sign-in with it.
    if (name !== 'Не знайдено' && (name === 'Вхід') !== (status === 'signedOut')) return;
    trackScreen(name);
  }, [status, pathname]);
  return null;
}
