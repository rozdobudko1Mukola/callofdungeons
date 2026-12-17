import { ArrowLeft, NotebookPen, Settings, Skull, Swords, Users, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { uk } from '../strings/uk';
import { paths } from './paths';
import styles from './CampaignShell.module.css';

const t = uk.campaignNav;

type Props = {
  campaignId: string;
  title: string;
  /** Line under the title: «Майстер · 5 гравців, 3 онлайн». */
  sub: ReactNode;
  /** Active item of the bottom menu; a sub-screen (10) has no menu. */
  active: 'players' | 'campaign' | null;
  /** ← target; the home screen by default. */
  back?: { to: string; label: string };
  /** Pinned under the content (sub-screens: «Додати персонажа за кодом»). */
  footer?: ReactNode;
  banners?: ReactNode;
  children: ReactNode;
  busy?: boolean;
  /** Cards in columns on a tablet (dashboard). */
  grid?: boolean;
};

/**
 * Master's campaign screens (spec розд. 4–5): ← «На головний екран», campaign
 * name and a line under it, the content and the bottom menu «Гравці»,
 * «Нотатки», «Кампанія», «Бій», «Бестіарій». Later items are grey and do nothing.
 */
export function CampaignShell({ campaignId, title, sub, active, back, footer, banners, children, busy, grid }: Props) {
  return (
    <div className={`${styles.shell} ${grid ? styles.wide : ''}`}>
      <header className={styles.header}>
        <Link to={back?.to ?? paths.campaigns} className={styles.back} aria-label={back?.label ?? uk.dashboard.back}>
          <ArrowLeft aria-hidden="true" />
        </Link>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          {sub && <p className={styles.sub}>{sub}</p>}
        </div>
      </header>
      {banners && <div className={styles.banners}>{banners}</div>}
      <main className={`${styles.main} ${grid ? styles.grid : ''}`} aria-busy={busy || undefined}>
        {children}
      </main>
      {footer && <div className={styles.footer}>{footer}</div>}
      {active && (
        <nav className={styles.nav} aria-label={t.label}>
          <NavItem icon={Users} label={t.players} to={paths.dashboard.replace(':campaignId', campaignId)} current={active === 'players'} />
          <LaterItem icon={NotebookPen} label={t.notes} version="0.4" />
          <NavItem
            icon={Settings}
            label={t.campaign}
            to={paths.campaignSettings.replace(':campaignId', campaignId)}
            current={active === 'campaign'}
          />
          <LaterItem icon={Swords} label={t.combat} version="0.2" />
          <LaterItem icon={Skull} label={t.bestiary} version="0.4" />
        </nav>
      )}
    </div>
  );
}

function NavItem({ icon: Icon, label, to, current }: { icon: LucideIcon; label: string; to: string; current: boolean }) {
  return (
    <Link to={to} className={`${styles.navItem} ${current ? styles.active : ''}`} aria-current={current ? 'page' : undefined}>
      <Icon className={styles.navIcon} aria-hidden="true" />
      {label}
    </Link>
  );
}

/** A feature of a later version: grey, a tap does nothing (spec розд. 5). */
function LaterItem({ icon: Icon, label, version }: { icon: LucideIcon; label: string; version: string }) {
  return (
    <span className={`${styles.navItem} ${styles.later}`} role="link" aria-disabled="true" aria-label={t.later(label, version)}>
      <Icon className={styles.navIcon} aria-hidden="true" />
      {label}
    </span>
  );
}
