// Release W, batch cs2 (E06, E07, B09, B13, B15): Boolean functions, adders, automata and the own regular-expression
// matcher, each against a source that does not share its method.
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng.ts';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import { generateBatch } from '../../src/engines/math/registry.ts';
import { boolIndependent, type BoolData } from '../../src/engines/math/m32/boolean.ts';
import { propIndependent, type Prop, type PropData } from '../../src/engines/math/m32/proplogic.ts';
import { evalL, type BitsData, type LExpr, type LogicData } from '../../src/engines/cs/systems.ts';
import type { DfaData } from '../../src/engines/cs/theory.ts';
import { PDAS, pdaRun, setTok, TMS, type AutData } from '../../src/engines/cs/p/automata2.ts';
import { derivMatch, LANGS, matches, parseRe, type LangData } from '../../src/engines/cs/p/languages.ts';
import { tableParts } from '../../src/learn/tutor.ts';
import { boolVars, parseBool, truthTable, type BExpr } from '../../src/viz/models.ts';
import { ripple, signed, FULL, HALF } from '../../src/labs/adders.ts';
import * as A from '../../src/labs/automata.ts';
import * as B from '../../src/labs/boolean.ts';
import {
  automatonOf,
  findAll,
  LIMITS,
  matchWord,
  MAX_SETS,
  patternReader,
  smallest,
  type Program,
} from '../../src/labs/regex.ts';
import type { Reader } from '../../src/labs/read.ts';

const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];
const batch = (categoryId: string, difficulty: Difficulty, quantity: number) =>
  generateBatch({ categoryId, difficulty, quantity, seed: 'labs-cs2' }).exercises;
