import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { paths } from '../app/paths';
import { HERO_ICONS } from '../components/heroIcons';
import { HowTo } from '../components/HowTo/HowTo';
import { track, type LandingPart } from '../data/analytics';
import { changeSlotUsed, hpLevel, slotLevels } from '../domain/blocks';
import { challengeOf, challenges, findCreatures, kindOf, NO_FILTER } from '../domain/bestiary';
import { EXAMPLE_CREATURES, EXAMPLES_CHANGES, EXAMPLES_SOURCE } from '../domain/exampleCreatures';
import { HERO_PARAM } from '../domain/heroes';
import { uk } from '../strings/uk';
import {
  DEMO_HEROES,
  FIGHT,
  CREATURE_CARDS,
  SHEET_BLOCKS,
  SHEET_ROWS,
  SLOTS,
  SUPPLIES,
  nextTurn,
  type DemoRow,
  type Fight,
  type SheetBlock,
} from './demoData';
import { Brick, Gate, LogoMark, Torch } from './LandingArt';
import { NotesDemo } from './NotesDemo';
import { SpellsDemo } from './SpellsDemo';
import styles from './Landing.module.css';

const t = uk.landing;
const START = 'start';

const onSignIn = () => track('Лендінг: увійти', { кнопка: 'Увійти' });

/** «Лендінг: частина»: the part has come a quarter of the way up the screen. Tall parts never fit whole. */
function useSeen<T extends Element>(part: LandingPart) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver !== 'function') return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        watcher.disconnect();
        track('Лендінг: частина', { частина: part });
      },
      { rootMargin: '0px 0px -25% 0px' },
    );
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [part]);
  return ref;
}

/**
 * The landing (0.10; spec/landing.md, mockup «Main»). The build renders it into
 * index.html, so it reads without scripts; here it only comes alive. No router,
 * session or Firebase inside: links are plain addresses, the demos live in memory.
 */
export function Landing() {
  const intro = useSeen<HTMLDivElement>('Вступ');
  return (
    <div className={styles.page}>
      <Brick className={styles.side} />
      <header className={`${styles.inner} ${styles.header}`}>
        <LogoMark className={styles.logo} />
        <span className={styles.brand}>{uk.appName}</span>
        <a className={styles.button} href={paths.login} onClick={onSignIn}>
          {t.signIn}
        </a>
      </header>
      <Gate className={styles.gate} />
      <main className={styles.inner}>
        <div ref={intro} className={styles.intro}>
          <h1 className={styles.heading}>{t.heading}</h1>
          <p className={styles.lead}>{t.lead}</p>
          <div className={styles.introLinks}>
            <a className={`${styles.button} ${styles.main}`} href={paths.login} onClick={onSignIn}>
              {t.signIn}
            </a>
            <a className={`${styles.button} ${styles.link}`} href={`#${START}`}>
              {t.howLink}
            </a>
          </div>
        </div>
        <Heroes />
        <Blocks />
        <Slots />
        <Combat />
        <Bestiary />
        <Floor part="Нотатки" demo title={t.notes.title} text={t.notes.text}>
          <NotesDemo />
        </Floor>
        <Floor part="Папір" title={t.paper.title} text={t.paper.text}>
          <div className={styles.stack}>
            <dl className={styles.pairs}>
              {t.paper.pairs.map(([paper, app]) => (
                <div key={paper}>
                  <dt>{paper}</dt>
                  <dd>{app}</dd>
                </div>
              ))}
            </dl>
            <p className={styles.honest}>{t.paper.honest}</p>
          </div>
        </Floor>
        <Floor part="Як почати" id={START} title={t.start.title} text={t.start.text}>
          <div className={styles.stackWide}>
            <HowTo />
            <a className={`${styles.button} ${styles.main} ${styles.wideButton}`} href={paths.login} onClick={onSignIn}>
              {t.signIn}
            </a>
            <p className={styles.muted}>{t.start.data}</p>
            <p className={styles.muted}>{t.start.statistics}</p>
          </div>
        </Floor>
      </main>
      <footer className={`${styles.inner} ${styles.footer}`}>
        <p lang="en">{EXAMPLES_SOURCE}</p>
        <p>{EXAMPLES_CHANGES}</p>
      </footer>
    </div>
  );
}

