// Sign-in error kinds. Reads `code` of Firebase Auth errors; no SDK import.

export type AuthErrorKind =
  /**
   * Unknown email, wrong password or a blocked account: one kind, so the
   * answer never tells whether an account exists (265).
   */
  | 'wrong'
  | 'tooMany'
  /** Sign-up: the email already has an account (also a Google one). */
  | 'taken'
  | 'weakPassword'
  | 'invalidEmail'
  | 'network'
  | 'other';

function codeOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown };
    if (typeof code === 'string') return code;
  }
  return '';
}

export function authErrorKind(error: unknown): AuthErrorKind {
  switch (codeOf(error)) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/user-disabled':
      return 'wrong';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'tooMany';
    case 'auth/email-already-in-use':
      return 'taken';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'weakPassword';
    case 'auth/invalid-email':
      return 'invalidEmail';
    case 'auth/network-request-failed':
      return 'network';
    default:
      return 'other';
  }
}
