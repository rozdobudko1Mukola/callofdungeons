import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { paths } from '../../app/paths';
import { HowTo } from '../../components/HowTo/HowTo';
import { EXAMPLES_SOURCE } from '../../domain/exampleCreatures';
import { uk } from '../../strings/uk';
import styles from './HowToScreen.module.css';

const t = uk.howTo;

/** «Як користуватися» from the profile (208): the steps of the landing; no data, so it also works offline. */
export default function HowToScreen() {
  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Link to={paths.profile} className={styles.back} aria-label={t.back}>
          <ArrowLeft aria-hidden="true" />
        </Link>
        <h1 className={styles.title}>{t.title}</h1>
      </header>
      <main className={styles.main}>
        <HowTo />
        {/* An installed app never shows the landing, so the attribution is here too (CC BY 4.0, word for word). */}
        <p className={styles.source} lang="en">
          {EXAMPLES_SOURCE}
        </p>
      </main>
    </div>
  );
}
