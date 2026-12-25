// AN-11: outside the production address nothing is sent (jsdom opens localhost here).
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('./config');
  vi.unstubAllGlobals();
  vi.resetModules();
});

const production = { hostname: 'callofdungeons.web.app', search: '', href: 'https://callofdungeons.web.app/' };

it.each([
  ['another address', { hostname: 'localhost' }, {}, 0],
  ['the second address of Firebase', { hostname: 'callofdungeons.firebaseapp.com' }, {}, 0],
  ['no key', {}, { posthogKey: '' }, 0],
  ['emulators', {}, { useEmulators: true }, 0],
  ['production', {}, {}, 2],
])('AN-11: %s', async (_, location, config, requests) => {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response()));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('location', { ...production, ...location });
  vi.resetModules();
  vi.doMock('./config', () => ({ appVersion: 'test', posthogKey: 'phc_test', useEmulators: false, ...config }));
  const { startAnalytics, trackScreen } = await import('./analytics');
  startAnalytics();
  trackScreen('Вхід');
  expect(fetchMock).toHaveBeenCalledTimes(requests);
});
