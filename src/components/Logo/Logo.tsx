import styles from './Logo.module.css';

type Props = {
  /** px: 72 on the login screen, 40 next to the title (DESIGN_SYSTEM розд. 6). */
  size?: number;
  /** Next to the app name in text the mark is decorative. */
  decorative?: boolean;
};

/** Logo «Брама» from the «Логотип 0.1» canvas (DESIGN_SYSTEM розд. 11). */
export function Logo({ size = 72, decorative = false }: Props) {
  return (
    <img
      className={styles.logo}
      src="/icons/brama.svg"
      width={size}
      height={size}
      alt={decorative ? '' : 'Поклик Підземелля'}
    />
  );
}
