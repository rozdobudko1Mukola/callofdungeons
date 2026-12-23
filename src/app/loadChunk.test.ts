// 0.10.1, item 1 (decision 272): an open app after a release.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reload } from '../test/mocks';
import { loadChunk } from './loadChunk';

const gone = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
const settled = async (p: Promise<unknown>) => {
  let state = 'pending';
  p.then(
    () => (state = 'loaded'),
    () => (state = 'failed'),
  );
  await new Promise((r) => setTimeout(r));
  return state;
};

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('loadChunk', () => {
  it('LZ-01: the file is gone, the network is on: one reload, no error meanwhile', async () => {
    expect(await settled(loadChunk('ready', gone))).toBe('pending');
    expect(reload.reloadPage).toHaveBeenCalledTimes(1);
  });

  it('LZ-02: gone after the reload too: the error, no second reload, also when another part has loaded', async () => {
    await settled(loadChunk('ready', gone));
    expect(await settled(loadChunk('start', () => Promise.resolve(1)))).toBe('loaded');
    expect(await settled(loadChunk('ready', gone))).toBe('failed');
    expect(await settled(loadChunk('ready', gone))).toBe('failed');
    expect(reload.reloadPage).toHaveBeenCalledTimes(1);
  });

  it('the reload helped: the next release may reload again', async () => {
    await settled(loadChunk('ready', gone));
    expect(await settled(loadChunk('ready', () => Promise.resolve(1)))).toBe('loaded');
    expect(await settled(loadChunk('ready', gone))).toBe('pending');
    expect(reload.reloadPage).toHaveBeenCalledTimes(2);
  });

  it('LZ-03: offline: the error at once, no reload and no mark', async () => {
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false });
    expect(await settled(loadChunk('ready', gone))).toBe('failed');
    expect(reload.reloadPage).not.toHaveBeenCalled();
    expect(sessionStorage).toHaveLength(0);
  });

  it('blocked storage: nothing to stop a loop with, so no reload', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(await settled(loadChunk('ready', gone))).toBe('failed');
    expect(reload.reloadPage).not.toHaveBeenCalled();
  });
});
