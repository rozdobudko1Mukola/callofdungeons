import { ClipboardList, Swords } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { CampaignShell } from '../../app/CampaignShell';
import { useLayout } from '../../app/useLayout';
import { useNoPageScroll } from '../../app/useNoPageScroll';
import { Banner } from '../../components/Banner/Banner';
import { BottomSheet } from '../../components/BottomSheet/BottomSheet';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { NumberedName } from '../../components/NumberedName/NumberedName';
import { Skeleton } from '../../components/Skeleton/Skeleton';
import { actions } from '../../data/actions';
import { track } from '../../data/analytics';
import { useNow } from '../../data/useNow';
import { useOnline } from '../../data/useOnline';
import { removeUpdate, shownNumber, startFromPrepUpdate, withInitiative, type Entry } from '../../domain/combat';
import { plural } from '../../domain/presence';
import { DEFAULT_CONDITIONS } from '../../domain/sheet';
import { uk } from '../../strings/uk';
import { ReadOnlyTag, ReadSheetView } from '../ReadSheet/ReadSheetScreen';
import { AddButton, AddToCombat, CombatFab, UndoRow, type AddStep } from './CombatAdd';
import type { CombatViewProps } from './CombatScreen';
import { EndSheet } from './CombatSheets';
import { NpcActions, NpcPanel } from './NpcPanel';
import { RemovePlayer } from './RemovePlayer';
import { appliedOf } from './useCombatState';
import { NpcWhoCard, PlayerWhoCard, type Unlocked } from './WhoCards';
import styles from './Combat.module.css';

const t = uk.combat;
const dash = '—';

/**
 * No round yet (spec/combat.md «Підготовка бою», 147, 178–184, 194–196).
 * «Бою немає»: two buttons and «Хто буде в бою», read-only. «Підготувати бій»
 * creates the combat with `phase: prep` and unlocks this same screen: «+»,
 * the initiative fields and the tap on a card. The cards stand in the order
 * of adding, nothing sorts or moves them here. Landscape tablet and desktop:
 * the buttons on the left, the cards on the right; a card opens in a drawer
 * over the right column. Phone and portrait tablet: one column, a card opens
 * its own screen.
 */
