import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SyncFailures } from '../components/SyncFailures/SyncFailures';
import { makeBackup } from '../domain/backup';
import { newPublicSheet } from '../domain/sheet';
import { actions, data, fbError, isOnServer, ready } from '../test/mocks';
import { campaignBackupFile } from '../test/campaignBackupFixture';
import { renderApp, setOnline, signedIn } from '../test/session';
import { addPending, readPending, trackCreate } from './syncFailures';
import { useSyncWatch } from './syncWatch';

// 0.5.1, decision 224: a refusal is checked on the server before it is shown.

const denied = () => Promise.reject(fbError('permission-denied'));
const characterFile = (name = 'Арін') =>
  JSON.stringify(makeBackup({ name, className: '', level: 1, race: '' }, newPublicSheet(), null, new Date(2026, 11, 12, 21, 40)));

async function choose(testId: string, text: string) {
  await act(async () => {
    fireEvent.change(screen.getByTestId(testId), { target: { files: [new File([text], 'copy.json', { type: 'application/json' })] } });
  });
}
const press = (name: RegExp) => userEvent.click(screen.getByRole('button', { name }));

const flows = [
  {
    flow: 'new campaign',
    start: '/campaigns/new',
    action: actions.createCampaign,
    path: 'campaigns/n1',
    opened: '/campaigns/n1',
    error: /Не вдалося створити кампанію/,
    fill: () => userEvent.type(screen.getByRole('textbox', { name: /Назва/ }), 'Копальні'),
    submit: () => press(/^(Створити кампанію|Спробувати ще раз)$/),
    kept: () => expect(screen.getByRole('textbox', { name: /Назва/ })).toHaveValue('Копальні'),
  },
  {
    flow: 'new character',
    start: '/characters/new',
    action: actions.createCharacter,
    path: 'characters/n1',
    opened: '/characters/n1',
    error: /Не вдалося створити персонажа/,
    fill: () => userEvent.type(screen.getByRole('textbox', { name: /Ім'я/ }), 'Арін'),
    submit: () => press(/^(Створити персонажа|Спробувати ще раз)$/),
    kept: () => expect(screen.getByRole('textbox', { name: /Ім'я/ })).toHaveValue('Арін'),
  },
  {
    flow: 'character from a file',
    start: '/characters/restore',
    action: actions.createCharacter,
    path: 'characters/n1',
    opened: '/characters',
    error: /Не вдалося створити персонажа/,
    fill: () => choose('restore-file', characterFile()),
    submit: () => press(/^(Створити|Спробувати ще раз)$/),
    kept: () => expect(within(screen.getByRole('dialog')).getByText('Арін')).toBeInTheDocument(),
  },
  {
    flow: 'campaign from a file',
    start: '/campaigns/restore',
    action: actions.createCampaignFromBackup,
    path: 'campaigns/n1',
    opened: '/campaigns',
    error: /Не вдалося створити кампанію/,
    fill: () => choose('restore-campaign-file', campaignBackupFile()),
    submit: () => press(/^(Створити|Спробувати ще раз)$/),
    kept: () => expect(screen.getByRole('dialog')).toBeInTheDocument(),
  },
];

describe.each(flows)('a refused creation: $flow', ({ start, action, path, opened, error, fill, submit, kept }) => {
  const open = () => {
    data.myCharacters = ready([]);
    data.myMemberships = ready([]);
    data.bestiary = ready([]);
    return renderApp(signedIn(), [start]).router;
  };

  it('CR-01, CR-07 / refused, the document is on the server / success, no error, created once', async () => {
    action.mockImplementation(() => ({ id: 'n1', committed: denied() }));
    isOnServer.mockResolvedValue(true);
    const router = open();
    await fill();
    await submit();
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(opened));
    expect(isOnServer).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1', path }));
    expect(screen.queryByText(error)).toBeNull();
    expect(action).toHaveBeenCalledTimes(1);
    expect(readPending()).toEqual([]);
  });

  it('CR-02, CR-03, CR-07 / refused, no document / the error, input kept; again, accepted / created', async () => {
    action.mockImplementationOnce(() => ({ id: 'n0', committed: denied() }));
    action.mockImplementation(() => ({ id: 'n1', committed: Promise.resolve() }));
    const router = open();
    await fill();
    await submit();
    expect(await screen.findByText(error)).toBeInTheDocument();
    kept();
    expect(readPending()).toEqual([]);
    await submit();
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(opened));
    expect(action).toHaveBeenCalledTimes(2);
    expect(isOnServer).toHaveBeenCalledTimes(1);
  });

  it('CR-04 / the check fails / the error, input kept; again offline / still the error; network back / the existing one, no twin', async () => {
    action.mockImplementation(() => ({ id: 'n1', committed: denied() }));
    isOnServer.mockRejectedValueOnce(fbError('unavailable'));
    const router = open();
    await fill();
    await submit();
    expect(await screen.findByText(error)).toBeInTheDocument();
    kept();
    expect(readPending()).toHaveLength(1);
    act(() => setOnline(false));
    await submit();
    expect(await screen.findByText(error)).toBeInTheDocument();
    act(() => setOnline(true));
    isOnServer.mockResolvedValue(true);
    await submit();
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(opened));
    expect(action).toHaveBeenCalledTimes(1);
    expect(readPending()).toEqual([]);
  });

  it('CR-04 / the check fails, the next one finds nothing / created anew', async () => {
    action.mockImplementationOnce(() => ({ id: 'n0', committed: denied() }));
    action.mockImplementation(() => ({ id: 'n1', committed: Promise.resolve() }));
    isOnServer.mockRejectedValueOnce(fbError('unavailable'));
    const router = open();
    await fill();
    await submit();
    await screen.findByText(error);
    await submit();
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(opened));
    expect(action).toHaveBeenCalledTimes(2);
    expect(readPending()).toEqual([]);
  });
});

it('another file after a failed check / it is created, not taken for the first one', async () => {
  actions.createCharacter.mockImplementationOnce(() => ({ id: 'n0', committed: denied() }));
  actions.createCharacter.mockImplementation(() => ({ id: 'n1', committed: Promise.resolve() }));
  isOnServer.mockRejectedValueOnce(fbError('unavailable')).mockResolvedValue(true);
  data.myCharacters = ready([]);
  renderApp(signedIn(), ['/characters/restore']);
  await choose('restore-file', characterFile());
  await press(/^Створити$/);
  await screen.findByText(/Не вдалося створити персонажа/);
  await press(/^Скасувати$/);
  await choose('restore-file', characterFile('Нір'));
  await press(/^(Створити|Спробувати ще раз)$/);
  expect(actions.createCharacter).toHaveBeenCalledTimes(2);
  expect(actions.createCharacter.mock.calls[1]![0].meta.name).toBe('Нір');
});

describe('late reports, 20C', () => {
  const entry = { uid: 'u1', kind: 'campaign' as const, path: 'campaigns/a', name: 'Копальні' };

  it('CR-05 / the form has moved on, a late refusal, the document exists / no message', async () => {
    isOnServer.mockResolvedValue(true);
    render(<SyncFailures kind="campaign" />);
    let refuse!: (e: unknown) => void;
    const t = trackCreate(entry, new Promise<void>((_, rej) => (refuse = rej)), { heldByForm: true });
    t.release();
    await act(async () => {
      refuse(fbError('permission-denied'));
      await t.outcome;
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(readPending()).toEqual([]);
  });

  it('a late refusal that could not be checked / no message yet, asked after the next start', async () => {
    isOnServer.mockRejectedValue(fbError('unavailable'));
    render(<SyncFailures kind="campaign" />);
    await act(async () => void (await trackCreate(entry, denied()).outcome));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(readPending()).toEqual([entry]);
  });

  it.each([
    [true, 0],
    [false, 1],
  ])('CR-06 / pending from an earlier run, on the server: %s / 20C messages: %i', async (there, messages) => {
    isOnServer.mockResolvedValue(there);
    addPending(entry);
    function App() {
      useSyncWatch('u1');
      return <SyncFailures kind="campaign" />;
    }
    render(<App />);
    await vi.waitFor(() => expect(readPending()).toEqual([]));
    await act(async () => {});
    expect(screen.queryAllByRole('alert')).toHaveLength(messages);
  });
});
