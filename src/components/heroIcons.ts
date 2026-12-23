// One icon per ready-made character: the landing and «Готові персонажі».
import { Flame, HeartPlus, KeyRound, Sword, type LucideIcon } from 'lucide-react';
import type { HeroId } from '../domain/heroes';

export const HERO_ICONS: Record<HeroId, LucideIcon> = { ratybor: Sword, dornar: HeartPlus, aeliria: Flame, mirko: KeyRound };
