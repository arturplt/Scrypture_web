import { useLayoutEffect, useRef, type ElementType, type ReactNode } from 'react';

/** Text that stays on one line: when it is wider than its box the font shrinks to fit (never below half size; after that it is cut with an ellipsis). */
export function Fit({ as: Tag = 'span', className = '', children }: { as?: ElementType; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      const sw = el.scrollWidth, cw = el.clientWidth;
      if (cw > 0 && sw > cw) el.style.fontSize = `${Math.max(parseFloat(getComputedStyle(el).fontSize) * 0.5, parseFloat(getComputedStyle(el).fontSize) * (cw / sw) * 0.98)}px`;
    };
    fit();
    // (re-fit on the next frame, outside the observer callback: changing the font size inside it makes the browser raise a "ResizeObserver loop" error event, which the app shows as a failure notice)
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); });
    ro.observe(el.parentElement ?? el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  });
  return <Tag ref={ref} className={`fit ${className}`}>{children}</Tag>;
}
