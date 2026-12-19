import {
  DndContext,
  pointerWithin,
  type CollisionDetection,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { flipKey } from '../../app/useFlip';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  canGoToTab,
  splitColumns,
  tabUnits,
  unitTarget,
  unitType,
  type MoveTarget,
  type TabView,
  type Unit,
} from '../../domain/blocks';
import type { Column, SystemBlocks } from '../../domain/types';
import { uk } from '../../strings/uk';
import { DragHandleContext } from './dragHandle';
import styles from './SheetScreen.module.css';
import { unitTitle, UnitView } from './UnitView';

// Drag in «Збірка» on a tablet and desktop (0.2.1, decisions 88–90,
// design/layout.md «Перетягування»): by the grip, between the columns of the
// right part and «Бій» on the left. Nothing is written until the drop.

const t = uk.sheet;

/** Where blocks stand: «Бій» on the left; the right part in two columns (landscape) or one (portrait). */
export type ContainerId = 'L' | 'R' | 'R1' | 'R2';
type Columns = Partial<Record<ContainerId, string[]>>;
const CONTAINERS: ContainerId[] = ['L', 'R', 'R1', 'R2'];

/**
 * The place under the finger or the pointer (a lifted block can be taller
 * than the screen, so its corners say little); a block there wins over its
 * column. The keyboard names its place itself (`keyTarget`).
 */
const isUnit = (id: UniqueIdentifier) => !CONTAINERS.includes(id as ContainerId);
function collisionWith(keyTarget: { current: UniqueIdentifier | null }): CollisionDetection {
  return (args) => {
    if (!args.pointerCoordinates) {
      const id = keyTarget.current ?? args.active.id;
      const c = args.droppableContainers.find((x) => x.id === id);
      return c ? [{ id, data: { droppableContainer: c, value: 0 } }] : [];
    }
    const within = pointerWithin(args);
    const units = within.filter((c) => isUnit(c.id));
    return units.length > 0 ? units : within;
  };
}

/** Vertical position of the pointer during a drag: where it started plus the move. */
function pointerY(event: Event | null, deltaY: number): number | null {
  if (!event) return null;
  if ('touches' in event) {
    const touch = (event as TouchEvent).touches[0] ?? (event as TouchEvent).changedTouches[0];
    return touch ? touch.clientY + deltaY : null;
  }
  return 'clientY' in event ? (event as MouseEvent).clientY + deltaY : null;
}

/** Tokens of motion (design/tokens.md) read from CSS; the numbers are the same tokens for tests without styles. */
function token(name: string, fallback: number): number {
  if (typeof document === 'undefined') return fallback;
  const n = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(n) ? n : fallback;
}

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_QUERY).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(REDUCED_QUERY);
    const on = () => setReduced(list.matches);
    list.addEventListener('change', on);
    return () => list.removeEventListener('change', on);
  }, []);
  return reduced;
}

type Layout = {
  /** Units shown in each container: during a drag the live places, else the sheet. */
  columns: Columns;
  units: Map<string, Unit>;
  activeKey: string | null;
  reduced: boolean;
  motionMs: number;
};

const LayoutContext = createContext<Layout | null>(null);
/** Null outside a drag area (phone, «Гра», the master's sheet): blocks stand still. */
export const useDragLayout = () => useContext(LayoutContext);

const ClickGuard = createContext<() => boolean>(() => false);

export type Drop = { target: MoveTarget; toTabId: string; column: Column | null; index: number };

type Props = {
  /** Only in «Збірка»; in «Гра» the area stays mounted and the blocks stand still. */
  enabled: boolean;
  layout: 'portrait' | 'landscape';
  /** «Бій» in the left column and the tab open on the right. */
  combat?: TabView;
  right?: TabView;
  system: SystemBlocks;
  onDrop: (drop: Drop) => void;
  children: ReactNode;
};

