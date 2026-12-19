// Algevia 3.1 Release J (D-72): exact numbers in Q(i, √d), the safe answer parser and the answer forms.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Rat } from '../../src/core/rational.ts';
import { QN, isqrt, squarefree } from '../../src/core/qfield.ts';
import { ParseError, compareRational, evalExact, evalNumeric, parse } from '../../src/core/expr.ts';
import { assessField, formText, formTex, readForm, splitList, type Form } from '../../src/learning/forms.ts';

const close = (x: [number, number], y: [number, number]) =>
  Math.hypot(x[0] - y[0], x[1] - y[1]) <= 1e-9 * Math.max(1, Math.hypot(...y));
const SQUAREFREE = [1, 2, 3, 5, 6, 7, 10, 11, 13];
const rat = fc.tuple(fc.integer({ min: -40, max: 40 }), fc.integer({ min: 1, max: 12 })).map(([n, d]) => Rat.of(n, d));
const qn = fc.tuple(fc.constantFrom(...SQUAREFREE), rat, rat, rat, rat).map(([d, a, b, c, e]) => QN.of(a, b, d, c, e));

describe('squarefree and isqrt', () => {
  it('n = r²·s with s squarefree', () => {
    for (let n = 1n; n < 400n; n++) {
      const { s, r } = squarefree(n);
      expect(r * r * s).toBe(n);
      for (let p = 2n; p * p <= s; p++) expect(s % (p * p)).not.toBe(0n);
    }
  });
  it('isqrt is the floor of the square root', () => {
    for (let n = 0n; n < 2000n; n++) {
      const r = isqrt(n);
      expect(r * r <= n && (r + 1n) * (r + 1n) > n).toBe(true);
    }
  });
});

describe('QN: exact arithmetic in Q(i, √d)', () => {
  it('agrees with complex floating point for +, −, ×, ÷ (same field)', () => {
    fc.assert(
      fc.property(qn, qn, (x, y0) => {
        const y = QN.of(y0.a, y0.b, x.d, y0.c, y0.e); // same d
        const [xr, yr] = [x.toComplex(), y.toComplex()];
        expect(close(x.add(y)!.toComplex(), [xr[0] + yr[0], xr[1] + yr[1]])).toBe(true);
        expect(close(x.mul(y)!.toComplex(), [xr[0] * yr[0] - xr[1] * yr[1], xr[0] * yr[1] + xr[1] * yr[0]])).toBe(true);
        if (!y.isZero()) {
          const q = x.div(y)!;
          expect(q.mul(y)!.eq(x)).toBe(true); // exact: (x/y)·y = x
        }
      }),
      { numRuns: 300 },
    );
  });
  it('√ of rationals: exact and simplified; negatives give i', () => {
    expect(QN.sqrt(Rat.of(20)).toText()).toBe('2√5');
    expect(QN.sqrt(Rat.of(9, 4)).toText()).toBe('3/2');
    expect(QN.sqrt(Rat.of(-7)).toText()).toBe('√7 i');
    expect(QN.sqrt(Rat.of(-7)).toComplex()[1]).toBeCloseTo(Math.sqrt(7), 12);
    expect(QN.sqrt(Rat.of(-4)).eq(QN.of(0, 0, 1, 2))).toBe(true);
    expect(QN.sqrt(Rat.of(1, 8)).toText()).toBe('√2/4');
  });
  it('numbers with different surds are not combined (√2 + √3 is outside every Q(√d))', () => {
    expect(QN.sqrt(Rat.of(2)).add(QN.sqrt(Rat.of(3)))).toBeNull();
  });
  it('powers, including negative ones and i', () => {
    expect(QN.I.pow(2)!.eq(QN.rat(-1))).toBe(true);
    expect(QN.I.pow(-1)!.eq(QN.I.neg())).toBe(true);
    const phi = QN.of(Rat.of(1, 2), Rat.of(1, 2), 5); // golden ratio: φ² = φ + 1
    expect(phi.pow(2)!.eq(phi.add(QN.rat(1))!)).toBe(true);
    expect(QN.rat(0).pow(-1)).toBeNull();
  });
  it('text reads back to the same number (round trip through the parser)', () => {
    fc.assert(
      fc.property(qn, (x) => {
        const back = evalExact(parse(x.toText()));
        expect(back && back.eq(x)).toBe(true);
      }),
      { numRuns: 400 },
    );
  });
  it('JSON round trip and validation', () => {
    const x = QN.of(Rat.of(-3, 4), 2, 5, Rat.of(1, 3), 0);
    expect(QN.fromJSON(x.toJSON()).eq(x)).toBe(true);
    expect(() => QN.of(1, 1, 12)).toThrow(); // 12 is not squarefree
  });
  it('TeX of typical answers', () => {
    expect(QN.of(Rat.of(1, 2), Rat.of(3, 2), 5).tex()).toBe('\\frac{1 + 3\\sqrt{5}}{2}');
    expect(QN.of(-3, 0, 1, 2).tex()).toBe('-3 + 2i');
    expect(QN.of(0, 0, 7, 0, Rat.of(-1, 2)).tex()).toBe('-\\frac{\\sqrt{7}}{2}\\,i');
  });
});

