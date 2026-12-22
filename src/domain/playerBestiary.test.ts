import { describe, expect, it } from 'vitest';
import { isNewCard, seenOf } from './playerBestiary';
import { isSharedCardId, parseSharedCard } from './sharedCreatures';

const card = (ms: number, hpMax = 7) =>
  parseSharedCard('gob_c1', { name: 'Гоблін', hpMax, creatureId: 'gob', characterId: 'c1', ownerUid: 'u1', sharedAt: { toDate: () => new Date(ms) } });

describe('«нове» (decision 260)', () => {
  it('PB-17, 20: a changed copy is not new; hidden and shown again, it is', () => {
    expect(isNewCard(card(1), {})).toBe(true);
    const seen = seenOf([card(1)]);
    expect(isNewCard(card(1, 9), seen)).toBe(false);
    expect(isNewCard(card(2), seen)).toBe(true);
  });

  it('a shown card is told from an own creature by its id', () => {
    expect(isSharedCardId('gob_c1', 'c1')).toBe(true);
    expect(isSharedCardId('Xk2', 'c1')).toBe(false);
  });
});
