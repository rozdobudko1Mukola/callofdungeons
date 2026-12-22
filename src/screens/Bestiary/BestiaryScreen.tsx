import { EllipsisVertical, Pencil, Plus, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useBlocker, useMatch, useNavigate, useParams, useSearchParams } from 'react-router';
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
  challengeOf,
  draftOf,
  findCreatures,
  NO_FILTER,
  sameDraft,
  type Creature,
  type CreatureDraft,
  type CreatureFilter,
  type CreatureInput,
} from '../../domain/bestiary';
import { plural } from '../../domain/presence';
import { uk } from '../../strings/uk';
import { CreatureCardBody } from './CreatureCard';
import { CreatureForm } from './CreatureForm';
import { creatureSub, CreatureSearch, NothingFound } from './CreatureSearch';
import { ShareCreature } from './ShareCreature';
import styles from './Bestiary.module.css';

const t = uk.bestiary;
const TOAST_MS = 4_000;

type Form = {
  key: string;
  /** The creature being changed; none for a new one and a duplicate. */
  edited: Creature | null;
  initial: CreatureDraft;
  draft: CreatureDraft;
};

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
  const [form, setForm] = useState<Form | null>(null);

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

  // The form takes its values once, when it opens: a change or a removal on
  // another device never touches what is typed.
  const formKey = isNew ? `new:${copyOf ?? ''}` : editId ? `edit:${editId}` : null;
  const source = isNew ? find(copyOf) : creature;
  const known = isNew && !copyOf ? true : source !== null || list !== null;
  if (formKey === null && form) setForm(null);
  if (formKey !== null && form?.key !== formKey && known && (isNew || source)) {
    const initial = draftOf(source);
    setForm({ key: formKey, edited: isNew ? null : source, initial, draft: initial });
  }
  const openForm = form?.key === formKey ? form : null;

  // Leaving with unsaved changes asks first: ✕, «назад», the menu, another row.
  const saving = useRef(false);
  const dirty = openForm !== null && !sameDraft(openForm.initial, openForm.draft);
  const blocker = useBlocker(
    ({ currentLocation: a, nextLocation: b }) => dirty && !saving.current && (a.pathname !== b.pathname || a.search !== b.search),
  );
  useEffect(() => {
    saving.current = false;
  }, [formKey]);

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
    saving.current = true;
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
      <button type="button" className={styles.iconButton} aria-label={t.menu} aria-haspopup="dialog" onClick={() => setSheet('menu')}>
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
      onDraft={(draft) => setForm((f) => (f ? { ...f, draft } : f))}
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
      {blocker.state === 'blocked' && (
        <AskSheet
          title={t.leaveTitle}
          text={t.leaveText}
          no={t.leaveStay}
          yes={t.leaveGo}
          onNo={() => blocker.reset()}
          onYes={() => blocker.proceed()}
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

function CreatureRow({ creature: c, to, current }: { creature: Creature; to: string; current: boolean }) {
  return (
    <Link to={to} className={`${styles.row} ${current ? styles.rowCurrent : ''}`} aria-current={current ? 'true' : undefined}>
      <span className={styles.rowMain}>
        <span className={styles.rowName}>{c.name}</span> <span className={styles.rowSub}>{creatureSub(c, challengeOf(c))}</span>
      </span>{' '}
      <span className={styles.rowStats}>
        <span>
          {t.hp} <b>{c.hpMax ?? '—'}</b>
        </span>{' '}
        <span>
          {t.ac} <b>{c.ac ?? '—'}</b>
        </span>
      </span>
    </Link>
  );
}

function ListLoading() {
  return (
    <div className={styles.list} role="status" aria-busy="true">
      <span className="visually-hidden">{t.loadingLabel}</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <div key={n} className={styles.skeleton} aria-hidden="true" />
      ))}
    </div>
  );
}

function Message({ title, text, alert, children }: { title: string; text: string; alert?: boolean; children?: ReactNode }) {
  return (
    <div className={`${styles.message} ${styles.middle}`} role={alert ? 'alert' : undefined}>
      <h2 className={styles.messageTitle}>{title}</h2>
      <p className={styles.messageText}>{text}</p>
      {children}
    </div>
  );
}

/** Two buttons: the safe one first and focused. */
function AskSheet({
  title,
  text,
  more,
  no,
  yes,
  danger = false,
  onNo,
  onYes,
}: {
  title: string;
  text: string;
  /** More paragraphs; `false` is left out. */
  more?: (string | false)[];
  no: string;
  yes: string;
  danger?: boolean;
  onNo: () => void;
  onYes: () => void;
}) {
  return (
    <BottomSheet title={title} onClose={onNo} closeButton={false}>
      <p className={styles.sheetText}>{text}</p>
      {more?.map(
        (line) =>
          line && (
            <p key={line} className={styles.sheetText}>
              {line}
            </p>
          ),
      )}
      <div className={styles.sheetButtons}>
        <Button variant="secondary" block onClick={onNo}>
          {no}
        </Button>
        <Button variant={danger ? 'dangerSolid' : 'primary'} block onClick={onYes}>
          {yes}
        </Button>
      </div>
    </BottomSheet>
  );
}