const form = (ex: Exercise) => (ex.answer.value as { form: { t: string } & Record<string, unknown> }).form;
const value = <T>(r: Reader<T>, s: string): T => {
  const x = r(s);
  if (!x.ok) throw new Error(`${s}: ${JSON.stringify(x.problem)}`);
  return x.value;
};
const HOSTILE = [
  '',
  ' ',
  'x'.repeat(10_000),
  '('.repeat(10_000),
  "A'".repeat(5000),
  '٣٤',
  'نص عربي',
  '\u202eabc',
  '0/0',
  '9'.repeat(400),
  '<b>',
  '\\',
  '\n\n',
  '😀',
];
/** Reading never throws, and a refusal always has words. */
const survives = <T>(r: Reader<T>, more: string[] = []) => {
  for (const s of [...HOSTILE, ...more]) {
    const x = r(s);
    if (x.ok) continue;
    if ('say' in x.problem) {
      expect(x.problem.say.en).toBeTruthy();
      expect(x.problem.say.ar).toMatch(/[\u0600-\u06ff]/);
    } else expect(x.problem.key).toMatch(/^labs\.err\./);
  }
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Every word up to a length, as symbol indices. */
const words = (k: number, max: number): number[][] => {
  const out: number[][] = [[]];
  for (let i = 0; out[i].length < max; i++) for (let s = 0; s < k; s++) out.push([...out[i], s]);
  return out;
};

// ------------------------------------------------------------------ Boolean functions
const randomBool = (rng: Rng, vars: string, depth: number): BExpr => {
  if (!depth || rng.bool(0.1)) return rng.bool(0.05) ? { t: 'const', v: 1 } : { t: 'var', v: rng.pick([...vars]) };
  const a = randomBool(rng, vars, depth - 1);
  if (rng.bool(0.25)) return { t: 'not', a };
  return { t: rng.pick(['and', 'or', 'xor'] as const), a, b: randomBool(rng, vars, depth - 1) };
};

describe('Boolean expressions', () => {
  it('writes an expression so that the parser reads the same function', () => {
    const rng = new Rng('write');
    let read = 0;
    for (let k = 0; k < 400; k++) {
      const e = randomBool(rng, 'ABCDEF', 3);
      const text = B.writeBool(e, true);
      if (text.length > 120) continue;
      read++;
      const back = parseBool(text, B.LETTERS);
      const vars = [...'ABCDEF'];
      expect(B.vector(back, vars), text).toEqual(B.vector(e, vars));
    }
    expect(read).toBeGreaterThan(300);
    expect(B.writeBool(parseBool("(A+B)'C ⊕ D"))).toBe('\\overline{A + B}\\,C \\oplus D');
  });
  it('the old parser still knows A to D only', () => {
    expect(() => parseBool('A + E')).toThrow();
    expect(boolVars(parseBool('A + E', B.LETTERS))).toEqual(['A', 'E']);
  });
  it('is as short as possible: every function of up to four variables against a table of all covers', () => {
    for (const n of [1, 2, 3, 4]) {
      // cheapest[f]: fewest terms, then literals, of any union of cubes that equals f; found without prime implicants
      const cubes: { mask: number; cost: number }[] = [];
      for (let free = 0; free < 2 ** n; free++)
        for (let bits = 0; bits < 2 ** n; bits++)
          if (!(bits & free)) {
            const c = { bits, free };
            cubes.push({ mask: B.cubeRows(c, n).reduce((m, x) => m + 2 ** x, 0), cost: 100 + B.cubeSize(c, n) });
          }
      const cheapest = new Array<number>(2 ** (2 ** n)).fill(Infinity);
      cheapest[0] = 0;
      for (let f = 0; f < cheapest.length; f++)
        if (cheapest[f] < Infinity)
          for (const c of cubes) cheapest[f | c.mask] = Math.min(cheapest[f | c.mask], cheapest[f] + c.cost);
      for (let f = 0; f < cheapest.length; f += n === 4 ? 7 : 1) {
        const on = range(2 ** n).filter((x) => (f >> x) & 1);
        const m = B.minimise(n, on);
        expect(m.proven).toBe(true);
        const cs = m.cover.map((i) => m.primes[i]);
        expect(cs.reduce((s, c) => s + 100 + B.cubeSize(c, n), 0)).toBe(cheapest[f]);
        expect([...new Set(cs.flatMap((c) => B.cubeRows(c, n)))].sort((a, b) => a - b)).toEqual(on);
      }
    }
  });
  it('up to six variables: both forms equal the expression, the search ends by itself', () => {
    const rng = new Rng('six');
    let slowest = 0;
    for (let k = 0; k < 120; k++) {
      const n = rng.int(5, 6);
      const p = rng.pick([0.2, 0.5, 0.7, 0.85]);
      const on = range(2 ** n).filter(() => rng.bool(p));
      const t = performance.now();
      const m = B.minimise(n, on);
      slowest = Math.max(slowest, performance.now() - t);
      const vars = [...'ABCDEF'].slice(0, n);
      expect(m.proven).toBe(true);
      const e = B.sumOfProducts(
        m.cover.map((i) => m.primes[i]),
        vars,
      );
      expect(B.where(B.vector(e, vars), 1)).toEqual(on);
    }
    console.log('minimise, 5–6 variables, slowest ms:', slowest.toFixed(1));
    const cyclic = B.minimise(
      6,
      range(62).map((x) => x + 1),
    );
    expect([cyclic.cover.length, cyclic.proven]).toEqual([6, true]);
    expect(
      B.minimise(
        6,
        range(62).map((x) => x + 1),
        [],
        0,
      ).proven,
    ).toBe(false);
  });
  it('simplify: value, equality in every row, constants', () => {
    const rng = new Rng('simplify');
    for (let k = 0; k < 150; k++) {
      const e = randomBool(rng, 'ABCDEF'.slice(0, rng.int(1, 6)), 3);
      const s = B.simplify(e);
      expect(s.checked).toBe(true);
      expect(B.differences(e, s.sop.e).rows).toEqual([]);
      expect(B.differences(e, s.pos.e).rows).toEqual([]);
    }
    const form = (s: string) => {
      const r = B.simplify(parseBool(s, B.LETTERS));
      return [B.writeBool(r.sop.e, true), B.writeBool(r.pos.e, true)];
    };
    expect(form("AB + AB' + A'B")).toEqual(['A + B', 'A + B']);
    expect(form("A + A'")).toEqual(['1', '1']);
    expect(form("AA'")).toEqual(['0', '0']);
    expect(form('1')).toEqual(['1', '1']);
    expect(form('A ⊕ B')).toEqual(["A'B + AB'", "(A + B)(A' + B')"]);
  });
  it('agrees with the exercises of C33, C32 and CS02', () => {
    let seen = 0;
    const product = (c: number[], vars: string[], sum: boolean): BExpr => {
      const ls = c.flatMap((b, j): BExpr[] =>
        b < 0 ? [] : [b ? { t: 'var', v: vars[j] } : { t: 'not', a: { t: 'var', v: vars[j] } }],
      );
      return ls.reduce((a, b) => ({ t: sum ? 'or' : 'and', a, b }));
    };
    for (const L of LEVELS)
      for (const ex of batch('C33', L, 15)) {
        const d = ex.data as BoolData;
        const vars = [...'ABCD'].slice(0, d.n);
        const pos = d.kind === 'posMaxterms';
        const sum = (ts: number[][]) =>
          ts.map((c) => product(c, vars, pos)).reduce((a, b) => ({ t: pos ? 'and' : 'or', a, b }));
        let e = sum(d.terms);
        if (d.g) {
          const g = sum(d.g);
          e = d.op === 'andNot' ? { t: 'and', a: { t: 'not', a: e }, b: g } : { t: d.op as 'xor' | 'and', a: e, b: g };
        }
        const v = B.vector(e, vars);
        const want = boolIndependent(d);
        expect(B.where(v, 1)).toEqual(want.ones);
        expect(B.where(v, 0)).toEqual(want.zeros);
        const m = B.minimise(d.n, B.where(v, 1));
        expect(B.vector(B.sumOfProducts(m.cover.map((i) => m.primes[i]), vars), vars)).toEqual(v); // prettier-ignore
        seen++;
      }
    const name: Record<string, string> = {};
    const fromProp = (f: Prop): BExpr => {
      if ('v' in f) return { t: 'var', v: (name[f.v] ??= 'ABCDEF'[Object.keys(name).length]) };
      if (f.op === 'not') return { t: 'not', a: fromProp(f.a) };
      const [a, b] = [fromProp(f.a), fromProp(f.b)];
      if (f.op === 'imp') return { t: 'or', a: { t: 'not', a }, b };
      if (f.op === 'iff') return { t: 'not', a: { t: 'xor', a, b } };
      return { t: f.op, a, b };
    };
    for (const ex of batch('C32', 4, 25)) {
      const d = ex.data as PropData;
      const n = B.differences(fromProp(d.f), fromProp(d.g!)).rows.length;
      // the exercise asks in how many rows, or whether, the two agree
      expect(n === 0, JSON.stringify(d)).toBe(propEqual(d));
      expect(Number.isFinite(propIndependent(d))).toBe(true);
      seen++;
    }
    const fromL = (e: LExpr): BExpr => {
      if (e.op === 'var') return { t: 'var', v: e.v };
      if (e.op === 'not') return { t: 'not', a: fromL(e.x) };
      const [a, b] = [fromL(e.l), fromL(e.r)];
      if (e.op === 'nand' || e.op === 'nor') return { t: 'not', a: { t: e.op === 'nand' ? 'and' : 'or', a, b } };
      return { t: e.op, a, b };
    };
    for (const ex of batch('CS02', 5, 15)) {
      const d = ex.data as LogicData;
      const s = B.simplify(fromL(d.expr));
      const env = (x: number) => Object.fromEntries(s.vars.map((v, j) => [v, B.bitOf(x, j, s.vars.length)]));
      expect(s.values).toEqual(s.values.map((_, x) => evalL(d.expr, env(x))));
      seen++;
    }
    expect(seen).toBeGreaterThan(100);
  });
  it('shows a row in which two expressions differ', () => {
    const d = B.differences(parseBool('A + BC'), parseBool('(A + B)C'));
    expect(d.vars).toEqual(['A', 'B', 'C']);
    expect(d.rows).toEqual([4, 6]);
    expect(B.differences(parseBool('A + BC'), parseBool('(A+B)(A+C)')).rows).toEqual([]);
    expect(B.differences(parseBool('A'), parseBool("A(D + D')")).rows).toEqual([]);
  });
  it('Karnaugh maps: neighbours differ in one variable, the groups give the required cells', () => {
    for (const n of [2, 3, 4]) {
      const l = B.mapLayout(n);
      const cells = l.rows.flatMap((_, r) => l.cols.map((_, c) => l.index(r, c)));
      expect([...cells].sort((a, b) => a - b)).toEqual(range(2 ** n));
      const one = (x: number) => x > 0 && (x & (x - 1)) === 0;
      l.rows.forEach((_, r) =>
        l.cols.forEach((_, c) => {
          expect(one(l.index(r, c) ^ l.index(r, (c + 1) % l.cols.length))).toBe(true);
          expect(one(l.index(r, c) ^ l.index((r + 1) % l.rows.length, c))).toBe(true);
        }),
      );
      const rng = new Rng(`map${n}`);
      for (let k = 0; k < 120; k++) {
        const cs = range(2 ** n).map(() => rng.pick([0, 1, 1, 'x'] as B.CellValue[]));
        const vars = [...'ABCD'].slice(0, n);
        for (const f of ['sop', 'pos'] as const) {
          const r = B.solveMap(cs, vars, f);
          expect(r.checked).toBe(true);
          for (const g of r.groups) expect(one(g.rows.length)).toBe(true);
        }
      }
    }
    const corners = range(16).map((x): B.CellValue => ([0, 2, 8, 10].includes(x) ? 1 : 0));
    const r = B.solveMap(corners, [...'ABCD'], 'sop');
    expect(B.writeBool(r.e, true)).toBe("B'D'");
    const bcd = range(16).map((x): B.CellValue => (x > 9 ? 'x' : x >= 5 ? 1 : 0));
    expect(B.writeBool(B.solveMap(bcd, [...'ABCD'], 'sop').e, true)).toBe('A + BC + BD');
  });
  it('Karnaugh maps with “does not matter”: no choice of those cells gives a shorter form, for 1 and for 0', () => {
    const cubes = range(256).flatMap((k) => {
      const c = { bits: k & 15, free: k >> 4 };
      return c.bits & c.free
        ? []
        : [{ mask: B.cubeRows(c, 4).reduce((m, x) => m | (1 << x), 0), cost: 1000 + B.cubeSize(c, 4) }];
    });
    const cheapest = new Float64Array(2 ** 16).fill(Infinity);
    cheapest[0] = 0;
    cheapest.forEach((_, f) => {
      for (const c of cubes) cheapest[f | c.mask] = Math.min(cheapest[f | c.mask], cheapest[f] + c.cost);
    });
    const rng = new Rng('any');
    for (let k = 0; k < 150; k++) {
      const cells = range(16).map(() => rng.pick([0, 1, 'x'] as B.CellValue[]));
      const any = range(16).filter((x) => cells[x] === 'x');
      for (const form of ['sop', 'pos'] as const) {
        const must = range(16).reduce((m, x) => (cells[x] === (form === 'sop' ? 1 : 0) ? m | (1 << x) : m), 0);
        let best = Infinity;
        for (let s = 0; s < 2 ** any.length; s++)
          best = Math.min(best, cheapest[any.reduce((m, x, j) => ((s >> j) & 1 ? m | (1 << x) : m), must)]);
        const r = B.solveMap(cells, [...'ABCD'], form);
        expect(1000 * r.groups.length + B.literalCount(r.e)).toBe(best);
      }
    }
  });
  it('a stopped search does not claim the shortest form', () => {
    // 1 when two, three or four of the six variables are 1: 15 terms are enough, the limit is reached before that
    const on = range(64).filter((x) => [2, 3, 4].includes(range(6).filter((j) => (x >> j) & 1).length));
    const t = performance.now();
    const m = B.minimise(6, on);
    expect(m.proven || m.cover.length <= 15).toBe(false);
    expect(performance.now() - t).toBeLessThan(500);
  });
  it('writes the table as text, Markdown and CSV', () => {
    const p = tableParts("A'B");
    expect(p.parts).toHaveLength(2);
    const t = truthTable(parseBool("A'B"));
    const rows = t.rows.map((r) => [...r.bits, r.f]);
    expect(B.tableText(['A', 'B', 'F'], rows, 'csv')).toBe('A,B,F\n0,0,0\n0,1,1\n1,0,0\n1,1,0');
    expect(B.tableText(['A', 'x|y'], [[0, 1]], 'markdown')).toBe('| A   | x\\|y |\n| --- | ---- |\n| 0   | 1    |');
    expect(B.tableText(['A', 'long'], [[0, 1]], 'text')).toBe('A  long\n0  1');
    expect(B.tableText(['a,b'], [['"']], 'csv')).toBe('"a,b"\n""""');
  });
  it('refuses what it cannot read', () => {
    survives(B.boolReader(), ['A +', '(A', 'A)', '!'.repeat(120), 'A'.repeat(121), 'G', 'A & & B', "'A"]);
    expect(B.boolReader()('!'.repeat(119) + 'A').ok).toBe(true);
    expect(B.boolReader('AB')('C').ok).toBe(false);
  });
});
/** Two propositions agree in every row; evaluated here, not in the module under test. */
function propEqual(d: PropData): boolean {
  const val = (f: Prop, env: Record<string, boolean>): boolean => {
    if ('v' in f) return env[f.v];
    if (f.op === 'not') return !val(f.a, env);
    const [a, b] = [val(f.a, env), val(f.b, env)];
    return f.op === 'and' ? a && b : f.op === 'or' ? a || b : f.op === 'imp' ? !a || b : a === b;
  };
  return range(2 ** d.vars.length).every((x) => {
    const env = Object.fromEntries(d.vars.map((v, j) => [v, !!((x >> j) & 1)]));
    return val(d.f, env) === val(d.g!, env);
  });
}

// ------------------------------------------------------------------ adders
describe('adders', () => {
  it('half and full adder count their inputs', () => {
    const count = (e: BExpr, vars: string[]) => B.vector(e, vars);
    expect(range(4).map((x) => 2 * count(HALF.C, ['A', 'B'])[x] + count(HALF.S, ['A', 'B'])[x])).toEqual([0, 1, 1, 2]);
    const v = ['A', 'B', 'K'];
    expect(range(8).map((x) => 2 * count(FULL.C, v)[x] + count(FULL.S, v)[x])).toEqual([0, 1, 1, 2, 1, 2, 2, 3]);
  });
  it('equals whole-number addition and subtraction for all inputs of 4 bits, and random ones of 8', () => {
    const check = (a: number, b: number, w: number) => {
      const s = ripple(a, b, w);
      expect(s.result + s.carry * 2 ** w).toBe(a + b);
      const d = ripple(a, b, w, true);
      expect(d.result).toBe((a - b + 2 ** w) % 2 ** w);
      expect(d.carry === 1).toBe(a >= b);
      const [x, y] = [signed(a, w), signed(b, w)];
      expect(s.overflow).toBe(x + y !== signed(s.result, w));
      expect(d.overflow).toBe(x - y !== signed(d.result, w));
    };
    for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) check(a, b, 4);
    const rng = new Rng('adder');
    for (let k = 0; k < 500; k++) {
      const w = rng.int(5, 8);
      check(rng.int(0, 2 ** w - 1), rng.int(0, 2 ** w - 1), w);
    }
  });
  it('agrees with the exercises of CS01', () => {
    for (const ex of batch('CS01', 5, 25)) {
      const d = ex.data as BitsData;
      expect(signed(ripple(d.a, d.b!, 8, true).result, 8)).toBe((ex.answer.value as { value: number }).value);
    }
    for (const ex of batch('CS01', 1, 25)) {
      const d = ex.data as BitsData;
      expect(ripple(d.a, d.b!, 8).result).toBe((ex.answer.value as { value: number }).value);
    }
  });
});

