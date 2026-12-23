import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { actions, data, fbError, push, ready } from '../test/mocks';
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

describe('self-unlink from a deleted campaign (0.4.1, decision 187)', () => {
  // «Tried» lives until the next app start: each test has its own character.
  const open = (id: string, campaign: unknown, online = true) => {
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
    data.myMemberships = ready([]);
    data.campaigns.k1 = campaign as (typeof data.campaigns)[string];
    data.myCharacters = ready([ch(id, 'Арін', 'k1')]);
    return renderApp(signedIn(), ['/characters']);
  };
  const gone = { status: 'missing', fromCache: false, pending: false };
  const denied = () => ({ status: 'error', error: fbError('permission-denied') });
  const goOnline = () =>
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
      window.dispatchEvent(new Event('online'));
    });
  const call = (characterId: string) => ({ uid: 'u1', campaignId: 'k1', characterId });

  it('SU-01: the server has no campaign document: one attempt', () => {
    open('c11', gone);
    expect(actions.unlinkFromDeletedCampaign).toHaveBeenCalledExactlyOnceWith(call('c11'));
  });

  it('SU-05: access denied, the rules refuse: silent, not repeated until the next app start', async () => {
    actions.unlinkFromDeletedCampaign.mockRejectedValue(fbError('permission-denied'));
    const view = open('c12', denied());
    await act(async () => {});
    view.unmount();
    open('c12', denied());
    await act(async () => {});
    expect(actions.unlinkFromDeletedCampaign).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('SU-05: the campaign is readable, unknown yet, or failed for another reason: no attempt', () => {
    for (const [id, state] of [
      ['c13', ready({ id: 'k1', name: 'Тіні', masterUid: 'm', settings: {} })],
      ['c14', { status: 'loading' }],
      ['c15', { ...gone, fromCache: true }],
      ['c16', { status: 'error', error: fbError('unavailable') }],
    ] as const) {
      open(id, state).unmount();
    }
    expect(actions.unlinkFromDeletedCampaign).not.toHaveBeenCalled();
  });

  it('SU-04: offline nothing; after the network one attempt', () => {
    open('c17', gone, false);
    expect(actions.unlinkFromDeletedCampaign).not.toHaveBeenCalled();
    goOnline();
    expect(actions.unlinkFromDeletedCampaign).toHaveBeenCalledExactlyOnceWith(call('c17'));
  });

  it('interrupted: the network dropped during the attempt: tried again when it is back', async () => {
    actions.unlinkFromDeletedCampaign.mockRejectedValueOnce(fbError('unavailable'));
    open('c18', gone);
    await act(async () => {});
    act(() => {
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false });
      window.dispatchEvent(new Event('offline'));
    });
    goOnline();
    expect(actions.unlinkFromDeletedCampaign).toHaveBeenCalledTimes(2);
  });
});

describe('«онлайн» at once (275)', () => {
  const show = (...list: object[]) =>
    act(() => {
      data.myCharacters = ready(list);
      push();
    });

  it('ON-01, ON-04, ON-05: one beat when added and when replaced, none when removed or changed', () => {
    data.myMemberships = ready([]);
    data.myCharacters = ready([ch('c1', 'Арін', null), ch('c2', 'Нір', null)]);
    renderApp(signedIn(), ['/characters']);
    expect(actions.sayOnline).not.toHaveBeenCalled();
    show(ch('c1', 'Арін', 'k1'), ch('c2', 'Нір', null));
    expect(actions.sayOnline).toHaveBeenCalledExactlyOnceWith('u1');
    show(ch('c1', 'Арін', 'k1', { level: 4 }), ch('c2', 'Нір', null));
    expect(actions.sayOnline).toHaveBeenCalledTimes(1);
    show(ch('c1', 'Арін', null, { unlinkReason: 'replaced' }), ch('c2', 'Нір', 'k1'));
    expect(actions.sayOnline).toHaveBeenCalledTimes(2);
    show(ch('c1', 'Арін', null, { unlinkReason: 'replaced' }), ch('c2', 'Нір', null, { unlinkReason: 'removed' }));
    expect(actions.sayOnline).toHaveBeenCalledTimes(2);
  });

  it('ON-06: a character already in a campaign at the start: no extra beat', () => {
    data.myMemberships = ready([]);
    data.myCharacters = ready([ch('c1', 'Арін', 'k1')], { fromCache: true });
    renderApp(signedIn(), ['/characters']);
    show(ch('c1', 'Арін', 'k1'));
    expect(actions.sayOnline).not.toHaveBeenCalled();
  });
});