describe('the answer parser (safe: never evaluates code)', () => {
  const v = (s: string) => evalExact(parse(s))!.toText();
  it('reads numbers, fractions, decimals, Arabic-Indic digits and Unicode signs', () => {
    expect(v('٣/٤')).toBe('3/4');
    expect(v('−0.75')).toBe('-3/4');
    expect(v('0٫5')).toBe('1/2');
    expect(v('12/8')).toBe('3/2');
  });
  it('reads radicals, i and implicit multiplication', () => {
    expect(v('3 - 2√5')).toBe('3 - 2√5');
    expect(v('3-2sqrt(5)')).toBe('3 - 2√5');
    expect(v('(6 - 4√5)/2')).toBe('3 - 2√5');
    expect(v('√20')).toBe('2√5');
    expect(v('2i')).toBe('2i');
    expect(v('1/2 + 3i')).toBe('1/2 + 3i');
    expect(v('(1+i)(1-i)')).toBe('2');
    expect(v('-i√7/2')).toBe(v('-(√7/2)i'));
    expect(v('2^-1')).toBe('1/2');
  });
  it('refuses anything outside the grammar', () => {
    for (const bad of [
      'alert(1)',
      'constructor',
      '__proto__',
      '1;2',
      'x=3',
      '2**3',
      '[1]',
      '"a"',
      '`a`',
      '1e5',
      ')',
      '2+',
      '',
      'sqrt 4',
      'log(1,2,3)',
      '9'.repeat(41),
      '('.repeat(50) + '1' + ')'.repeat(50),
      '1'.repeat(120) + '+' + '1'.repeat(120),
    ])
      expect(() => parse(bad), bad).toThrow(ParseError);
  });
  it('variables only where declared', () => {
    expect(() => parse('2x')).toThrow(ParseError);
    expect(() => parse('2x', ['x'])).not.toThrow();
    expect(() => parse('xy', ['x', 'y'])).not.toThrow();
    expect(() => parse('xz', ['x', 'y'])).toThrow(ParseError);
  });
  it('a variable, π or ln are not exact numbers', () => {
    expect(evalExact(parse('pi'))).toBeNull();
    expect(evalExact(parse('ln(2)'))).toBeNull();
    expect(evalNumeric(parse('ln(e)'))[0]).toBeCloseTo(1, 12);
    expect(evalNumeric(parse('log(8, 2)'))[0]).toBeCloseTo(3, 12);
    expect(evalNumeric(parse('sqrt(-9)'))).toEqual([0, 3]);
  });
});

describe('rational functions: exact identity test', () => {
  const same = (a: string, b: string) => compareRational(parse(a, ['x']), parse(b, ['x']), 'x');
  it('equal rational functions are proved equal', () => {
    expect(same('(x+1)^2', 'x^2 + 2x + 1')).toBe('exact-equal');
    expect(same('(x^2-1)/(x-1)', 'x + 1')).toBe('exact-equal');
    expect(same('1/x + 1/(x+1)', '(2x+1)/(x(x+1))')).toBe('exact-equal');
    expect(same('3x^2 - 2x', 'x(3x - 2)')).toBe('exact-equal');
  });
  it('different ones are refused, even when they agree at several points', () => {
    expect(same('x^2', 'x')).toBe('exact-different');
    // agrees with x at 0, 1, 2, 3: (x)(x−1)(x−2)(x−3) + x
    expect(same('x(x-1)(x-2)(x-3) + x', 'x')).toBe('exact-different');
    expect(same('(x+1)^2', 'x^2 + 2x + 2')).toBe('exact-different');
  });
  it('not a rational function → no exact verdict', () => {
    expect(same('sin(x)', 'x')).toBeNull();
  });
});

