import { EllipsisVertical, Pencil, Plus, RotateCw } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useMatch, useNavigate, useParams, useSearchParams } from 'react-router';
import { CampaignShell } from '../../app/CampaignShell';
import { paths } from '../../app/paths';
import { useLayout } from '../../app/useLayout';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { Toast } from '../../components/Toast/Toast';
import { actions } from '../../data/actions';
import type { ShownIn } from '../../data/batches/sharedCreatures';
import { useBestiary } from '../../data/bestiary';
import { useCampaign, useCombat } from '../../data/hooks';
import { useSession } from '../../data/session';
import { useOnline } from '../../data/useOnline';
import {
  findCreatures,
  NO_FILTER,
  type Creature,
  type CreatureFilter,
  type CreatureInput,
} from '../../domain/bestiary';
import { plural } from '../../domain/presence';
import { uk } from '../../strings/uk';
import { CreatureCardBody } from './CreatureCard';
import { CreatureForm } from './CreatureForm';
import { CreatureSearch, NothingFound } from './CreatureSearch';
import { AskSheet, CreatureRow, ListLoading, Message } from './parts';
import { ShareCreature } from './ShareCreature';
import { useCreatureDraft } from './useCreatureDraft';
import styles from './Bestiary.module.css';

const t = uk.bestiary;
const TOAST_MS = 4_000;

/**
 * «Бестіарій» (0.5; spec/bestiary.md): the list with search and filters, the
 * read-only card and the form, each with its own address. On a phone one of
 * them at a time; on a landscape tablet and desktop the list stays on the
 * left (400 px), the card or the form on the right (212).
 */