// ------------------------------------------------------------------ automata
const randomNfa = (rng: Rng): A.Nfa => {
  const n = rng.int(1, 5);
  const syms = ['a', 'b'];
  const trans: A.Nfa['trans'] = [];
  for (let p = 0; p < n; p++)
    for (const s of ['0', '1', A.EPS])
      for (let q = 0; q < n; q++) if (rng.bool(s === A.EPS ? 0.15 : 0.3)) trans.push([p, s, q]);
  return { n, start: rng.int(0, n - 1), accept: range(n).filter(() => rng.bool(0.4)), syms, trans };
};
/** Follows single runs, one state at a time. */
function accepts(a: A.Nfa, w: number[]): boolean {
  const seen = new Set<string>();
  const go = (q: number, i: number): boolean => {
    if (seen.has(`${q}/${i}`)) return false;
    seen.add(`${q}/${i}`);
    if (i === w.length && a.accept.includes(q)) return true;
    return a.trans.some(
      ([p, s, t]) => p === q && (s === A.EPS ? go(t, i) : i < w.length && s === String(w[i]) && go(t, i + 1)),
    );
  };
  return go(a.start, 0);
}
const runs = (d: A.Dfa, w: number[]) => d.accept.includes(w.reduce((q, s) => d.delta[q][s], 0));
/** Brzozowski: the reachable sets of the reversed automaton, numbered as words reach them. Twice gives the minimum. */
function mirrored(d: A.Dfa): A.Dfa {
  const sets = [d.accept.join()];
  const delta: number[][] = [];
  for (let k = 0; k < sets.length; k++) {
    const now = sets[k] ? sets[k].split(',').map(Number) : [];
    delta.push(
      d.syms.map((_, s) => {
        const to = d.delta.flatMap((r, p) => (now.includes(r[s]) ? [p] : [])).join();
        if (!sets.includes(to)) sets.push(to);
        return sets.indexOf(to);
      }),
    );
  }
  return { syms: d.syms, delta, accept: sets.flatMap((x, k) => (x.split(',').includes('0') ? [k] : [])) };
}

