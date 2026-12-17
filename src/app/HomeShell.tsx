import { Map as MapIcon, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { useSession } from '../data/session';
import { uk } from '../strings/uk';
import { paths } from './paths';
import styles from './HomeShell.module.css';

type Props = {
  title: string;
  /** Strips above the list (offline, server, 20C). */
  banners?: ReactNode;
  children: ReactNode;
  /** Pinned action(s) above the bottom menu; hidden on the empty state. */
  pinned?: ReactNode;
  busy?: boolean;
  /** Toast standing right above the pinned action(s) and the bottom menu. */
  toast?: ReactNode;
};

/**
 * Home screen frame (spec розд. 16, «Екрани 0.1» група 2): header with the
 * profile circle, the list, the pinned action and the bottom menu
 * «Кампанії» / «Персонажі».
 */
export function HomeShell({ title, banners, children, pinned, busy, toast }: Props) {
  const session = useSession();
  const name = session.status === 'signedIn' && session.profile.status === 'ready' ? session.profile.profile.displayName : '';
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '';

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <Link to={paths.profile} className={styles.profile} aria-label={uk.home.profile}>
          <span className={styles.avatar} aria-hidden="true">
            {letter || <User className={styles.avatarIcon} />}
          </span>
        </Link>
      </header>
      {banners && <div className={styles.banners}>{banners}</div>}
      <main className={styles.main} aria-busy={busy || undefined}>
        {children}
      </main>
      {toast && <div className={styles.toastSlot}>{toast}</div>}
      {pinned && <div className={styles.pinned}>{pinned}</div>}
      <nav className={styles.nav} aria-label={uk.home.navLabel}>
        <NavLink to={paths.campaigns} className={({ isActive }) => `${styles.navItem} ${isActive ? styles.active : ''}`}>
          <MapIcon className={styles.navIcon} aria-hidden="true" />
          {uk.home.campaignsTab}
        </NavLink>
        <NavLink to={paths.characters} className={({ isActive }) => `${styles.navItem} ${isActive ? styles.active : ''}`}>
          <User className={styles.navIcon} aria-hidden="true" />
          {uk.home.charactersTab}
        </NavLink>
      </nav>
    </div>
  );
}
