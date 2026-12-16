import type { ReactNode } from 'react';
import styles from './ScreenStub.module.css';
import { uk } from '../../strings/uk';

type Props = {
  title: string;
  /** Scheme number from wireframes / «Екрани 0.1» canvas. */
  scheme?: string;
  children?: ReactNode;
};

/** Temporary placeholder for a 0.1 screen that is not built yet. */
export function ScreenStub({ title, scheme, children }: Props) {
  return (
    <main className={styles.screen}>
      <h1 className={styles.title}>{title}</h1>
      {children}
      <p className={styles.note}>
        {uk.stub.inProgress}
        {scheme ? ` · ${uk.stub.scheme(scheme)}` : ''}
      </p>
    </main>
  );
}
