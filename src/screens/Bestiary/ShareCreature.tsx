import { Check, Eye } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { actions } from '../../data/actions';
import { track } from '../../data/analytics';
import { useBestiary } from '../../data/bestiary';
import { useCampaign } from '../../data/hooks';
import { useOnline } from '../../data/useOnline';
import { useRoster, type RosterRow } from '../../data/useRoster';
import type { Creature } from '../../domain/bestiary';
import { orderRows } from '../../domain/cardOrder';
import { sameShown, sharePlan, type SharedCard } from '../../domain/sharedCreatures';
import { uk } from '../../strings/uk';
import styles from './Bestiary.module.css';

const t = uk.share;

/** «Зняти всіх» / «Позначити всіх» only for a list this long. */
const ALL_FROM = 3;

/**
 * «Показати гравцям» (0.9, decisions 250, 259): one button on the creature
 * card and on an NPC taken from the bestiary. Above it, who sees the card in
 * this campaign and whether the players still have an older copy.
 */
export function ShareCreature({ creature }: { creature: Creature }) {
  const { campaignId = '' } = useParams();
  const online = useOnline();
  const { shown, retry } = useBestiary();
  const [attempt, setAttempt] = useState(0);
  const roster = useRoster(campaignId, attempt);
  const campaign = useCampaign(campaignId);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  if (shown === 'loading' || roster.kind === 'loading') return null;
  if (shown === 'noCopy' || roster.kind === 'noCopy') {
    // Without the present marks «Готово» could hide the card from somebody.
    return online ? (
      <section className={styles.shared} aria-label={t.region}>
        <p className={styles.hint}>{t.unknown}</p>
        <Button
          variant="secondary"
          block
          onClick={() => {
            retry();
            setAttempt((n) => n + 1);
          }}
        >
          {uk.bestiary.errorRetry}
        </Button>
      </section>
    ) : (
      <p className={styles.dashed}>{t.unknownOffline}</p>
    );
  }

  const order = campaign.status === 'ready' ? campaign.data.settings?.cardOrder : undefined;
  const rows = orderRows(roster.rows, Array.isArray(order) ? order : undefined, (r) => r.member.uid);
  const cards = shown.filter((c) => c.creatureId === creature.id);
  const seers = rows.filter((r) => cards.some((c) => c.characterId === r.character.id));
  const stale = cards.some((c) => seers.some((r) => r.character.id === c.characterId) && !sameShown(c, creature));

  const button = (
    <Button variant={stale ? 'primary' : 'secondary'} block aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {seers.length === 0 && <Eye aria-hidden="true" />}
      {t.button}
    </Button>
  );
  const error = failed && (
    <p className={styles.notSaved} role="alert">
      {t.failed}
    </p>
  );
  const save = (marked: ReadonlySet<string>) => {
    setOpen(false);
    setFailed(false);
    // Shown to somebody who did not see it; hiding is not told.
    if ([...marked].some((id) => !seers.some((r) => r.character.id === id))) track('Істоту показано');
    const players = rows.map((r) => ({ characterId: r.character.id, ownerUid: r.character.ownerUid }));
    // Offline the promise waits for the network: the device already has it.
    actions.shareCreature(campaignId, creature, sharePlan(creature, cards, players, marked)).catch(() => setFailed(true));
  };

  return (
    <>
      {seers.length === 0 ? (
        <>
          {button}
          {error}
        </>
      ) : (
        <section className={styles.shared} aria-label={t.region}>
          <div className={styles.sharedWho} role="status">
            <Eye aria-hidden="true" />
            <p>
              <span>{seers.length === 1 ? t.one : seers.length === rows.length ? t.all : t.some}</span>{' '}
              <b>{seers.map((r) => r.character.name).join(', ')}</b>
            </p>
          </div>
          {stale && <p className={styles.hint}>{t.stale}</p>}
          {error}
          {button}
        </section>
      )}
      {open && <ShareSheet creature={creature} rows={rows} cards={cards} seers={seers} onSave={save} onClose={() => setOpen(false)} />}
    </>
  );
}

/** One list for showing and hiding; closing it writes nothing. A player removed meanwhile leaves the list. */
function ShareSheet({
  creature,
  rows,
  cards,
  seers,
  onSave,
  onClose,
}: {
  creature: Creature;
  rows: RosterRow[];
  cards: SharedCard[];
  seers: RosterRow[];
  onSave: (marked: ReadonlySet<string>) => void;
  onClose: () => void;
}) {
  const [marks, setMarks] = useState<ReadonlySet<string>>(
    () => new Set((seers.length > 0 ? seers : rows).map((r) => r.character.id)),
  );
  const [tried, setTried] = useState(false);
  const isShown = cards.length > 0 && seers.length > 0;
  const marked = new Set(rows.map((r) => r.character.id).filter((id) => marks.has(id)));
  const full = marked.size === rows.length;

  if (rows.length === 0) {
    return (
      <BottomSheet title={t.button} onClose={onClose}>
        <p className={styles.sheetText}>{t.noPlayers}</p>
      </BottomSheet>
    );
  }
  const change = (next: ReadonlySet<string>) => {
    setTried(false);
    setMarks(next);
  };
  const toggle = (id: string) => {
    const next = new Set(marked);
    if (!next.delete(id)) next.add(id);
    change(next);
  };

  const submit = () => {
    if (marked.size > 0 || isShown) return onSave(marked);
    setTried(true);
    track('Помилка у формі', { форма: 'Показати гравцям', поле: 'Гравці' });
  };

  return (
    <BottomSheet title={t.button} onClose={onClose}>
      <p className={styles.sheetText}>{[t.text(creature.name), isShown && t.textHide].filter(Boolean).join(' ')}</p>
      {rows.length >= ALL_FROM && (
        <button type="button" className={styles.markAll} onClick={() => change(new Set(full ? [] : rows.map((r) => r.character.id)))}>
          {full ? t.unmarkAll : t.markAll}
        </button>
      )}
      <div role="group" aria-label={t.players}>
        {rows.map(({ member, character: c }) => {
          const on = marked.has(c.id);
          return (
            <button key={c.id} type="button" role="checkbox" aria-checked={on} className={styles.markRow} onClick={() => toggle(c.id)}>
              <span className={`${styles.markBox} ${on ? styles.markOn : ''}`} aria-hidden="true">
                {on && <Check />}
              </span>
              <span className={styles.rowMain}>
                <span className={styles.rowName}>{c.name}</span>{' '}
                <span className={styles.rowSub}>{uk.players.line(uk.home.classLevel(c.className, c.level), member.displayName)}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className={styles.shareFooter}>
        {tried && (
          <p className={styles.notSaved} role="alert">
            {t.pickOne}
          </p>
        )}
        <Button block onClick={submit}>
          {!isShown ? t.show : marked.size === 0 ? t.hideAll : t.done}
        </Button>
      </div>
    </BottomSheet>
  );
}
