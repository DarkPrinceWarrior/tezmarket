import { useEffect } from 'react';

// Keeps bottom sheets keyboard-safe: publishes the visual viewport height (--ax-vvh) and the
// height covered by the on-screen keyboard (--ax-kb) while a sheet is open. CSS in styles.css
// (`mobile:checkout`) lifts and caps `.ax-sheet` with them. No-op where visualViewport is absent.
export function useSheetViewport(open) {
  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) return undefined;
    const vv = window.visualViewport;
    const root = document.documentElement;
    const sync = () => {
      const covered = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      root.style.setProperty('--ax-vvh', `${Math.round(vv.height)}px`);
      root.style.setProperty('--ax-kb', `${covered}px`);
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
      root.style.removeProperty('--ax-vvh');
      root.style.removeProperty('--ax-kb');
    };
  }, [open]);
}
