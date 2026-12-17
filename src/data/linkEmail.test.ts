import { describe, expect, it } from 'vitest';
import { continueUrlFor, emailFromLink, linkSignInEmail } from './linkEmail';

const direct = 'https://callofdungeons.web.app/login?email=a%2Bb%40example.com&apiKey=k&oobCode=c&mode=signIn&lang=uk';
const wrapped =
  'https://callofdungeons.firebaseapp.com/__/auth/action?apiKey=k&mode=signIn&oobCode=c&continueUrl=' +
  encodeURIComponent('https://callofdungeons.web.app/login?email=a%2Bb%40example.com');
const bare = 'https://callofdungeons.web.app/login?apiKey=k&oobCode=c&mode=signIn&lang=uk';

describe('sign-in link email (0.1.1)', () => {
  it('continue URL carries the encoded email', () => {
    expect(continueUrlFor('https://x.app', 'a+b@example.com')).toBe('https://x.app/login?email=a%2Bb%40example.com');
  });

  it('reads the email from the page URL or a nested continueUrl', () => {
    expect(emailFromLink(direct)).toBe('a+b@example.com');
    expect(emailFromLink(wrapped)).toBe('a+b@example.com');
    expect(emailFromLink(bare)).toBeNull();
    expect(emailFromLink('not a url')).toBeNull();
  });

  it('A-02: the link email wins without anything stored', () => {
    expect(linkSignInEmail(direct, null)).toBe('a+b@example.com');
  });

  it('the same email in the link and on the device (case aside) is used', () => {
    expect(linkSignInEmail(direct, 'A+B@Example.com')).toBe('a+b@example.com');
  });

  it('A-05: no email in the link: the stored one, else ask (15E)', () => {
    expect(linkSignInEmail(bare, 'name@example.com')).toBe('name@example.com');
    expect(linkSignInEmail(bare, null)).toBeNull();
  });

  it('link and device disagree: ask (15E)', () => {
    expect(linkSignInEmail(direct, 'other@example.com')).toBeNull();
  });
});
