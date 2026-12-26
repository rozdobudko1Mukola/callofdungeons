// Own tabs of the sheet (0.7, spec/tabs.md, decision 236): limits, the order
// of a new tab and what a deleted tab takes with it. Pure functions, no Firebase.

import { endOrder, type SystemKey, type TabView } from './blocks';
import { normalizeText } from './fields';
import { COMBAT_TAB } from './sheet';
import type { PrivateSheet, PublicSheet } from './types';

/** Characters in a title; tabs of a sheet together with «Основна». */
export const TAB_LIMITS = { title: 30, tabs: 10 } as const;

/** Id of an own tab: unique inside a sheet, safe as a Firestore field name. */
export function newTabId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return 't' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Title ready to write, or `null` when empty after trimming. */
export function normalizeTabTitle(raw: string): string | null {
  const title = normalizeText(raw, TAB_LIMITS.title);
  return title === '' ? null : title;
}

export const canAddTab = (tabs: readonly TabView[]): boolean => tabs.length < TAB_LIMITS.tabs;

/** «Основна»: it has no menu and takes the system blocks of a deleted tab. */
export const mainTab = (tabs: readonly TabView[]): TabView | undefined => tabs.find((t) => t.id === COMBAT_TAB) ?? tabs[0];

/** A new tab is always the last one. */
export const nextTabOrder = (tabs: readonly TabView[]): number => (tabs.length === 0 ? 0 : Math.max(...tabs.map((t) => t.order)) + 1);

/** What the warning names and the batch writes. */
export type TabRemoval = {
  tabId: string;
  /** Regular blocks of both documents, hidden ones too; they are deleted with the tab. */
  blocks: number;
  /** System blocks standing in the tab: they go to the end of «Основна», in their order. */
  system: { key: SystemKey; order: number }[];
  mainTabId: string;
};

/** `null`: there is no such tab, or it is «Основна». */
export function tabRemoval(pub: PublicSheet, priv: PrivateSheet | null, tabs: readonly TabView[], tabId: string): TabRemoval | null {
  const tab = tabs.find((t) => t.id === tabId);
  const main = mainTab(tabs);
  if (!tab || !main || tab.id === main.id) return null;
  // As stored, not as shown: a block of a later version is not shown but would be lost too.
  const ids = new Set([pub, priv].flatMap((s) => Object.keys(s?.tabs[tabId]?.blocks ?? {})));
  const end = endOrder(main);
  const system = tab.items.flatMap((i) => (i.kind === 'system' && !i.absent ? [i.key] : [])).map((key, i) => ({ key, order: end + i }));
  return { tabId, blocks: ids.size, system, mainTabId: main.id };
}

/** The tab to open after `tabId` is gone: on its left, else the first one left. */
export function tabAfter(shown: readonly TabView[], tabId: string): string | undefined {
  const i = shown.findIndex((t) => t.id === tabId);
  return (shown[i - 1] ?? shown[i + 1])?.id;
}

/** A tab with a new place: what one move writes. */
export type TabOrder = { tabId: string; order: number };

/** The tabs that can change places: all but «Основна», which is always the first (300). */
export function movableTabs(tabs: readonly TabView[]): TabView[] {
  const main = mainTab(tabs);
  return tabs.filter((t) => t !== main);
}

/**
 * New `order` of the tabs whose place changes when `tabId` goes to `index`
 * among the movable ones (300); empty: nothing to write. The tabs share the
 * orders they have now, made different and above «Основна», so equal ones
 * (two devices offline) are parted by the same write.
 */
export function moveTab(tabs: readonly TabView[], tabId: string, index: number): TabOrder[] {
  const list = movableTabs(tabs);
  const from = list.findIndex((t) => t.id === tabId);
  const to = Math.max(0, Math.min(index, list.length - 1));
  if (from < 0 || from === to) return [];
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  let last = mainTab(tabs)!.order;
  return next.flatMap((t, i) => {
    last = Math.max(list[i]!.order, last + 1);
    return t.order === last ? [] : [{ tabId: t.id, order: last }];
  });
}
