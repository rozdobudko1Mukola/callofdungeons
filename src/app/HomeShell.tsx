import { Map as MapIcon, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { useSession } from '../data/session';
import { uk } from '../strings/uk';
import { paths } from './paths';
import { useLayout } from './useLayout';
import styles from './HomeShell.module.css';

type Props = {
  title: string;
  /** Strips above the list (offline, server, 20C). */
  banners?: ReactNode;
  children: ReactNode;
  /**
   * The screen's actions; none on the empty state (it has its own). Phone:
   * pinned above the bottom menu, primary first. Tablet and desktop (171,
   * 177): in the header before the profile, secondary first; a portrait
   * tablet with `bottomOnPortrait` puts them bottom right above the menu.
   */
  actions?: {
    primary: ReactNode;
    secondary?: ReactNode;
    /** Between the two; on the phone in one row with the secondary (0.10, 268). */
    extra?: ReactNode;
  };
  bottomOnPortrait?: boolean;
  /** The children are cards: a grid on tablet and desktop (3 columns, portrait 2). */
  grid?: boolean;
  /** The empty state: the whole work area on tablet and desktop (219). */
  fill?: boolean;
  busy?: boolean;
  /** Toast standing right above the pinned action(s) and the bottom menu. */
  toast?: ReactNode;
};

/**
 * Home screen frame (spec розд. 16, «Екрани 0.1» група 2): header with the
 * profile circle, the list, the pinned action and the bottom menu
 * «Кампанії» / «Персонажі».
 */
export function HomeShell({ title, banners, children, actions, bottomOnPortrait, grid, fill, busy, toast }: Props) {
  const session = useSession();
  const name = session.status === 'signedIn' && session.profile.status === 'ready' ? session.profile.profile.displayName : '';
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '';
  const layout = useLayout();
  const place = !actions ? null : layout === 'phone' ? 'pinned' : layout === 'portrait' && bottomOnPortrait ? 'corner' : 'header';
  // Reading order: on the phone the main action leads the column; in a row the secondary stands left of it.
  const buttons =
    actions &&
    (place === 'pinned' ? (
      <>
        {actions.primary}
        {actions.extra ? (
          <div className={styles.pair}>
            {actions.extra}
            {actions.secondary}
          </div>
        ) : (
          actions.secondary
        )}
      </>
    ) : (
      <>
        {actions.secondary}
        {actions.extra}
        {actions.primary}
      </>
    ));

  return (
    <div className={`${styles.shell} ${layout === 'phone' ? '' : styles.wide} ${layout === 'portrait' ? styles.portrait : ''}`}>
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        {place === 'header' && <div className={styles.headerActions}>{buttons}</div>}
        <Link to={paths.profile} className={styles.profile} aria-label={uk.home.profile}>
          <span className={styles.avatar} aria-hidden="true">
            {letter || <User className={styles.avatarIcon} />}
          </span>
        </Link>
      </header>
      {banners && <div className={styles.banners}>{banners}</div>}
      <main className={`${styles.main} ${grid ? styles.grid : ''} ${fill ? styles.fill : ''}`} aria-busy={busy || undefined}>
        {children}
      </main>
      {toast && <div className={styles.toastSlot}>{toast}</div>}
      {place === 'pinned' && <div className={styles.pinned}>{buttons}</div>}
      {place === 'corner' && <div className={styles.corner}>{buttons}</div>}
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
