// Algevia 4.0 Release T (A10): the tutor accepts every line that means the same, refuses every line that does not, and
// says "not supported" for what it cannot decide. The worked solutions are checked with the tutor's own rule and by an
// independent evaluation of the final line.
import { describe, expect, it } from 'vitest';
import {
  TUTOR_KINDS,
  boolText,
  checkStep,
  lineTex,
  literals,
  makeProblem,
  negations,
  nextStep,
  ownProblem,
  reductionLevels,
  solutionFrom,
  tableParts,
  wrongRow,
  type TutorKind,
  type TutorProblem,
} from '../../src/learn/tutor.ts';
import { boolVars, evalBool, parseBool } from '../../src/viz/models.ts';

const LEVELS = [1, 2, 3] as const;
const own = (kind: TutorKind, ...lines: string[]) => {
  const p = ownProblem(kind, lines);
  if ('code' in p) throw new Error(`refused: ${p.code}`);
  return p;
};
const verdict = (kind: TutorKind, from: string | string[], to: string | string[]) => {
  const prev = [from].flat();
  return checkStep(own(kind, ...prev), prev, [to].flat());
};
const code = (v: ReturnType<typeof checkStep>) => ('code' in v ? v.code : v.state);

/** value of a plain expression, by JavaScript's own arithmetic on a translated text (an independent second route) */
const numeric = (s: string, env: Record<string, number> = {}): number => {
  const js = s
    .replace(/(\d|\))\s*(?=[xyz(])/g, '$1*')
    .replace(/[xyz]/g, (v) => `(${env[v]})`)
    .replace(/\^/g, '**')
    .replace(/(\d+)\*\*(\d+)/g, '($1**$2)');
  return Number(new Function(`return ${js}`)());
};

describe('worked solutions', () => {
  for (const kind of TUTOR_KINDS.filter((k) => k !== 'table'))
    it(`${kind}: every generated problem is solved, each line accepted, the last one finished`, () => {
      for (const level of LEVELS)
        for (let i = 0; i < 150; i++) {
          const p = makeProblem(kind, level, String(i));
          const steps = solutionFrom(p, p.lines);
          expect(steps.length, `${p.lines}`).toBeGreaterThan(0);
          expect(steps.length).toBeLessThan(25);
          let at = p.lines;
          steps.forEach((s, j) => {
            const v = checkStep(p, at, s.lines);
            expect(v, `${at} → ${s.lines}`).toEqual({ state: 'accepted', done: j === steps.length - 1 });
            for (const l of s.lines) expect(lineTex(kind, l), l).toBeTruthy();
            at = s.lines;
          });
          expect(nextStep(p, at)).toBeNull();
        }
    });
  it('the final line is right by another route', () => {
    for (const level of LEVELS)
      for (let i = 0; i < 60; i++) {
        const a = makeProblem('arithmetic', level, `r${i}`);
        const end = solutionFrom(a, a.lines).at(-1)!.lines[0];
        expect(numeric(end)).toBeCloseTo(numeric(a.lines[0]), 9);
        for (const kind of ['equation', 'system'] as const) {
          const p = makeProblem(kind, level, `r${i}`);
          const env: Record<string, number> = {};
          for (const l of solutionFrom(p, p.lines).at(-1)!.lines) {
            const [v, x] = l.split(' = ');
            env[v] = numeric(x);
          }
          for (const l of p.lines) {
            const [left, right] = l.split('=');
            expect(numeric(left, env), l).toBeCloseTo(numeric(right, env), 9);
          }
        }
      }
  });
  it('the Boolean reductions hold line by line and end shorter than they start', () => {
    for (const [, start, steps] of reductionLevels) {
      const vars = boolVars(parseBool(start));
      let prev = start;
      for (const [, line] of steps) {
        for (let r = 0; r < 2 ** vars.length; r++) {
          const env = Object.fromEntries(vars.map((v, k) => [v, (r >> k) & 1]));
          expect(evalBool(parseBool(line), env), `${prev} → ${line}`).toBe(evalBool(parseBool(prev), env));
        }
        prev = line;
      }
      const size = (s: string) => literals(parseBool(s)) + negations(parseBool(s));
      expect(size(prev)).toBeLessThan(size(start));
    }
  });
});

