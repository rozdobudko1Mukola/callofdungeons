import { useLayoutEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Skeleton } from '../components/Skeleton/Skeleton';
import { useSession } from '../data/session';
import { hideLanding, isLandingShown, showLanding } from '../landing/show';
import { uk } from '../strings/uk';
import { paths } from './paths';
import styles from './RequireSession.module.css';
import { isStandalone } from './standalone';

/**
 * `/` (decision 206): signed in → «Персонажі»; not signed in → the landing in a
 * browser, the sign-in screen in an installed app. The landing is not drawn
 * here: it is next to the app in index.html, this only shows and hides it.
 */
export default function HomeRoute() {
  const { status } = useSession();
  const navigate = useNavigate();
  const [atStart] = useState(isLandingShown);
  // Until the session is known: what index.html has chosen.
  const landing = status === 'signedOut' ? !isStandalone() : status === 'loading' && atStart;

  useLayoutEffect(() => {
    if (!landing) {
      hideLanding();
      return;
    }
    showLanding();
    // Its links are plain addresses; with the app here they open without loading the page again.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.('#landing a[href^="/"]');
      if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(link.getAttribute('href')!);
    };
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClick);
      hideLanding();
    };
  }, [landing, navigate]);

  // Home screen opens on «Персонажі» (owner's decision, 16.12.2026).
  if (status === 'signedIn') return <Navigate to={paths.characters} replace />;
  if (status === 'signedOut' && !landing) return <Navigate to={paths.login} replace />;
  return (
    <main className={styles.screen}>
      <Skeleton label={uk.session.loading} />
    </main>
  );
}
