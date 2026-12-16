import { Link } from 'react-router';
import styles from './NotFoundScreen.module.css';
import { uk } from '../../strings/uk';
import { paths } from '../../app/paths';

export default function NotFoundScreen() {
  return (
    <main className={styles.screen}>
      <h1 className={styles.title}>{uk.screens.notFound}</h1>
      <Link className={styles.link} to={paths.home}>
        {uk.notFound.toHome}
      </Link>
    </main>
  );
}
