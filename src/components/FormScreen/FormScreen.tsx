import { Info, X } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import { Link } from 'react-router';
import { uk } from '../../strings/uk';
import styles from './FormScreen.module.css';

type Props = {
  title: string;
  /** Where ✕ «Закрити» leads. */
  closeTo: string;
  banner?: ReactNode;
  children: ReactNode;
  /** Error strip and the submit button at the bottom. */
  footer: ReactNode;
  onSubmit: (e: FormEvent) => void;
};

/** Creation form frame (schemes 20, 21): ✕, title, fields, button at the bottom. */
export function FormScreen({ title, closeTo, banner, children, footer, onSubmit }: Props) {
  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Link to={closeTo} className={styles.close} aria-label={uk.forms.close}>
          <X aria-hidden="true" />
        </Link>
        <h1 className={styles.title}>{title}</h1>
      </header>
      <form className={styles.form} noValidate onSubmit={onSubmit}>
        {banner}
        {children}
        <div className={styles.footer}>{footer}</div>
      </form>
    </div>
  );
}

/** Dashed info box under the fields. */
export function InfoBox({ children }: { children: ReactNode }) {
  return (
    <div className={styles.info}>
      <Info aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
