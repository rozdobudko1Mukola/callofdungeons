// 0.1.1 «онлайн» (docs/tasks/0.1.1-presence.md): the beat reads own
// memberships from the server. ID / preconditions / steps / expected.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fs = vi.hoisted(() => ({
  getDocsFromServer: vi.fn(),
  getDocsFromCache: vi.fn(),
  updateDoc: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, path: string) => ({ path }),
  where: (field: string, op: string, value: unknown) => ({ field, op, value }),
  query: (c: unknown, ...w: unknown[]) => ({ c, w }),
  serverTimestamp: () => 'SERVER_TIME',
  getDocsFromServer: fs.getDocsFromServer,
  getDocsFromCache: fs.getDocsFromCache,
  updateDoc: fs.updateDoc,
}));
vi.mock('./firebase', () => ({ db: {} }));

const { beat } = await import('./presence');

const snapshot = (...ids: string[]) => ({ docs: ids.map((id) => ({ ref: { id } })) });
const setOnline = (on: boolean) => Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => on });

describe('presence beat', () => {
  beforeEach(() => {
    fs.getDocsFromServer.mockReset();
    fs.getDocsFromCache.mockReset();
    fs.updateDoc.mockReset().mockResolvedValue(undefined);
    setOnline(true);
  });

  it('P-01 / a membership created by the master, not in the cache / beat / read from the server, lastSeenAt written', async () => {
    fs.getDocsFromServer.mockResolvedValue(snapshot('k1_u1'));
    await beat({} as never, 'u1');
    expect(fs.getDocsFromServer).toHaveBeenCalledWith({
      c: { path: 'memberships' },
      w: [{ field: 'uid', op: '==', value: 'u1' }],
    });
    expect(fs.getDocsFromCache).not.toHaveBeenCalled();
    expect(fs.updateDoc).toHaveBeenCalledWith({ id: 'k1_u1' }, { lastSeenAt: 'SERVER_TIME' });
  });

  it('P-03 / offline / beat / nothing read, nothing written', async () => {
    setOnline(false);
    await beat({} as never, 'u1');
    expect(fs.getDocsFromServer).not.toHaveBeenCalled();
    expect(fs.updateDoc).not.toHaveBeenCalled();
  });

  it('P-03b / «online» but the server does not answer / beat / no write queued, no error thrown', async () => {
    fs.getDocsFromServer.mockRejectedValue(new Error('unavailable'));
    await expect(beat({} as never, 'u1')).resolves.toBeUndefined();
    expect(fs.updateDoc).not.toHaveBeenCalled();
  });

  it('P-04 / removed from one campaign / beat / only the remaining membership is written', async () => {
    fs.getDocsFromServer.mockResolvedValue(snapshot('k2_u1'));
    await beat({} as never, 'u1');
    expect(fs.updateDoc).toHaveBeenCalledTimes(1);
    expect(fs.updateDoc).toHaveBeenCalledWith({ id: 'k2_u1' }, { lastSeenAt: 'SERVER_TIME' });
  });

  it('P-04b / a write refused (membership removed between read and write) / beat / no error thrown', async () => {
    fs.getDocsFromServer.mockResolvedValue(snapshot('k1_u1'));
    fs.updateDoc.mockRejectedValue(new Error('not-found'));
    await expect(beat({} as never, 'u1')).resolves.toBeUndefined();
  });

  it('hidden page / beat / nothing read', async () => {
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await beat({} as never, 'u1');
    expect(fs.getDocsFromServer).not.toHaveBeenCalled();
    vis.mockRestore();
  });
});
