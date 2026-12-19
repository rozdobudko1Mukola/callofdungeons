import { createContext, useContext, useId } from 'react';
import { CampaignShell, type CampaignShellProps } from './CampaignShell';
import styles from './SubScreenShell.module.css';

/**
 * True inside the right column of the campaign settings on a landscape tablet
 * and desktop (decision 147): «Гравці кампанії» and «Стани» render there as a
 * pane, without their own header, ← and bottom menu.
 */
export const PaneContext = createContext(false);

export const useInPane = () => useContext(PaneContext);

/**
 * A sub-screen of the campaign settings: its own screen (phone, portrait
 * tablet) or the right column (147). The pane keeps the title, the line under
 * it, its banners, the content and the pinned button, bottom right.
 */
export function SubScreenShell(props: CampaignShellProps) {
  const pane = useInPane();
  const id = useId();
  if (!pane) return <CampaignShell {...props} />;
  const { title, sub, banners, children, footer, busy } = props;
  return (
    <section className={styles.pane} aria-labelledby={id}>
      <header className={styles.head}>
        <h2 id={id} className={styles.title}>
          {title}
        </h2>
        {sub && <p className={styles.sub}>{sub}</p>}
      </header>
      {banners && <div className={styles.banners}>{banners}</div>}
      <div className={styles.main} aria-busy={busy || undefined}>
        {children}
      </div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </section>
  );
}
