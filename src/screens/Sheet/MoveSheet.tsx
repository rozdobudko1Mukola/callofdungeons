import { ArrowDown, ArrowDownToLine, ArrowLeft, ArrowUp, ArrowUpToLine, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import type { Reorder } from '../../domain/blocks';
import { uk } from '../../strings/uk';
import styles from './MoveSheet.module.css';

const t = uk.sheet;

type Props = {
  /** Block title (or «КЗ · Ініціатива · Пас. уваж.» for the tiles). */
  title: string;
  /** 0-based place among the units of the tab, and their count. */
  index: number;
  count: number;
  tabTitle: string;
  /** Tabs the block can go to (every tab but its own). */
  otherTabs: { id: string; title: string }[];
  onReorder: (how: Reorder) => void;
  onToTab: (tabId: string) => void;
  onClose: () => void;
};

/**
 * Menu of the grip ⠿ in «Збірка» (owner's decision 17.12.2026: a menu, no
 * dragging). «Вище» and «Нижче» keep the menu open, so the block can go
 * several places; the place line follows the live sheet. Works offline.
 */
export function MoveSheet({ title, index, count, tabTitle, otherTabs, onReorder, onToTab, onClose }: Props) {
  const [step, setStep] = useState<'menu' | 'tabs'>('menu');
  const first = index === 0;
  const last = index === count - 1;

  if (step === 'tabs') {
    return (
      <BottomSheet title={t.moveTabTitle} onClose={onClose}>
        <p className={styles.place}>{t.moveTabHint}</p>
        <div className={styles.list}>
          {otherTabs.map((tab) => (
            <Row key={tab.id} icon={<ChevronRight aria-hidden="true" />} onClick={() => onToTab(tab.id)}>
              {tab.title}
            </Row>
          ))}
          <Row icon={<ArrowLeft aria-hidden="true" />} onClick={() => setStep('menu')}>
            {t.moveBack}
          </Row>
        </div>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet title={title} onClose={onClose}>
      <p className={styles.place} aria-live="polite">
        {t.movePlace(index + 1, count, tabTitle)}
      </p>
      <div className={styles.list}>
        <Row icon={<ArrowUp aria-hidden="true" />} disabled={first} onClick={() => onReorder('up')}>
          {t.moveUp}
        </Row>
        <Row icon={<ArrowDown aria-hidden="true" />} disabled={last} onClick={() => onReorder('down')}>
          {t.moveDown}
        </Row>
        <Row icon={<ArrowUpToLine aria-hidden="true" />} disabled={first} onClick={() => onReorder('top')}>
          {t.moveTop}
        </Row>
        <Row icon={<ArrowDownToLine aria-hidden="true" />} disabled={last} onClick={() => onReorder('bottom')}>
          {t.moveBottom}
        </Row>
        <Row
          icon={<ChevronRight aria-hidden="true" />}
          disabled={otherTabs.length === 0}
          sub={otherTabs.length === 0 ? t.moveNoTabs : undefined}
          onClick={() => setStep('tabs')}
        >
          {t.moveToTab}
        </Row>
      </div>
    </BottomSheet>
  );
}

function Row({
  icon,
  sub,
  disabled,
  onClick,
  children,
}: {
  icon: ReactNode;
  sub?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className={styles.row} disabled={disabled} onClick={onClick}>
      <span className={styles.icon}>{icon}</span>
      <span className={styles.body}>
        <span className={styles.label}>{children}</span>
        {sub && <span className={styles.sub}>{sub}</span>}
      </span>
    </button>
  );
}
