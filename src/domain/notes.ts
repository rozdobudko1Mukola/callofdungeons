// Session notes of the master (0.6; spec/notes.md). Pure logic: limits, the
// name shown, dates in words, order and search. No Firebase import.

import { toTime } from './parse';
import type { Time } from './types';

export const NOTE_SCHEMA_VERSION = 1;
/** Notes of one campaign: held by the app, the rules cannot count documents. */
export const NOTES_MAX = 200;
/**
 * Characters as the field counts them (`maxlength`, UTF-16): an emoji is two.
 * Never more than the rules count, so a full note is always accepted.
 */
export const NOTE_LIMITS = { name: 60, text: 10_000 } as const;
/** The counter appears from here. */
export const NOTE_COUNTER = { name: 50, text: 9_500 } as const;

export type NoteText = { name: string; text: string };
export type Note = NoteText & {
  id: string;
  pinned: boolean;
  createdAt: Time;
  /** Changes with the name and the text, not with the pin. */
  updatedAt: Time;
};

export function parseNote(id: string, d: Record<string, unknown>): Note {
  return {
    id,
    name: typeof d.name === 'string' ? d.name : '',
    text: typeof d.text === 'string' ? d.text : '',
    pinned: d.pinned === true,
    createdAt: toTime(d.createdAt),
    updatedAt: toTime(d.updatedAt),
  };
}

/** Cut to `max` UTF-16 units, never through the middle of an emoji. */
export function cutNote(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}

/** A new note is written with its first character that is not a space. */
export const isBlank = (n: NoteText) => n.name.trim() === '' && n.text.trim() === '';

const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];

/** «22 грудня», for past years «22 грудня 2026». */
export function dayText(date: Date, now: Date): string {
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

/** «сьогодні, 11:42», «вчора, 22:48», then the day. */
export function changedText(date: Date, now: Date): string {
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return `сьогодні, ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `вчора, ${time}`;
  return dayText(date, now);
}

/** Without a name a note is shown by its creation date. */
export const noteTitle = (n: Pick<Note, 'name' | 'createdAt'>, now: Date) => n.name || dayText(n.createdAt ?? now, now);

/** Pinned first; in each group the last changed first. A time not known yet is now. */
export function sortNotes(notes: Note[]): Note[] {
  const at = (n: Note) => n.updatedAt?.getTime() ?? Infinity;
  return [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (at(a) === at(b) ? a.id.localeCompare(b.id) : at(b) - at(a)));
}

/** By the shown name only, in any letter case, without edge spaces. */
export function findNotes(notes: Note[], query: string, now: Date): Note[] {
  const q = query.trim().toLocaleLowerCase('uk');
  return sortNotes(notes).filter((n) => q === '' || noteTitle(n, now).toLocaleLowerCase('uk').includes(q));
}