/** One floor of the way down: the torch with the text and, on a wide screen on the right, the demo. */
function Floor({
  part,
  demo = false,
  id,
  title,
  text,
  children,
}: {
  part: LandingPart;
  /** Its buttons are a demo: the first press is told to the statistics. */
  demo?: boolean;
  id?: string;
  title: string;
  text: string;
  children: ReactNode;
}) {
  const ref = useSeen<HTMLElement>(part);
  const onPress = (e: MouseEvent) => {
    if ((e.target as Element).closest('button:not([aria-disabled="true"]), input, textarea')) track('Лендінг: демо', { демо: part });
  };
  return (
    <section ref={ref} onClickCapture={demo ? onPress : undefined} id={id} className={styles.floor} aria-label={title}>
      <span className={styles.glow} aria-hidden="true" />
      <div className={styles.floorHead}>
        <Torch className={styles.torch} flame={styles.flame} />
        <h2 className={styles.floorTitle}>{title}</h2>
        <p className={styles.floorText}>{text}</p>
      </div>
      {children}
    </section>
  );
}

function Bar({ hp, max }: { hp: number; max: number }) {
  const { percent, level } = hpLevel(hp, max);
  return (
    <div className={styles.bar} aria-hidden="true">
      <div className={`${styles.barFill} ${styles[level]}`} style={{ width: `${percent}%` }} />
    </div>
  );
}

function Rows({ rows }: { rows: DemoRow[] }) {
  return (
    <ul className={styles.rows}>
      {rows.map((r) => (
        <li key={r.name} className={styles.row}>
          <span>{r.name}</span>
          {r.value && <span className={styles.rowValue}>{r.value}</span>}
        </li>
      ))}
    </ul>
  );
}

function Step({ label, sign, onClick, disabled }: { label: string; sign: '−' | '+'; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className={`${styles.button} ${styles.square}`} aria-label={label} disabled={disabled} onClick={onClick}>
      {sign}
    </button>
  );
}

function Heroes() {
  const h = t.heroes;
  const [index, setIndex] = useState(0);
  const [hp, setHp] = useState(() => DEMO_HEROES.map((x) => x.hpMax));
  const hero = DEMO_HEROES[index]!;
  const now = hp[index]!;
  const change = (d: number) => setHp(hp.map((x, i) => (i === index ? Math.max(0, Math.min(hero.hpMax, x + d)) : x)));

  return (
    <Floor part="Герої" demo title={h.title} text={h.text}>
      <div className={styles.stack}>
        <div role="group" aria-label={h.group} className={styles.heroes}>
          {DEMO_HEROES.map((x, i) => {
            const Icon = HERO_ICONS[x.id];
            return (
              <button key={x.id} type="button" className={`${styles.button} ${styles.hero}`} aria-pressed={i === index} onClick={() => setIndex(i)}>
                <Icon aria-hidden="true" />
                <span>{x.className}</span>
              </button>
            );
          })}
        </div>
        <div className={styles.heroName} role="status">
          <h3 className={styles.demoTitle}>{hero.name}</h3>
          <p className={styles.caption}>{hero.about}</p>
        </div>
        <div className={styles.two}>
          <div className={styles.stack}>
            <div className={styles.block}>
              <div className={styles.label}>{h.hp}</div>
              <div className={styles.hp}>
                <Step label={h.hpMinus} sign="−" onClick={() => change(-1)} />
                <div className={styles.hpValue} role="status">
                  <span className={styles.hpNow}>{now}</span> / {hero.hpMax}
                </div>
                <Step label={h.hpPlus} sign="+" onClick={() => change(1)} />
              </div>
              <Bar hp={now} max={hero.hpMax} />
            </div>
            <dl className={styles.tiles}>
              {hero.tiles.map((x) => (
                <div key={x.name} className={`${styles.block} ${styles.static} ${styles.tile}`}>
                  <dt className={styles.small}>{x.name}</dt>
                  <dd className={styles.number}>{x.value}</dd>
                </div>
              ))}
            </dl>
            <div className={`${styles.block} ${styles.static}`}>
              <div className={styles.label}>{h.abilities}</div>
              <Abilities cells={hero.abilities} />
            </div>
          </div>
          <div className={styles.stack}>
            {hero.blocks.map((b) => (
              <div key={b.title} className={`${styles.block} ${styles.static}`}>
                <div className={styles.label}>{b.title}</div>
                <Rows rows={b.rows} />
              </div>
            ))}
          </div>
        </div>
        <a
          className={`${styles.button} ${styles.main} ${styles.wideButton}`}
          href={`${paths.login}?${HERO_PARAM}=${hero.id}`}
          onClick={() => track('Лендінг: увійти', { кнопка: 'Увійти й узяти' })}
        >
          {h.take(hero.firstName)}
        </a>
      </div>
    </Floor>
  );
}

