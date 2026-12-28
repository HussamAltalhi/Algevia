// Go-Back-N event by event (B11). For one lost frame the number of transmissions is that of the simulation of CS15
// (simulateGbn), which only counts; here every event is kept and several frames may be lost.
import { simulateGbn } from '../engines/cs/network.ts';

export { simulateGbn };
export type GbnEvent =
  | { k: 'send'; f: number; fate: 'ok' | 'lost' | 'discarded'; again: boolean }
  /** the receiver acknowledges f: everything up to f has arrived */
  | { k: 'ack'; f: number }
  | { k: 'timeout'; f: number };
export interface GbnStep {
  e: GbnEvent;
  /** the oldest frame without acknowledgement, and the next frame to send, after the event */
  base: number;
  next: number;
}
/** n frames, window w; every frame in `lost` is lost when it is sent for the first time. No acknowledgement is lost and
 *  frames arrive in the order in which they were sent. */
export function gbnTrace(n: number, w: number, lost: ReadonlySet<number>): GbnStep[] {
  const out: GbnStep[] = [];
  const sent = new Set<number>();
  let [base, next, expected] = [1, 1, 1];
  const way: number[] = [];
  const put = (e: GbnEvent) => out.push({ e, base, next });
  while (base <= n) {
    while (next < base + w && next <= n) {
      const f = next++;
      const again = sent.has(f);
      const gone = !again && lost.has(f);
      sent.add(f);
      // the fate follows from the order on the line: the receiver takes f only after everything before it
      const fate = gone ? 'lost' : f === expected ? 'ok' : 'discarded';
      if (fate === 'ok') {
        expected++;
        way.push(f);
      }
      put({ k: 'send', f, fate, again });
    }
    const f = way.shift();
    if (f !== undefined) {
      base = f + 1;
      put({ k: 'ack', f });
    } else {
      next = base;
      put({ k: 'timeout', f: base });
    }
  }
  return out;
}
export const transmissions = (steps: GbnStep[]) => steps.filter((s) => s.e.k === 'send').length;
