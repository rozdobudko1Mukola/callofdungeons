// Sign-in error kinds. Reads `code` of Firebase Auth errors; no SDK import.

export type AuthErrorKind =
  /** Link expired or already used (15D). */
  | 'linkInvalid'
  /** 15E: the typed email does not match the one the link was sent to. */
  | 'emailMismatch'
  | 'invalidEmail'
  | 'network'
  | 'other';

export const EMAIL_MISMATCH_CODE = 'app/email-mismatch';

function codeOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown };
    if (typeof code === 'string') return code;
  }
  return '';
}

export function authErrorKind(error: unknown): AuthErrorKind {
  switch (codeOf(error)) {
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'linkInvalid';
    case EMAIL_MISMATCH_CODE:
      return 'emailMismatch';
    case 'auth/invalid-email':
      return 'invalidEmail';
    case 'auth/network-request-failed':
      return 'network';
    default:
      return 'other';
  }
}

export function emailMismatchError(): Error {
  return Object.assign(new Error('Email does not match the sign-in link'), { code: EMAIL_MISMATCH_CODE });
}