function Abilities({ cells, boxed = false }: { cells: { name: string; value: string; note?: string }[]; boxed?: boolean }) {
  return (
    <dl className={`${styles.abilities} ${boxed ? styles.boxed : ''}`}>
      {cells.map((c) => (
        <div key={c.name}>
          <dt className={styles.small}>{c.name}</dt>
          <dd className={styles.number}>{c.value}</dd>
          {c.note && <dd className={styles.caption}>{c.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

function Blocks() {
  const b = t.blocks;
  const [mine, setMine] = useState<SheetBlock[]>(['spells', 'weapons', 'supplies']);
  const [counts, setCounts] = useState(() => SUPPLIES.map((x) => x.count));
  const [said, setSaid] = useState('');

  const toggle = (key: SheetBlock) => {
    const on = mine.includes(key);
    setMine(on ? mine.filter((x) => x !== key) : [...mine, key]);
    setSaid(on ? b.removed(b.titles[key]) : b.added(b.titles[key]));
  };
  const up = (key: SheetBlock, i: number) => {
    const next = mine.filter((x) => x !== key);
    next.splice(i - 1, 0, key);
    setMine(next);
    setSaid(b.place(b.titles[key], i, mine.length));
  };

  return (
    <Floor part="Блоки" demo title={b.title} text={b.text}>
      <div className={styles.stackWide}>
        <div role="group" aria-label={b.group} className={styles.chips}>
          {SHEET_BLOCKS.map((key) => {
            const on = mine.includes(key);
            return (
              <button key={key} type="button" className={styles.button} aria-pressed={on} onClick={() => toggle(key)}>
                <span aria-hidden="true">{on ? '✓' : '+'}</span> {b.types[key]}
              </button>
            );
          })}
        </div>
        <p className="visually-hidden" role="status">
          {said}
        </p>
        {mine.map((key, i) => (
          <section key={key} className={styles.block} aria-label={b.titles[key]}>
            <div className={styles.blockHead}>
              <div>
                <h3 className={styles.blockTitle}>{b.titles[key]}</h3>
                {b.titles[key] !== b.types[key] && <p className={styles.caption}>{b.types[key]}</p>}
              </div>
              {/* `aria-disabled`: the block that has just reached the top keeps the focus on its button. */}
              <button type="button" className={styles.button} aria-label={b.upLabel(b.titles[key])} aria-disabled={i === 0} onClick={() => i > 0 && up(key, i)}>
                {b.up}
              </button>
            </div>
            {key === 'supplies' ? (
              <ul className={`${styles.rows} ${styles.ruled}`}>
                {SUPPLIES.map(({ name }, n) => {
                  const change = (d: number) => setCounts(counts.map((x, m) => (m === n ? Math.max(0, x + d) : x)));
                  return (
                    <li key={name} className={styles.row}>
                      <span>{name}</span>
                      <span className={styles.steps}>
                        <Step label={b.less(name)} sign="−" onClick={() => change(-1)} />
                        <span className={styles.count} role="status">
                          {counts[n]}
                        </span>
                        <Step label={b.more(name)} sign="+" onClick={() => change(1)} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className={styles.ruled}>
                <Rows rows={SHEET_ROWS[key]} />
              </div>
            )}
          </section>
        ))}
        {mine.length === 0 && <p className={`${styles.block} ${styles.static} ${styles.nothing}`}>{b.empty}</p>}
      </div>
    </Floor>
  );
}

/** The block «Комірки» as in «Гра»: diamonds and a counter. «Закляття» beside it is another block, not linked with it, as in the sheet (237). */
function Slots() {
  const s = t.magic;
  const [data, setData] = useState(SLOTS.data);
  const [said, setSaid] = useState<string>(s.start);

  const change = (level: string, delta: 1 | -1) => {
    const next = changeSlotUsed(data, level, delta);
    const { total, used } = next[level]!;
    setData(next);
    setSaid(used === total ? s.none(level) : s.left(level, total - used, total));
  };

  return (
    <Floor part="Закляття" demo title={s.title} text={s.text}>
      <div className={styles.two}>
        <section className={styles.block} aria-label={SLOTS.title}>
          <h3 className={styles.blockTitle}>{SLOTS.title}</h3>
          <ul className={`${styles.rows} ${styles.ruled}`}>
            {slotLevels(data).map(({ level, total, used }) => {
              const left = total - used;
              return (
                <li key={level} className={`${styles.row} ${styles.slots}`}>
                  <span className={styles.slotsLevel}>{uk.sheet.slotLevel(level)}</span>
                  <Step label={uk.sheet.slotSpend(level)} sign="−" disabled={left === 0} onClick={() => change(level, 1)} />
                  <span className={styles.pips} aria-hidden="true">
                    {Array.from({ length: total }, (_, i) => (
                      <i key={i} className={i < left ? '' : styles.used} />
                    ))}
                  </span>
                  <Step label={uk.sheet.slotReturn(level)} sign="+" disabled={used === 0} onClick={() => change(level, -1)} />
                  <span className={styles.rowValue} role="img" aria-label={uk.sheet.slotsLeftLabel(level, left, total)}>
                    {uk.sheet.slotsLeft(left, total)}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className={`${styles.muted} ${styles.slotsSaid}`} role="status">
            {said}
          </p>
        </section>
        <SpellsDemo />
      </div>
    </Floor>
  );
}

function Combat() {
  const c = t.combat;
  const [fight, setFight] = useState<Fight>({ fighters: FIGHT, turn: 0, round: 1 });
  const [said, setSaid] = useState<string>(c.start);
  const { fighters, turn, round } = fight;

  const hit = (i: number, d: number) => {
    const f = fighters[i]!;
    const hp = Math.max(0, Math.min(f.hpMax, f.hp + d));
    setFight({ ...fight, fighters: fighters.map((x, n) => (n === i ? { ...x, hp } : x)) });
    setSaid(hp > 0 ? c.left(f.name, hp) : c.down(f.name));
  };
  const next = () => {
    const after = nextTurn(fight);
    const { name } = after.fighters[after.turn]!;
    setFight(after);
    setSaid(after.round > round ? c.newRound(after.round, name) : c.turn(name));
  };

  return (
    <Floor part="Бій" demo title={c.title} text={c.text}>
      <div className={`${styles.block} ${styles.stack}`}>
        <div className={styles.blockHead}>
          <h3 className={styles.demoTitle}>{c.round(round)}</h3>
          <button type="button" className={`${styles.button} ${styles.main}`} onClick={next}>
            {c.next}
          </button>
        </div>
        <ol className={`${styles.rows} ${styles.queue}`} aria-label={c.queue}>
          {fighters.map((_, k) => {
            const i = (turn + k) % fighters.length;
            const f = fighters[i]!;
            const cls = k === 0 ? styles.active : f.hp === 0 ? styles.fallen : '';
            return (
              <li key={f.name} className={`${styles.fighter} ${cls}`} aria-current={k === 0 ? 'step' : undefined}>
                <span className={styles.initiative}>{f.initiative}</span>
                <div>
                  <div className={styles.fighterHead}>
                    <b>{k === 0 ? `${f.name} ${c.turnMark}` : f.name}</b>
                    <span className={styles.fighterHp}>
                      {f.hp} / {f.hpMax}
                    </span>
                  </div>
                  <Bar hp={f.hp} max={f.hpMax} />
                </div>
                {f.npc && (
                  <span className={styles.steps}>
                    <Step label={c.minus(f.name)} sign="−" disabled={f.hp === 0} onClick={() => hit(i, -1)} />
                    <Step label={c.plus(f.name)} sign="+" disabled={f.hp >= f.hpMax} onClick={() => hit(i, 1)} />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <p className={styles.muted} role="status">
          {said}
        </p>
      </div>
    </Floor>
  );
}

/** The bestiary with the ten examples: search and «Небезпечність», a card, «Показати гравцям» (spec/bestiary.md, spec/player-bestiary.md). */
function Bestiary() {
  const c = t.creature;
  const [query, setQuery] = useState('');
  const [levels, setLevels] = useState<string[]>(['1/4']);
  const [id, setId] = useState('srd-goblin');
  /** What the players see, the last shown first. */
  const [shown, setShown] = useState<string[]>([]);
  const found = findCreatures(EXAMPLE_CREATURES, { ...NO_FILTER, query, challenges: levels });
  const card = CREATURE_CARDS[id]!;
  const isShown = shown.includes(id);
  const last = shown[0] === undefined ? null : CREATURE_CARDS[shown[0]]!;
  const linesOf = (x: typeof card) =>
    x.lines.map((l) => (
      <p key={l.name}>
        <b>{l.name}</b> {l.text}
      </p>
    ));

  return (
    <Floor part="Істота" demo title={c.title} text={c.text}>
      <div className={styles.stackWide}>
        <section aria-label={c.bestiary} className={styles.stack}>
          <p className={styles.label}>{c.bestiary}</p>
          <input
            type="text"
            className={styles.input}
            aria-label={uk.bestiary.search}
            placeholder={uk.bestiary.search}
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div role="group" aria-label={uk.bestiary.challenge} className={styles.chips}>
            <span className={`${styles.caption} ${styles.chipsLabel}`} aria-hidden="true">
              {uk.bestiary.challenge}
            </span>
            {challenges(EXAMPLE_CREATURES).map((x) => {
              const on = levels.includes(x);
              return (
                <button key={x} type="button" className={styles.button} aria-pressed={on} onClick={() => setLevels(on ? levels.filter((y) => y !== x) : [...levels, x])}>
                  {x}
                </button>
              );
            })}
          </div>
          <ul className={styles.two} aria-label={c.list}>
            {found.map((x) => (
              <li key={x.id}>
                <button type="button" className={`${styles.button} ${styles.creature}`} aria-pressed={x.id === id} onClick={() => setId(x.id)}>
                  <span>{x.name}</span>
                  <span className={styles.caption}>{c.row(kindOf(x), challengeOf(x))}</span>
                </button>
              </li>
            ))}
          </ul>
          <div role="status">{found.length === 0 && <p className={`${styles.block} ${styles.static} ${styles.nothing}`}>{uk.notes.noneTitle}</p>}</div>
        </section>
        <div className={styles.two}>
          <section aria-label={c.master} className={styles.stack}>
            <p className={styles.label}>{c.master}</p>
            <div className={`${styles.block} ${styles.stackWide}`}>
              <div role="status">
                <h3 className={styles.demoTitle}>{card.name}</h3>
                <p className={styles.caption}>{card.about}</p>
              </div>
              <Abilities cells={card.abilities} boxed />
              {linesOf(card)}
              {id === 'srd-goblin' && <p className={styles.caption}>{c.note}</p>}
              <button
                type="button"
                className={`${styles.button} ${isShown ? '' : styles.main}`}
                onClick={() => setShown(isShown ? shown.filter((x) => x !== id) : [id, ...shown])}
              >
                {isShown ? c.hide : c.show}
              </button>
            </div>
          </section>
          <section aria-label={c.player} className={styles.stack}>
            <p className={styles.label}>{c.player}</p>
            <div role="status" className={styles.stack}>
              {last ? (
                <>
                  <div className={`${styles.block} ${styles.stackWide} ${styles.shown}`}>
                    <div className={styles.blockHead}>
                      <div>
                        <h3 className={styles.demoTitle}>{last.name}</h3>
                        <p className={styles.caption}>{last.about}</p>
                      </div>
                      <span className={styles.badge}>{c.isNew}</span>
                    </div>
                    {linesOf(last)}
                  </div>
                  {shown.slice(1).map((x) => (
                    <p key={x} className={styles.block}>
                      {CREATURE_CARDS[x]!.name}
                    </p>
                  ))}
                </>
              ) : (
                <p className={`${styles.block} ${styles.static} ${styles.nothing}`}>{c.nothing}</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </Floor>
  );
}
