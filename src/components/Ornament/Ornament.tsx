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

/**
 * EmptyVault (DESIGN_SYSTEM розд. 6): vault with steps down and the amber
 * keystone over the title of an empty state, 140 × 96. No icon inside.
 * SVG from docs/design/logo-0.1/OrnScreens.dc.html.
 */
export function EmptyVault({ className }: { className?: string }) {
  return (
    <svg
      className={[styles.ornament, className].filter(Boolean).join(' ')}
      width="140"
      height="96"
      viewBox="0 0 140 96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      data-testid="ornament-empty-vault"
    >
      <g className={styles.line} strokeWidth="1.5">
        <path d="M10 96V70a60 60 0 0 1 120 0v26" />
        <path d="M26 96V70a44 44 0 0 1 88 0v26" />
        <path d="M10 70h16M114 70h16M20 40l13 9M120 40l-13 9M44 18l8 13M96 18l-8 13M70 10v16" />
      </g>
      <g className={styles.lineStrong} strokeWidth="2" strokeLinecap="round">
        <path d="M44 90h52M52 80h36M60 71h20" />
      </g>
      <path className={styles.keystone} d="M66 3h8l-1.5 9h-5z" />
    </svg>
  );
}

/** The vault without its keystone, fallen between the walls: «Щось зламалося» (decision 218). */
export function BrokenVault({ className }: { className?: string }) {
  return (
    <svg
      className={[styles.ornament, className].filter(Boolean).join(' ')}
      width="140"
      height="112"
      viewBox="0 0 120 96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      data-testid="ornament-broken-vault"
    >
      <path className={styles.lineStrong} d="M14 90V48a46 40 0 0 1 38-39M68 9a46 40 0 0 1 38 39v42" strokeWidth="3" />
      <path className={styles.line} d="M26 90V50a34 30 0 0 1 28-29M66 21a34 30 0 0 1 28 29v40" strokeWidth="2" />
      <rect className={styles.keystone} x="55" y="70" width="12" height="14" rx="2" transform="rotate(24 61 77)" />
      <path className={styles.lineStrong} d="M36 90h48M42 84l5 2M78 83l-6 3" strokeWidth="2" />
    </svg>
  );
}
