import { useId, useRef, useState, type FormEvent } from 'react';
import { EMPTY_SPELL, SPELL_LEVELS, SPELL_LIMITS, normalizeSpell, spellGroups, type Spell } from '../domain/spells';
import { uk } from '../strings/uk';
import { DEMO_SPELLS } from './demoData';
import styles from './Landing.module.css';

const t = uk.landing.magic;
const app = uk.spells;
const NEW = { name: '', level: '', description: '' };

/** The block «Закляття» (spec/spells.md) in memory: groups by level, a press opens the description, own spells are added. */
export function SpellsDemo() {
  const ids = useId();
  const [spells, setSpells] = useState<Spell[]>(DEMO_SPELLS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<typeof NEW | null>(null);
  const [wrong, setWrong] = useState(false);
  const [said, setSaid] = useState('');
  const nextId = useRef(1);
  const add = useRef<HTMLButtonElement>(null);
  const nameField = useRef<HTMLInputElement>(null);

  const change = (part: Partial<typeof NEW>) => {
    setForm({ ...(form ?? NEW), ...part });
    if (part.name) setWrong(false);
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const level = form.level === '' ? null : Number(form.level);
    const data = normalizeSpell({ ...EMPTY_SPELL, name: form.name, level, description: form.description });
    if (!data) {
      setWrong(true);
      nameField.current?.focus();
      return;
    }
    const id = `new-${nextId.current++}`;
    setSpells([...spells, { ...data, id }]);
    setOpenId(id);
    setForm(null);
    setSaid(uk.landing.blocks.added(data.name));
    add.current?.focus();
  };

  return (
    <section className={styles.block} aria-label={uk.landing.blocks.titles.spells}>
      <h3 className={styles.blockTitle}>{uk.landing.heroes.spells(spells.length)}</h3>
      {spellGroups(spells).map((g) => (
        <div key={g.level ?? 'none'} className={styles.spellGroup}>
          <h4 className={styles.label}>{app.group(g.level)}</h4>
          <ul className={styles.rows}>
            {g.spells.map((s) => {
              const open = s.id === openId;
              const facts = [s.castingTime, s.range, s.duration].filter(Boolean).join(' · ');
              return (
                <li key={s.id}>
                  <button type="button" className={styles.spell} aria-expanded={open} onClick={() => setOpenId(open ? null : s.id)}>
                    <span>{s.name}</span>
                    <span aria-hidden="true">{open ? '−' : '+'}</span>
                  </button>
                  {open && (
                    <div className={styles.spellCard}>
                      {facts && <p className={styles.caption}>{facts}</p>}
                      <p>{s.description || app.bare}</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className={`${styles.stack} ${styles.spellAdd}`}>
        <button
          ref={add}
          type="button"
          className={styles.button}
          aria-expanded={form !== null}
          onClick={() => {
            setForm(form ? null : NEW);
            setWrong(false);
          }}
        >
          {app.add}
        </button>
        {form && (
          <form className={styles.stack} onSubmit={save} noValidate aria-label={app.newTitle}>
            <label className={styles.label} htmlFor={`${ids}-name`}>
              {app.name}
            </label>
            <input
              ref={nameField}
              id={`${ids}-name`}
              type="text"
              className={styles.input}
              autoComplete="off"
              maxLength={SPELL_LIMITS.name}
              aria-invalid={wrong}
              aria-describedby={wrong ? `${ids}-error` : undefined}
              value={form.name}
              onChange={(e) => change({ name: e.target.value })}
            />
            {wrong && (
              <p id={`${ids}-error`} className={styles.error} role="alert">
                {app.errName}
              </p>
            )}
            <label className={styles.label} htmlFor={`${ids}-level`}>
              {app.levelField}
            </label>
            <select id={`${ids}-level`} className={styles.input} value={form.level} onChange={(e) => change({ level: e.target.value })}>
              <option value="">{app.levelNone}</option>
              {SPELL_LEVELS.map((n) => (
                <option key={n} value={n}>
                  {app.level(n)}
                </option>
              ))}
            </select>
            <label className={styles.label} htmlFor={`${ids}-text`}>
              {app.description}
            </label>
            <textarea
              id={`${ids}-text`}
              className={`${styles.input} ${styles.spellText}`}
              maxLength={SPELL_LIMITS.description}
              value={form.description}
              onChange={(e) => change({ description: e.target.value })}
            />
            <p className={styles.caption}>{t.more}</p>
            <button type="submit" className={`${styles.button} ${styles.main}`}>
              {uk.bestiary.save}
            </button>
          </form>
        )}
      </div>
      <p className="visually-hidden" role="status">
        {said}
      </p>
    </section>
  );
}
