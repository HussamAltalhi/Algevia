// Algevia 3.1 Release K (D-73): CS13 memory management — splitting a logical address into page and offset,
// translation through a page table, and page faults under FIFO, LRU and the optimal policy (OPT). The trace is
// slot-based: a page replaces its victim in the victim's frame. The verifier counts faults another way: FIFO with a
// queue, LRU with last-use times, and OPT as the minimum over every eviction choice (dynamic programming).
import type { Rng } from '../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../math/common.ts';
import { sameSeq, seqOf, sequence, tt, valOf, value } from './common.ts';

export interface MemData {
  kind: 'split' | 'translate' | 'fifo' | 'lru' | 'opt';
  /** page size in bytes (a power of two) and logical address */
  size?: number;
  addr?: number;
  /** page table: frame of page i */
  table?: number[];
  /** reference string and number of frames */
  refs?: number[];
  frames?: number;
}
const SUB: Record<Difficulty, string> = {
  1: 'pageOffset',
  2: 'addressTranslation',
  3: 'fifoReplacement',
  4: 'lruReplacement',
  5: 'optimalReplacement',
};

export interface Trace {
  /** slot contents after each reference (-1 = empty) */
  states: number[][];
  faults: boolean[];
}
/** Slot-based simulation; OPT evicts the page used farthest ahead (never again first, then the lowest slot). */
export function simulate(policy: 'fifo' | 'lru' | 'opt', refs: number[], frames: number): Trace {
  const slots: number[] = Array(frames).fill(-1);
  const loaded: number[] = Array(frames).fill(-1);
  const used: number[] = Array(frames).fill(-1);
  const states: number[][] = [];
  const faults: boolean[] = [];
  refs.forEach((pg, t) => {
    const hit = slots.indexOf(pg);
    if (hit >= 0) {
      used[hit] = t;
      faults.push(false);
    } else {
      let v = slots.indexOf(-1);
      if (v < 0) {
        const score = slots.map((s, i) => {
          if (policy === 'fifo') return -loaded[i];
          if (policy === 'lru') return -used[i];
          const next = refs.indexOf(s, t + 1);
          return next < 0 ? Infinity : next;
        });
        const best = Math.max(...score);
        v = score.indexOf(best);
      }
      slots[v] = pg;
      loaded[v] = t;
      used[v] = t;
      faults.push(true);
    }
    states.push([...slots]);
  });
  return { states, faults };
}
export function traceTex(refs: number[], tr: Trace, frames: number): string {
  const rows = Array.from({ length: frames }, (_, s) =>
    [`f_{${s + 1}}`, ...tr.states.map((st) => (st[s] < 0 ? '' : String(st[s])))].join(' & '),
  );
  const marks = ['', ...tr.faults.map((f) => (f ? '\\ast' : ''))].join(' & ');
  return `\\begin{array}{c|${'c'.repeat(refs.length)}} & ${refs.join(' & ')} \\\\ \\hline ${rows.join(' \\\\ ')} \\\\ \\hline ${marks} \\end{array}`;
}
export const tableTex = (table: number[]) =>
  `\\begin{array}{|c|c|}\\hline ${tt('page')} & ${tt('frame')} \\\\ \\hline ${table
    .map((f, p) => `${p} & ${f}`)
    .join(' \\\\ ')} \\\\ \\hline \\end{array}`;

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  const base = { subcategory: SUB[L], difficulty: L };
  if (L <= 2) {
    const bits = L === 1 ? rng.int(8, 12) : rng.int(8, 10);
    const size = 2 ** bits;
    const pages = L === 1 ? rng.int(2, 40) : rng.int(4, 8);
    const addr = rng.int(size, pages * size - 1);
    const page = Math.floor(addr / size);
    const offset = addr % size;
    if (offset === 0) return null;
    const split: Step = { k: 'mem.split', tex: `${addr} = ${page} \\cdot ${size} + ${offset}` };
    if (L === 1) {
      return {
        ...base,
        question: {
          latex: `P = ${size},\\; A = ${addr}`,
          plainText: `P = ${size}, A = ${addr}`,
          instructionKey: 'q.mem.split',
        },
        data: { kind: 'split', size, addr } satisfies MemData,
        answer: sequence([page, offset]),
        solutionSteps: [split, { k: 'result', tex: `(${page}, ${offset})` }],
        canonical: `split|${size}|${addr}`,
      };
    }
    const table = rng.shuffle(Array.from({ length: 12 }, (_, i) => i + 2)).slice(0, pages);
    const frame = table[page];
    const phys = frame * size + offset;
    return {
      ...base,
      question: {
        latex: `\\begin{array}{c}${tableTex(table)}\\\\[6pt] P = ${size},\\; A = ${addr}\\end{array}`,
        plainText: `table ${table.map((f, p) => `${p}→${f}`).join(', ')}; P = ${size}, A = ${addr}`,
        instructionKey: 'q.mem.translate',
      },
      data: { kind: 'translate', size, addr, table } satisfies MemData,
      answer: value(phys),
      solutionSteps: [
        split,
        { k: 'mem.lookup', tex: `${tt('frame')}(${page}) = ${frame}` },
        { k: 'result', tex: `${frame} \\cdot ${size} + ${offset} = ${phys}` },
      ],
      canonical: `translate|${size}|${addr}|${table.join(',')}`,
    };
  }
  const policy = (['fifo', 'lru', 'opt'] as const)[L - 3];
  const frames = rng.int(3, 4);
  const n = rng.int(10, 14);
  const universe = frames + rng.int(2, 3);
  const refs = Array.from({ length: n }, () => rng.int(0, universe - 1));
  if (refs.some((r, i) => i > 0 && r === refs[i - 1])) return null;
  const tr = simulate(policy, refs, frames);
  const count = tr.faults.filter(Boolean).length;
  if (count === n || count <= frames + 1) return null;
  // the three policies should not all agree, so the policy matters
  const others = (['fifo', 'lru', 'opt'] as const).map((p) => simulate(p, refs, frames).faults.filter(Boolean).length);
  if (others.every((c) => c === count)) return null;
  return {
    ...base,
    question: {
      latex: `R = ${refs.join(',\\, ')};\\; k = ${frames}`,
      plainText: `R = ${refs.join(', ')}; k = ${frames}`,
      instructionKey: `q.mem.${policy}`,
    },
    data: { kind: policy, refs, frames } satisfies MemData,
    answer: value(count),
    solutionSteps: [
      { k: 'mem.trace', p: { policy: policy.toUpperCase() }, tex: traceTex(refs, tr, frames) },
      { k: 'result', tex: `F = ${count}` },
    ],
    canonical: `${policy}|${frames}|${refs.join(',')}`,
    handwritingCells: n * (frames + 1),
  };
}

