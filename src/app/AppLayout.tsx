import { Outlet } from 'react-router';
import { TooltipLayer } from '../components/Tooltip/TooltipLayer';
import styles from './AppLayout.module.css';

/** Root layout. Providers (auth, Firestore) will wrap the outlet later. */
export default function AppLayout() {
  return (
    <div className={styles.app}>
      <Outlet />
      <TooltipLayer />
    </div>
  );
}
