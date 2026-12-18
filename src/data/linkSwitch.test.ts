import { afterEach, describe, expect, it } from 'vitest';
import { markLinkSwitch, takeLinkSwitch } from './linkSwitch';

afterEach(() => sessionStorage.clear());

describe('linkSwitch (decision 77)', () => {
  it('the mark is taken once and only for the same link', () => {
    markLinkSwitch('https://x/login?oobCode=a', 'a@x.com');
    expect(takeLinkSwitch('https://x/login?oobCode=b')).toBeNull();
    // A different link used the mark up: nothing left.
    expect(takeLinkSwitch('https://x/login?oobCode=a')).toBeNull();
    markLinkSwitch('https://x/login?oobCode=a', 'a@x.com');
    expect(takeLinkSwitch('https://x/login?oobCode=a')).toBe('a@x.com');
    expect(takeLinkSwitch('https://x/login?oobCode=a')).toBeNull();
  });

  it('no mark or a broken one → null', () => {
    expect(takeLinkSwitch('https://x')).toBeNull();
    sessionStorage.setItem('linkSwitch', '{');
    expect(takeLinkSwitch('https://x')).toBeNull();
  });
});
