import { useId } from 'react';
import styles from './Ornament.module.css';

/*
 * Ornament «Кам'яна брама» (spec розд. 20, v26; DESIGN_SYSTEM розд. 6, 11).
 * SVG copied from the «Логотип 0.1» canvas (docs/design/logo-0.1/OrnKladkaB.dc.html).
 * All parts are decorative: hidden from screen readers and never take taps.
 */

/** Vault over the login logo, 140 × 120. */
export function VaultArch({ className }: { className?: string }) {
  return (
    <svg
      className={[styles.ornament, styles.line, className].filter(Boolean).join(' ')}
      width="140"
      height="120"
      viewBox="40 70 140 120"
      fill="none"
      strokeWidth="1.5"
      aria-hidden="true"
      focusable="false"
      data-testid="ornament-vault"
    >
      <path d="M40 190V140a70 70 0 0 1 140 0v50" />
      <path d="M58 190V140a52 52 0 0 1 104 0v50" />
      <path d="M40 140h18M162 140h18M50 105l14 10M170 105l-14 10M77 80l9 14M143 80l-9 14M110 70v18" />
    </svg>
  );
}

/** Brick wall at the bottom of the login screen, full width, fading upwards. */
export function BrickWall({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  const brick = `brick-${id}`;
  const fade = `fade-${id}`;
  const mask = `wallMask-${id}`;
  return (
    <svg
      className={[styles.ornament, className].filter(Boolean).join(' ')}
      width="100%"
      height="140"
      aria-hidden="true"
      focusable="false"
      data-testid="ornament-wall"
    >
      <defs>
        <pattern id={brick} width="40" height="24" patternUnits="userSpaceOnUse">
          <path
            className={styles.line}
            d="M0 0.75H40M0 12.75H40M20 0V12M0 12V24M40 12V24"
            fill="none"
            strokeWidth="1.5"
          />
        </pattern>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".6" stopColor="#fff" stopOpacity="1" />
        </linearGradient>
        <mask id={mask}>
          <rect width="100%" height="140" fill={`url(#${fade})`} />
        </mask>
      </defs>
      <rect width="100%" height="140" fill={`url(#${brick})`} mask={`url(#${mask})`} />
    </svg>
  );
}

/** Divider: line with two bricks and the amber keystone. For later screens (profile). */
export function Divider({ className }: { className?: string }) {
  return (
    <svg
      className={[styles.ornament, styles.divider, className].filter(Boolean).join(' ')}
      viewBox="0 0 320 32"
      height="32"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <path className={styles.line} d="M4 16H112M208 16H316" strokeWidth="1.5" />
      <g className={styles.lineStrong} strokeWidth="1.5">
        <rect x="114" y="9" width="26" height="14" rx="2" />
        <rect x="180" y="9" width="26" height="14" rx="2" />
      </g>
      <path className={styles.keystone} d="M147 7h26l-4 18h-18z" />
    </svg>
  );
}

/** Corner masonry, 48 × 48. `position="end"` is the bottom-right copy, rotated 180°. */
export function CornerOrnament({ position = 'start', className }: { position?: 'start' | 'end'; className?: string }) {
  return (
    <svg
      className={[styles.ornament, styles.lineStrong, position === 'end' && styles.rotated, className]
        .filter(Boolean)
        .join(' ')}
      width="48"
      height="48"
      viewBox="0 0 48 48"
      fill="none"
      strokeLinecap="round"
      strokeWidth="1.5"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="4" y="4" width="28" height="10" rx="1.5" />
      <rect x="4" y="18" width="14" height="10" rx="1.5" />
      <rect x="4" y="32" width="28" height="10" rx="1.5" />
    </svg>
  );
}