export function BeforeFight({ campaignId, state, shell, removed, onOpenNpc, onOpenPlayer }: CombatViewProps) {
  const { c, visible, rows, roster, campaign, applied, write } = state;
  const prep = c !== null;
  const layout = useLayout();
  const split = layout === 'landscape';
  const tablet = layout !== 'phone';
  useNoPageScroll(tablet);
  const now = useNow();
  const online = useOnline();
  const whoId = useId();
  const [sheet, setSheet] = useState<AddStep | 'cancel' | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  // «Змінити» (223) in the drawer.
  const [editing, setEditing] = useState(false);
  const failed = useRef(false);
  useEffect(() => setEditing(false), [opened]);

  // Cancelled here or on another device: nothing stays open for the next preparation.
  useEffect(() => {
    if (prep) return;
    setSheet(null);
    setOpened(null);
  }, [prep]);

  // Initiative typed but not in the snapshot yet: «Почати бій» right after the field sorts by it too.
  const typed = useRef(new Map<string, number | null>());
  useEffect(() => typed.current.clear(), [c]);

  const start = (phase?: 'prep') => {
    if (!phase) track('Бій почато');
    // All players of the campaign join; anyone the cache does not know yet joins later (45).
    const players = rows.map((r) => ({ uid: r.member.uid }));
    (phase ? actions.startCombat(campaignId, players, phase) : actions.startCombat(campaignId, players)).catch(() => undefined);
  };

  // «Почати бій» in preparation: sorted queue, round 1, turn to the first, in one write (150).
  const begin = () => {
    if (!c) return;
    track('Бій почато');
    const entries = visible.map((e) => (typed.current.has(e.id) ? { ...e, initiative: typed.current.get(e.id) ?? null } : e));
    write(startFromPrepUpdate(c, entries));
    removed.set(null);
  };

  const remove = (id: string) => {
    const r = c && removeUpdate(c, visible, id);
    setOpened(null);
    if (!r) return;
    write(r.update);
    removed.set(r.removed);
  };

  // A field of the drawer saves on leaving it: Esc and a drag down leave it too.
  const closeDrawer = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setOpened(null);
  };

  const rowOf = (uid: string) => rows.find((r) => r.member.uid === uid);
  const live = roster.kind === 'list' && roster.live;
  const syncedAt = roster.kind === 'list' ? roster.syncedAt : null;

  const unlock = (e: Entry): Unlocked => ({
    initiative: e.initiative,
    onInitiative: (v) => {
      typed.current.set(e.id, v);
      write({ [`participants.${e.id}.initiative`]: v });
    },
    onOpen: () => {
      if (split) setOpened(e.id);
      else if (e.kind === 'npc') onOpenNpc(e.id);
      else {
        const row = rowOf(e.uid);
        if (row) onOpenPlayer(row.character.id);
      }
    },
  });

  const playerCard = (row: (typeof rows)[number], unlocked?: Unlocked) => (
    <PlayerWhoCard
      key={row.member.id}
      row={row}
      applied={appliedOf(applied, row.character.id)}
      live={live}
      syncedAt={syncedAt}
      now={now}
      // Before the tap only ⚑: the players' sheets are opened once the combat is settled (useCombatState).
      sheetsOn={prep && state.sheetsOn}
      distanceUnit={state.campaign.status === 'ready' ? state.campaign.data.settings.distanceUnit : 'm'}
      unlocked={unlocked}
    />
  );
  const cards = prep
    ? visible.map((e) => {
        if (e.kind === 'npc') return <NpcWhoCard key={e.id} entry={e} unlocked={unlock(e)} />;
        const row = rowOf(e.uid);
        return row ? playerCard(row, unlock(e)) : null;
      })
    : rows.map((row) => playerCard(row));

  const whoSub = prep ? t.whoTapHint : t.whoSub(`${rows.length} ${plural(rows.length, ...uk.home.playerWords)}`);
  const who = (
    <>
      <header className={styles.whoHead}>
        <h2 id={whoId} className={styles.whoTitle}>
          {t.whoTitle}
        </h2>
        {cards.length > 0 && <p className={styles.whoSub}>{whoSub}</p>}
      </header>
      {roster.kind === 'loading' && <Skeleton count={4} height="var(--player-row-min-h)" label={t.whoLoading} />}
      {roster.kind === 'noCopy' && (
        <p className={styles.whoEmpty} role="alert">
          {t.whoError}
        </p>
      )}
      {roster.kind === 'list' && cards.length === 0 && <p className={styles.whoEmpty}>{t.whoEmpty}</p>}
      {cards.length > 0 && <ul className={`${styles.whoList} ${split ? styles.whoGrid : ''}`}>{cards}</ul>}
    </>
  );

  // At least one participant (289); while the players load, the button works as before.
  const nobody = roster.kind === 'list' && (prep ? visible.length === 0 : rows.length === 0);

  const startPrep = (
    <>
      <Button block onClick={begin} disabled={nobody} aria-describedby="prep-start-hint">
        <Swords aria-hidden="true" />
        {t.start}
      </Button>
      <p id="prep-start-hint" className={styles.prepHint}>
        {nobody ? t.needOne : t.prepStartHint}
      </p>
    </>
  );
  const empty = (
    <EmptyState title={t.emptyTitle} text={t.emptyText(!tablet)}>
      <Button block disabled={nobody} aria-describedby={nobody ? 'start-need-one' : undefined} onClick={() => start()}>
        <Swords aria-hidden="true" />
        {t.start}
      </Button>
      {nobody && (
        <p id="start-need-one" className={styles.prepHint}>
          {t.needOne}
        </p>
      )}
      <Button block variant="secondary" aria-describedby="prepare-caption" onClick={() => start('prep')}>
        <ClipboardList aria-hidden="true" />
        {t.prepare}
      </Button>
      <p id="prepare-caption" className={styles.prepHint}>
        {t.prepareHint}
      </p>
    </EmptyState>
  );

  const entry = split && opened ? visible.find((e) => e.id === opened) : undefined;
  const openedRow = entry?.kind === 'player' ? rowOf(entry.uid) : undefined;
  const initiative = entry && entry.initiative !== null ? shownNumber(entry.initiative) : dash;
  const overlays = prep && (
    <>
      {entry?.kind === 'npc' && (
        <BottomSheet
          title={<NumberedName name={entry.name} />}
          sub={t.npcSub(initiative)}
          onClose={closeDrawer}
          headerActions={
            <NpcActions
              editing={editing}
              failed={failed}
              onEdit={() => setEditing(true)}
              onDone={() => setEditing(false)}
              onRemove={() => remove(entry.id)}
            />
          }
        >
          <NpcPanel
            key={entry.id}
            entry={entry}
            conditionList={campaign.status === 'ready' ? campaign.data.settings.conditions : DEFAULT_CONDITIONS}
            write={write}
            editing={editing}
            failed={failed}
          />
        </BottomSheet>
      )}
      {entry && openedRow && (
        <BottomSheet
          title={openedRow.character.name}
          sub={t.playerSub(uk.home.classLevel(openedRow.character.className, openedRow.character.level), initiative)}
          onClose={closeDrawer}
          headerActions={<ReadOnlyTag />}
        >
          <ReadSheetView
            key={entry.id}
            campaignId={campaignId}
            characterId={openedRow.character.id}
            back={shell.back.to}
            embedded
            header={false}
            footer={<RemovePlayer onRemove={() => remove(entry.id)} />}
          />
        </BottomSheet>
      )}
      {(sheet === 'add' || sheet === 'pick' || sheet === 'addNpc') && <AddToCombat state={state} step={sheet} onStep={setSheet} />}
      {sheet === 'cancel' && (
        <EndSheet
          prep
          onYes={() => {
            setSheet(null);
            removed.set(null);
            actions.endCombat(campaignId).catch(() => undefined);
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
  const add = () => setSheet('add');

  const name = campaign.status === 'ready' ? campaign.data.name : null;
  const people = `${visible.length} ${plural(visible.length, ...t.participantWords)}`;
  const prepSub = `${people} · ${t.prepInitiative(withInitiative(visible), visible.length)}`;
  const offline = !online || (state.combat.kind === 'doc' && state.combat.strip === 'offline');
  const frame = {
    ...shell,
    title: prep ? t.prepTitle : t.title,
    banners: (offline || state.writeFailed) && (
      <>
        {offline && (
          <Banner kind="offline">
            <b>{t.offlineLead}</b> {t.offlineText}
          </Banner>
        )}
        {state.writeFailed && (
          <Banner
            kind="danger"
            action={
              <Button variant="secondary" onClick={state.clearWriteFailed}>
                {uk.sheet.close}
              </Button>
            }
          >
            <b>{t.writeFailedLead}</b> {t.writeFailedText}
          </Banner>
        )}
      </>
    ),
  };

  if (split) {
    return (
      <CampaignShell
        {...frame}
        sub={prep ? [name, prepSub].filter(Boolean).join(' · ') : name}
        split
        actions={prep && <AddButton onAdd={add} />}
      >
        <div className={styles.startColumn}>
          {prep ? (
            <EmptyState>
              {startPrep}
              <Button block variant="danger" className={styles.cancelButton} aria-haspopup="dialog" onClick={() => setSheet('cancel')}>
                {t.prepCancelDesktop}
              </Button>
            </EmptyState>
          ) : (
            empty
          )}
        </div>
        <section className={styles.whoColumn} aria-labelledby={whoId}>
          <div className={styles.whoMain}>{who}</div>
          <UndoRow state={state} removed={removed} />
          {overlays}
        </section>
      </CampaignShell>
    );
  }
  return (
    <CampaignShell
      {...frame}
      sub={prep ? prepSub : name}
      actions={
        prep && (
          <>
            {tablet && <AddButton onAdd={add} />}
            <button type="button" className={styles.endButton} aria-haspopup="dialog" onClick={() => setSheet('cancel')}>
              {t.prepCancel}
            </button>
          </>
        )
      }
      fab={prep && !tablet && <CombatFab state={state} removed={removed} onAdd={add} />}
      footer={prep && tablet && removed.last && <UndoRow state={state} removed={removed} />}
    >
      <div className={styles.startTop}>{prep ? startPrep : empty}</div>
      <section className={styles.whoStack} aria-labelledby={whoId}>
        {who}
      </section>
      {overlays}
    </CampaignShell>
  );
}
