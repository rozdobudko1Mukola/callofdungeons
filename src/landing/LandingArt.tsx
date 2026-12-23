// Pictures of the landing, SVG from the mockup «Main» (docs/design/screens-0.10).
// All decorative. The ids are fixed: there is one landing on the page.
import { useEffect, useRef } from 'react';
import styles from './LandingArt.module.css';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={`${styles.logo} ${className ?? ''}`} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M14 88H86M22 88V44a28 28 0 0 1 56 0v44M34 88V48a16 16 0 0 1 32 0v40M37 81h26M41 74h18" />
      <path className={styles.keystone} d="M45 11h10l-2 10h-6z" />
    </svg>
  );
}

const FLAME = 'M16 0c2 8 10 11 10 19a10 10 0 0 1-20 0c0-5 4-7 5-11 2 2 3 4 3 6 3-4 3-9 2-14z';

export function Torch({ className, flame }: { className?: string; flame?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 60" aria-hidden="true">
      <path className={`${styles.fire} ${flame ?? ''}`} d={FLAME} />
      <path className={styles.stone} d="M9 30h14l-3 28h-8z" />
    </svg>
  );
}

/** Brick on both sides of a wide screen; the pattern is also the wall of the gate. */
export function Brick({ className }: { className?: string }) {
  return (
    <svg className={className} width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id="land-brick" width="50" height="30" patternUnits="userSpaceOnUse">
          <path className={styles.brick} d="M0 .75H50M0 15.75H50M25 0V15M0 15V30M50 15V30" />
        </pattern>
        <linearGradient id="land-sides">
          <stop className={styles.maskEdge} offset="0" />
          <stop className={styles.maskNone} offset=".07" />
          <stop className={styles.maskNone} offset=".93" />
          <stop className={styles.maskEdge} offset="1" />
        </linearGradient>
        <mask id="land-sides-mask">
          <rect width="100%" height="100%" fill="url(#land-sides)" />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill="url(#land-brick)" mask="url(#land-sides-mask)" />
    </svg>
  );
}

const TORCH = 'c2 9 12 13 12 23a12 12 0 0 1-24 0c0-6 5-8 6-13 2 2 4 5 4 7 3-5 3-11 2-17z';
/** The bars hang 120 units up at the start and are out of the arch at 400. */
const LIFT_START = 120;
const LIFT_END = 400;
const LIFT_PER_PX = 1.1;

/**
 * The gate: the bars follow the scroll, up while the page goes down and down
 * on the way back (274). Scrolling itself is native. «Зменшити рух»: up from the start, by CSS.
 */
export function Gate({ className }: { className?: string }) {
  const bars = useRef<SVGGElement>(null);
  useEffect(() => {
    const onScroll = () => {
      // iPhone scrolls a little above the top: the bars stay as at the first opening.
      const lift = Math.min(LIFT_END, LIFT_START + Math.max(0, window.scrollY) * LIFT_PER_PX);
      if (bars.current) bars.current.style.transform = `translateY(${-lift}px)`;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className={className}>
      <svg className={styles.gate} viewBox="0 0 1200 460" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
        <defs>
          <radialGradient id="land-fire" cy=".8">
            <stop className={styles.stopFire} />
            <stop className={styles.stopDark} offset="1" />
          </radialGradient>
          <radialGradient id="land-light">
            <stop className={styles.stopLight} />
            <stop className={styles.stopNone} offset="1" />
          </radialGradient>
          <clipPath id="land-arch">
            <path d="M490 460V170a110 110 0 0 1 220 0V460Z" />
          </clipPath>
          <linearGradient id="land-wall" x1="0" y1="0" x2="0" y2="1">
            <stop className={styles.stopWallTop} offset="0" />
            <stop className={styles.stopWall} offset="1" />
          </linearGradient>
        </defs>
        <path className={styles.wall} d="M0 0H1200V460H0Z" />
        <path fill="url(#land-brick)" d="M0 0H1200V460H0Z" />
        <path fill="url(#land-wall)" d="M0 0H1200V460H0Z" />
        <g clipPath="url(#land-arch)">
          <path fill="url(#land-fire)" d="M490 60H710V460H490Z" />
          <path
            className={styles.stairs}
            d="M490 460V425H710V460ZM512 425V396H688V425ZM534 396V371H666V396ZM556 371V350H644V371ZM574 350V333H626V350Z"
          />
          <path className={styles.stairEdges} d="M490 425H710M512 396H688M534 371H666M556 350H644M574 333H626" />
          <g ref={bars} className={styles.bars} data-testid="gate-bars">
            <path d="M520 0V420M560 0V420M600 0V420M640 0V420M680 0V420M490 130H710M490 210H710M490 290H710M490 370H710" />
          </g>
        </g>
        <path className={styles.arch} d="M490 460V170a110 110 0 0 1 220 0V460" />
        <path
          className={styles.joints}
          d="M483 200h14M483 280h14M483 360h14M703 200h14M703 280h14M703 360h14M517 88l10 10M683 88l-10 10"
        />
        <path className={styles.fire} d="M584 40h32l-7 38h-18z" />
        {[410, 790].map((x) => (
          <g key={x}>
            <circle cx={x} cy="240" r="130" fill="url(#land-light)" />
            <path className={styles.fire} d={`M${x} 212${TORCH}`} />
            <path className={styles.stone} d={`M${x - 9} 250h18l-4 36h-10z`} />
          </g>
        ))}
      </svg>
    </div>
  );
}
