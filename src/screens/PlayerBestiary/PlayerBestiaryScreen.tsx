import { Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useMatch, useNavigate, useParams } from 'react-router';
import { CampaignShell } from '../../app/CampaignShell';
import { paths } from '../../app/paths';
import { useLayout } from '../../app/useLayout';
import { Banner } from '../../components/Banner/Banner';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Toast } from '../../components/Toast/Toast';
import { actions } from '../../data/actions';
import { useCharacter } from '../../data/hooks';
import { useDocView } from '../../data/listView';
import { useNewCards, usePlayerBestiary } from '../../data/playerBestiary';
import { useOnline } from '../../data/useOnline';
import { challengeOf, findCreatures, NO_FILTER, type Creature, type CreatureInput } from '../../domain/bestiary';
import { OWN_CREATURES_MAX } from '../../domain/playerBestiary';
import { isSharedCardId } from '../../domain/sharedCreatures';
import { uk } from '../../strings/uk';
import { CreatureCardBody } from '../Bestiary/CreatureCard';
import { CreatureForm } from '../Bestiary/CreatureForm';
import { creatureSub, NothingFound, SearchField } from '../Bestiary/CreatureSearch';
import { AskSheet, CreatureRow, ListLoading, Message } from '../Bestiary/parts';
import { useCreatureDraft } from '../Bestiary/useCreatureDraft';
import styles from '../Bestiary/Bestiary.module.css';

const t = uk.playerBestiary;
const b = uk.bestiary;
const TOAST_MS = 4_000;

/**
 * The player's «Бестіарій» (0.9; spec/player-bestiary.md «Гравець»), from the
 * sheet menu ≡: the cards shown by the master, read-only, and the character's
 * own creatures. The list, the card and the form look like the master's; there
 * is no bottom menu.
 */
