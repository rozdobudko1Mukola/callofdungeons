import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeBackup } from '../../domain/backup';
import { newPublicSheet } from '../../domain/sheet';
import { parseCreature } from '../../domain/bestiary';
import { campaignBackupFile, campaignBackupFileV1 } from '../../test/campaignBackupFixture';
import { actions, data, fbError, push, ready } from '../../test/mocks';
import { renderApp, setOnline, signedIn } from '../../test/session';

async function choose(text: string, name = 'kampaniia-2026-12-18.json') {
  const file = new File([text], name, { type: 'application/json' });
  await act(async () => {
    fireEvent.change(screen.getByTestId('restore-campaign-file'), { target: { files: [file] } });
  });
}

beforeEach(() => {
  data.bestiary = ready([]);
});

const dialog = () => screen.getByRole('dialog', { name: 'Створити кампанію з копії?' });

describe('«Відновити кампанію з файлу» (decision 131)', () => {
  it('CB-R1: «Кампанії» has the restore button under «Створити кампанію», also on the empty list', async () => {
    data.myMemberships = ready([]);
    const { router } = renderApp(signedIn(), ['/campaigns']);
    await userEvent.click(screen.getByRole('button', { name: 'Відновити кампанію з файлу' }));
    expect(router.state.location.pathname).toBe('/campaigns/restore');
    expect(screen.getByRole('heading', { level: 1, name: 'Відновити кампанію з файлу' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'До кампаній' })).toHaveAttribute('href', '/campaigns');
    expect(screen.getByText('нову кампанію')).toBeInTheDocument();
  });

  it('CB-02: confirm with name, date and points; «Створити» once makes a new campaign without players', async () => {
    actions.createCampaignFromBackup.mockReturnValue({ id: 'k9', committed: Promise.resolve() });
    data.myMemberships = ready([]);
    const { router } = renderApp(signedIn(), ['/campaigns', '/campaigns/restore']);
    await choose(campaignBackupFile());
    const d = dialog();
    expect(within(d).getByText('Загублені копальні')).toBeInTheDocument();
    expect(within(d).getByText('копія від 18.12.2026, 20:15')).toBeInTheDocument();
    expect(within(d).getByText("З'явиться нова кампанія без гравців")).toBeInTheDocument();
    expect(within(d).getByText('Персонажів додайте знову за кодами')).toBeInTheDocument();
    await userEvent.dblClick(within(d).getByRole('button', { name: 'Створити' }));
    expect(actions.createCampaignFromBackup).toHaveBeenCalledTimes(1);
    const input = actions.createCampaignFromBackup.mock.calls[0]![0];
    expect(input).toMatchObject({ uid: 'u1', displayName: 'Мукола', plan: { name: 'Загублені копальні', roster: ['Арін', 'Лілея'] } });
    expect(Object.keys(input.plan.combat.participants)).toEqual(['n1', 'n2']);
    expect(await screen.findByText('Кампанію створено з копії')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/campaigns');
    expect(router.state.location.state).toBeNull();
    expect(JSON.parse(localStorage.getItem('cod.restoredRoster.k9')!)).toMatchObject({ names: ['Арін', 'Лілея'], dashboardShown: false });
  });

  it('CB-04: a character copy: its own error, nothing created', async () => {
    renderApp(signedIn(), ['/campaigns/restore']);
    await choose(JSON.stringify(makeBackup({ name: 'Арін', className: '', level: 1, race: '' }, newPublicSheet(), null)));
    expect(screen.getByRole('alert')).toHaveTextContent('Це копія листа персонажа, а не кампанії');
    expect(screen.getByRole('button', { name: 'Обрати інший файл' })).toBeEnabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(actions.createCampaignFromBackup).not.toHaveBeenCalled();
  });

  it('CB-05: 31 states: broken, nothing created; a newer version: its own message', async () => {
    renderApp(signedIn(), ['/campaigns/restore']);
    await choose(campaignBackupFile((f) => (f.campaign.settings.conditions = Array.from({ length: 31 }, (_, i) => `С${i}`))));
    expect(screen.getByRole('alert')).toHaveTextContent('Файл пошкоджено або створено не цим застосунком. Кампанію не створено.');
    await choose(campaignBackupFile((f) => (f.formatVersion = 4)));
    expect(screen.getByRole('alert')).toHaveTextContent('Копію створено новішою версією застосунку');
    expect(actions.createCampaignFromBackup).not.toHaveBeenCalled();
  });

  it('«Скасувати» creates nothing', async () => {
    renderApp(signedIn(), ['/campaigns/restore']);
    await choose(campaignBackupFile());
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Скасувати' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(actions.createCampaignFromBackup).not.toHaveBeenCalled();
  });

  it('refused online: error in the confirmation, retry possible', async () => {
    actions.createCampaignFromBackup.mockImplementation(() => ({ id: 'k9', committed: Promise.reject(fbError('permission-denied')) }));
    renderApp(signedIn(), ['/campaigns/restore']);
    await choose(campaignBackupFile());
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    expect(await within(dialog()).findByText(/Не вдалося створити кампанію/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Спробувати ще раз' })).toBeEnabled();
  });

  it('CB-06: offline: the campaign is created at once', async () => {
    setOnline(false);
    actions.createCampaignFromBackup.mockReturnValue({ id: 'k9', committed: new Promise(() => {}) });
    data.myMemberships = ready([]);
    const { router } = renderApp(signedIn(), ['/campaigns/restore']);
    await choose(campaignBackupFile());
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    expect(router.state.location.pathname).toBe('/campaigns');
    expect(actions.createCampaignFromBackup).toHaveBeenCalledTimes(1);
  });

  const own = (...ids: string[]) => ids.map((id) => parseCreature(id, { name: id }));
  const created = () => actions.createCampaignFromBackup.mock.calls[0]?.[0];

  it.each([
    [[], /додасться 3 істоти\. Наявні не зміняться/, ['c-full', 'c-name', 'srd-goblin']],
    [['srd-goblin', 'c-name'], /додасться 1 істота\./, ['c-full']],
    [['srd-goblin', 'c-name', 'c-full', 'x'], /Усі істоти з копії вже є/, []],
  ])('BB-01, 02, 03, 04: the bestiary has %j: the number in the confirmation; only the missing are written', async (has, text, written) => {
    actions.createCampaignFromBackup.mockReturnValue({ id: 'k9', committed: Promise.resolve() });
    data.bestiary = ready(own(...has));
    renderApp(signedIn(), ['/campaigns/restore']);
    await choose(campaignBackupFile());
    expect(within(dialog()).getByText(text)).toBeInTheDocument();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    expect(created().creatures.map((c: { id: string }) => c.id)).toEqual(written);
  });

  it('BB-05: a file of version 1: no word about creatures, nothing for the bestiary; also when it is not loaded', async () => {
    data.bestiary = { status: 'loading' };
    actions.createCampaignFromBackup.mockReturnValue({ id: 'k9', committed: Promise.resolve() });
    renderApp(signedIn(), ['/campaigns/restore']);
    await choose(campaignBackupFileV1());
    expect(within(dialog()).queryByText(/істот/)).toBeNull();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    expect(created().creatures).toBeUndefined();
  });

  it('BB-09: offline, bestiary never loaded: asks for the network, writes nothing; with the network it goes on', async () => {
    setOnline(false);
    data.bestiary = ready([], { fromCache: true });
    actions.createCampaignFromBackup.mockReturnValue({ id: 'k9', committed: Promise.resolve() });
    renderApp(signedIn(), ['/campaigns/restore']);
    await choose(campaignBackupFile());
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    expect(within(dialog()).getByText(/Відновіть копію, коли з'явиться мережа/)).toBeInTheDocument();
    expect(actions.createCampaignFromBackup).not.toHaveBeenCalled();
    act(() => {
      setOnline(true);
      data.bestiary = ready(own('srd-goblin'));
      push();
    });
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Створити' }));
    expect(created().creatures).toHaveLength(2);
  });
});
