import { Navigate, Outlet, useLocation } from 'react-router';
import { Button } from '../components/Button/Button';
import { Skeleton } from '../components/Skeleton/Skeleton';
import { useSession } from '../data/session';
import { uk } from '../strings/uk';
import { paths } from './paths';
import { UnlinkNotices } from './UnlinkNotices';
import styles from './RequireSession.module.css';

/**
 * Guard for every screen except sign-in and «not found»: no session → login;
 * signed in without a profile → «Як вас звати?» (15C).
 */
export default function RequireSession() {
  const session = useSession();
  const location = useLocation();

  if (session.status === 'signedOut') {
    return <Navigate to={paths.login} replace state={{ from: location.pathname }} />;
  }
  if (session.status === 'signedIn') {
    const { profile } = session;
    // `unknown`: offline and not cached; let the user in, the server answer
    // will redirect if the profile really is missing.
    if (profile.status === 'ready' || profile.status === 'unknown') {
      return (
        <>
          <Outlet />
          <UnlinkNotices uid={session.user.uid} />
        </>
      );
    }
    if (profile.status === 'missing') return <Navigate to={paths.loginName} replace />;
    if (profile.status === 'error') {
      return (
        <main className={styles.screen}>
          <p className={styles.text} role="alert">
            {uk.session.error}
          </p>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            {uk.session.retry}
          </Button>
        </main>
      );
    }
  }
  return (
    <main className={styles.screen}>
      <Skeleton label={uk.session.loading} />
    </main>
  );
}
