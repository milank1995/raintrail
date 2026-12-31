'use client';

import { useEffect, type RefObject } from 'react';

/** Closes a small panel on Escape or on a press outside it. */
export function useAway(box: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      close();
      if (!(e.target as Element).closest('.map')) return;
      // this tap only closes the panel: keep its click from the map, where it would let a raindrop fall
      const stop = (c: MouseEvent) => c.stopPropagation();
      addEventListener('click', stop, { capture: true, once: true });
      addEventListener('pointerdown', () => removeEventListener('click', stop, true), { capture: true, once: true }); // a drag may end without a click
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('pointerdown', away); addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', key); };
  }, [box, open, close]);
}
