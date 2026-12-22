// A page opened from a chat often runs in the messenger's own browser, where
// Google refuses to sign in (266). Unknown browser → false: no hint.

/** Messengers and social apps that name themselves in the user agent. */
const APPS = /FBAN|FBAV|FB_IAB|Instagram|Messenger|Telegram|Viber|WhatsApp|Discord|Snapchat|Twitter|TikTok|musical_ly|BytedanceWebview|LinkedInApp|\bLine\//i;

/**
 * `standalone`: opened from the home screen. The installed app on iPhone has
 * the user agent of an embedded browser, so it is told apart by this flag.
 */
export function isInAppBrowser(userAgent: string, standalone: boolean): boolean {
  if (standalone) return false;
  if (APPS.test(userAgent)) return true;
  // Android WebView marks itself «; wv».
  if (/Android/.test(userAgent)) return /; wv\)/.test(userAgent);
  // Every browser on iPhone and iPad (Safari, Chrome, Firefox) says «Safari/»; an embedded page does not.
  return /iPhone|iPad|iPod/.test(userAgent) && /AppleWebKit/.test(userAgent) && !/Safari\//.test(userAgent);
}
