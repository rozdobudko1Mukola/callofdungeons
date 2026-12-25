// Which of the two is on the page: the landing (#landing, ready-made HTML in
// index.html) or the app (#root). index.html decides before the first paint;
// from then on the app does (app/HomeRoute.tsx).

import { loadChunk } from '../app/loadChunk';
import { trackScreen } from '../data/analytics';
import { uk } from '../strings/uk';

const page = document.documentElement;
/** Shown, or its chunk is on the way. */
let wanted = false;
let unmount: (() => void) | null = null;

export const isLandingShown = () => 'landing' in page.dataset;

export function showLanding() {
  document.title = uk.landing.title;
  trackScreen('Лендінг');
  if (wanted) return;
  wanted = true;
  // Its own chunk: the app never waits for it, and it never waits for the app.
  void loadChunk('landing', () => import('./mount')).then(({ mountLanding }) => {
    if (!wanted || unmount) return;
    unmount = mountLanding();
    page.dataset.landing = '';
  });
}

/** Nothing of it stays: next to the app it would only be an extra copy of the texts. */
export function hideLanding() {
  if (isLandingShown() && window.scrollY > 0) window.scrollTo(0, 0);
  wanted = false;
  delete page.dataset.landing;
  document.title = uk.appName;
  // A fresh empty place at once; React takes the old one down a moment later,
  // because this is called while it draws the app.
  const node = document.getElementById('landing');
  node?.replaceWith(node.cloneNode(false));
  if (unmount) setTimeout(unmount);
  unmount = null;
}
