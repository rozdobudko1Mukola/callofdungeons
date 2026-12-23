import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { uk } from '../../strings/uk';
import { renderApp, setOnline, signedIn } from '../../test/session';

/** Names of buttons and places in the steps, as the app shows them. */
const NAMES: Record<string, string> = {
  Персонажі: uk.home.charactersTab,
  'Взяти готового': uk.home.takeReady,
  'Створити персонажа': uk.home.createCharacter,
  Кампанії: uk.home.campaignsTab,
  'Створити кампанію': uk.home.createCampaign,
  Кампанія: uk.campaignNav.campaign,
  Гравці: uk.campaignSettings.players,
  'Додати персонажа за кодом': uk.players.add,
  Бій: uk.campaignNav.combat,
  'Підготувати бій': uk.combat.prepare,
  '+ Додати': `+ ${uk.combat.addShort}`,
  '+': '+',
  'З бестіарію': uk.combat.fromBestiary,
  'Почати бій': uk.combat.start,
  'Наступний хід': uk.combat.next,
  'Показати гравцям': uk.share.button,
};
/** Words in the sentence, not names. */
const INFLECTED = ['Грі', 'Збірці'];

describe('«Як користуватися» (LP-12)', () => {
  it('from the profile, offline: both tabs, the attribution of the SRD, back to the profile', async () => {
    setOnline(false);
    try {
      const { router } = renderApp(signedIn(), ['/profile']);
      await userEvent.click(screen.getByRole('link', { name: 'Як користуватися' }));
      expect(router.state.location.pathname).toBe('/profile/how-to');
      expect(within(screen.getByRole('list', { name: 'Гравець' })).getAllByRole('listitem')).toHaveLength(5);
      await userEvent.click(screen.getByRole('button', { name: 'Майстер' }));
      expect(within(screen.getByRole('list', { name: 'Майстер' })).getAllByRole('listitem')).toHaveLength(6);
      await userEvent.click(screen.getByRole('button', { name: 'Android' }));
      expect(screen.getByRole('status')).toHaveTextContent('Відкрийте сайт у Chrome');
      expect(screen.getByText(/System Reference Document 5\.1/)).toHaveAttribute('lang', 'en');
      expect(screen.getByRole('link', { name: 'До профілю' })).toHaveAttribute('href', '/profile');
    } finally {
      setOnline(true);
    }
  });

  it('every name in the steps is a name in the app', () => {
    const steps = [...uk.howTo.playerSteps, ...uk.howTo.masterSteps].map(([, text]) => text).join(' ');
    const quoted = [...steps.matchAll(/«([^»]+)»/g)].map((m) => m[1]!);
    for (const name of quoted) if (!INFLECTED.includes(name)) expect(NAMES[name], name).toBe(name);
  });
});
