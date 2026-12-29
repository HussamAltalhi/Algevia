// Algevia 4.0 Release Z (G04): remembers where reading stopped. The part on the reading line, a third down the window, is
// stored once the reader has stayed on it. Nothing is stored where the page put the reader, at the very top or after a
// jump to a part, until the reader scrolls on from there; and a look at an earlier part than the stored one has to last
// longer, so that a lesson that was only opened again keeps its place.
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { readingAt } from '../../learn/records.ts';

export const STAY_MS = 2000;
export const STAY_BACK_MS = 20_000;
/** What counts as scrolling on, in pixels. */
const AWAY = 60;
/** Watches the elements with `data-part` below `root` while `on`; `from` is the part stored last. Gives the function to call
 *  after the page has jumped to a part. */
export function useReadingPlace(
  lesson: string,
  root: RefObject<HTMLElement | null>,
  on: boolean,
  from: string | undefined,
): () => void {
  const put = useRef(0); // where the page put the reader
  const stored = useRef(from);
  useEffect(() => {
    stored.current ??= from;
  }, [from]);
  useEffect(() => {
    if (!on || !root.current) return;
    const parts = [...root.current.querySelectorAll<HTMLElement>('[data-part]')];
    const place = (part?: string) => parts.findIndex((x) => x.dataset.part === part);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const line = new IntersectionObserver(
      (list) => {
        const part = (list.filter((e) => e.isIntersecting).at(-1)?.target as HTMLElement | undefined)?.dataset.part;
        if (!part) return;
        clearTimeout(timer);
        const stay = place(part) < place(stored.current) ? STAY_BACK_MS : STAY_MS;
        const check = () => {
          if (part === stored.current) return;
          if (scrollY < 1 || Math.abs(scrollY - put.current) < AWAY) {
            timer = setTimeout(check, STAY_MS); // the reader has not scrolled yet
            return;
          }
          stored.current = part;
          void readingAt(lesson, part);
        };
        timer = setTimeout(check, stay);
      },
      { rootMargin: '-33% 0px -66% 0px' },
    );
    parts.forEach((x) => line.observe(x));
    return () => {
      clearTimeout(timer);
      line.disconnect();
    };
  }, [lesson, root, on]);
  return useCallback(() => void (put.current = scrollY), []);
}
