import { useEffect, useRef } from 'react';

function focusHeading(heading: HTMLElement) {
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/** After a whole new view replaces the old one in place: back to the top, with the keyboard and screen readers on its heading. */
export function startOfPage() {
  requestAnimationFrame(() => {
    const main = document.getElementById('content');
    main?.scrollTo({ top: 0 });
    const heading = main?.querySelector('h1');
    if (heading) focusHeading(heading);
  });
}

/**
 * On moving to another page: back to the top. When the button that led there is gone, the keyboard and screen
 * readers go on from the new page's heading, once it has loaded. A menu link that is still there keeps its place.
 */
export function useStartOfPage(pathname: string) {
  const first = useRef(pathname);
  useEffect(() => {
    document.getElementById('content')?.scrollTo({ top: 0 });
    if (first.current === pathname) return;
    first.current = '';
    let tries = 0;
    let frame = requestAnimationFrame(function look() {
      if (document.activeElement !== document.body) return;
      const heading = document.querySelector<HTMLElement>('#content h1');
      if (heading) focusHeading(heading);
      else if (++tries < 120) frame = requestAnimationFrame(look);
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}
