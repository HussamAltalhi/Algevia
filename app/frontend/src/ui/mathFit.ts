// R-017: on a narrow screen (phone, 200 % zoom), a formula a little wider than its space is drawn smaller so that it
// fits, never below MIN_FIT of its normal size; one that is still too wide at MIN_FIT scrolls in its own box, as
// before. Formulas that fit keep their size, and wide screens are never changed (owner decision D-46).
//
// fit() measures a formula's natural width (its scale removed) and sets --fit, which index.css multiplies into the
// formula's font size. The measurement is the same at every call, so setting the result again changes nothing and
// the observers settle. Only formulas near the screen are measured (IntersectionObserver, a margin smaller than the
// one in which the browser lays out content-visibility rows, R-013): measuring a row the browser skips would force
// its layout, and a skipped row's formulas have no size to measure yet. A formula is measured when it comes near,
// when its box changes size (ResizeObserver), when its content changes (observeFit is called again) and when fonts
// finish loading (an overflowing formula's box keeps the full width, so nothing else would notice).

export const MIN_FIT = 0.81;
const NARROW = '(max-width: 767px)';

/** The scale that makes `natural` px fit `available` px: null when it already fits, never below MIN_FIT. */
export function fitScale(natural: number, available: number): number | null {
  if (natural <= available || available <= 0) return null;
  return Math.max(MIN_FIT, Math.floor((available / natural) * 1000) / 1000);
}

function fit(el: HTMLElement) {
  const had = el.style.getPropertyValue('--fit');
  if (!matchMedia(NARROW).matches) {
    if (had) el.style.removeProperty('--fit');
    return;
  }
  if (had) el.style.removeProperty('--fit');
  let s = fitScale(el.scrollWidth, el.clientWidth);
  if (s === null) return;
  el.style.setProperty('--fit', String(s));
  // not everything scales with the font (padding, glyph widths rounded to pixels): correct from the new measurement,
  // at most three times — the same steps at every call
  for (let i = 0; i < 3 && s > MIN_FIT && el.scrollWidth > el.clientWidth; i++) {
    s = Math.max(MIN_FIT, Math.floor(s * (el.clientWidth / el.scrollWidth) * 1000) / 1000 - 0.002);
    el.style.setProperty('--fit', String(s));
  }
}

// Formulas are watched only while the screen is narrow: on a wide screen nothing is observed at all, so wide layouts
// behave exactly as without this feature (observing every formula there changed nothing on screen but added
// rendering work — the ink-clipping probe saw its timing). Crossing 768 px starts or stops the watching.
let resize: ResizeObserver | null = null;
let near: IntersectionObserver | null = null;
let narrow: MediaQueryList | null = null;
const mounted = new Set<HTMLElement>();
const nearSet = new Set<HTMLElement>();

function watch(el: HTMLElement) {
  near!.observe(el); // the first notification says whether it is near, and fits it if so
  resize!.observe(el);
}
function unwatch(el: HTMLElement) {
  near!.unobserve(el);
  resize!.unobserve(el);
  nearSet.delete(el);
  el.style.removeProperty('--fit');
}

function init() {
  if (narrow) return;
  resize = new ResizeObserver((entries) => {
    for (const e of entries) if (nearSet.has(e.target as HTMLElement)) fit(e.target as HTMLElement);
  });
  near = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const t = e.target as HTMLElement;
        if (e.isIntersecting) {
          nearSet.add(t);
          fit(t);
        } else nearSet.delete(t);
      }
    },
    { rootMargin: '25% 0px' },
  );
  document.fonts?.addEventListener('loadingdone', () => nearSet.forEach(fit));
  narrow = matchMedia(NARROW);
  narrow.addEventListener('change', (e) => mounted.forEach(e.matches ? watch : unwatch));
}

/** Keeps a formula element fitted while it is mounted; returns the cleanup. Call again when its content changes. */
export function observeFit(el: HTMLElement | null): (() => void) | undefined {
  if (
    !el ||
    typeof ResizeObserver === 'undefined' ||
    typeof IntersectionObserver === 'undefined' ||
    typeof matchMedia === 'undefined'
  )
    return undefined;
  init();
  mounted.add(el);
  if (narrow!.matches) {
    watch(el);
    if (nearSet.has(el)) fit(el); // content changed while on screen
  }
  return () => {
    mounted.delete(el);
    if (narrow!.matches) unwatch(el);
  };
}
