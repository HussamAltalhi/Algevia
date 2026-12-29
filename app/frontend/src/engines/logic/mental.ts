// Algevia 4.0 Release Y (F06, D-88): mental arithmetic — a round of short questions with whole-number answers, one try
// each. A round is a pure function of level, seed and options (operations, number of questions). No question appears
// twice in a round, also not with its two numbers exchanged. The operands are bounded per level and operation (RANGES);
// a division is made from its product, so it is always exact, and a difference is never negative.
// The time limit is an option of the round, not a property of the questions; accuracy and active time are recorded
// separately and never combined into one number (docs/ASSESSMENT.md §33).
//   Rule check: checkMental recomputes every answer from the printed question alone.
import { Rng } from '../../core/rng.ts';
import type { Difficulty } from '../../core/types.ts';
import { identity, type LogicBase } from './common.ts';

export const MENTAL_VERSION = 'mental@1.0.0';
export const MENTAL_OPS = ['+', '-', '*', '/'] as const;
export type MentalOp = (typeof MENTAL_OPS)[number];
export const MENTAL_COUNTS = [10, 20, 30] as const;
/** minutes of active time; 0 = no limit */
export const MENTAL_LIMITS = [0, 1, 2, 3, 5] as const;

export interface MentalQuestion {
  a: number;
  op: MentalOp;
  b: number;
}
export interface MentalOptions {
  ops: MentalOp[];
  count: number;
  /** minutes, 0 = none */
  limit: number;
}
export interface MentalPuzzle extends LogicBase, MentalOptions {
  kind: 'mental';
  questions: MentalQuestion[];
  /** the answers, recomputed by checkMental */
  solution: number[];
}
export const DEFAULT_MENTAL: MentalOptions = { ops: ['+', '-', '*', '/'], count: 20, limit: 0 };

type Range = readonly [number, number];
/** Both numbers of a sum; the number taken away and the difference; both factors; divisor and quotient. */
const RANGES: Record<Difficulty, Record<MentalOp, readonly [Range, Range]>> = {
  1: {
    '+': [
      [2, 12],
      [2, 12],
    ],
    '-': [
      [2, 10],
      [1, 12],
    ],
    '*': [
      [2, 5],
      [2, 10],
    ],
    '/': [
      [2, 5],
      [2, 10],
    ],
  },
  2: {
    '+': [
      [11, 60],
      [3, 30],
    ],
    '-': [
      [3, 30],
      [5, 50],
    ],
    '*': [
      [3, 10],
      [3, 10],
    ],
    '/': [
      [3, 10],
      [3, 10],
    ],
  },
  3: {
    '+': [
      [25, 99],
      [15, 99],
    ],
    '-': [
      [12, 79],
      [11, 90],
    ],
    '*': [
      [3, 9],
      [11, 30],
    ],
    '/': [
      [3, 9],
      [11, 30],
    ],
  },
  4: {
    '+': [
      [120, 899],
      [25, 199],
    ],
    '-': [
      [25, 199],
      [60, 700],
    ],
    '*': [
      [11, 25],
      [11, 25],
    ],
    '/': [
      [4, 12],
      [12, 60],
    ],
  },
  5: {
    '+': [
      [250, 999],
      [250, 999],
    ],
    '-': [
      [125, 699],
      [125, 699],
    ],
    '*': [
      [12, 49],
      [13, 49],
    ],
    '/': [
      [11, 25],
      [12, 60],
    ],
  },
};
export const mentalRange = (level: Difficulty, op: MentalOp) => RANGES[level][op];

/** The exact answer, or null when it is not a whole number that is at least 0. */
export function answerOf(q: MentalQuestion): number | null {
  const v = q.op === '+' ? q.a + q.b : q.op === '-' ? q.a - q.b : q.op === '*' ? q.a * q.b : q.b ? q.a / q.b : NaN;
  return Number.isInteger(v) && v >= 0 ? v : null;
}
const keyOf = (q: MentalQuestion) =>
  q.op === '+' || q.op === '*' ? `${Math.min(q.a, q.b)}${q.op}${Math.max(q.a, q.b)}` : `${q.a}${q.op}${q.b}`;

/** Independent check: whole answers, no repeated question, the stored answers are right. */
export function checkMental(p: Pick<MentalPuzzle, 'questions' | 'solution'>): boolean {
  return (
    p.solution.length === p.questions.length &&
    p.questions.every((q, i) => answerOf(q) === p.solution[i]) &&
    new Set(p.questions.map(keyOf)).size === p.questions.length
  );
}

/** Options as text in the address: operations, questions, minutes — "asmd-20-0". Unknown text gives the default. */
const OP_LETTER: Record<MentalOp, string> = { '+': 'a', '-': 's', '*': 'm', '/': 'd' };
export const mentalText = (o: MentalOptions) => `${o.ops.map((x) => OP_LETTER[x]).join('')}-${o.count}-${o.limit}`;
export function parseMental(text: string | null | undefined): MentalOptions {
  const m = /^([asmd]{1,4})-(\d{1,2})-(\d)$/.exec(text ?? '');
  if (!m) return DEFAULT_MENTAL;
  const ops = MENTAL_OPS.filter((x) => m[1].includes(OP_LETTER[x]));
  const count = Number(m[2]);
  const limit = Number(m[3]);
  return {
    ops,
    count: (MENTAL_COUNTS as readonly number[]).includes(count) ? count : DEFAULT_MENTAL.count,
    limit: (MENTAL_LIMITS as readonly number[]).includes(limit) ? limit : 0,
  };
}

export function generateMental(
  level: Difficulty,
  seed: string,
  o: MentalOptions = DEFAULT_MENTAL,
): MentalPuzzle | null {
  const ops = MENTAL_OPS.filter((x) => o.ops.includes(x));
  if (!ops.length) return null;
  const rng = new Rng(`mental|${level}|${ops.join('')}|${o.count}|${seed}`);
  const questions: MentalQuestion[] = [];
  const seen = new Set<string>();
  // the operations take turns in a random order, so that every chosen one has its share
  let turn: MentalOp[] = [];
  for (let guard = 0; questions.length < o.count && guard < 5000; guard++) {
    if (!turn.length) turn = rng.shuffle(ops.slice());
    const op = turn[turn.length - 1];
    const [first, second] = RANGES[level][op];
    const x = rng.int(...first);
    const y = rng.int(...second);
    const q: MentalQuestion =
      op === '+' || op === '*'
        ? rng.int(0, 1)
          ? { a: x, op, b: y }
          : { a: y, op, b: x }
        : op === '-'
          ? { a: x + y, op, b: x }
          : { a: x * y, op, b: x };
    const k = keyOf(q);
    if (seen.has(k)) continue;
    seen.add(k);
    questions.push(q);
    turn.pop();
  }
  if (questions.length < o.count) return null;
  const solution = questions.map((q) => answerOf(q)!);
  const body = questions.map((q) => `${q.a}${q.op}${q.b}`).join(',');
  return {
    kind: 'mental',
    level,
    seed,
    generatorVersion: MENTAL_VERSION,
    ...identity('MEN', level, body),
    ops,
    count: o.count,
    limit: o.limit,
    questions,
    solution,
  };
}
