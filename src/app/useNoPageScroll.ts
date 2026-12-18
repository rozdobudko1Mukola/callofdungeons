import { useEffect } from 'react';

const CLASS = 'no-page-scroll';
let users = 0;

/**
 * Sheet, read-only sheet and combat on a tablet or desktop (decision 113):
 * the screen is exactly the window high and the page itself never scrolls,
 * only the columns inside do. Clips the page instead of guessing heights, so
 * a sub-pixel overflow (zoom, banners) gives no second scrollbar.
 */
export function useNoPageScroll(active: boolean) {
  useEffect(() => {
    if (!active) return;
    users += 1;
    document.documentElement.classList.add(CLASS);
    return () => {
      users -= 1;
      if (users === 0) document.documentElement.classList.remove(CLASS);
    };
  }, [active]);
}