/** Independent fault counts. */
export function faultsFifo(refs: number[], frames: number): number {
  const q: number[] = [];
  let f = 0;
  for (const r of refs) {
    if (q.includes(r)) continue;
    f++;
    if (q.length === frames) q.shift();
    q.push(r);
  }
  return f;
}
export function faultsLru(refs: number[], frames: number): number {
  const last = new Map<number, number>();
  let f = 0;
  refs.forEach((r, t) => {
    if (!last.has(r)) {
      f++;
      if (last.size === frames) {
        const victim = [...last.entries()].sort((a, b) => a[1] - b[1])[0][0];
        last.delete(victim);
      }
    }
    last.set(r, t);
  });
  return f;
}
/** The fewest faults any eviction choice can achieve (dynamic programming over memory contents). */
export function faultsMin(refs: number[], frames: number): number {
  let states = new Map<string, number>([['', 0]]);
  for (const r of refs) {
    const next = new Map<string, number>();
    const put = (set: number[], cost: number) => {
      const key = [...set].sort((a, b) => a - b).join(',');
      if ((next.get(key) ?? Infinity) > cost) next.set(key, cost);
    };
    for (const [key, cost] of states) {
      const set = key === '' ? [] : key.split(',').map(Number);
      if (set.includes(r)) put(set, cost);
      else if (set.length < frames) put([...set, r], cost + 1);
      else set.forEach((_, i) => put([...set.slice(0, i), ...set.slice(i + 1), r], cost + 1));
    }
    states = next;
  }
  return Math.min(...states.values());
}
export const memoryEngine: CategoryEngine = {
  id: 'CS13',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as MemData;
    const checks: [string, () => boolean][] = [];
    if (d.kind === 'split' || d.kind === 'translate') {
      const bits = Math.log2(d.size!);
      const page = d.addr! >> bits;
      const offset = d.addr! & (d.size! - 1);
      if (d.kind === 'split') checks.push(['bitSplit', () => sameSeq(seqOf(ex), [page, offset])]);
      else
        checks.push(
          ['bitSplit', () => Number.isInteger(bits) && page < d.table!.length],
          ['translated', () => valOf(ex) === ((d.table![page] << bits) | offset)],
          ['framesDistinct', () => new Set(d.table).size === d.table!.length],
        );
    } else {
      const f = d.kind === 'fifo' ? faultsFifo : d.kind === 'lru' ? faultsLru : faultsMin;
      checks.push(['faultsRecounted', () => f(d.refs!, d.frames!) === valOf(ex)]);
    }
    return runChecks('page-queue-dp@1', checks);
  },
};
