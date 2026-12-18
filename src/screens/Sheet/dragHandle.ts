import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core';
import { createContext, useContext } from 'react';

/** The grip of a unit inside a drag area of «Збірка» (0.2.1). Kept apart so blocks do not import the drag area. */
export type DragHandle = {
  setActivatorNodeRef: (el: HTMLElement | null) => void;
  listeners: DraggableSyntheticListeners;
  attributes: DraggableAttributes;
  /** A click right after a drag (mouse up, Space up) is not a tap: the menu stays closed. */
  clickBlocked: () => boolean;
};

export const DragHandleContext = createContext<DragHandle | null>(null);

/** Null outside a drag area (phone, «Гра», portrait without drag): the grip only opens the menu. */
export const useDragHandle = () => useContext(DragHandleContext);
