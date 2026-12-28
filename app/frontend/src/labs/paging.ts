// Page replacement and address translation (B10). The frames come from the simulation of CS13; here the reason for every
// choice is read from its trace.
import { simulate } from '../engines/cs/memory.ts';

export type Policy = 'fifo' | 'lru' | 'opt';
export const POLICIES: Policy[] = ['fifo', 'lru', 'opt'];
export interface PageStep {
  page: number;
  /** frames after the access; -1 is an empty frame */
  slots: number[];
  slot: number;
  fault: boolean;
  /** the page that had to leave, or null */
  out: number | null;
  /** what the policy looked at when it chose, per frame: the access (from 1) at which its page was loaded, last used or
   *  will be used next; null means never again */
  looked: (number | null)[];
}
export function pageSteps(policy: Policy, refs: number[], frames: number): PageStep[] {
  const { states, faults } = simulate(policy, refs, frames);
  const loaded = Array<number>(frames).fill(-1);
  const used = Array<number>(frames).fill(-1);
  return refs.map((page, t) => {
    const slots = states[t];
    const slot = slots.indexOf(page);
    const old = t ? states[t - 1][slot] : -1;
    const out = faults[t] && old >= 0 ? old : null;
    const looked =
      out === null
        ? []
        : states[t - 1].map((pg, i) => {
            if (policy === 'fifo') return loaded[i] + 1;
            if (policy === 'lru') return used[i] + 1;
            const next = refs.indexOf(pg, t + 1);
            return next < 0 ? null : next + 1;
          });
    if (faults[t]) loaded[slot] = t;
    used[slot] = t;
    return { page, slots, slot, fault: faults[t], out, looked };
  });
}
export const faultCount = (policy: Policy, refs: number[], frames: number) =>
  simulate(policy, refs, frames).faults.filter(Boolean).length;

/** Belady's anomaly: numbers of frames k for which k + 1 frames give more faults than k. */
export const anomalies = (counts: number[]) => counts.flatMap((c, i) => (counts[i + 1] > c ? [i + 1] : []));

export interface Translation {
  page: number;
  offset: number;
  offsetBits: number;
  /** bits of the page number that this table needs */
  pageBits: number;
  frame: number | null;
  physical: number | null;
}
/** `table[p]` is the frame of page p, or null while the page is not in memory; the page size is a power of two. */
export function translate(addr: number, size: number, table: (number | null)[]): Translation {
  const page = Math.floor(addr / size);
  const offset = addr % size;
  const frame = table[page] ?? null;
  return {
    page,
    offset,
    offsetBits: Math.log2(size),
    pageBits: Math.max(1, Math.ceil(Math.log2(table.length))),
    frame,
    physical: frame === null ? null : frame * size + offset,
  };
}
