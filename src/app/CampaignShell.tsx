import { ArrowLeft, NotebookPen, Settings, Skull, Swords, Users, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useCombat } from '../data/hooks';
import { uk } from '../strings/uk';
import { paths } from './paths';
import styles from './CampaignShell.module.css';

const t = uk.campaignNav;

export type CampaignShellProps = {
  campaignId: string;
  title: string;
  /** Line under the title: «Майстер · 5 гравців, 3 онлайн». */
  sub: ReactNode;
  /** Active item of the bottom menu; a sub-screen (10) has no menu. */
  active: 'players' | 'campaign' | 'combat' | 'bestiary' | null;
  /** Buttons on the right of the header (combat: sort, «Завершити бій»). */
  actions?: ReactNode;
  /** Pinned under the header, above the banners (combat: «Наступний хід»). */
  toolbar?: ReactNode;
  /** Floating over the content above the bottom menu (combat: «+»). */
  fab?: ReactNode;
  /** The full width on a tablet without the card grid (combat: queue and panel). */
  wide?: boolean;
  /** ← target; the home screen by default. */
  back?: { to: string; label: string };
  /** Pinned under the content (sub-screens: «Додати персонажа за кодом»). */
  footer?: ReactNode;
  banners?: ReactNode;
  children: ReactNode;
  busy?: boolean;
  /** Cards in columns on a tablet (dashboard). */
  grid?: boolean;
  /** Two columns that scroll on their own (settings, combat without a fight; decision 147). */
  split?: boolean;
  /** The empty state: the whole work area on tablet and desktop (219). */
  fill?: boolean;
};

/**
 * Master's campaign screens (spec розд. 4–5): ← «На головний екран», campaign
 * name and a line under it, the content and the bottom menu «Гравці»,
 * «Нотатки», «Кампанія», «Бій» (0.2), «Бестіарій» (0.5). Later items are grey and do nothing.
 */
export function CampaignShell({
  campaignId,
  title,
  sub,
  active,
  back,
  footer,
  banners,
  children,
  busy,
  grid,
  actions,
  toolbar,
  fab,
  wide,
  split,
  fill,
}: CampaignShellProps) {
  // Decision 50: a marker on «Бій» while a combat runs; from the device cache offline.
  // No marker in preparation (decision 149).
  const combat = useCombat(active ? campaignId : null);
  const running = combat.status === 'ready' && combat.data.phase !== 'prep';
  return (
    <div className={`${styles.shell} ${fill ? styles.filled : ''} ${grid || wide || split || fill ? '' : styles.column}`}>
      <header className={styles.header}>
        <Link to={back?.to ?? paths.campaigns} className={styles.back} aria-label={back?.label ?? uk.dashboard.back}>
          <ArrowLeft aria-hidden="true" />
        </Link>
        <div className={styles.heading}>
          <h1 className={styles.title}>{title}</h1>
          {sub && <p className={styles.sub}>{sub}</p>}
        </div>
        {actions}
      </header>
      {toolbar && <div className={styles.toolbar}>{toolbar}</div>}
      {banners && <div className={styles.banners}>{banners}</div>}
      <main className={`${styles.main} ${grid ? styles.grid : ''} ${split ? styles.split : ''} ${fill ? styles.fill : ''}`} aria-busy={busy || undefined}>
        {children}
      </main>
      {footer && <div className={styles.footer}>{footer}</div>}
      {fab}
      {active && <CampaignNav campaignId={campaignId} active={active} running={running} />}
    </div>
  );
}

/** The bottom menu of the campaign; the marker on «Бій» while a combat runs. */
export function CampaignNav({
  campaignId,
  active,
  running,
}: {
  campaignId: string;
  active: 'players' | 'campaign' | 'combat' | 'bestiary';
  running?: boolean;
}) {
  const combat = useCombat(running === undefined ? campaignId : null);
  const isRunning = running ?? (combat.status === 'ready' && combat.data.phase !== 'prep');
  return (
    <nav className={styles.nav} aria-label={t.label}>
      <NavItem icon={Users} label={t.players} to={paths.dashboard.replace(':campaignId', campaignId)} current={active === 'players'} />
      <LaterItem icon={NotebookPen} label={t.notes} version="0.6" />
      <NavItem
        icon={Settings}
        label={t.campaign}
        to={paths.campaignSettings.replace(':campaignId', campaignId)}
        current={active === 'campaign'}
      />
      <NavItem
        icon={Swords}
        label={t.combat}
        to={paths.combat.replace(':campaignId', campaignId)}
        current={active === 'combat'}
        marker={isRunning ? t.combatRunning : undefined}
      />
      <NavItem
        icon={Skull}
        label={t.bestiary}
        to={paths.bestiary.replace(':campaignId', campaignId)}
        current={active === 'bestiary'}
      />
    </nav>
  );
}

function NavItem({
  icon: Icon,
  label,
  to,
  current,
  marker,
}: {
  icon: LucideIcon;
  label: string;
  to: string;
  current: boolean;
  /** Accessible name with a marker dot («Бій, іде бій»): not by colour only. */
  marker?: string;
}) {
  return (
    <Link
      to={to}
      className={`${styles.navItem} ${current ? styles.active : ''}`}
      aria-current={current ? 'page' : undefined}
      aria-label={marker}
    >
      <Icon className={styles.navIcon} aria-hidden="true" />
      {label}
      {marker && <span className={styles.marker} aria-hidden="true" data-testid="combat-marker" />}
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
