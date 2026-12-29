// FB-06: active time. Time counts only while the page is visible AND the owner interacted within the last
// IDLE_MS (pointer, key, touch or scroll). A hidden tab, a locked screen or a long pause stops the clock; the next
// interaction resumes it. Elapsed wall time is never used as study time.
import { useEffect, useState } from 'react';
import { dayOf } from './metrics.ts';

/** The time of an event, for handlers that React's purity rule cannot tell from rendering code. */
export const clockNow = () => Date.now();

export const IDLE_MS = 120_000;
const TICK_MS = 1000;

export class ActiveClock {
  private total = 0;
  private last = 0;
  private lastInput = 0;
  private readonly now: () => number;
  constructor(now: () => number = () => Date.now()) {
    this.now = now;
    this.last = now();
    this.lastInput = this.last;
  }
  /** Record an interaction (the clock runs while interactions are recent). */
  input() {
    this.tick();
    this.lastInput = this.now();
  }
  /** Advance; `visible` is the page visibility. */
  tick(visible = typeof document === 'undefined' || document.visibilityState === 'visible') {
    const t = this.now();
    if (visible) {
      const end = Math.min(t, this.lastInput + IDLE_MS);
      if (end > this.last) this.total += end - this.last;
    }
    this.last = t;
  }
  ms() {
    this.tick();
    return Math.round(this.total);
  }
  /** Time spent elsewhere (Release Z: the same puzzle on another device). */
  add(ms: number) {
    this.total += ms;
  }
  reset(base = 0) {
    this.total = base;
    this.last = this.now();
    this.lastInput = this.last;
  }
}

/** The time a page works with. It is taken when the page opens, and again when the calendar day has changed: at midnight,
 *  or when the page is looked at again on a later day. */
export function useToday(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const look = () => setNow((x) => (dayOf(Date.now()) === dayOf(x) ? x : Date.now()));
    const id = window.setInterval(look, 20_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return now;
}

/** A clock bound to the page's interactions while the component is mounted. */
export function useActiveClock(): ActiveClock {
  const [c] = useState(() => new ActiveClock());
  useEffect(() => {
    const onInput = () => c.input();
    // becoming hidden: the time until now was visible; becoming visible: the hidden time is skipped
    const onVis = () => c.tick(document.visibilityState !== 'visible');
    const events = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const;
    events.forEach((e) => window.addEventListener(e, onInput, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', onVis);
    const id = window.setInterval(() => c.tick(), TICK_MS);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onInput, { capture: true }));
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(id);
    };
  }, [c]);
  return c;
}