export default function PlayerBestiaryScreen() {
  const { characterId = '' } = useParams();
  const isNew = useMatch(paths.newOwnCreature) !== null;
  const editId = useMatch(paths.editOwnCreature)?.params.creatureId;
  const cardId = useMatch(paths.ownCreature)?.params.creatureId;
  const id = isNew ? undefined : (editId ?? cardId);

  const navigate = useNavigate();
  const online = useOnline();
  const split = useLayout() === 'landscape';
  const [attempt, setAttempt] = useState(0);
  const characterView = useDocView(useCharacter(characterId, attempt));
  const character = characterView.kind === 'doc' ? characterView.data : null;
  const bestiary = usePlayerBestiary(character, characterView.kind === 'doc' && characterView.pending);
  const { view } = bestiary;

  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);
  const [removed, setRemoved] = useState<string | null>(null);
  const [writeFailed, setWriteFailed] = useState(false);
  const [full, setFull] = useState(false);
  // Just saved and not in the list yet: the card opens at once.
  const [fresh, setFresh] = useState<Creature | null>(null);

  const list = view.kind === 'list' ? view : null;
  const shared = list?.shared ?? [];
  const own = list?.own ?? [];
  const isShared = id !== undefined && isSharedCardId(id, characterId);
  const creature: Creature | null =
    (isShared ? shared : own).find((c) => c.id === id) ?? (fresh && fresh.id === id ? fresh : null);
  const newCards = useNewCards(characterId, list?.shared ?? null, split || (id === undefined && !isNew));

  useEffect(() => {
    if (fresh && list?.own.some((c) => c.id === fresh.id)) setFresh(null);
  }, [fresh, list]);
  useEffect(() => {
    if (removed === null) return;
    const timer = setTimeout(() => setRemoved(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [removed]);

  // A card of the master has no form, also by its address.
  const formKey = isNew ? 'new' : editId && !isShared ? `edit:${editId}` : null;
  const { form, setDraft, leaving, saved } = useCreatureDraft({
    formKey,
    isNew,
    source: isNew ? null : creature,
    known: isNew || creature !== null || list !== null,
  });
  useEffect(() => setFull(false), [formKey]);

  const to = (path: string, creatureId = '') => path.replace(':characterId', characterId).replace(':creatureId', creatureId);
  // The sheet says that the character is gone.
  if (characterView.kind === 'missing') return <Navigate to={to(paths.sheet)} replace />;

  const toList = to(paths.playerBestiary);
  const atLimit = own.length >= OWN_CREATURES_MAX;
  const add = () => {
    if (!atLimit) navigate(to(paths.newOwnCreature));
  };
  const retry = () => {
    setAttempt((n) => n + 1);
    bestiary.retry();
  };

  const save = (value: CreatureInput): boolean => {
    if (!form) return false;
    // The 50th came from another device while the form was open.
    if (!form.edited && atLimit) {
      setFull(true);
      return false;
    }
    const edited = form.edited ? { id: form.edited.id, createdAt: form.edited.createdAt } : undefined;
    setWriteFailed(false);
    const created = actions.saveOwnCreature(characterId, value, edited);
    // Offline the promise waits for the network: the device already has it.
    created.committed.catch(() => {
      setFresh(null);
      setWriteFailed(true);
    });
    setFresh({ ...value, id: created.id, createdAt: edited?.createdAt ?? null });
    saved();
    navigate(to(paths.ownCreature, created.id), { replace: true });
    return true;
  };

  const remove = (c: Creature) => {
    setAsking(false);
    setFresh(null);
    setWriteFailed(false);
    setRemoved(c.name);
    actions.deleteOwnCreature(characterId, c.id).catch(() => {
      setRemoved(null);
      setWriteFailed(true);
    });
    navigate(toList, { replace: true });
  };

  // ---------- parts ----------

  const noCopy = characterView.kind === 'noCopy' || view.kind === 'noCopy';
  const loading = !noCopy && !list;
  const never = noCopy && !online;
  const banners = (!online || writeFailed || list?.strip === 'server') && (
    <>
      {!online ? (
        <Banner kind="offline">
          <b>{b.offlineLead}</b> {never ? b.offlineNever : b.offlineText}
        </Banner>
      ) : (
        list?.strip === 'server' && (
          <Banner
            kind="danger"
            action={
              <Button variant="secondary" onClick={retry}>
                {uk.home.retry}
              </Button>
            }
          >
            <b>{uk.home.serverLead}</b> {uk.home.serverText}
          </Banner>
        )
      )}
      {writeFailed && (
        <Banner kind="danger">
          <b>{b.writeFailedLead}</b> {b.writeFailedText}
        </Banner>
      )}
    </>
  );

  const hasRows = shared.length + own.length > 0;
  const searchBar = hasRows && (
    <div className={styles.search}>
      <SearchField query={query} onChange={setQuery} />
    </div>
  );
  const searching = query.trim() !== '';
  const find = (creatures: readonly Creature[]) => findCreatures(creatures, { ...NO_FILTER, query });

  /** One group: while searching, only with something found. The count is of the whole group. */
  const group = (title: string, all: readonly Creature[], hint: string | null, master: boolean) => {
    const found = find(all);
    if (searching && found.length === 0) return null;
    const heading = t.group(title, all.length);
    return (
      <section className={styles.creatures} aria-label={heading}>
        <h2 className={styles.creaturesTitle}>{heading}</h2>
        {hint && <p className={styles.hint}>{hint}</p>}
        {found.length > 0 && (
          <ul className={styles.list} aria-label={heading}>
            {found.map((c) => {
              const isFresh = master && newCards.has(c.id);
              const label = [
                c.name,
                isFresh && t.isNew,
                master && t.fromMaster,
                creatureSub(c, challengeOf(c)),
                c.hpMax !== null && `${b.hp} ${c.hpMax}`,
                c.ac !== null && `${b.ac} ${c.ac}`,
              ];
              return (
                <li key={c.id}>
                  <CreatureRow
                    creature={c}
                    to={to(paths.ownCreature, c.id)}
                    current={split && c.id === id}
                    label={label.filter(Boolean).join(', ')}
                    badge={isFresh ? t.isNew : undefined}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  };

  let listBody: ReactNode;
  if (loading) {
    listBody = <ListLoading />;
  } else if (!list) {
    listBody = never ? (
      <Message title={b.neverTitle} text={t.neverText} />
    ) : (
      <Message title={b.errorTitle} text={b.errorText} alert>
        <Button block onClick={retry}>
          <RotateCw aria-hidden="true" />
          {b.errorRetry}
        </Button>
      </Message>
    );
  } else if (!hasRows) {
    listBody = (
      <EmptyState title={list.shared ? t.noShared : t.soloTitle} text={list.shared ? t.emptyText : t.soloText}>
        <Button block onClick={add}>
          <Plus aria-hidden="true" />
          {b.add}
        </Button>
      </EmptyState>
    );
  } else if (searching && find(shared).length + find(own).length === 0) {
    listBody = <NothingFound text={t.noneText} reset={t.noneReset} onReset={() => setQuery('')} />;
  } else {
    listBody = (
      <div className={styles.groups}>
        {list.shared && group(t.shared, shared, shared.length === 0 ? t.noShared : null, true)}
        {group(t.own, own, atLimit ? t.limit : own.length === 0 ? t.noOwn : null, false)}
      </div>
    );
  }

  const cardButtons = creature && !isShared && (
    <>
      <Link to={to(paths.editOwnCreature, creature.id)} className={styles.iconButton} aria-label={b.edit}>
        <Pencil aria-hidden="true" />
      </Link>
      <button
        type="button"
        className={`${styles.iconButton} ${styles.danger}`}
        aria-label={b.remove}
        aria-haspopup="dialog"
        onClick={() => setAsking(true)}
        data-icon
      >
        <Trash2 aria-hidden="true" />
      </button>
    </>
  );
  const cardSub = creature && isShared ? t.readOnly : null;
  const card = creature && <CreatureCardBody creature={creature} wide={split} bare={isShared ? t.bareShared : undefined} />;
  const gone = (
    <Message title={isShared ? t.goneTitle : b.goneTitle} text={isShared ? t.goneText : b.goneText} alert>
      <Button block onClick={() => navigate(toList)}>
        {b.toList}
      </Button>
    </Message>
  );
  const formBody = form && (
    <CreatureForm
      key={form.key}
      title={form.edited ? b.editTitle : b.newTitle}
      draft={form.draft}
      onDraft={setDraft}
      onSave={save}
      closeTo={form.edited ? to(paths.ownCreature, form.edited.id) : toList}
      pane={split}
      notes={false}
      problem={full ? t.limit : null}
    />
  );
  const sheets = (
    <>
      {creature && !isShared && asking && (
        <AskSheet
          title={b.deleteTitle(creature.name)}
          text={t.deleteText}
          no={b.no}
          yes={b.remove}
          danger
          onNo={() => setAsking(false)}
          onYes={() => remove(creature)}
        />
      )}
      {leaving.state === 'blocked' && (
        <AskSheet
          title={b.leaveTitle}
          text={b.leaveText}
          no={b.leaveStay}
          yes={b.leaveGo}
          onNo={() => leaving.reset()}
          onYes={() => leaving.proceed()}
        />
      )}
    </>
  );
  const toast = removed !== null && b.removed(removed);
  const shell = {
    campaignId: '',
    active: null,
    title: t.title,
    sub: character?.name ?? null,
    // The sheet's ← then leads to the home list, not here again.
    back: { to: to(paths.sheet), label: t.back, state: { fromBestiary: true } },
    banners,
    busy: loading,
  };

  // ---------- landscape tablet and desktop ----------

  if (split) {
    return (
      <CampaignShell
        {...shell}
        split
        actions={
          list && (
            <Button className={styles.addButton} aria-disabled={atLimit || undefined} onClick={add}>
              <Plus aria-hidden="true" />
              {b.add}
            </Button>
          )
        }
      >
        <section className={styles.left} aria-label={b.listPane}>
          {searchBar && <div className={styles.leftSearch}>{searchBar}</div>}
          <div className={styles.leftList}>{listBody}</div>
        </section>
        <section className={styles.right} aria-label={b.creaturePane}>
          {formKey !== null ? (
            (formBody ?? (list ? gone : <ListLoading />))
          ) : id === undefined ? (
            <p className={styles.pick}>{hasRows ? b.pick : ''}</p>
          ) : creature ? (
            <div className={styles.pane}>
              <header className={styles.paneHeader}>
                <div className={styles.paneHeading}>
                  <h2 className={styles.paneTitle}>{creature.name}</h2>
                  {cardSub && <p className={styles.paneSub}>{cardSub}</p>}
                </div>
                {cardButtons}
              </header>
              <div className={styles.paneBody}>{card}</div>
            </div>
          ) : (
            list && gone
          )}
          {sheets}
        </section>
        {toast && <Toast>{toast}</Toast>}
      </CampaignShell>
    );
  }

  // ---------- phone and portrait tablet: one at a time ----------

  if (formBody) {
    return (
      <>
        {formBody}
        {sheets}
      </>
    );
  }
  if (id !== undefined || formKey !== null) {
    return (
      <CampaignShell {...shell} title={creature?.name ?? t.title} sub={cardSub} back={{ to: toList, label: b.toList }} actions={cardButtons}>
        {card ?? (list ? gone : listBody)}
        {sheets}
      </CampaignShell>
    );
  }
  return (
    <CampaignShell
      {...shell}
      toolbar={searchBar || undefined}
      fab={
        (hasRows || toast) && (
          <div className={`${styles.fabRow} ${styles.fabLow}`}>
            {toast && <Toast inline>{toast}</Toast>}
            {hasRows && (
              <button
                type="button"
                className={`${styles.fab} ${atLimit ? styles.fabOff : ''}`}
                aria-label={b.add}
                aria-disabled={atLimit || undefined}
                onClick={add}
                data-icon
              >
                <Plus aria-hidden="true" />
              </button>
            )}
          </div>
        )
      }
    >
      {listBody}
      {hasRows && <div className={styles.fabSpace} aria-hidden="true" />}
    </CampaignShell>
  );
}
