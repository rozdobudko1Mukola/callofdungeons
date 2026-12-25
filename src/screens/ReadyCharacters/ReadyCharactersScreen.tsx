import { ArrowLeft } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { paths } from '../../app/paths';
import { HERO_ICONS } from '../../components/heroIcons';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { actions } from '../../data/actions';
import { track } from '../../data/analytics';
import { useCreate } from '../../data/createFlow';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import { HERO_PARAM, isHeroId, type HeroId } from '../../domain/heroes';
import { plural } from '../../domain/presence';
import { READY_CHARACTERS, spellCount, type ReadyCharacter } from '../../domain/readyCharacters';
import { uk } from '../../strings/uk';
import { ownerName } from '../NewCampaign/NewCampaignScreen';
import styles from './ReadyCharactersScreen.module.css';

const t = uk.ready;

/** State passed to the sheet: the notice about the code is shown there once. */
export type TakenState = { taken: true };

const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase('uk') + s.slice(1);

function numbers({ publicSheet }: ReadyCharacter): string {
  const { hp, ac } = publicSheet.system;
  const spells = spellCount(publicSheet);
  return t.numbers(hp.data.max, ac.data.value) + (spells > 0 ? t.spells(spells, plural(spells, ...t.spellWords)) : '');
}

/**
 * «Готові персонажі» (0.10, 268; spec/landing.md): choose one of four, the
 * character is created by the same batch as a restored copy and the sheet
 * opens in «Гра». Works offline. `?hero=` marks the one chosen on the landing;
 * nothing is created without a press.
 */
export default function ReadyCharactersScreen() {
  const session = useSession();
  const online = useOnline();
  const navigate = useNavigate();
  const create = useCreate();
  const [params] = useSearchParams();
  const [chosen, setChosen] = useState<HeroId | null>(() => {
    const id = params.get(HERO_PARAM);
    return isHeroId(id) ? id : null;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const creating = useRef(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (creating.current || session.status !== 'signedIn') return;
    const hero = READY_CHARACTERS.find((c) => c.id === chosen);
    if (!hero) {
      setError(t.errNone);
      track('Помилка у формі', { форма: 'Готові персонажі', поле: 'Герой' });
      return;
    }
    creating.current = true;
    setBusy(true);
    setError(null);
    const uid = session.user.uid;
    const id = await create(
      { uid, kind: 'character', name: hero.meta.name, source: hero.id },
      () =>
        actions.createCharacter({
          uid,
          ownerDisplayName: ownerName(session),
          meta: hero.meta,
          publicSheet: hero.publicSheet,
        }),
      online,
    );
    if (id === null) {
      // Only a refusal frees the button: after success the screen is left.
      creating.current = false;
      setBusy(false);
      setError(t.error);
      return;
    }
    track('Персонажа створено', { як: 'готовий' });
    const taken: TakenState = { taken: true };
    navigate(paths.sheet.replace(':characterId', id), { replace: true, state: taken });
  }

  return (
    <form className={styles.screen} noValidate onSubmit={onSubmit}>
      <header className={styles.header}>
        <Link to={paths.characters} className={styles.back} aria-label={t.back}>
          <ArrowLeft aria-hidden="true" />
        </Link>
        <h1 className={styles.title}>{t.title}</h1>
      </header>
      {!online && (
        <div className={styles.banner}>
          <Banner kind="offline">
            <b>{t.offlineLead}</b> {t.offlineText}
          </Banner>
        </div>
      )}
      <main className={styles.main}>
        <div className={styles.col}>
          <p className={styles.lead}>{t.lead}</p>
          <div role="radiogroup" aria-label={t.title} className={styles.list}>
            {READY_CHARACTERS.map((c) => {
              const Icon = HERO_ICONS[c.id];
              return (
                <label key={c.id} className={`${styles.card} ${chosen === c.id ? styles.chosen : ''}`}>
                  <input
                    type="radio"
                    name="hero"
                    value={c.id}
                    className="visually-hidden"
                    checked={chosen === c.id}
                    disabled={busy}
                    onChange={() => {
                      setChosen(c.id);
                      setError(null);
                    }}
                  />
                  <Icon className={styles.icon} aria-hidden="true" />
                  <span className={styles.text}>
                    <span className={styles.name}>{c.meta.name}</span>
                    <span className={styles.meta}>{`${c.meta.className} · ${lowerFirst(c.meta.race)}`}</span>
                    <span className={styles.tagline}>{c.tagline}</span>
                    <span className={styles.numbers}>{numbers(c)}</span>
                  </span>
                  <span className={styles.mark} aria-hidden="true" />
                </label>
              );
            })}
          </div>
        </div>
      </main>
      <div className={styles.pinned}>
        {error && (
          <div className={styles.error}>
            <Banner kind="danger">{error}</Banner>
          </div>
        )}
        <Button type="submit" block disabled={busy}>
          {busy ? uk.forms.creating : chosen ? t.take(chosen) : t.takeNone}
        </Button>
      </div>
    </form>
  );
}
