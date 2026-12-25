// Backup file of a character sheet (spec розд. 10, схема 23 «Зберегти копію»).
// The whole sheet: tabs, blocks, values, locks, both parts (public and
// private). No character code, no campaign, no applied states: restoring
// always creates a new character (DATA_MODEL сценарій 13).

import type { CreatureInput } from './bestiary';
import { sheetTabs } from './blocks';
import { shownData } from './sharedCreatures';
import { mainTab } from './tabs';
import type { PrivateSheet, PublicSheet, SystemBlocks } from './types';

/** Marks a file as ours; restore refuses anything else. */
export const BACKUP_FORMAT = 'callofdungeons.character';
/** Version of the file format; restore refuses a newer one (схема 24). 2 (0.5): `system.speed`; 3 (0.7): blocks `spells`; 4 (0.8): blocks `weapons`; 5 (0.9): `bestiary`; 6 (0.10.4): `system.proficiencyBonus`. */
export const BACKUP_VERSION = 6;

export type Backup = {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  /** When the copy was made, ISO 8601: shown in the restore confirmation. */
  savedAt: string;
  character: { name: string; className: string; level: number; race: string };
  public: PublicSheet;
  /** `null` when the sheet has no private blocks. */
  private: PrivateSheet | null;
  /** The character's own creatures (0.9). Cards shown by the master are not in the file. */
  bestiary: Record<string, unknown>[];
};

/**
 * A system block moved offline into a tab deleted on another device points to
 * no tab: the sheet shows it in «Основна», so the file says the same (a block
 * of an unknown tab would make the copy unreadable).
 */
function placedSystem(pub: PublicSheet, priv: PrivateSheet | null): SystemBlocks {
  const main = mainTab(sheetTabs(pub, priv))?.id;
  const known = (id: string) => id in pub.tabs || id in (priv?.tabs ?? {});
  return Object.fromEntries(
    Object.entries(pub.system).map(([key, b]) => [key, main !== undefined && b && !known(b.tabId) ? { ...b, tabId: main } : b]),
  ) as SystemBlocks;
}

export function makeBackup(
  character: { name: string; className: string; level: number; race: string },
  pub: PublicSheet,
  priv: PrivateSheet | null,
  now: Date = new Date(),
  creatures: readonly CreatureInput[] = [],
): Backup {
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_VERSION,
    savedAt: now.toISOString(),
    character: {
      name: character.name,
      className: character.className,
      level: character.level,
      race: character.race,
    },
    public: { schemaVersion: pub.schemaVersion, system: placedSystem(pub, priv), tabs: pub.tabs },
    private: priv ? { schemaVersion: priv.schemaVersion, tabs: priv.tabs } : null,
    bestiary: creatures.map(shownData),
  };
}

// Ukrainian → Latin for file names (official 2010 transliteration, lower case).
const LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z',
  и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ь: '', ю: 'iu', я: 'ia', "'": '', '’': '', 'ʼ': '',
};
/** At the start of a word є, ї, й, ю, я are written ye, yi, y, yu, ya. */
const WORD_START: Record<string, string> = { є: 'ye', ї: 'yi', й: 'y', ю: 'yu', я: 'ya' };

/** «Арін» → `arin`; anything not a letter or digit becomes `-`. */
export function fileSlug(name: string): string {
  let out = '';
  let wordStart = true;
  for (const ch of name.toLocaleLowerCase('uk')) {
    const latin = (wordStart ? WORD_START[ch] : undefined) ?? LATIN[ch];
    if (latin !== undefined) {
      out += latin;
      wordStart = false;
    } else if (/[a-z0-9]/.test(ch)) {
      out += ch;
      wordStart = false;
    } else {
      out += '-';
      wordStart = true;
    }
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `arin-2026-12-15.json` (spec розд. 18): name and the local date. */
export function backupFileName(name: string, now: Date = new Date()): string {
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `${fileSlug(name) || 'personazh'}-${date}.json`;
}
