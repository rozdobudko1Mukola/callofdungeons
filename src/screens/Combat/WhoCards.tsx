import { useRef, type ReactNode } from 'react';
import { ClassLevel } from '../../components/ClassLevel/ClassLevel';
import { NumberedName } from '../../components/NumberedName/NumberedName';
import { usePublicSheet } from '../../data/hooks';
import type { RosterRow } from '../../data/useRoster';
import { conditionsData } from '../../domain/blocks';
import { isDown, parseSmallInt, shownNumber, type NpcEntry } from '../../domain/combat';
import { clockText, isOnlineAt } from '../../domain/presence';
import type { AppliedState, ConditionsData, DistanceUnit } from '../../domain/types';
import { speedText } from '../../domain/speed';
import { uk } from '../../strings/uk';
import { useDraft } from './NpcForm';
import { Chips, mergeChips, type Chip } from './QueueCard';
import styles from './Combat.module.css';

const t = uk.combat;
const dash = '—';

/** What preparation unlocks on a card (178): the initiative field and the tap. None: read-only. */
export type Unlocked = {
  initiative: number | null;
  onInitiative: (value: number | null) => void;
  onOpen: () => void;
};

const conditionNames = (c: ConditionsData) => [...(c.exhaustion > 0 ? [uk.sheet.exhaustion(c.exhaustion)] : []), ...c.items];
const chipLabels = (chips: Chip[]) => chips.map((ch) => (ch.imposed ? `${ch.name} (${t.imposed})` : ch.name));

/** A player in «Хто буде в бою» (147, 180, 194): online, ХП, КЗ, пас. уваж., states; ⚑ only shown (196). */
export function PlayerWhoCard({
  row,
  applied,
  live,
  syncedAt,
  now,
  sheetsOn,
  distanceUnit,
  unlocked,
}: {
  row: RosterRow;
  applied: AppliedState[];
  live: boolean;
  syncedAt: number | null;
  now: number;
  /** Subscribe to the player's own conditions (see useCombatState). */
  sheetsOn: boolean;
  distanceUnit: DistanceUnit;
  unlocked?: Unlocked;
}) {
  const { member, character: c } = row;
  const sheet = usePublicSheet(sheetsOn ? c.id : null);
  const own = sheet.status === 'ready' ? conditionNames(conditionsData(sheet.data.system)) : [];
  const chips = mergeChips(own, applied.map((a) => a.state));
  const playerOnline = isOnlineAt(member.lastSeenAt, live ? now : (syncedAt ?? now));
  const grey = !live || !playerOnline;
  const lastMs = playerOnline ? (syncedAt ?? now) : (member.lastSeenAt?.getTime() ?? null);
  const time = grey && lastMs !== null ? clockText(lastMs, now) : null;
  const { hp, hpMax, ac, passivePerception } = c.summary;
  const speed = speedText(c.summary.speed, distanceUnit);
  return (
    <WhoCard
      name={c.name}
      off={grey}
      unlocked={unlocked}
      label={[
        c.name,
        uk.home.classLevel(c.className, c.level),
        grey ? [t.offline, time].filter(Boolean).join(' ') : t.online,
        `${t.hp} ${hp} / ${hpMax}`,
        `${t.ac} ${ac}`,
        `${uk.dashboard.speedFull} ${speed}`,
        `${uk.dashboard.passivePerception} ${passivePerception}`,
        ...chipLabels(chips),
      ].join(', ')}
      top={
        <>
          <ClassLevel className={c.className} level={c.level} tone={styles.classLevel} />
          <span className={`${styles.cl} ${styles.status}`}>
            <span className={`${styles.dot} ${grey ? styles.dotOff : ''}`} data-tip={grey ? t.offline : t.online} />
            {time}
          </span>
        </>
      }
      values={
        <>
          {t.hp} <b>{`${hp} / ${hpMax}`}</b> · {t.ac} <b>{ac}</b> · {uk.dashboard.speed.toLowerCase()} <b>{speed}</b> ·{' '}
          {uk.dashboard.passivePerception.toLowerCase()} <b>{passivePerception}</b>
        </>
      }
      chips={chips}
    />
  );
}