describe('equivalent lines are accepted, whatever their form', () => {
  const ok: [TutorKind, string | string[], string | string[]][] = [
    ['arithmetic', '2 + 3 * 4', '2 + 12'],
    ['arithmetic', '2 + 3 * 4', '12 + 2'],
    ['arithmetic', '1/2 + 1/3', '3/6 + 2/6'],
    ['arithmetic', '6/4', '3/2'],
    ['equation', '3x + 5 = 20', '3x = 15'],
    ['equation', '3x + 5 = 20', '20 = 5 + 3x'],
    ['equation', '3x + 5 = 20', 'x + 5/3 = 20/3'],
    ['equation', '2(x - 1) = 4x + 6', 'x = -4'],
    ['system', ['x + y = 5', 'x - y = 1'], ['x + y = 5', '2x = 6']],
    ['system', ['x + y = 5', 'x - y = 1'], ['y = 2', 'x = 3']],
    ['boolean', 'A & (A | B)', 'A'],
    ['boolean', '!(A & B)', "A' + B'"],
  ];
  it.each(ok)('%s: %s → %s', (kind, a, b) => expect(verdict(kind, a, b).state).toBe('accepted'));
  it('knows when the work is finished', () => {
    const done = (k: TutorKind, a: string | string[], b: string | string[]) => {
      const v = verdict(k, a, b);
      return v.state === 'accepted' && v.done;
    };
    expect(done('arithmetic', '6/4 + 0', '6/4')).toBe(false);
    expect(done('arithmetic', '6/4 + 0', '3/2')).toBe(true);
    expect(done('equation', '4x = 6', 'x = 6/4')).toBe(false);
    expect(done('equation', '4x = 6', '3/2 = x')).toBe(true);
    expect(done('system', ['x + y = 5', 'x - y = 1'], ['x = 3', 'x + y = 5'])).toBe(false);
  });
});

describe('wrong lines are refused with the reason', () => {
  const bad: [TutorKind, string | string[], string | string[], string][] = [
    ['arithmetic', '2 + 3 * 4', '20', 'precedence'],
    ['arithmetic', '3 - 8', '5', 'sign'],
    ['arithmetic', '1/2 + 1/3', '2/5', 'value'],
    ['equation', '3x + 5 = 20', '3x = 25', 'opposite'],
    ['equation', '3x + 5 = 20', '3x = 20', 'only.left'],
    ['equation', '3x = 15', 'x = 15', 'only.left'],
    ['equation', '3x + 5 = 20', '6x + 10 = 60', 'factors'],
    ['equation', '3x + 5 = 20', '5 = 5', 'lostX'],
    ['equation', '3x + 5 = 20', '2x + 4 = 10', 'changes'],
    ['system', ['x + y = 5', 'x - y = 1'], ['x + y = 5', '2x = 4'], 'notFollowing'],
    ['system', ['x + y = 5', 'x - y = 1'], ['x + y = 5', '2x + 2y = 10'], 'lostEquation'],
    ['boolean', 'A | B', 'A & B', 'differs'],
    ['boolean', '!(A | B)', '!A | !B', 'differs'],
  ];
  it.each(bad)('%s: %s → %s is %s', (kind, a, b, why) => {
    const v = verdict(kind, a, b);
    expect(v.state).toBe('wrong');
    expect(code(v)).toBe(why);
  });
  it('a perturbed worked line is never accepted', () => {
    let n = 0;
    for (const kind of ['arithmetic', 'equation', 'system'] as const)
      for (const level of LEVELS)
        for (let i = 0; i < 60; i++) {
          const p = makeProblem(kind, level, `p${i}`);
          let at = p.lines;
          for (const s of solutionFrom(p, p.lines)) {
            const before = at;
            // the last number of the last line, one larger
            const lines = s.lines.slice();
            lines[lines.length - 1] = lines.at(-1)!.replace(/(\d+)(?!.*\d)/, (d) => String(Number(d) + 1));
            at = s.lines;
            // a changed factor of 0 changes nothing
            if (kind === 'arithmetic' && Math.abs(numeric(lines[0]) - numeric(s.lines[0])) < 1e-9) continue;
            const v = checkStep(p, before, lines);
            expect(v.state, `${at} → ${lines}`).not.toBe('accepted');
            n++;
          }
        }
    expect(n).toBeGreaterThan(1000);
  });
});

