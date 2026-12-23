// 0.10.1, LZ-06 (decision 272): addresses the browser checks with the site every time.
import { describe, expect, it } from 'vitest';
import firebase from '../../firebase.json?raw';
import { paths } from './paths';

type Header = { regex: string; headers: { key: string; value: string }[] };
const { headers } = JSON.parse(firebase).hosting[0] as { headers: Header[] };
const cache = (address: string) =>
  headers
    .filter((h) => new RegExp(h.regex).test(address))
    .flatMap((h) => h.headers)
    .find((h) => h.key === 'Cache-Control')?.value;

describe('headers of Firebase Hosting', () => {
  it('LZ-06: every screen, index.html and the service worker: no-cache', () => {
    const screens = Object.values(paths).map((p) => p.replace(/:\w+/g, 'aB3dE5fG7h'));
    for (const address of [...screens, '/no/such/page', '/index.html', '/sw.js', '/registerSW.js']) {
      expect(cache(address), address).toBe('no-cache');
    }
  });

  it('files with a hash in the name keep the usual answer', () => {
    expect(cache('/assets/index-B1c2D3e4.js')).toBeUndefined();
  });
});