export default function BestiaryScreen() {
  const { campaignId = '' } = useParams();
  const [search] = useSearchParams();
  const isNew = useMatch(paths.newCreature) !== null;
  const editId = useMatch(paths.editCreature)?.params.creatureId;
  const cardId = useMatch(paths.creature)?.params.creatureId;
  const id = isNew ? undefined : (editId ?? cardId);
  const copyOf = isNew ? search.get('copy') : null;

  const navigate = useNavigate();
  const online = useOnline();
  const split = useLayout() === 'landscape';
  const session = useSession();
  const uid = session.status === 'signedIn' ? session.user.uid : null;
  const campaign = useCampaign(campaignId);
  const combat = useCombat(campaignId);
  const { view, shown, retry } = useBestiary();

  const [filter, setFilter] = useState<CreatureFilter>(NO_FILTER);
  const [sheet, setSheet] = useState<'menu' | 'delete' | null>(null);
  // «Видалити»: where the players see the creature (0.9), asked when the confirmation opens.
  const [asked, setAsked] = useState<{ id: string; everywhere: Promise<ShownIn[]>; found: boolean } | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const [writeFailed, setWriteFailed] = useState(false);
  // Just saved and not in the list yet: the card opens at once.
  const [fresh, setFresh] = useState<Creature | null>(null);

  const list = view.kind === 'list' ? view.data : null;
  const find = (creatureId: string | null | undefined) =>
    list?.find((c) => c.id === creatureId) ?? (fresh && fresh.id === creatureId ? fresh : null);
  const creature = find(id);

  useEffect(() => {
    if (fresh && list?.some((c) => c.id === fresh.id)) setFresh(null);
  }, [fresh, list]);
  useEffect(() => {
    if (removed === null) return;
    const timer = setTimeout(() => setRemoved(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [removed]);

  const formKey = isNew ? `new:${copyOf ?? ''}` : editId ? `edit:${editId}` : null;
  const source = isNew ? find(copyOf) : creature;
  const { form: openForm, setDraft, leaving, saved } = useCreatureDraft({
    formKey,
    isNew,
    source,
    known: (isNew && !copyOf) || source !== null || list !== null,
  });

  if (campaign.status === 'missing' && !campaign.fromCache) return <Navigate to={paths.campaigns} replace />;

  const to = (path: string, creatureId = '') => path.replace(':campaignId', campaignId).replace(':creatureId', creatureId);
  const toList = to(paths.bestiary);
  const inCombat = (creatureId: string) =>
    combat.status === 'ready' && combat.data.entries.some((e) => e.kind === 'npc' && e.creatureId === creatureId);

  const save = (value: CreatureInput) => {
    if (!uid || !openForm) return;
    const edited = openForm.edited ? { id: openForm.edited.id, createdAt: openForm.edited.createdAt } : undefined;
    setWriteFailed(false);
    const created = actions.saveCreature(uid, value, edited);
    // Offline the promise waits for the network: the device already has it.
    created.committed.catch(() => {
      setFresh(null);
      setWriteFailed(true);
    });
    setFresh({ ...value, id: created.id, createdAt: edited?.createdAt ?? null });
    saved();
    navigate(to(paths.creature, created.id), { replace: true });
  };

  const cardsHere = (creatureId: string) =>
    Array.isArray(shown) ? shown.filter((card) => card.creatureId === creatureId).map((card) => card.id) : [];

  const askRemove = (c: Creature) => {
    setSheet('delete');
    if (!uid) return;
    const everywhere = actions.findShown(uid, c.id).catch((): ShownIn[] => []);
    setAsked({ id: c.id, everywhere, found: false });
    void everywhere.then((all) => all.length > 0 && setAsked((a) => (a?.id === c.id ? { ...a, found: true } : a)));
  };

  const remove = (c: Creature) => {
    if (!uid) return;
    setSheet(null);
    setFresh(null);
    setWriteFailed(false);
    setRemoved(c.name);
    const everywhere = asked?.id === c.id ? asked.everywhere : Promise.resolve([]);
    actions.deleteCreature(uid, c.id, { here: { campaignId, cardIds: cardsHere(c.id) }, everywhere }).catch(() => {
      setRemoved(null);
      setWriteFailed(true);
    });
    navigate(toList, { replace: true });
  };

  const never = view.kind === 'noCopy' && !online;
  const banners = (!online || writeFailed || (view.kind === 'list' && view.strip === 'server')) && (
    <>
      {!online ? (
        <Banner kind="offline">
          <b>{t.offlineLead}</b> {never ? t.offlineNever : t.offlineText}
        </Banner>
      ) : (
        view.kind === 'list' &&
        view.strip === 'server' && (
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
          <b>{t.writeFailedLead}</b> {t.writeFailedText}
        </Banner>
      )}
    </>
  );

  // ---------- parts ----------

  const count = list?.length ?? 0;
  const sub = list && count > 0 ? t.subCount(`${count} ${plural(count, ...t.creatureWords)}`) : t.sub;
  const hasRows = list !== null && count > 0;
  const searchBar = hasRows && <CreatureSearch list={list} filter={filter} onChange={setFilter} />;

  let listBody: ReactNode;
  if (view.kind === 'loading') {
    listBody = <ListLoading />;
  } else if (!list) {
    listBody = never ? (
      <Message title={t.neverTitle} text={t.neverText} />
    ) : (
      <Message title={t.errorTitle} text={t.errorText} alert>
        <Button block onClick={retry}>
          <RotateCw aria-hidden="true" />
          {t.errorRetry}
        </Button>
      </Message>
    );
  } else if (count === 0) {
    listBody = (
      <EmptyState title={t.emptyTitle} text={t.emptyText}>
        <Button block onClick={() => navigate(to(paths.newCreature))}>
          <Plus aria-hidden="true" />
          {t.add}
        </Button>
      </EmptyState>
    );
  } else {
    const found = findCreatures(list, filter);
    listBody =
      found.length === 0 ? (
        <NothingFound onReset={() => setFilter(NO_FILTER)} />
      ) : (
        <ul className={styles.list} aria-label={t.list}>
          {found.map((c) => (
            <li key={c.id}>
              <CreatureRow creature={c} to={to(paths.creature, c.id)} current={split && c.id === id} />
            </li>
          ))}
        </ul>
      );
  }

  const cardButtons = creature && (
    <>
      <Link to={to(paths.editCreature, creature.id)} className={styles.iconButton} aria-label={t.edit}>
        <Pencil aria-hidden="true" />
      </Link>
      <button type="button" className={styles.iconButton} aria-label={t.menu} aria-haspopup="dialog" onClick={() => setSheet('menu')} data-icon>
        <EllipsisVertical aria-hidden="true" />
      </button>
    </>
  );
  const share = creature && <ShareCreature key={creature.id} creature={creature} />;
  const gone = (
    <Message title={t.goneTitle} text={t.goneText} alert>
      <Button block onClick={() => navigate(toList)}>
        {t.toList}
      </Button>
    </Message>
  );
  const formBody = openForm && (
    <CreatureForm
      key={openForm.key}
      title={openForm.edited ? t.editTitle : t.newTitle}
      draft={openForm.draft}
      onDraft={setDraft}
      onSave={save}
      closeTo={openForm.edited ? to(paths.creature, openForm.edited.id) : copyOf ? to(paths.creature, copyOf) : toList}
      pane={split}
    />
  );
  const sheets = (
    <>
      {creature && sheet === 'menu' && (
        <BottomSheet title={creature.name} onClose={() => setSheet(null)}>
          <button
            type="button"
            className={styles.option}
            onClick={() => {
              setSheet(null);
              navigate(`${to(paths.newCreature)}?copy=${encodeURIComponent(creature.id)}`);
            }}
          >
            {t.duplicate}
          </button>
          <button type="button" className={`${styles.option} ${styles.danger}`} onClick={() => askRemove(creature)}>
            {t.remove}
          </button>
        </BottomSheet>
      )}
      {creature && sheet === 'delete' && (
        <AskSheet
          title={t.deleteTitle(creature.name)}
          text={t.deleteText}
          more={[
            (cardsHere(creature.id).length > 0 || (asked?.id === creature.id && asked.found)) && t.deleteShown,
            inCombat(creature.id) && t.deleteInCombat,
          ]}
          no={t.no}
          yes={t.remove}
          danger
          onNo={() => setSheet(null)}
          onYes={() => remove(creature)}
        />
      )}
      {leaving.state === 'blocked' && (
        <AskSheet
          title={t.leaveTitle}
          text={t.leaveText}
          no={t.leaveStay}
          yes={t.leaveGo}
          onNo={() => leaving.reset()}
          onYes={() => leaving.proceed()}
        />
      )}
    </>
  );
  const toast = removed !== null && t.removed(removed);

  // ---------- landscape tablet and desktop ----------

  if (split) {
    return (
      <CampaignShell
        campaignId={campaignId}
        title={t.title}
        sub={sub}
        active="bestiary"
        back={{ to: to(paths.dashboard), label: t.back }}
        banners={banners}
        busy={view.kind === 'loading'}
        split
        actions={
          list && (
            <Button className={styles.addButton} onClick={() => navigate(to(paths.newCreature))}>
              <Plus aria-hidden="true" />
              {t.add}
            </Button>
          )
        }
      >
        <section className={styles.left} aria-label={t.listPane}>
          {searchBar && <div className={styles.leftSearch}>{searchBar}</div>}
          <div className={styles.leftList}>{listBody}</div>
        </section>
        <section className={styles.right} aria-label={t.creaturePane}>
          {formKey !== null ? (
            (formBody ?? (list ? gone : <ListLoading />))
          ) : id === undefined ? (
            <p className={styles.pick}>{hasRows ? t.pick : ''}</p>
          ) : creature ? (
            <div className={styles.pane}>
              <header className={styles.paneHeader}>
                <h2 className={styles.paneTitle}>{creature.name}</h2>
                {cardButtons}
              </header>
              <div className={styles.paneBody}>
                <CreatureCardBody creature={creature} wide top={share} />
              </div>
            </div>
          ) : (
            list && gone
          )}
          {sheets}
        </section>
        {toast && <Toast raised>{toast}</Toast>}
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
    const waiting = !creature && !list;
    return (
      <CampaignShell
        campaignId={campaignId}
        title={creature?.name ?? t.title}
        sub={null}
        active="bestiary"
        back={{ to: toList, label: t.toList }}
        actions={cardButtons}
        banners={banners}
        busy={waiting && view.kind === 'loading'}
      >
        {creature ? <CreatureCardBody creature={creature} top={share} /> : waiting ? listBody : gone}
        {sheets}
      </CampaignShell>
    );
  }
  return (
    <CampaignShell
      campaignId={campaignId}
      title={t.title}
      sub={sub}
      active="bestiary"
      back={{ to: to(paths.dashboard), label: t.back }}
      banners={banners}
      toolbar={searchBar || undefined}
      busy={view.kind === 'loading'}
      fab={
        (hasRows || toast) && (
          <div className={styles.fabRow}>
            {toast && <Toast inline>{toast}</Toast>}
            {hasRows && (
              <Link to={to(paths.newCreature)} className={styles.fab} aria-label={t.add}>
                <Plus aria-hidden="true" />
              </Link>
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
