/**
 * What a hover tooltip shows for the element under the pointer (decision 108):
 * - `data-tip` — the text given by the component (block header marks);
 * - a button, link or mark with only an icon — its screen-reader text, except
 *   ⋮ and «±» (the «−» / «+» pairs) and anything inside `data-no-tip`;
 * - a text cut with an ellipsis — the full text, only when it is really cut.
 */
const SKIP_ICONS = '.lucide-ellipsis-vertical, .lucide-minus, .lucide-plus';
const ICON_ONLY = 'button, a, [role="img"]';

export function tooltipFor(target: Element): { el: Element; text: string } | null {
  if (target.closest('[data-no-tip]')) return null;

  const given = target.closest('[data-tip]');
  if (given) {
    const text = given.getAttribute('data-tip') ?? '';
    return text ? { el: given, text } : null;
  }

  const control = target.closest(ICON_ONLY);
  if (control) {
    const label = control.getAttribute('aria-label');
    const iconOnly = (control.textContent ?? '').trim() === '' && control.querySelector('svg') !== null;
    if (label && iconOnly) return control.querySelector(SKIP_ICONS) ? null : { el: control, text: label };
  }

  // A cut text: the nearest element (a few levels up) that ends with «…» now.
  let el: Element | null = target;
  for (let i = 0; el && i < 4; i += 1, el = el.parentElement) {
    if (!(el instanceof HTMLElement)) continue;
    if (getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth) {
      const text = (el.textContent ?? '').trim();
      return text ? { el, text } : null;
    }
  }
  return null;
}
