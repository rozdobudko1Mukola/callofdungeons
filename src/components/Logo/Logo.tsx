import styles from './Logo.module.css';

type Props = {
  /** px: 72 on the login screen, 40 next to the title (DESIGN_SYSTEM розд. 6). */
  size?: number;
  /** Next to the app name in text the mark is decorative. */
  decorative?: boolean;
};

/**
 * Logo «Брама». Placeholder artwork until the approved SVG from the
 * «Логотип 0.1» canvas replaces public/icons/brama-placeholder.svg
 * (spec розд. 9, питання 28).
 */
export function Logo({ size = 72, decorative = false }: Props) {
  return (
    <img
      className={styles.logo}
      src="/icons/brama-placeholder.svg"
      width={size}
      height={size}
      alt={decorative ? '' : 'Поклик Підземелля'}
    />
  );
}
