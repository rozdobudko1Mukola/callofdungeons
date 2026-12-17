import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { data, push, ready } from '../test/mocks';
import { renderApp, signedIn } from '../test/session';

const ch = (id: string, name: string, campaignId: string | null, over: object = {}) => ({
  id,
  ownerUid: 'u1',
  characterCode: 'N4RXK7QM',
  campaignId,
  unlinkReason: null,
  name,
  className: 'Паладин',
  level: 3,
  race: '',
  summary: { hp: 1, hpMax: 1, ac: 1, passivePerception: 1, initiativeBonus: 0 },
  lastChangedAt: null,
  createdAt: new Date(2026, 0, Number(id.slice(1))),
  ...over,
});

function linkedThenUnlinked(reason: string) {
  data.myMemberships = ready([]);
  data.campaigns.k1 = ready({ id: 'k1', name: 'Тіні Ейрдейлу', masterUid: 'm', settings: {} });
  data.myCharacters = ready([ch('c1', 'Арін', 'k1'), ch('c2', 'Нір', null)]);
  const view = renderApp(signedIn(), ['/campaigns']);
  act(() => {
    data.myCharacters = ready([ch('c1', 'Арін', null, { unlinkReason: reason }), ch('c2', 'Нір', null)]);
    push();
  });
  return view;
}

describe('27 «Персонажа відв\u2019язано»', () => {
  it('UNL-6 (27A, 27B): removed: the notice closes only with «Гаразд», then «Персонажі» with that character first', async () => {
    const { router } = linkedThenUnlinked('removed');
    const sheet = screen.getByRole('alertdialog', { name: 'Вас прибрано з кампанії «Тіні Ейрдейлу»' });
    expect(sheet).toHaveTextContent('Персонаж Арін лишився у вас без кампанії. Накладені майстром стани скинуто.');
    expect(within(sheet).queryByRole('button', { name: /Закрити/ })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Гаразд' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/characters');
    const cards = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/characters/'));
    expect(cards[0]).toHaveAccessibleName(/^Арін/);
  });

  it('UNL-7 (27D, 27E): deleted and replaced texts', () => {
    linkedThenUnlinked('campaignDeleted');
    expect(screen.getByRole('alertdialog', { name: 'Кампанію «Тіні Ейрдейлу» видалено' })).toHaveTextContent(
      'Майстер видалив кампанію. Персонаж Арін лишився у вас без кампанії, накладені стани скинуто.',
    );
  });

  it('UNL-8 (27E): replaced', () => {
    linkedThenUnlinked('replaced');
    expect(screen.getByRole('alertdialog', { name: 'Персонажа Арін замінено в кампанії «Тіні Ейрдейлу»' })).toHaveTextContent(
      'Майстер додав у кампанію іншого вашого персонажа. Персонаж Арін лишився у вас без кампанії, накладені стани скинуто.',
    );
  });

  it('UNL-9: shown once; an unconfirmed notice survives a reload', async () => {
    const first = linkedThenUnlinked('removed');
    first.unmount();
    // Reload before «Гаразд»: the notice is still there.
    renderApp(signedIn(), ['/characters']);
    const sheet = screen.getByRole('alertdialog');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Гаразд' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    act(() => push());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('UNL-10: a new device (nothing remembered) shows no notice', () => {
    data.myMemberships = ready([]);
    data.myCharacters = ready([ch('c1', 'Арін', null, { unlinkReason: 'removed' })]);
    renderApp(signedIn(), ['/characters']);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
