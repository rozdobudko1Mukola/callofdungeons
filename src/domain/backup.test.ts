import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, BACKUP_VERSION, backupFileName, fileSlug, makeBackup } from './backup';
import { newPublicSheet } from './sheet';

describe('backup file', () => {
  const day = new Date(2026, 11, 15, 21, 5);

  it('BAK-1: file name is the transliterated name and the local date', () => {
    expect(backupFileName('Арін', day)).toBe('arin-2026-12-15.json');
    expect(backupFileName('Торвін', day)).toBe('torvin-2026-12-15.json');
  });

  it('BAK-2: word-start forms, apostrophes, spaces and Latin letters', () => {
    expect(fileSlug('Юрій Щука')).toBe('yurii-shchuka');
    expect(fileSlug("В'ячеслав")).toBe('viacheslav');
    expect(fileSlug('Їжак Євген')).toBe('yizhak-yevhen');
    expect(fileSlug('Nir the 2nd!')).toBe('nir-the-2nd');
  });

  it('BAK-3: a name without letters or digits still gives a file name', () => {
    expect(backupFileName('★★', day)).toBe('personazh-2026-12-15.json');
  });

  it('BAK-4: a long name is cut, without a dash at the end', () => {
    const slug = fileSlug('а'.repeat(39) + ' б');
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('BAK-5: the copy holds the meta and both sheet parts, no code and no campaign', () => {
    const pub = newPublicSheet();
    const priv = { schemaVersion: 1, tabs: { notes: { title: 'Нотатки', order: 2, blocks: {} } } };
    const b = makeBackup({ name: 'Арін', className: 'Паладин', level: 3, race: 'людина' }, pub, priv, day);
    expect(b.format).toBe(BACKUP_FORMAT);
    expect(b.formatVersion).toBe(BACKUP_VERSION);
    expect(b.savedAt).toBe(day.toISOString());
    expect(b.character).toEqual({ name: 'Арін', className: 'Паладин', level: 3, race: 'людина' });
    expect(b.public).toEqual(pub);
    expect(b.private).toEqual(priv);
    const text = JSON.stringify(b);
    expect(text).not.toContain('characterCode');
    expect(text).not.toContain('campaignId');
  });

  it('BAK-6: no private part when the sheet has none', () => {
    const b = makeBackup({ name: 'Арін', className: '', level: 1, race: '' }, newPublicSheet(), null, day);
    expect(b.private).toBeNull();
  });
});
