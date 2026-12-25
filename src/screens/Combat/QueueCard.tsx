import { ClassLevel } from '../../components/ClassLevel/ClassLevel';
import { NumberedName } from '../../components/NumberedName/NumberedName';
import { IconSpiral } from '@tabler/icons-react';
import { EllipsisVertical, GripVertical } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { usePublicSheet } from '../../data/hooks';
import type { RosterRow } from '../../data/useRoster';
import { hpLevel } from '../../domain/blocks';
import { isDown, parseSmallInt, shownNumber, type NpcEntry, type PlayerEntry } from '../../domain/combat';
import { conditionsData } from '../../domain/blocks';
import { clockText, isOnlineAt } from '../../domain/presence';
import type { AppliedState } from '../../domain/types';
import { uk } from '../../strings/uk';
import styles from './Combat.module.css';

const t = uk.combat;
const dash = '—';

type Common = {
  turn: boolean;
  selected: boolean;
  onOpen: () => void;
  onMenu: () => void;
  onGripDown: (e: ReactPointerEvent<HTMLElement>) => void;
  dragging: boolean;
  /** Changed place after «Сортувати» (105): a short highlight. */
  lit?: boolean;
};

export type Chip = { name: string; imposed: boolean };

/** Own chips first, then applied ⚑; the same state own and applied shows once, as applied (spec «Накладені стани»). */
export function mergeChips(own: string[], applied: string[]): Chip[] {
  const lower = (s: string) => s.toLocaleLowerCase('uk');
  const imposed = new Set(applied.map(lower));
  return [
    ...own.filter((n) => !imposed.has(lower(n))).map((name) => ({ name, imposed: false })),
    ...applied.map((name) => ({ name, imposed: true })),
  ];
}

/** Queue card of a player (48, 53, 59, 60, 66): HP read-only, initiative entered on the card. */
export function PlayerQueueCard({
  entry,
  row,
  applied,
  live,
  at,
  now,
  syncedAt,
  onInitiative,
  sheetsOn,
  ...common
}: Common & {
  entry: PlayerEntry;
  row: RosterRow;
  applied: AppliedState[];
  live: boolean;
  at: number;
  now: number;
  syncedAt: number | null;
  onInitiative: (value: number | null) => void;
  /** Subscribe to the player's own conditions (see useCombatState). */
  sheetsOn: boolean;
}) {
  const c = row.character;
  const sheet = usePublicSheet(sheetsOn ? c.id : null);
  const own = sheet.status === 'ready' ? conditionsData(sheet.data.system) : { items: [], exhaustion: 0 };
  const ownNames = [...(own.exhaustion > 0 ? [uk.sheet.exhaustion(own.exhaustion)] : []), ...own.items];
  // Temporary HP (222): only shown, from the sheet already open for the states; the bar does not count them.
  const temp = sheet.status === 'ready' ? (sheet.data.system.hp?.data?.temp ?? 0) : 0;
  const chips = mergeChips(ownNames, applied.map((a) => a.state));
  const lastSeen = row.member.lastSeenAt;
  const playerOnline = isOnlineAt(lastSeen, at);
  const grey = !live || !playerOnline;
  const lastMs = playerOnline ? (syncedAt ?? now) : (lastSeen?.getTime() ?? null);
  const time = grey && lastMs !== null ? clockText(lastMs, now) : null;
  const { hp, hpMax, ac } = c.summary;
  const label = [
    c.name,
    uk.home.classLevel(c.className, c.level),
    common.turn ? t.turnTag : null,
    grey ? [t.offline, time].filter(Boolean).join(' ') : t.online,
    `${t.hp} ${hp} / ${hpMax}`,
    temp > 0 ? t.tempHp(temp) : null,
    `${t.ac} ${ac}`,
    ...chips.map((ch) => (ch.imposed ? `${ch.name} (${t.imposed})` : ch.name)),
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <CardFrame
      {...common}
      name={c.name}
      off={grey}
      initiative={
        <PlayerInitiative name={c.name} value={entry.initiative} onSave={onInitiative} />
      }
      label={label}
    >
      <span className={styles.r1}>
        <span className={styles.nm}>{c.name}</span>
        {/* On the card whose turn it is the place goes to the name and «ХІД» (278); the label keeps the class. */}
        {!common.turn && <ClassLevel className={c.className} level={c.level} tone={styles.classLevel} />}
        {common.turn && <span className={styles.tag}>{t.turnTag}</span>}
        <span className={`${styles.cl} ${styles.status}`}>
          <span className={`${styles.dot} ${grey ? styles.dotOff : ''}`} aria-hidden="true" data-tip={grey ? t.offline : t.online} />
          {time}
        </span>
      </span>
      <HpBar hp={hp} hpMax={hpMax} />
      <span className={styles.r3}>
        <span>
          {t.hp} <span className={styles.v}>{`${hp} / ${hpMax}`}</span>
          {temp > 0 && ` +${temp}`}
        </span>
        <span>
          {t.ac} <span className={styles.v}>{ac}</span>
        </span>
      </span>
      <Chips chips={chips} />
    </CardFrame>
  );
}

