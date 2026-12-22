import { describe, expect, it } from 'vitest';
import { isInAppBrowser } from './inAppBrowser';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9';

describe('isInAppBrowser (266)', () => {
  it.each([
    ['iPhone, a page inside an app', `${IOS} Mobile/15E148`],
    ['iPhone, Instagram', `${IOS} Mobile/15E148 Instagram 350.0.0`],
    ['iPhone, Facebook', `${IOS} Mobile/15E148 [FBAN/FBIOS;FBAV/480.0]`],
    ['Android, WebView', `${ANDROID} Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36`],
    ['Android, Telegram', `${ANDROID}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 Telegram-Android/11.5.3`],
  ])('PW-07: %s → hint', (_, ua) => {
    expect(isInAppBrowser(ua, false)).toBe(true);
  });

  it.each([
    ['Safari on iPhone', `${IOS} Version/18.1 Mobile/15E148 Safari/604.1`],
    ['Chrome on iPhone', `${IOS} CriOS/131.0 Mobile/15E148 Safari/604.1`],
    ['Chrome on Android', `${ANDROID}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36`],
    ['Firefox on Android', 'Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0'],
    ['Chrome on a laptop', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'],
    ['unknown', 'Something/1.0'],
    ['empty', ''],
  ])('%s → no hint', (_, ua) => {
    expect(isInAppBrowser(ua, false)).toBe(false);
  });

  it('the app installed on iPhone looks like an embedded page, but gets no hint', () => {
    expect(isInAppBrowser(`${IOS} Mobile/15E148`, true)).toBe(false);
  });
});