describe('finite automata', () => {
  it('NFA, subset construction and minimal automaton accept the same words; the minimum is Brzozowski’s', () => {
    const rng = new Rng('nfa');
    const W = words(2, 6);
    for (let k = 0; k < 120; k++) {
      const a = randomNfa(rng);
      const { dfa } = A.determinise(a);
      const m = A.minimiseDfa(dfa);
      for (const w of W) {
        const want = accepts(a, w);
        const sets = A.runNfa(a, w);
        expect(A.acceptsNfa(a, sets[w.length].set)).toBe(want);
        expect(runs(dfa, w)).toBe(want);
        expect(runs(m.dfa, w)).toBe(want);
      }
      expect(A.difference(dfa, m.dfa)).toBeNull();
      expect(mirrored(mirrored(dfa))).toEqual(m.dfa);
    }
  });
  it('finds a shortest word that separates two automata', () => {
    const rng = new Rng('difference');
    let differ = 0;
    for (let k = 0; k < 150; k++) {
      const [a, b] = [A.determinise(randomNfa(rng)).dfa, A.determinise(randomNfa(rng)).dfa];
      const w = A.difference(a, b);
      const brute = words(2, 6).find((x) => runs(a, x) !== runs(b, x));
      if (brute) {
        differ++;
        expect(w).toHaveLength(brute.length);
        expect(runs(a, w!)).not.toBe(runs(b, w!));
      } else expect(w === null || w.length > 6).toBe(true);
    }
    expect(differ).toBeGreaterThan(50);
  });
  it('removes states that no word reaches and explains every split', () => {
    const d: A.Dfa = { syms: ['a'], accept: [1, 2], delta: [[1], [2], [1], [0]] };
    const m = A.minimiseDfa(d);
    expect(m.removed).toEqual([3]);
    expect(m.members).toEqual([[0], [1, 2]]);
    const rng = new Rng('split');
    for (let k = 0; k < 60; k++) {
      const { dfa } = A.determinise(randomNfa(rng));
      const r = A.minimiseDfa(dfa).rounds;
      r.slice(1).forEach(({ splits }, i) => {
        const of = (q: number) => r[i].classes.findIndex((c) => c.includes(q));
        for (const { p, q, sym } of splits) {
          expect(of(p)).toBe(of(q));
          expect(of(dfa.delta[p][sym])).not.toBe(of(dfa.delta[q][sym]));
        }
      });
    }
  });
  it('agrees with the exercises of CS25 and CS08', () => {
    const kinds = new Set<string>();
    for (const L of [1, 2, 3] as Difficulty[])
      for (const ex of batch('CS25', L, 40)) {
        const d = ex.data as AutData;
        if (!d.trans || d.kind === 'epsClosure') continue;
        const a: A.Nfa = {
          n: d.n!,
          start: 0,
          accept: d.accept!,
          syms: ['a', 'b'],
          trans: d.trans.map(([p, s, q]) => [p, s === 'e' ? A.EPS : String('ab'.indexOf(s)), q]),
        };
        kinds.add(d.kind);
        const last = () => {
          const w = [...d.w!].map((c) => 'ab'.indexOf(c));
          return A.runNfa(a, w)[w.length].set;
        };
        const f = d.kind === 'subsetCount' ? null : form(ex);
        if (d.kind === 'nfaStates' || d.kind === 'epsRun') expect(A.members(last())).toEqual(f!.ks);
        if (d.kind === 'nfaAccept') expect(A.acceptsNfa(a, last()) ? 0 : 1).toBe(f!.k);
        if (d.kind === 'subsetCount')
          expect(A.determinise(a).sets.length).toBe((ex.answer.value as { value: number }).value);
        if (d.kind === 'subsetTable') {
          const s = A.determinise(a);
          const cells = (f!.cells as { a: { v: string } }[][]).map((r) => r.map((c) => c.a.v));
          expect(s.dfa.delta.map((r) => r.map((t) => setTok(A.members(s.sets[t]))))).toEqual(cells);
        }
      }
    expect([...kinds].sort()).toEqual(['epsRun', 'nfaAccept', 'nfaStates', 'subsetCount', 'subsetTable']);
    for (const ex of batch('CS08', 4, 20)) {
      const d = ex.data as DfaData;
      const m = A.minimiseDfa({ syms: ['a', 'b'], accept: d.accept, delta: d.delta }).dfa;
      const n = words(2, d.len!).filter((w) => w.length === d.len && runs(m, w)).length;
      expect(n).toBe((ex.answer.value as { value: number }).value);
    }
  });
  it('reads the typed table', () => {
    expect(value(A.targetsReader(4), 'q2, 0 q2')).toEqual([0, 2]);
    expect(value(A.targetsReader(4), '٢')).toEqual([2]);
    for (const s of ['', ' - ', '∅']) expect(value(A.targetsReader(4), s)).toEqual([]);
    expect(A.targetsReader(4)('q4').ok).toBe(false);
    expect(value(A.alphabetReader, 'a, b')).toEqual(['a', 'b']);
    for (const s of ['aa', 'abcde', 'A', 'ب']) expect(A.alphabetReader(s).ok).toBe(false);
    expect(value(A.wordReader(['a', 'b']), 'ε')).toEqual([]);
    expect(value(A.wordReader(['a', 'b']), 'ab b')).toEqual([0, 1, 1]);
    survives(A.targetsReader(3));
    survives(A.alphabetReader);
    survives(A.wordReader(['a']));
  });
});

