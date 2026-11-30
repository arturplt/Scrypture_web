import { useEffect, useRef } from 'react';

/**
 * Scrolls the element into view (the least that shows all of it) when `show` turns true: after an answer, the Next button may be below the
 * edge of the screen. It jumps rather than glides: a smooth scroll is easy to lose to a screen that is still moving or being redrawn, and the aim is
 * only that the button is there to press.
 */
export function useReveal<T extends HTMLElement>(show: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!show) return;
    const id = setTimeout(() => ref.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' }), 30);   // (a timer, not a frame: frames are not drawn while the page is in the background)
    return () => clearTimeout(id);
  }, [show]);
  return ref;
}

/** Back to the top of the page when `key` changes (a new question starts: the one before may have left the page scrolled down). */
export function useScrollTop(key: unknown) {
  useEffect(() => { window.scrollTo(0, 0); }, [key]);
}
