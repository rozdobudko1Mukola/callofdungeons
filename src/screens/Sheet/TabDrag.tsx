import {
  closestCenter,
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type Modifier,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove, horizontalListSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { createContext, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { TabView } from '../../domain/blocks';
import { uk } from '../../strings/uk';
import { useDragMotion } from './dragMotion';
import styles from './SheetScreen.module.css';

// Dragging tabs along their row in «Збірка» on a tablet and desktop (0.10.7,
// decision 300, design/layout.md «Перетягування вкладок»). Its own drag area
// inside `SheetDrag`: a block cannot be dropped on a tab, nor a tab on a block.

const t = uk.sheet;

export type TabDragging = {
  /** Off in «Гра» and while the hidden part is loading; the row stays mounted. */
  enabled: boolean;
  /** `index` among the tabs of the row. Not called when the tab is back at its place. */
  onMove: (tabId: string, index: number) => void;
};

type Area = { enabled: boolean; reduced: boolean; motionMs: number; lifted: () => boolean };
const AreaContext = createContext<Area | null>(null);

/** Along the row only. */
const alongRow: Modifier = ({ transform }) => ({ ...transform, y: 0 });

/** The nearest place; none when the pointer has left the window: the tab goes back. */
const nearest: CollisionDetection = (args) => {
  const p = args.pointerCoordinates;
  if (p && (p.x < 0 || p.y < 0 || p.x > window.innerWidth || p.y > window.innerHeight)) return [];
  return closestCenter(args);
};

type Props = TabDragging & {
  tabs: TabView[];
  /** The row: tabs in the order to show and whether one is lifted now. */
  children: (tabs: TabView[], dragging: boolean) => ReactNode;
};

export function TabDrag({ tabs, enabled, onMove, children }: Props) {
  const { reduced, motionMs, holdMs } = useDragMotion();
  const [active, setActive] = useState<string | null>(null);
  // The order of the drop is kept until the sheet shows the write (no flicker back).
  const [held, setHeld] = useState<string[] | null>(null);
  const base = tabs.map((x) => x.id).join(' ');
  useEffect(() => setHeld(null), [base]);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), 1500);
    return () => clearTimeout(timer);
  }, [held]);
  const shown = held ? held.flatMap((id) => tabs.find((x) => x.id === id) ?? []) : tabs;
  const ids = shown.map((x) => x.id);

  // The release of a press that lifted a tab opens nothing, also after Esc.
  const lifted = useRef(false);
  const away = useRef(false);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: holdMs, tolerance: 8 } }),
  );

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    setActive(null);
    const from = ids.indexOf(String(a.id));
    const to = over ? ids.indexOf(String(over.id)) : -1;
    if (from < 0 || to < 0 || from === to) return;
    setHeld(arrayMove(ids, from, to));
    onMove(String(a.id), to);
  };

  const title = (id: UniqueIdentifier) => tabs.find((x) => x.id === id)?.title ?? '';
  const announcements: Announcements = {
    onDragStart: ({ active: a }) => t.dragLifted(title(a.id)),
    onDragOver: ({ active: a, over }) => {
      // Over its own place right after the lift: «Піднято» stays to be read.
      if (!over || (over.id === a.id && !away.current)) return undefined;
      away.current = true;
      return t.tabPlace(title(a.id), ids.indexOf(String(over.id)) + 1, ids.length);
    },
    onDragEnd: ({ over }) => (over ? t.dragDropped : t.dragCancelled),
    onDragCancel: () => t.dragCancelled,
  };

  const card = active === null ? undefined : tabs.find((x) => x.id === active);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={nearest}
      modifiers={[alongRow]}
      onDragStart={({ active: a }) => {
        lifted.current = true;
        away.current = false;
        setActive(String(a.id));
        navigator.vibrate?.(10);
      }}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{ announcements, screenReaderInstructions: { draggable: '' } }}
    >
      <AreaContext.Provider value={{ enabled, reduced, motionMs, lifted: () => lifted.current }}>
        <SortableContext items={ids} strategy={horizontalListSortingStrategy} disabled={!enabled}>
          <div className={styles.tabDrag} onPointerDownCapture={() => (lifted.current = false)}>
            {children(shown, active !== null)}
          </div>
        </SortableContext>
      </AreaContext.Provider>
      <DragOverlay dropAnimation={reduced ? null : { duration: motionMs, easing: 'ease' }}>
        {card ? (
          <div className={`${styles.tabLifted} ${reduced ? styles.liftedStill : styles.lifted}`} aria-hidden="true">
            <span>{card.title}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

type TabButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tabId: string };

/** A tab that is dragged by itself; without `TabDrag` around it (phone, the master's sheet) it stands still. */
export function TabButton({ tabId, className, style, onClick, ...rest }: TabButtonProps) {
  const area = useContext(AreaContext);
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({
    id: tabId,
    disabled: !area?.enabled,
    transition: !area || area.reduced ? null : { duration: area.motionMs, easing: 'ease' },
  });
  return (
    <button
      {...rest}
      // Only the pointer: the tab keeps its role and its keys, «Лівіше» and «Правіше» are in ⋯.
      {...(area?.enabled ? listeners : undefined)}
      ref={area ? setNodeRef : undefined}
      type="button"
      role="tab"
      className={`${className ?? ''} ${area?.enabled ? styles.tabMovable : ''} ${isDragging ? styles.tabPlaceholder : ''}`}
      style={area ? { ...style, transform: CSS.Translate.toString(transform), transition: area.reduced ? undefined : transition } : style}
      onClick={(e) => {
        // `detail` 0: Enter or a screen reader, not the end of a drag.
        if (area?.lifted() && e.detail !== 0) return;
        onClick?.(e);
      }}
    />
  );
}