const allWords = (alpha: string, max: number) => words(alpha.length, max).map((w) => w.map((s) => alpha[s]).join(''));
describe('pushdown automata and Turing machines', () => {
  it('the six machines of the exercises recognise their languages; the run is the engine’s', () => {
    for (const p of Object.values(PDAS)) {
      const rules = value(A.pdaReader, A.pdaText(p.trans));
      expect(rules).toEqual(p.trans);
      expect(A.pdaDeterministic(rules)).toBe(true);
      for (const w of allWords(p.alpha, 6)) {
        const r = A.runPda(rules, p.accept, w);
        expect(r.verdict, w).toBe(p.member(w) || (!w && p.accept.includes(0)) ? 'accept' : 'reject');
        const e = pdaRun(p, w);
        if (r.verdict === 'reject') expect(r.path).toEqual(e);
        else expect(e.slice(0, r.path.length)).toEqual(r.path);
      }
    }
  });
  it('guesses where it must: words followed by their mirror image', () => {
    const rules = value(
      A.pdaReader,
      ['q0 a Z q0 AZ', 'q0 b Z q0 BZ', ...['A', 'B'].flatMap((t) => [`q0 a ${t} q0 A${t}`, `q0 b ${t} q0 B${t}`]), 'q0 ε A q1 A', 'q0 ε B q1 B', 'q1 a A q1 ε', 'q1 b B q1 ε', 'q1 ε Z q2 Z'].join('\n'), // prettier-ignore
    );
    expect(A.pdaDeterministic(rules)).toBe(false);
    for (const w of allWords('ab', 8)) {
      const even = w.length > 0 && w.length % 2 === 0 && w === [...w].reverse().join('');
      expect(A.runPda(rules, [2], w).verdict, w).toBe(even ? 'accept' : 'reject');
    }
  });
  it('never calls a stopped search a rejection', () => {
    const grow = value(A.pdaReader, 'q0 ε Z q0 ZZ');
    expect(A.runPda(grow, [1], 'a').verdict).toBe('limit');
    // the same configuration again and again: all runs are known, so this is a real rejection
    expect(A.runPda(value(A.pdaReader, 'q0 ε Z q0 Z'), [1], 'a').verdict).toBe('reject');
    expect(A.runTm(value(A.tmReader, 'q0 _ q0 _ R'), '').verdict).toBe('limit');
    expect(A.runTm(value(A.tmReader, 'q0 _ q0 _ R'), '').run).toHaveLength(A.TM_LIMIT + 1);
    expect(A.runTm(value(A.tmReader, 'q0 _ qa _ R'), '1').verdict).toBe('stuck');
    // reaching a halting state with the very last allowed move is a decision
    expect(A.runTm(value(A.tmReader, 'q0 _ qa _ R'), '', 1).verdict).toBe('accept');
  });
  it('the Turing machines of the exercises compute what they promise', () => {
    const rng = new Rng('tm');
    for (const m of Object.values(TMS)) {
      const rules = value(A.tmReader, A.tmText(m.trans));
      expect(rules).toEqual(m.trans);
      for (let k = 0; k < 40; k++) {
        const w = m.sample(rng);
        const r = A.runTm(rules, w);
        const want = m.meaning(w);
        expect(r.run[r.run.length - 1].s).toBe(want.state);
        expect(A.tapeOf(r.run[r.run.length - 1])).toBe(want.tape);
        expect(r.verdict).toBe({ qa: 'accept', qr: 'reject', qh: 'halt' }[want.state]);
      }
    }
  });
  it('refuses rules it cannot read', () => {
    survives(A.pdaReader, ['q0 a Z q1', 'q0 a Z q10 A', 'q0 A Z q1 A', 'q0 a z q1 A', 'q0 a Z q1 ABCDE']);
    survives(A.tmReader, ['q0 1 q1 0 X', 'qa 1 q1 0 R', 'q0 1 q1 0 R\nq0 1 q2 0 R', 'q0 11 q1 0 R']);
    expect(A.tmReader('q0 1 q1 0 R\nq0 1 q2 0 R').ok).toBe(false);
    expect(A.pdaReader(Array(41).fill('q0 a Z q1 A').join('\n')).ok).toBe(false);
  });
});