describe('answer forms', () => {
  const num = (x: QN): Form => ({ t: 'num', ...x.toJSON() });
  const golden = num(QN.of(Rat.of(1, 2), Rat.of(1, 2), 5));
  it('reads stored forms strictly', () => {
    expect(readForm(golden)).toEqual(golden);
    expect(readForm({ t: 'num', d: 12, c: ['1', '1', '0', '0'] })).toBeNull(); // d not squarefree
    expect(readForm({ t: 'num', d: 5, c: ['1/0', '0', '0', '0'] })).toBeNull();
    expect(readForm({ t: 'num', d: 5, c: [1, 0, 0, 0] })).toBeNull();
    expect(readForm({ t: 'set', items: [] })).toBeNull();
    expect(readForm({ t: 'expr', v: 'alert(1)', vars: ['x'] })).toBeNull();
    expect(readForm({ t: 'approx', v: '1.5', tol: '0' })).toBeNull();
    expect(readForm({ t: 'eval', v: '1' })).toBeNull();
  });
  it('num: every equivalent way of writing the value is correct, other values are not', () => {
    for (const typed of ['(1+√5)/2', '1/2 + √5/2', '0.5 + 0.5√5', '(1 + sqrt(5))/2', '(2+2√5)/4', '(√20+2)/4'])
      expect(assessField(golden, typed), typed).toBe('correct');
    for (const typed of ['(1-√5)/2', '1.618', '(1+√3)/2', '(1+√5)/3'])
      expect(assessField(golden, typed), typed).toBe('incorrect');
    expect(assessField(golden, '1+')).toBe('malformed');
    // equal only by cancellation across fields: numeric rule
    expect(assessField(num(QN.rat(2)), '√3 - √3 + 2')).toBe('correct');
  });
  it('complex answers', () => {
    const z = num(QN.of(-3, 0, 1, 2)); // −3 + 2i
    for (const typed of ['-3+2i', '2i - 3', '-3 + i2', '(-6+4i)/2'])
      expect(assessField(z, typed), typed).toBe('correct');
    expect(assessField(z, '-3-2i')).toBe('incorrect');
  });
  it('approx: within the stated tolerance only', () => {
    const f: Form = { t: 'approx', v: '1.41421', tol: '0.00005' };
    expect(assessField(f, '1.4142')).toBe('correct');
    expect(assessField(f, '√2')).toBe('correct');
    expect(assessField(f, '1.4141')).toBe('incorrect');
  });
  it('set and multiset: order free, counts matter', () => {
    const roots: Form = { t: 'set', items: [num(QN.rat(2)), num(QN.rat(-3))] };
    for (const typed of ['{2, -3}', '-3, 2', '2؛ -3', '2، -3'])
      expect(assessField(roots, typed), typed).toBe('correct');
    expect(assessField(roots, '2')).toBe('incorrect');
    expect(assessField(roots, '2, 2')).toBe('incorrect');
    expect(assessField(roots, '2, -3, 2')).toBe('correct'); // {2, -3, 2} = {2, -3}
    expect(assessField({ t: 'set', items: [num(QN.rat(1))] }, '1, 1')).toBe('correct');
    expect(assessField(roots, '2, -3, 1')).toBe('incorrect');
    expect(assessField(roots, '2,')).toBe('malformed');
    const double: Form = { t: 'multiset', items: [num(QN.rat(1)), num(QN.rat(1))] };
    expect(assessField(double, '1, 1')).toBe('correct');
    expect(assessField(double, '1')).toBe('incorrect');
    const conj: Form = { t: 'set', items: [num(QN.of(1, 0, 1, 2)), num(QN.of(1, 0, 1, -2))] };
    expect(assessField(conj, '1 - 2i, 1 + 2i')).toBe('correct');
  });
  it('tuple: per item, in order', () => {
    const p: Form = { t: 'tuple', items: [num(QN.rat(3)), num(QN.rat(-1))] };
    expect(assessField(p, '3', 0)).toBe('correct');
    expect(assessField(p, '3', 1)).toBe('incorrect');
  });
  it('expr: exact for rational functions, numeric otherwise', () => {
    const d: Form = { t: 'expr', v: '6x - 2', vars: ['x'] };
    expect(assessField(d, '2(3x - 1)')).toBe('correct');
    expect(assessField(d, '6x - 1')).toBe('incorrect');
    expect(assessField(d, '6y - 2')).toBe('malformed');
    const tr: Form = { t: 'expr', v: '2sin(x)cos(x)', vars: ['x'] };
    expect(assessField(tr, 'sin(2x)')).toBe('correct');
    expect(assessField(tr, 'sin(x)')).toBe('incorrect');
  });
  it('display text reads back as correct; TeX is produced', () => {
    const forms: Form[] = [
      golden,
      num(QN.of(-3, 0, 1, 2)),
      { t: 'set', items: [num(QN.of(1, 1, 7)), num(QN.of(1, -1, 7))] },
      { t: 'expr', v: '3x^2 - 2x', vars: ['x'] },
    ];
    for (const f of forms) {
      expect(assessField(f, formText(f)[0])).toBe('correct');
      expect(formTex(f).length).toBeGreaterThan(0);
    }
  });
  it('splits lists only at top level', () => {
    expect(splitList('{sqrt(2), (1,2)}')).toEqual(['sqrt(2)', '(1,2)']);
  });
});
