// Ids of the ready-made characters: small, so the landing and the sign-in can
// name one without loading the sheets (readyCharacters.ts).

export const HERO_IDS = ['ratybor', 'dornar', 'aeliria', 'mirko'] as const;
export type HeroId = (typeof HERO_IDS)[number];

/** Query parameter of «Готові персонажі»: who is chosen when the screen opens. */
export const HERO_PARAM = 'hero';

export const isHeroId = (v: unknown): v is HeroId => (HERO_IDS as readonly unknown[]).includes(v);
