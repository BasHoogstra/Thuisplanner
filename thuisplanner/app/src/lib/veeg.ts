import { useRef, type TouchEvent } from 'react';

/**
 * Opzij vegen: naar links is verder (1), naar rechts is terug (-1). Alleen een duidelijke veeg opzij telt, zodat scrollen
 * gewoon scrollen blijft. Er is altijd ook een knop voor hetzelfde.
 */
export function useVeeg(doe: (richting: 1 | -1) => void) {
  const begin = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => { begin.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; },
    onTouchEnd: (e: TouchEvent) => {
      const b = begin.current, t = e.changedTouches[0];
      begin.current = null;
      if (!b || !t) return;
      const dx = t.clientX - b.x, dy = t.clientY - b.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) doe(dx < 0 ? 1 : -1);
    },
    onTouchCancel: () => { begin.current = null; },
  };
}