/** An NPC added in preparation; at 0 HP dashed with «0 ХП» (39). */
export function NpcWhoCard({ entry, unlocked }: { entry: NpcEntry; unlocked: Unlocked }) {
  const down = isDown(entry);
  const chips = mergeChips(conditionNames(entry.conditions), []);
  const hpText = entry.hpMax === null ? dash : `${entry.hp ?? dash} / ${entry.hpMax}`;
  return (
    <WhoCard
      name={entry.name}
      shownName={<NumberedName name={entry.name} />}
      off={down}
      unlocked={unlocked}
      label={[
        entry.name,
        t.npc,
        ...(down ? [t.zeroHp] : []),
        `${t.hp} ${hpText}`,
        `${t.ac} ${entry.ac ?? dash}`,
        ...chipLabels(chips),
      ].join(', ')}
      top={
        <>
          <span className={styles.cl}>{t.npc}</span>
          {down && <span className={`${styles.tag} ${styles.tagMuted}`}>{t.zeroHp}</span>}
        </>
      }
      values={
        <>
          {t.hp} <b>{hpText}</b> · {t.ac} <b>{entry.ac ?? dash}</b>
        </>
      }
      chips={chips}
    />
  );
}

function WhoCard({
  name,
  shownName = name,
  off,
  label,
  top,
  values,
  chips,
  unlocked,
}: {
  name: string;
  /** The name as drawn, when it is more than plain text. */
  shownName?: ReactNode;
  off: boolean;
  label: string;
  top: ReactNode;
  values: ReactNode;
  chips: Chip[];
  unlocked?: Unlocked;
}) {
  const cls = `${styles.whoCard} ${off ? styles.whoOff : ''}`;
  const content = (
    <>
      <span className={styles.whoTop}>
        <span className={styles.nm}>{shownName}</span>
        {top}
      </span>
      <span className={styles.whoValues}>{values}</span>
      <Chips chips={chips} />
    </>
  );
  if (!unlocked) {
    return (
      <li className={cls} aria-label={label} data-testid="who-card">
        <div className={styles.whoBody} aria-hidden="true">
          {content}
        </div>
      </li>
    );
  }
  return (
    <li className={cls} data-testid="who-card">
      <InitiativeField name={name} value={unlocked.initiative} onSave={unlocked.onInitiative} />
      <button type="button" className={styles.whoBody} aria-label={label} aria-haspopup="dialog" onClick={unlocked.onOpen}>
        {content}
      </button>
    </li>
  );
}

/** «ІНІЦ» on the card (180): saved on Enter or leaving the field; not a number — the stored value returns. */
function InitiativeField({ name, value, onSave }: { name: string; value: number | null; onSave: (v: number | null) => void }) {
  const stored = value === null ? '' : shownNumber(value);
  const d = useDraft(stored);
  const escaped = useRef(false);
  return (
    <label className={`${styles.whoIni} ${d.draft === '' ? styles.whoIniEmpty : ''}`}>
      <span aria-hidden="true">{t.initiativeShort}</span>
      <input
        aria-label={t.initiativeOf(name)}
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        placeholder={dash}
        value={d.draft}
        onFocus={(e) => {
          escaped.current = false;
          d.setFocused(true);
          e.currentTarget.select();
        }}
        onChange={(e) => d.setDraft(e.target.value)}
        onBlur={() => {
          d.setFocused(false);
          const v = escaped.current ? undefined : parseSmallInt(d.draft);
          if (v === undefined) d.setDraft(stored);
          else if (v !== value) onSave(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') escaped.current = true;
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        }}
      />
    </label>
  );
}
