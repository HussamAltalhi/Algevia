// The banker's algorithm (B10): the safety check is the one of CS22; here the check of a request is put around it.
import { safety } from '../engines/cs/p/synchronisation.ts';

export { safety };
export type Outcome = 'grant' | 'error' | 'wait' | 'unsafe';
export const needOf = (alloc: number[][], max: number[][]) => max.map((r, i) => r.map((x, k) => x - alloc[i][k]));
const covers = (have: number[], want: number[]) => want.every((x, k) => x <= have[k]);

export interface RequestCheck {
  outcome: Outcome;
  /** the state after pretending to grant it, once the request is allowed and available */
  after: { alloc: number[][]; need: number[][]; avail: number[]; run: ReturnType<typeof safety> } | null;
}
export function checkRequest(
  alloc: number[][],
  need: number[][],
  avail: number[],
  p: number,
  req: number[],
): RequestCheck {
  if (!covers(need[p], req)) return { outcome: 'error', after: null };
  if (!covers(avail, req)) return { outcome: 'wait', after: null };
  const a2 = alloc.map((r, i) => (i === p ? r.map((x, k) => x + req[k]) : r));
  const n2 = need.map((r, i) => (i === p ? r.map((x, k) => x - req[k]) : r));
  const v2 = avail.map((x, k) => x - req[k]);
  const run = safety(a2, n2, v2);
  return { outcome: run.safe ? 'grant' : 'unsafe', after: { alloc: a2, need: n2, avail: v2, run } };
}
