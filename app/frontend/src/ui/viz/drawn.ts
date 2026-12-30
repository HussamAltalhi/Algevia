// The width of a drawing on the page. A drawing lays itself out for the width it gets (Algevia 4.0 Release AA, D-90): laid
// out once for a wide screen and scaled down, its numbers were 4 to 5 px high on a phone.
import { useCallback, useState } from 'react';

/** `[ref, width]`: the width of the element in steps of 20 px, between `least` and `most`. Units of a drawing with this
 *  width are pixels of the page up to `most`; above it the drawing grows with the page. */
export function useDrawnWidth(most = 640, least = 260) {
  const [width, setWidth] = useState(most);
  const ref = useCallback(
    (el: Element | null) => {
      if (!el) return;
      const read = () => {
        const w = el.getBoundingClientRect().width;
        if (w) setWidth(Math.min(most, Math.max(least, Math.round(w / 20) * 20))); // 0: in a closed part of the page
      };
      read();
      const box = new ResizeObserver(read);
      box.observe(el);
      return () => box.disconnect();
    },
    [most, least],
  );
  return [ref, width] as const;
}

/** What a finger does on a drawing: across it reads values, up and down it moves the page, two fingers enlarge it. */
export const FINGERS = 'touch-pan-y touch-pinch-zoom';