describe('what it cannot decide is "not supported", never "wrong"', () => {
  const cases: [TutorKind, string | string[], string | string[]][] = [
    ['arithmetic', '2 + 3', 'five'],
    ['arithmetic', '2 + 3', 'sqrt(25)'],
    ['arithmetic', '2 + 3', '5/0'],
    ['equation', '3x + 5 = 20', 'x^2 = 25'],
    ['equation', '3x + 5 = 20', '3x + 5'],
    ['equation', '3x + 5 = 20', '15/x = 3'],
    ['system', ['x + y = 5', 'x - y = 1'], ['x y = 6', 'x - y = 1']],
    ['boolean', 'A | B', 'A | C'],
    ['boolean', 'A | B', 'A ? B'],
  ];
  it.each(cases)('%s: %s → %s', (kind, a, b) => expect(verdict(kind, a, b).state).toBe('unsupported'));
  it('an unchanged line is neither right nor wrong', () =>
    expect(verdict('equation', '3x + 5 = 20', '3x+5=20').state).toBe('same'));
  it('problems outside its scope are refused with a reason', () => {
    const why = (k: TutorKind, ...l: string[]) => (ownProblem(k, l) as { code?: string }).code;
    expect(why('equation', 'x^2 = 4')).toBe('equation');
    expect(why('equation', 'x + 1 = x + 2')).toBe('noSingle');
    expect(why('equation', 'x + 1 = x + 1')).toBe('noSingle');
    expect(why('arithmetic', '1/(2 - 2)')).toBe('undefined');
    expect(why('arithmetic', '7')).toBe('finished');
    expect(why('system', 'x + y = 1', '2x + 2y = 2')).toBe('noSingle');
    expect(why('boolean', 'prove that 1 = 1')).toBe('boolean');
  });
  it('a statement that grows too long when → and ↔ are written out is refused at once, not at the first step (D-90)', () => {
    const chain = (n: number, sign: string) => Array.from({ length: n }, (_, i) => 'ABCD'[i % 4]).join(sign);
    const seen = new Set<string>();
    for (const sign of ['->', '<->'])
      for (let n = 2; n <= 30; n++) {
        const p = ownProblem('boolean', [chain(n, sign)]);
        if ('code' in p) {
          expect(p.code, chain(n, sign)).toBe('long');
          seen.add('refused');
          continue;
        }
        seen.add('accepted');
        // what is accepted can be read back from its own line, so every next step can be checked
        expect(checkStep(p, p.lines, [p.lines[0]]).state, chain(n, sign)).toBe('same');
      }
    expect(seen).toEqual(new Set(['accepted', 'refused']));
  });
  it('a formula of the learner has checked steps but no worked solution', () => {
    const p = own('boolean', 'A | B & !B');
    expect(nextStep(p, p.lines)).toBeNull();
    expect(checkStep(p, p.lines, ['A'])).toEqual({ state: 'accepted', done: false });
  });
});

describe('truth tables', () => {
  it('asks for every part, inner parts first, and explains the first wrong row', () => {
    const { vars, rows, parts } = tableParts('(A | B) & !A');
    expect(vars).toEqual(['A', 'B']);
    expect(parts.map((p) => boolText(p))).toEqual(['A ∨ B', '¬A', '(A ∨ B) ∧ ¬A']);
    const right = rows.map((r) => evalBool(parts[2], r) as 0 | 1);
    expect(wrongRow(parts[2], rows, right)).toBeNull();
    expect(wrongRow(parts[2], rows, [0, 0, 0, 0])).toEqual({
      row: 1,
      code: 'row.and',
      p: { n: '2', a: 'A ∨ B', va: '1', b: '¬A', vb: '1' },
    });
  });
  it('generated tables have two or three variables', () => {
    for (const level of LEVELS)
      for (let i = 0; i < 20; i++) {
        const p: TutorProblem = makeProblem('table', level, String(i));
        expect(tableParts(p.lines[0]).vars.length).toBe(level === 3 ? 3 : 2);
      }
  });
});
