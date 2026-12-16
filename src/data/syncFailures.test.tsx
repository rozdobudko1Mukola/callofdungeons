import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { SyncFailures } from '../components/SyncFailures/SyncFailures';
import { fbError } from '../test/mocks';
import {
  addPending,
  isRefusal,
  readPending,
  removePending,
  reportFailure,
  resetFailuresForTests,
  trackCreate,
} from './syncFailures';

const entry = (path: string, kind: 'campaign' | 'character' = 'campaign') => ({
  uid: 'u1',
  kind,
  path,
  name: 'Загублені копальні',
});

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('20C: creations refused by the server', () => {
  beforeEach(() => resetFailuresForTests());

  it('SYNC-1: pending creations survive in localStorage until settled', () => {
    addPending(entry('campaigns/a'));
    addPending(entry('characters/b', 'character'));
    addPending(entry('campaigns/a'));
    expect(readPending().map((p) => p.path)).toEqual(['characters/b', 'campaigns/a']);
    removePending('campaigns/a');
    expect(readPending().map((p) => p.path)).toEqual(['characters/b']);
  });

  it('SYNC-2: accepted batch is forgotten, no message', async () => {
    const d = deferred();
    trackCreate(entry('campaigns/a'), d.promise);
    expect(readPending()).toHaveLength(1);
    await act(async () => d.resolve());
    expect(readPending()).toHaveLength(0);
    render(<SyncFailures kind="campaign" />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('SYNC-3: refused batch shows the 20C message on «Кампанії»', async () => {
    render(<SyncFailures kind="campaign" />);
    const d = deferred();
    trackCreate(entry('campaigns/a'), d.promise);
    await act(async () => d.reject(fbError('permission-denied')));
    expect(readPending()).toHaveLength(0);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Кампанію «Загублені копальні» не вдалося зберегти на сервері і її прибрано з пристрою. Увійдіть ще раз і створіть її знову',
    );
  });

  it('SYNC-4: a non-refusal error keeps the entry for the next start', async () => {
    const d = deferred();
    trackCreate(entry('campaigns/a'), d.promise);
    await act(async () => d.reject(fbError('cancelled')));
    expect(readPending()).toHaveLength(1);
  });

  it('SYNC-5: character failures show on «Персонажі» only', () => {
    render(<SyncFailures kind="campaign" />);
    act(() => reportFailure('character', 'Нір'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    render(<SyncFailures kind="character" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Персонажа «Нір» не вдалося зберегти на сервері');
  });

  it('SYNC-6: refusals are told apart from other errors', () => {
    expect(isRefusal(fbError('permission-denied'))).toBe(true);
    expect(isRefusal(fbError('unavailable'))).toBe(false);
    expect(isRefusal(null)).toBe(false);
  });
});

describe('20C while the form is open', () => {
  beforeEach(() => resetFailuresForTests());

  it('SYNC-7: refusal while held by the form: no home message', async () => {
    render(<SyncFailures kind="campaign" />);
    const d = deferred();
    trackCreate(entry('campaigns/a'), d.promise, { heldByForm: true });
    await act(async () => d.reject(fbError('permission-denied')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(readPending()).toHaveLength(0);
  });

  it('SYNC-8: refusal after the form released it: home message', async () => {
    render(<SyncFailures kind="campaign" />);
    const d = deferred();
    trackCreate(entry('campaigns/a'), d.promise, { heldByForm: true }).release();
    await act(async () => d.reject(fbError('permission-denied')));
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
