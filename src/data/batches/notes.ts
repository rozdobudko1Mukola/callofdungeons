// Session notes (0.6; spec/notes.md): `campaigns/{cid}/notes/{noteId}`, the
// master only. One document per write; works offline.

import { collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { NOTE_SCHEMA_VERSION, type Note, type NoteText } from '../../domain/notes';

const noteDoc = (db: Firestore, campaignId: string, noteId: string) => doc(db, 'campaigns', campaignId, 'notes', noteId);

/** Id of a note that is open but not written yet: its address does not change with the first character. */
export function newNoteId(db: Firestore, campaignId: string): string {
  return doc(collection(db, 'campaigns', campaignId, 'notes')).id;
}

export function createNote(db: Firestore, campaignId: string, noteId: string, value: NoteText): Promise<void> {
  return setDoc(noteDoc(db, campaignId, noteId), {
    name: value.name,
    text: value.text,
    pinned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    schemaVersion: NOTE_SCHEMA_VERSION,
  });
}

/**
 * Autosave: the changed fields only, always an `update`. A note deleted on
 * another device is refused and does not come back.
 */
export function updateNote(db: Firestore, campaignId: string, noteId: string, change: Partial<NoteText>): Promise<void> {
  return updateDoc(noteDoc(db, campaignId, noteId), { ...change, updatedAt: serverTimestamp() });
}

/** The pin does not touch the date of the last change. */
export function pinNote(db: Firestore, campaignId: string, noteId: string, pinned: boolean): Promise<void> {
  return updateDoc(noteDoc(db, campaignId, noteId), { pinned });
}

export function deleteNote(db: Firestore, campaignId: string, noteId: string): Promise<void> {
  return deleteDoc(noteDoc(db, campaignId, noteId));
}

/** «Повернути»: the same document with its name, text, dates and pin. */
export function restoreNote(db: Firestore, campaignId: string, note: Note): Promise<void> {
  return setDoc(noteDoc(db, campaignId, note.id), {
    name: note.name,
    text: note.text,
    pinned: note.pinned,
    createdAt: note.createdAt ?? serverTimestamp(),
    updatedAt: note.updatedAt ?? serverTimestamp(),
    schemaVersion: NOTE_SCHEMA_VERSION,
  });
}