// ------------------------------------------------------------------ regular expressions
const program = (s: string): Program => value(patternReader, s).program;
/** A pattern whose meaning is the same here and in JavaScript when the whole word is compared. */
function randomPattern(rng: Rng, d: number): string {
  const atom = () =>
    rng.pick([
      'a',
      'b',
      'c',
      '.',
      '\\d',
      '\\w',
      '\\s',
      '\\.',
      '[ab]',
      '[^a]',
      '[a-c1-3]',
      '[^\\d]',
      '[-a]',
      '1',
      '\\D',
    ]);
  if (d <= 0) return atom();
  const x = rng.int(0, 9);
  if (x < 4) return randomPattern(rng, d - 1) + randomPattern(rng, d - 1);
  if (x < 6) return `(${randomPattern(rng, d - 1)}|${rng.bool(0.15) ? '' : randomPattern(rng, d - 1)})`;
  if (x < 9) return `(${randomPattern(rng, d - 1)})${rng.pick(['*', '+', '?', '{2}', '{1,}', '{0,2}', '{1,3}'])}`;
  return atom();
}
const randomText = (rng: Rng, max: number) =>
  range(rng.int(0, max))
    .map(() => rng.pick(['a', 'a', 'b', 'c', '1', '.', ' ', '-', 'é']))
    .join('');

