// CPU scheduling for the operating-systems laboratory (B10). The schedule of FCFS, SJF, SRTF and round robin comes from the
// engine of CS06; only priority scheduling, which that engine does not have, is added here. What waits at each decision is
// read back from the finished schedule.
import { Rat } from '../core/rational.ts';
import { schedule, type Seg } from '../engines/cs/algorithms.ts';

export type Method = 'fcfs' | 'sjf' | 'srtf' | 'rr' | 'prio' | 'prioP';
export const METHODS: Method[] = ['fcfs', 'sjf', 'srtf', 'rr', 'prio', 'prioP'];
/** arrival, burst, priority (a smaller number is more urgent) */
export interface Job {
  a: number;
  b: number;
  p: number;
}
export type { Seg };

function prioritySegs(jobs: Job[], preemptive: boolean): Seg[] {
  const rem = jobs.map((j) => j.b);
  const segs: Seg[] = [];
  let t = 0;
  while (rem.some((r) => r > 0)) {
    const ready = jobs.map((_, i) => i).filter((i) => jobs[i].a <= t && rem[i] > 0);
    const later = jobs.filter((j, i) => rem[i] > 0 && j.a > t).map((j) => j.a);
    if (!ready.length) {
      t = Math.min(...later);
      continue;
    }
    const i = ready.sort((x, y) => jobs[x].p - jobs[y].p || jobs[x].a - jobs[y].a || x - y)[0];
    const e = preemptive ? Math.min(t + rem[i], ...later) : t + rem[i];
    const last = segs[segs.length - 1];
    if (last && last.p === i + 1 && last.e === t) last.e = e;
    else segs.push({ p: i + 1, s: t, e });
    rem[i] -= e - t;
    t = e;
  }
  return segs;
}
export function timeline(method: Method, jobs: Job[], q: number): Seg[] {
  if (method === 'prio' || method === 'prioP') return prioritySegs(jobs, method === 'prioP');
  return schedule({ kind: method, procs: jobs.map(({ a, b }) => ({ a, b })), q });
}

export interface Decision {
  t: number;
  /** the next decision, or the end of the idle time */
  end: number;
  /** process number from 1; 0 while the processor is idle */
  run: number;
  /** the other processes that are ready, in the order in which the method would take them */
  queue: number[];
  /** remaining time of every process at t */
  rem: number[];
  /** the process already had the processor and keeps it */
  keeps: boolean;
}
/** Every moment at which the method chooses: a free processor, the end of a time slice, or (SRTF and preemptive priority)
 *  an arrival. */
export function decisions(method: Method, jobs: Job[], q: number, segs = timeline(method, jobs, q)): Decision[] {
  const slices: Seg[] = [];
  for (const g of segs) {
    let s = g.s;
    const cuts =
      method === 'rr'
        ? Array.from({ length: Math.ceil((g.e - g.s) / q) - 1 }, (_, k) => g.s + (k + 1) * q)
        : method === 'srtf' || method === 'prioP'
          ? [...new Set(jobs.map((j) => j.a).filter((a) => a > g.s && a < g.e))].sort((x, y) => x - y)
          : [];
    for (const e of [...cuts, g.e]) {
      slices.push({ p: g.p, s, e });
      s = e;
    }
  }
  const rem = jobs.map((j) => j.b);
  /** when a process joined the queue of round robin; an arrival goes before a process put back at the same moment */
  const joined = jobs.map((j) => [j.a, 0]);
  const key = (i: number): number[] => {
    const j = jobs[i];
    if (method === 'fcfs') return [j.a, i];
    if (method === 'sjf') return [j.b, j.a, i];
    if (method === 'srtf') return [rem[i], j.a, i];
    if (method === 'rr') return [...joined[i], j.a, i];
    return [j.p, j.a, i];
  };
  const before = (x: number, y: number) => {
    const [kx, ky] = [key(x), key(y)];
    const at = kx.findIndex((v, k) => v !== ky[k]);
    return at < 0 ? 0 : kx[at] - ky[at];
  };
  const out: Decision[] = [];
  let t = 0;
  for (const g of slices) {
    if (g.s > t) out.push({ t, end: g.s, run: 0, queue: [], rem: [...rem], keeps: false });
    const queue = jobs
      .map((_, i) => i)
      .filter((i) => jobs[i].a <= g.s && rem[i] > 0 && i !== g.p - 1)
      .sort(before)
      .map((i) => i + 1);
    const last = out[out.length - 1];
    out.push({ t: g.s, end: g.e, run: g.p, queue, rem: [...rem], keeps: last?.run === g.p && last.end === g.s });
    rem[g.p - 1] -= g.e - g.s;
    joined[g.p - 1] = [g.e, 1];
    t = g.e;
  }
  return out;
}

export interface Measures {
  done: number[];
  /** completion − arrival */
  turnaround: number[];
  /** turnaround − burst */
  wait: number[];
  /** first start − arrival */
  response: number[];
  avg: { turnaround: Rat; wait: Rat; response: Rat };
  /** how often the processor changes from one process to another */
  switches: number;
}
export function measures(jobs: Job[], segs: Seg[]): Measures {
  const of = (i: number) => segs.filter((g) => g.p === i + 1);
  const done = jobs.map((_, i) => Math.max(...of(i).map((g) => g.e)));
  const turnaround = jobs.map((j, i) => done[i] - j.a);
  const wait = jobs.map((j, i) => turnaround[i] - j.b);
  const response = jobs.map((j, i) => Math.min(...of(i).map((g) => g.s)) - j.a);
  const mean = (xs: number[]) =>
    Rat.of(
      xs.reduce((s, x) => s + x, 0),
      xs.length,
    );
  return {
    done,
    turnaround,
    wait,
    response,
    avg: { turnaround: mean(turnaround), wait: mean(wait), response: mean(response) },
    switches: segs.length - 1,
  };
}
