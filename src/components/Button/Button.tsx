import type { ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  /** Full width of the column. */
  block?: boolean;
};

/** Button from DESIGN_SYSTEM розд. 6 (variants used so far). */
export function Button({ variant = 'primary', block = false, className, type = 'button', ...rest }: Props) {
  const cls = [styles.button, styles[variant], block ? styles.block : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  return <button type={type} className={cls} {...rest} />;
}
