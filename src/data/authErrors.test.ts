import { describe, expect, it } from 'vitest';
import { fbError } from '../test/mocks';
import { authErrorKind } from './authErrors';

describe('authErrorKind', () => {
  it('PW-08: unknown email, wrong password and a blocked account are one kind', () => {
    for (const code of ['invalid-credential', 'invalid-login-credentials', 'user-not-found', 'wrong-password', 'user-disabled']) {
      expect(authErrorKind(fbError(`auth/${code}`))).toBe('wrong');
    }
  });

  it('the other answers of Firebase', () => {
    expect(authErrorKind(fbError('auth/too-many-requests'))).toBe('tooMany');
    expect(authErrorKind(fbError('auth/quota-exceeded'))).toBe('tooMany');
    expect(authErrorKind(fbError('auth/email-already-in-use'))).toBe('taken');
    expect(authErrorKind(fbError('auth/weak-password'))).toBe('weakPassword');
    expect(authErrorKind(fbError('auth/invalid-email'))).toBe('invalidEmail');
    expect(authErrorKind(fbError('auth/network-request-failed'))).toBe('network');
    expect(authErrorKind(new Error('boom'))).toBe('other');
    expect(authErrorKind(null)).toBe('other');
  });
});
