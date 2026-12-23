import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { Landing } from './Landing';

const page = (
  <StrictMode>
    <Landing />
  </StrictMode>
);

/** Brings the ready-made HTML of the landing to life, or draws it if there is none. Returns how to take it away. */
export function mountLanding(): () => void {
  const node = document.getElementById('landing');
  if (!node) return () => undefined;
  if (node.childElementCount > 0) {
    const root = hydrateRoot(node, page);
    return () => root.unmount();
  }
  const root = createRoot(node);
  flushSync(() => root.render(page));
  return () => root.unmount();
}