describe('regular expressions', () => {
  it('whole words: the same answers as JavaScript on generated patterns', () => {
    const rng = new Rng('regex');
    let yes = 0;
    for (let k = 0; k < 500; k++) {
      const s = randomPattern(rng, 3);
      const p = program(s);
      const js = new RegExp(`^(?:${s})$`);
      for (let j = 0; j < 25; j++) {
        const w = randomText(rng, 6);
        const got = matchWord(p, w).accepted;
        expect(got, `${s} on "${w}"`).toBe(js.test(w));
        if (got) yes++;
      }
    }
    expect(yes).toBeGreaterThan(500);
  });
  it('finds the leftmost and longest matches: compared with trying every part of the text', () => {
    const rng = new Rng('find');
    let hits = 0;
    for (let k = 0; k < 300; k++) {
      const s = randomPattern(rng, 2);
      const js = new RegExp(`^(?:${s})$`);
      const text = randomText(rng, 14);
      const want: { from: number; to: number }[] = [];
      for (let i = 0; i < text.length;) {
        let to = text.length;
        while (to > i && !js.test(text.slice(i, to))) to--;
        if (to > i) want.push({ from: i, to });
        i = to > i ? to : i + 1;
      }
      expect(findAll(program(s), text).hits, `${s} on "${text}"`).toEqual(want);
      hits += want.length;
    }
    expect(hits).toBeGreaterThan(300);
  });
  it('agrees with the exercises of CS26 and the derivatives of the engine', () => {
    let n = 0;
    for (const L of [1, 2] as Difficulty[])
      for (const ex of batch('CS26', L, 30)) {
        const d = ex.data as LangData;
        const re = parseRe(d.regex!);
        const p = program(d.regex!);
        const a = automatonOf(p);
        const min = a.ok ? A.minimiseDfa(A.determinise(a.nfa).dfa).dfa : null;
        for (const w of allWords('ab', 6)) {
          const want = derivMatch(re, w);
          expect(matches(re, w)).toBe(want);
          expect(matchWord(p, w).accepted).toBe(want);
          if (min && a.ok) {
            const ids = [...w].map((c) => a.nfa.syms.indexOf(c));
            expect(!ids.includes(-1) && runs(min, ids)).toBe(want);
          }
          n++;
        }
      }
    expect(n).toBeGreaterThan(5000);
    for (const l of Object.values(LANGS))
      if (l.re) for (const w of allWords(l.alpha, 7)) expect(matchWord(program(l.re), w).accepted).toBe(l.member(w));
  });
  it('the symbols of the small automaton stand for whole classes of characters', () => {
    const rng = new Rng('classes');
    for (let k = 0; k < 150; k++) {
      const s = randomPattern(rng, 2);
      const p = program(s);
      const a = automatonOf(p);
      if (!a.ok) continue;
      const { dfa } = A.determinise(a.nfa);
      for (let j = 0; j < 12; j++) {
        const w = range(rng.int(0, 5)).map(() => rng.int(0, a.kinds.length - 1));
        const text = w.map((i) => String.fromCodePoint(a.kinds[i][0][0])).join('');
        expect(runs(dfa, w), `${s} on ${JSON.stringify(text)}`).toBe(matchWord(p, text).accepted);
      }
    }
    const names = (s: string) => {
      const a = automatonOf(program(s));
      return a.ok ? a.nfa.syms : a.why;
    };
    expect(names('a|b')).toEqual(['a', 'b']);
    expect(names('[a-c]b')).toEqual(['[ac]', 'b']);
    expect(names('[^a]')).toEqual(['[^a]']);
    expect(names('.|\\n')).toEqual(['[^\\n]', '\\n']);
    expect([names('\\s'), names('\\S')]).toEqual([['\\s'], ['\\S']]);
    expect(names('^a')).toBe('edge');
    expect(names('a{40}')).toBe('states');
  });
  it('patterns with the same words have the same smallest automaton, table and all', () => {
    const table = (s: string) => {
      const a = automatonOf(program(s));
      if (!a.ok) throw new Error(s);
      return smallest(a.nfa, a.kinds)!.dfa;
    };
    for (const [x, y] of [
      ['a|b', '[ab]'],
      ['a', 'a|b[^\\d\\D]'],
      ['[ac]|b', '[a-c]'],
      ['(a|b)*', '(a*b*)*'],
      ['aa*', 'a+'],
      ['\\d|[^\\d]', '.|\\n'],
      ['a[^\\d\\D]', '[^\\d\\D]'],
      ['(ab){2,3}', 'abab(ab)?'],
    ])
      expect(table(x), `${x} and ${y}`).toEqual(table(y));
    expect(table('a|b').syms).toEqual(['[ab]']);
    expect(table('.|\\n').syms).toEqual(['Σ']);
    expect(table('a')).not.toEqual(table('b'));
    // the merged table still decides every word
    const rng = new Rng('smallest');
    for (let k = 0; k < 150; k++) {
      const s = randomPattern(rng, 2);
      const a = automatonOf(program(s));
      const m = a.ok && smallest(a.nfa, a.kinds);
      if (!m) continue;
      const column = (c: string) => m.dfa.syms.findIndex((n) => matchWord(program(n === 'Σ' ? '.|\\n' : n.replace('␣', ' ').replace(/#(\d+)/g, (_, d: string) => String.fromCharCode(Number(d))).replace(/^[.+*]$/, '\\$&')), c).accepted); // prettier-ignore
      for (let j = 0; j < 12; j++) {
        const w = [...randomText(rng, 5)];
        const ids = w.map(column);
        expect(!ids.includes(-1) && runs(m.dfa, ids), `${s} on ${w.join('')}`).toBe(
          matchWord(program(s), w.join('')).accepted,
        );
      }
    }
  });
  it('a small pattern can need 2ⁿ sets of states: the subset construction stops at its limit', () => {
    const t = performance.now();
    const a = automatonOf(program('[ab]*a[ab]{25}'));
    expect(a.ok && smallest(a.nfa, a.kinds)).toBeNull();
    const b = automatonOf(program('[ab]*a[ab]{6}'));
    expect(b.ok && smallest(b.nfa, b.kinds)!.dfa.delta.length).toBe(128);
    expect(MAX_SETS).toBe(256);
    expect(performance.now() - t).toBeLessThan(1000);
  });
  it('pathological patterns stay within states × (characters + 1) steps', () => {
    const cases: [string, string, boolean][] = [
      ['(a*)*b', 'a'.repeat(1000), false],
      ['(a|a)*c', 'a'.repeat(1000), false],
      [`(a?){30}a{30}`, 'a'.repeat(30), true],
      ['(a?){30}a{30}', 'a'.repeat(29), false],
      ['(a+)+$', `${'a'.repeat(1000)}!`, false],
      ['((a*)*)*b', 'a'.repeat(1000), false],
      ['(.*)(.*)(.*)(.*)x', 'y'.repeat(1000), false],
      ['(a|aa)+c', 'a'.repeat(1000), false],
    ];
    for (const [s, text, want] of cases) {
      const p = program(s);
      const r = matchWord(p, text);
      expect(r.accepted, s).toBe(want);
      expect(r.visits, s).toBeLessThanOrEqual(p.nodes.length * (text.length + 1));
      expect(findAll(p, text).stoppedAt, s).toBeNull();
    }
    // one pass may read to the end for every match: the limit stops it and says where
    const slow = findAll(program(`(a|a*b|${'(a?){9}'.repeat(9)}b)`), 'a'.repeat(LIMITS.text));
    expect(slow.visits).toBeLessThan(LIMITS.visits + 5000);
    expect(slow.stoppedAt).toBeGreaterThan(0);
    const t = performance.now();
    findAll(program(`(a|a*b|${'(a?){9}'.repeat(9)}b)`), 'a'.repeat(LIMITS.text));
    console.log('findAll up to its limit, ms:', (performance.now() - t).toFixed(0));
  });
  it('anchors, escapes and empty words', () => {
    const at = (s: string, text: string) => findAll(program(s), text).hits.map((h) => [h.from, h.to]);
    expect(at('^a+', 'aaba')).toEqual([[0, 2]]);
    expect(at('a+$', 'aabaa')).toEqual([[3, 5]]);
    expect(at('a*', 'baab')).toEqual([[1, 3]]);
    expect(at('a|ab', 'ab')).toEqual([[0, 2]]);
    expect(at('ب+', 'اببب')).toEqual([[1, 4]]);
    expect(at('😀', 'a😀')).toEqual([[1, 2]]);
    expect(matchWord(program(''), '').accepted).toBe(true);
    expect(matchWord(program('()*'), '').accepted).toBe(true);
    expect(matchWord(program('\\(\\)\\[\\]\\{\\}\\*'), '()[]{}*').accepted).toBe(true);
    expect(matchWord(program('^^a$$'), 'a').accepted).toBe(true);
    expect(matchWord(program('(^a|b)*'), 'ab').accepted).toBe(true);
  });
  it('refuses what is not in the syntax, in words', () => {
    const bad = ['(', ')', 'a)', '*a', 'a**', 'a+?', '[', '[]', '[^]', '[b-a]', 'a{', 'a{,3}', 'a{3,2}', 'a{101}', '\\1', '\\q', '(?=a)', '(?:a)', '^*', '{', '}', ']', '[a[b]', '[\\d-z]', '\\']; // prettier-ignore
    for (const s of bad) expect(patternReader(s).ok, s).toBe(false);
    survives(patternReader, [...bad, '('.repeat(41) + ')'.repeat(41), '(((a{100}){100}){100})']);
    expect(patternReader('((a{100}){100}){100}').ok).toBe(false);
    const t = performance.now();
    let deep = '';
    for (let i = 0; i < 30; i++) deep = `(${deep}){99}`;
    expect(matchWord(program(deep), '').accepted).toBe(true);
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe('presets', () => {
  it('every panel has two to five presets, named in both languages', async () => {
    const items = await Promise.all([
      import('../../src/ui/labs/items/truth-table.tsx'),
      import('../../src/ui/labs/items/boolean-expressions.tsx'),
      import('../../src/ui/labs/items/digital-logic.tsx'),
      import('../../src/ui/labs/items/automata.tsx'),
      import('../../src/ui/labs/items/regular-expressions.tsx'),
    ]);
    for (const { default: panels } of items) {
      expect(new Set(panels.map((p) => p.id)).size).toBe(panels.length);
      for (const p of panels) {
        expect(p.presets.length, p.id).toBeGreaterThanOrEqual(2);
        expect(p.presets.length, p.id).toBeLessThanOrEqual(5);
        for (const b of [p.title, p.exact, ...p.how, ...p.presets.map((x) => x.title)]) {
          expect(b.en, p.id).not.toMatch(/[\u0600-\u06ff]/);
          expect(b.ar, p.id).toMatch(/[\u0600-\u06ff]/);
        }
      }
    }
  });
  it('the preset without an essential prime implicant has none', () => {
    const r = B.simplify(value(B.boolReader(), "A'B' + B'C + AC + AB + BC' + A'C'"));
    expect(r.sop.m.primes).toHaveLength(6);
    expect(r.sop.m.essential).toHaveLength(0);
    expect(r.sop.m.cover).toHaveLength(3);
  });
});