export function SheetDrag({ enabled, layout, combat, right, system, onDrop, children }: Props) {
  const reduced = useReducedMotion();
  const motionMs = reduced ? 0 : token('--motion-move', 200);
  const holdMs = token('--drag-hold', 250);

  const { base, units } = useMemo(() => {
    const base: Columns = {};
    const units = new Map<string, Unit>();
    if (combat) {
      const list = tabUnits(combat);
      base.L = list.map((u) => u.key);
      for (const u of list) units.set(u.key, u);
    }
    if (right) {
      const list = tabUnits(right);
      if (layout === 'landscape') {
        const [l, r] = splitColumns(list);
        base.R1 = l.map((u) => u.key);
        base.R2 = r.map((u) => u.key);
      } else base.R = list.map((u) => u.key);
      for (const u of list) units.set(u.key, u);
    }
    return { base, units };
  }, [combat, right, layout]);

  // The live places: a ref for the handlers (a drop can come before the next render), state for the screen.
  const [live, setLiveState] = useState<{ columns: Columns; activeKey: string } | null>(null);
  const liveRef = useRef(live);
  const setLive = (next: typeof live) => {
    liveRef.current = next;
    setLiveState(next);
  };
  // The places of the drop are kept until the sheet shows the write (no flicker back).
  const [held, setHeld] = useState<Columns | null>(null);
  useEffect(() => setHeld(null), [base]);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), 1500);
    return () => clearTimeout(timer);
  }, [held]);

  const lastEnd = useRef(0);
  const clickBlocked = useCallback(() => liveRef.current !== null || Date.now() - lastEnd.current < 400, []);

  // Keyboard (desktop): ↑ ↓ within the column, ← → to the next column at the same place.
  const keyTarget = useRef<UniqueIdentifier | null>(null);
  const collision = useMemo(() => collisionWith(keyTarget), []);
  const keyboardCoordinates = useCallback<KeyboardCoordinateGetter>((event, { active, context }) => {
    const cols = liveRef.current?.columns;
    if (!cols) return undefined;
    const order = CONTAINERS.filter((c) => cols[c]);
    const from = order.find((c) => cols[c]!.includes(String(active)));
    if (!from) return undefined;
    const list = cols[from]!;
    const i = list.indexOf(String(active));
    let target: UniqueIdentifier | undefined;
    if (event.code === 'ArrowUp') target = list[i - 1];
    else if (event.code === 'ArrowDown') target = list[i + 1];
    else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      const next = order[order.indexOf(from) + (event.code === 'ArrowRight' ? 1 : -1)];
      if (next) target = cols[next]![Math.min(i, cols[next]!.length - 1)] ?? next;
    } else return undefined;
    event.preventDefault();
    if (target === undefined) return undefined;
    keyTarget.current = target;
    const rect = context.droppableRects.get(target);
    // The card goes to the place's corner; the place itself is named above, not measured.
    return rect ? { x: rect.left, y: rect.top } : { x: context.collisionRect?.left ?? 0, y: (context.collisionRect?.top ?? 0) + 1 };
  }, []);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: holdMs, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  const columns = live?.columns ?? held ?? base;
  const find = (id: UniqueIdentifier, cols: Columns): ContainerId | undefined => {
    if (CONTAINERS.includes(id as ContainerId) && cols[id as ContainerId]) return id as ContainerId;
    return CONTAINERS.find((c) => cols[c]?.includes(String(id)));
  };
  const tabOf = (c: ContainerId) => (c === 'L' ? combat : right);
  const columnOf = (c: ContainerId): Column | null => (c === 'R1' ? 1 : c === 'R2' ? 2 : null);
  // «Нотатки» take no non-text block from «Бій» (decision 14): no place, the card returns.
  const allowed = (c: ContainerId, key: string) => {
    const unit = units.get(key);
    const tab = tabOf(c);
    if (!unit || !tab) return false;
    const home = base.L?.includes(key) ? 'L' : 'R';
    return (c === 'L') === (home === 'L') || canGoToTab(unitType(unit), tab.id);
  };

  const end = () => {
    lastEnd.current = Date.now();
    keyTarget.current = null;
    setLive(null);
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    keyTarget.current = null;
    setLive({ columns: structuredClone(base), activeKey: String(active.id) });
    navigator.vibrate?.(10);
  };

  /** The places with the unit moved over `over` in another column (above it, or under it past its middle). */
  const crossed = (cols: Columns, key: string, over: NonNullable<DragOverEvent['over']>, y: number | null): Columns | null => {
    const from = find(key, cols);
    const to = find(over.id, cols);
    if (!from || !to || from === to || !allowed(to, key)) return null;
    const toList = [...cols[to]!];
    let at = toList.indexOf(String(over.id));
    if (at >= 0 && y !== null && y > over.rect.top + over.rect.height / 2) at += 1;
    toList.splice(at < 0 ? toList.length : at, 0, key);
    return { ...cols, [from]: cols[from]!.filter((k) => k !== key), [to]: toList };
  };

  const onDragOver = ({ active, over, activatorEvent, delta }: DragOverEvent) => {
    const current = liveRef.current;
    if (!over || !current) return;
    const next = crossed(current.columns, String(active.id), over, pointerY(activatorEvent, delta.y));
    if (next) setLive({ ...current, columns: next });
  };

  const onDragEnd = ({ active, over, activatorEvent, delta }: DragEndEvent) => {
    const key = String(active.id);
    const current = liveRef.current;
    if (!current || !over) return end();
    const cols = crossed(current.columns, key, over, pointerY(activatorEvent, delta.y)) ?? current.columns;
    const to = find(over.id, cols);
    if (!to || !allowed(to, key) || !cols[to]!.includes(key)) return end();
    let list = cols[to]!;
    const from = list.indexOf(key);
    const overIndex = over.id === to ? list.length - 1 : list.indexOf(String(over.id));
    if (overIndex >= 0 && overIndex !== from) list = arrayMove(list, from, overIndex);
    const index = list.indexOf(key);
    const tab = tabOf(to)!;
    const unit = units.get(key)!;
    end();
    if (base[to]?.indexOf(key) === index) return; // back at its place: nothing to write
    setHeld({ ...cols, [to]: list });
    onDrop({ target: unitTarget(unit), toTabId: tab.id, column: columnOf(to), index });
  };

  // Announcements (design/layout.md «Доступність»): lifted, place while moving, dropped or cancelled.
  const placeText = (key: string, overId: UniqueIdentifier): string | undefined => {
    const cols = liveRef.current?.columns ?? base;
    const to = find(overId, cols);
    if (!to) return undefined;
    const list = cols[to]!;
    const at = list.indexOf(String(overId));
    const n = (at < 0 ? list.indexOf(key) < 0 ? list.length : list.length - 1 : at) + 1;
    if (to === 'R1' || to === 'R2') return t.dragPlaceColumn(to === 'R1' ? 1 : 2, n);
    return t.dragPlaceTab(tabOf(to)?.title ?? '', n);
  };
  const title = (id: UniqueIdentifier) => {
    const unit = units.get(String(id));
    return unit ? unitTitle(unit) : '';
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => t.dragLifted(title(active.id)),
    // Over its own place right after the lift: «Піднято» stays to be read.
    onDragOver: ({ active, over }) => (over && over.id !== active.id ? placeText(String(active.id), over.id) : undefined),
    onDragEnd: ({ active, over }) => {
      const to = over ? find(over.id, liveRef.current?.columns ?? base) : undefined;
      return to && allowed(to, String(active.id)) ? t.dragDropped : t.dragCancelled;
    },
    onDragCancel: () => t.dragCancelled,
  };

  const active = live ? units.get(live.activeKey) : undefined;
  const value = useMemo(
    () => ({ columns, units, activeKey: live?.activeKey ?? null, reduced, motionMs }),
    [columns, units, live, reduced, motionMs],
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={end}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t.dragInstructions } }}
    >
      <ClickGuard.Provider value={clickBlocked}>
        <LayoutContext.Provider value={enabled ? value : null}>{children}</LayoutContext.Provider>
      </ClickGuard.Provider>
      <DragOverlay dropAnimation={reduced ? null : { duration: motionMs, easing: 'ease' }}>
        {active ? (
          <div className={reduced ? styles.liftedStill : styles.lifted}>
            <UnitView unit={active} system={system} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

/** A column where units can be dropped, even when it is empty. */
export function DropColumn({ id, className, children }: { id: ContainerId; className?: string; children: ReactNode }) {
  const layout = useDragLayout();
  const { setNodeRef } = useDroppable({ id });
  const keys = layout?.columns[id] ?? [];
  return (
    <SortableContext id={id} items={keys} strategy={verticalListSortingStrategy}>
      <div ref={setNodeRef} className={className}>
        {children}
      </div>
    </SortableContext>
  );
}

/** A unit that can be lifted by its grip; at its place a dashed frame of the same height while it is lifted. */
export function SortableUnit({ id, flip, className, children }: { id: string; flip: string; className?: string; children: ReactNode }) {
  const layout = useDragLayout()!;
  const clickBlocked = useContext(ClickGuard);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
    transition: layout.reduced ? null : { duration: layout.motionMs, easing: 'ease' },
  });
  const handle = useMemo(
    () => ({ setActivatorNodeRef, listeners, attributes, clickBlocked }),
    [setActivatorNodeRef, listeners, attributes, clickBlocked],
  );
  return (
    <div
      ref={setNodeRef}
      {...flipKey(flip, 'block')}
      className={`${className ?? ''} ${isDragging ? styles.placeholder : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition: layout.reduced ? undefined : transition }}
    >
      <DragHandleContext.Provider value={handle}>{children}</DragHandleContext.Provider>
    </div>
  );
}