/** Queue card of an NPC (38, 39, 59): «НПС», empty values «—», at 0 HP dashed with «0 ХП». */
export function NpcQueueCard({ entry, ...common }: Common & { entry: NpcEntry }) {
  const down = isDown(entry);
  const chips = mergeChips(
    [...(entry.conditions.exhaustion > 0 ? [uk.sheet.exhaustion(entry.conditions.exhaustion)] : []), ...entry.conditions.items],
    [],
  );
  const hpText = entry.hpMax === null ? dash : `${entry.hp ?? dash} / ${entry.hpMax}`;
  const initiative = entry.initiative === null ? dash : shownNumber(entry.initiative);
  const label = [
    entry.name,
    t.npc,
    common.turn ? t.turnTag : null,
    down ? t.zeroHp : null,
    `${t.initiative} ${initiative}`,
    `${t.hp} ${hpText}`,
    `${t.ac} ${entry.ac ?? dash}`,
    ...chips.map((c) => c.name),
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <CardFrame
      {...common}
      name={entry.name}
      off={down}
      initiative={
        <span className={`${styles.ini} ${entry.initiative === null ? styles.iniEmpty : ''} ${down ? styles.iniDim : ''}`} aria-hidden="true">
          <b>{initiative}</b>
          <small>{t.initiativeShort}</small>
        </span>
      }
      label={label}
    >
      <span className={styles.r1}>
        <span className={styles.nm}>
          <NumberedName name={entry.name} />
        </span>
        <span className={styles.cl}>{t.npc}</span>
        {common.turn && <span className={styles.tag}>{t.turnTag}</span>}
        {down && <span className={`${styles.tag} ${styles.tagMuted}`}>{t.zeroHp}</span>}
      </span>
      {entry.hpMax !== null ? <HpBar hp={entry.hp ?? entry.hpMax} hpMax={entry.hpMax} /> : <HpBar hp={0} hpMax={0} empty />}
      <span className={styles.r3}>
        <span>
          {t.hp} <span className={styles.v}>{hpText}</span>
        </span>
        <span>
          {t.ac} <span className={styles.v}>{entry.ac ?? dash}</span>
        </span>
      </span>
      <Chips chips={chips} />
    </CardFrame>
  );
}

function CardFrame({
  turn,
  selected,
  off,
  name,
  label,
  initiative,
  onOpen,
  onMenu,
  onGripDown,
  dragging,
  lit,
  children,
}: Common & { off: boolean; name: string; label: string; initiative: React.ReactNode; children: React.ReactNode }) {
  const cls = [
    styles.card,
    turn ? styles.turn : '',
    off ? styles.off : '',
    selected ? styles.selected : '',
    dragging ? styles.dragging : '',
    lit ? styles.sortLit : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls} data-testid="queue-card">
      <span className={styles.grip} aria-hidden="true" onPointerDown={onGripDown}>
        <GripVertical />
      </span>
      {initiative}
      <button type="button" className={styles.body} aria-label={label} aria-current={selected || undefined} onClick={onOpen}>
        {children}
      </button>
      <button type="button" className={styles.more} aria-label={t.menu(name)} aria-haspopup="dialog" onClick={onMenu} data-icon>
        <EllipsisVertical aria-hidden="true" />
      </button>
    </div>
  );
}

function HpBar({ hp, hpMax, empty }: { hp: number; hpMax: number; empty?: boolean }) {
  const bar = hpLevel(hp, hpMax);
  const percent = empty ? 0 : Math.round(bar.percent);
  return (
    <span className={`${styles.bar} ${styles[bar.level] ?? ''}`} role="img" aria-label={empty ? `${t.hp} ${dash}` : t.hpLabel(percent)}>
      <i style={{ width: `${percent}%` }} />
    </span>
  );
}

export function Chips({ chips }: { chips: Chip[] }) {
  if (chips.length === 0) return null;
  return (
    <span className={styles.chips}>
      {chips.map((c) => (
        <span key={`${c.imposed ? 'i' : 'o'}:${c.name}`} className={`${styles.chip} ${c.imposed ? styles.chipImposed : ''}`}>
          {c.imposed && <IconSpiral stroke={1.75} aria-hidden="true" />}
          <span className={styles.chipText}>{c.name}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * Player initiative on the card (53, 66): «—» in a dashed box until entered;
 * a tap turns it into a number field, saved on Enter or leaving the field.
 */
function PlayerInitiative({ name, value, onSave }: { name: string; value: number | null; onSave: (v: number | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  const commit = () => {
    const v = parseSmallInt(text);
    if (v !== undefined && v !== value) onSave(v);
    setEditing(false);
  };
  if (editing) {
    return (
      <input
        ref={input}
        className={`${styles.ini} ${styles.iniInput}`}
        aria-label={t.initiativeOf(name)}
        inputMode="numeric"
        enterKeyHint="done"
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- Opened by a tap on the number itself (240).
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setEditing(false);
        }}
      />
    );
  }
  return (
    <button
      type="button"
      className={`${styles.ini} ${value === null ? styles.iniEmpty : ''}`}
      aria-label={`${t.initiativeOf(name)}: ${value === null ? t.initiativeEmpty : shownNumber(value)}`}
      onClick={() => {
        setText(value === null ? '' : shownNumber(value));
        setEditing(true);
      }}
    >
      <b>{value === null ? dash : shownNumber(value)}</b>
      <small>{t.initiativeShort}</small>
    </button>
  );
}

