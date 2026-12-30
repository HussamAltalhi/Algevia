// Laboratories and tools of batch math2 (Release W): statistics, probability, sets, calculator.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import katex from 'katex';
import { describe, expect, it, vi } from 'vitest';
import { evalExact, parse } from '../../src/core/expr.ts';
import { Rat } from '../../src/core/rational.ts';
import { Rng } from '../../src/core/rng.ts';
import { setEngine, setIndependent, member, type SetData } from '../../src/engines/math/m32/setops.ts';
import { statEngine, statIndependent, type StatData } from '../../src/engines/math/m32/statistics.ts';
import { calculate, copyText } from '../../src/labs/calculator.ts';
import { decimalOf, doubleOf, rootOf } from '../../src/labs/numbers.ts';
import { bayes, eventProb, leaves, urnTree, wholeParts } from '../../src/labs/chance.ts';
import { differ, exprTex, regionsOf, setExpr, solveSets, type SetExpr } from '../../src/labs/sets.ts';
import { binSums, dataList, drawSamples, measures, pointList, regression } from '../../src/labs/stats.ts';
import { HOLE, insertAt } from '../../src/labs/insert.ts';
import { MAX_HTML, MAX_NESTING, MAX_TEX, readTex, SNIPPETS } from '../../src/labs/latex.ts';
import { setSettings } from '../../src/settings/store.ts';
import { renderTex } from '../../src/ui/math.tsx';
import type { Panel } from '../../src/ui/labs/kit.tsx';
import latex, { inspect } from '../../src/ui/labs/items/latex-editor.tsx';
import probability from '../../src/ui/labs/items/probability.tsx';
import calc from '../../src/ui/labs/items/scientific-calculator.tsx';
import setOps from '../../src/ui/labs/items/set-operations.tsx';
import statCalc from '../../src/ui/labs/items/statistics-calculator.tsx';
import statistics from '../../src/ui/labs/items/statistics.tsx';
import { surdToNumber } from '../../src/viz/distributions.ts';
import type { Difficulty } from '../../src/core/types.ts';

// server rendering needs the settings without a subscription
vi.mock('../../src/settings/store.ts', async (original) => {
  const store = await original<typeof import('../../src/settings/store.ts')>();
  return { ...store, useSettings: () => store.getSettings() };
});

const ARABIC = /[\u0600-\u06ff]/;
const R = (n: number, d = 1) => Rat.of(n, d);
const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];

describe('statistics', () => {
  it('gives the values of the exercise engine C24', () => {
    const rng = new Rng('math2-stats');
    let seen = 0;
    for (let k = 0; k < 300; k++) {
      const draft = statEngine.generate(rng, { difficulty: LEVELS[k % 5] });
      if (!draft) continue;
      seen++;
      const d = draft.data as StatData;
      const xs = d.xs ?? d.values!.flatMap((x, i) => Array.from({ length: d.freqs![i] }, () => x));
      const m = measures(xs.map((x) => R(x)));
      const mine = { mean: m.mean, weightedMean: m.mean, median: m.median, pvariance: m.pvar, svariance: m.svar! };
      expect(mine[d.kind].toString()).toBe(statIndependent(d).toString());
    }
    expect(seen).toBeGreaterThan(250);
  });
  it('uses the quartiles of the lesson and names its outlier', () => {
    const m = measures([8, 3, 30, 5, 11, 6, 15, 9, 14].map((x) => R(x)));
    expect([m.q1, m.median, m.q3].map(String)).toEqual(['11/2', '9', '29/2']);
    expect(m.outliers.map(String)).toEqual(['30']);
    expect(m.modes).toEqual([]);
    expect(measures([R(4)]).svar).toBeNull();
  });
  it('takes roots exactly and in bounded time', () => {
    const rng = new Rng('math2-root');
    for (let k = 0; k < 300; k++) {
      const r = R(rng.int(0, 5000), rng.int(1, 300));
      const s = rootOf(r);
      expect(s.coef.mul(s.coef).mul(Rat.of(s.rad)).toString()).toBe(r.toString());
    }
    expect(rootOf(R(72)).coef.toString()).toBe('6');
  });
  it('fits the line of the lesson; the residuals add up to 0', () => {
    const p = pointList(2, 50)('2,12\n4,11\n6,14\n8,13\n10,15');
    if (!p.ok) throw new Error('points');
    const g = regression(p.value);
    expect([g.slope, g.intercept, g.r2].map(String)).toEqual(['2/5', '53/5', '16/25']);
    expect(g.residuals!.reduce((a, b) => a.add(b), Rat.ZERO).isZero()).toBe(true);
    expect(g.sse!.eq(g.syy.mul(Rat.ONE.sub(g.r2!)))).toBe(true);
    expect(
      regression([
        { x: R(1), y: R(2) },
        { x: R(1), y: R(5) },
      ]).slope,
    ).toBeNull();
  });
  it('draws the same samples again and decides coverage like the definition', () => {
    const pop = [2, 4, 9];
    const s = drawSamples(pop, 4, 2000, 7, 95);
    expect(drawSamples(pop, 4, 2000, 7, 95)).toEqual(s);
    const half = (1.96 * Math.sqrt(26 / 3)) / 2;
    s.sums.forEach((x, i) => expect(s.hit[i]).toBe(Math.abs(x / 4 - 5) <= half));
    const { bins } = binSums(s.sums, pop, 4);
    expect(bins.reduce((a, b) => a + b.count, 0)).toBe(2000);
  });
  it('refuses what it cannot read', () => {
    for (const x of ['', 'x', '1 '.repeat(5000), '1/0', '1/999999937 1/999999929'])
      expect(dataList(1, 200)(x).ok, x.slice(0, 20)).toBe(false);
    expect(dataList(1, 200)(Array.from({ length: 200 }, () => '12345.678').join(', ')).ok).toBe(true);
    expect(pointList(2, 50)('1 2 3\n4 5').ok).toBe(false);
  });
});

describe('probability', () => {
  it('Bayes: counts of a population give the same fractions', () => {
    const b = bayes(R(1, 100), R(9, 10), R(5, 100));
    expect(b.ppv!.toString()).toBe(R(90, 90 + 495).toString());
    expect(bayes(R(0), R(1), R(0)).ppv).toBeNull();
    const j = b.joint;
    expect(wholeParts([j.tp, j.fn, j.fp, j.tn], 1000).reduce((x, y) => x + y, 0)).toBe(1000);
  });
  it('urn: every path sum equals the count over all ordered draws', () => {
    const rng = new Rng('math2-urn');
    for (let k = 0; k < 60; k++) {
      const counts = [rng.int(1, 3), rng.int(0, 3), rng.int(1, 2)];
      const balls = counts.flatMap((c, i) => Array.from({ length: c }, () => i));
      const [stages, replace] = [rng.int(2, 3), rng.bool()];
      if (!replace && balls.length < stages) continue;
      let draws: number[][] = [[]];
      for (let s = 0; s < stages; s++)
        draws = draws.flatMap((d) => balls.flatMap((_, i) => (replace || !d.includes(i) ? [[...d, i]] : [])));
      const tree = urnTree(counts, stages, replace);
      expect(
        leaves(tree)
          .reduce((a, b) => a.add(b.path), Rat.ZERO)
          .eq(1),
      ).toBe(true);
      const good = draws.filter((d) => d.filter((i) => balls[i] === 0).length === 1).length;
      expect(eventProb(tree, { k: 'exactly', colour: 0, m: 1 }).toString()).toBe(R(good, draws.length).toString());
    }
  });
});

const read = (s: string): SetExpr => {
  const r = setExpr(s);
  if (!r.ok) throw new Error(`${s}: ${JSON.stringify(r.problem)}`);
  return r.value;
};
describe('sets', () => {
  it('gives the results of the exercise engine C34, also when its notation is typed', () => {
    const rng = new Rng('math2-sets');
    let seen = 0;
    for (let k = 0; k < 400; k++) {
      const d = setEngine.generate(rng, { difficulty: LEVELS[k % 5] })?.data as SetData | undefined;
      if (!d?.expr) continue;
      seen++;
      const typed = exprTex(d.expr)
        .replace(/\\cup/g, 'union')
        .replace(/\\cap/g, '&')
        .replace(/\\setminus/g, '\\')
        .replace(/\\triangle/g, 'xor');
      const e = read(typed);
      expect(e).toEqual(d.expr);
      const s = (xs?: number[]) => (xs ?? []).map(String);
      const U = d.u === undefined ? null : Array.from({ length: d.u }, (_, i) => String(i + 1));
      expect(solveSets(e, { A: s(d.A), B: s(d.B), C: s(d.C), U }).result).toEqual(setIndependent(d).map(String));
    }
    expect(seen).toBeGreaterThan(250);
  });
  it('knows the regions and the laws', () => {
    const e = read("(A | B)' xor C - A");
    const inRegion = (r: number) => member(e, 1, { A: r & 1 ? [1] : [], B: r & 2 ? [1] : [], C: r & 4 ? [1] : [] });
    expect(regionsOf(e)).toEqual([0, 1, 2, 3, 4, 5, 6, 7].filter(inRegion));
    expect(differ(read('not (A union B)'), read("A' ∩ B^c"))).toEqual([]);
    expect(differ(read('A \\ (B \\ C)'), read('(A \\ B) \\ C'))).toEqual([5, 7]);
  });
  it('explains input that it cannot read', () => {
    for (const x of ['', 'A ∪', 'A B', '(A', 'A)', '∪ A', 'D', '('.repeat(150), 'A'.repeat(10000), '<b>'])
      expect(setExpr(x).ok, x.slice(0, 20)).toBe(false);
  });
});

describe('calculator', () => {
  const exact = (x: string, unit: 'deg' | 'rad' = 'rad') => {
    const r = calculate(x, unit);
    return r.ok ? (r.value.exact?.text ?? null) : 'error';
  };
  it('equals evalExact wherever that has a value', () => {
    const rng = new Rng('math2-calc');
    const make = (d: number): string => {
      if (!d) return rng.pick(['1', '2/3', '0.5', 'sqrt(2)', 'sqrt(8)', 'i', '7']);
      const op = rng.pick(['+', '-', '*', '/', '^']);
      return op === '^' ? `(${make(d - 1)})^${rng.int(0, 4)}` : `(${make(d - 1)})${op}(${make(d - 1)})`;
    };
    let seen = 0;
    for (let k = 0; k < 400; k++) {
      const text = make(rng.int(1, 3));
      if (text.length > 200) continue;
      const want = evalExact(parse(text));
      if (!want) continue;
      seen++;
      expect(exact(text), text).toBe(want.toText());
    }
    expect(seen).toBeGreaterThan(200);
  });
  it('adds special angles, logarithms, factorials and nCr', () => {
    expect([exact('sin(30)', 'deg'), exact('cos(pi/3)'), exact('log(8,4)'), exact('ln(e^3)')]).toEqual([
      '1/2',
      '1/2',
      '3/2',
      '3',
    ]);
    expect([exact('5!'), exact('nCr(5,2)'), exact('3!!'), exact('8^(2/3)')]).toEqual(['120', '10', '720', '4']);
    expect(exact('sqrt(2)+sqrt(3)')).toBeNull();
  });
  it('explains undefined results and never throws', () => {
    for (const x of ['1/0', '1/sin(pi)', 'ln(-2)', 'tan(pi/2)', '9^9^9', 'exp(-1000)', '0^-1', '(-8)^(1/3)']) {
      const r = calculate(x, 'rad');
      expect(!r.ok && r.undefined, x).toBe(true);
    }
    for (const x of ['', '('.repeat(200), '!'.repeat(200), 'x'.repeat(10000), '2e5', '1 000', 'مرحبا', '<script>'])
      expect(calculate(x, 'rad').ok, x.slice(0, 20)).toBe(false);
  });
});

describe('digits of the calculator', () => {
  const shown = (x: string, unit: 'deg' | 'rad' = 'rad') => {
    const r = calculate(x, unit);
    if (!r.ok) return r.undefined && 'say' in r.problem ? r.problem.say.en.slice(0, 15) : 'error';
    return `${r.value.exact ? '=' : ''}${r.value.decimal?.tex}${r.value.remarks.includes('precision') ? ' !' : ''}`;
  };
  // references from mpmath with 50 digits
  it.each([
    ['(1+1/10^12)^(10^12)', '2.72 !'], // 2.71828182845768…; plain floating point gives 2.7185…
    ['pi - 3.1415926', '5.35898 \\cdot 10^{-8} !'], // 5.3589793238…e-8
    ['tan(89.999999)', '57295779.51', 'deg'], // 57295779.5130…
    ['ln((sqrt(2)-1)^63)', '-55.52653598'], // -55.5265359785…
    ['ln(10^400)', '921.0340372'],
    ['ln(10^-400)', '-921.0340372'],
    ['log(0.5/10^320)', '-320.30103'],
    ['12!^2 * ln(2)', '1.590374447 \\cdot 10^{17}'], // 1.5903744471…e17: no zeros in place of unknown digits
    ['sin(10^20)', '-0.6452512853'],
    // the square of these divisors is no longer a full double
    ['1/(sqrt(6/10^320)*pi)', '1.299494669 \\cdot 10^{159}'],
    ['1/(ln(2)*10^200)', '1.442695041 \\cdot 10^{-200}'],
    ['ln(2)*10^300/(ln(3)*10^299)', '6.309297536'],
  ] as [string, string, 'deg'?][])('%s', (x, want, unit) => {
    expect(shown(x, unit)).toBe(want);
  });
  it('gives no digits that rounding has made up', () => {
    for (const x of [
      'sqrt(2)*sqrt(3)-sqrt(6)',
      '1/(sqrt(2)*sqrt(3)-sqrt(6))',
      '(sqrt(2)+sqrt(3))^2-5-2sqrt(6)',
      'ln(2)-ln(2)',
    ])
      expect(shown(x), x).toBe('Rounding errors');
    for (const x of ['pi/10^400', 'e^(-1000)', 'tan(1/10^640)', 'ln(2)*10^-320'])
      expect(shown(x), x).toBe('A value in this');
    expect(shown('10^i')).toBe('Exponents that ');
  });
  it('takes the sign of an absolute value from the exact number', () => {
    for (const x of ['(1-sqrt(2))^63', '(sqrt(2)-1)^63', '-(10^-400)']) {
      const [a, b] = [`abs(${x})`, x.startsWith('(1') || x.startsWith('-') ? `-(${x})` : x].map((t) =>
        calculate(t, 'rad'),
      );
      expect(a.ok && b.ok && a.value.exact!.text === b.value.exact!.text, x).toBe(true);
    }
  });
  it('writes numbers as they were typed and copies what it reads back', () => {
    const calc = (x: string) => {
      const r = calculate(x, 'rad');
      if (!r.ok) throw new Error(x);
      return r.value;
    };
    expect(calc('0.1 + 12.50').tex).toBe('0.1 + 12.5');
    expect(calculate('1.5.2', 'rad').ok).toBe(false);
    expect(calculate('1.000.000', 'rad').ok).toBe(false);
    for (const x of ['ln(2)*10^20', 'ln(2)/10^20 + i*ln(3)*10^-20', '-pi/3', 'e^(2/3)', '(1+sqrt(5))/2 + 3i']) {
      const again = calc(copyText(calc(x)));
      expect(again.decimal!.tex, x).toBe(calc(x).decimal!.tex);
    }
  });
  it('converts fractions of every size', () => {
    expect(doubleOf(Rat.of(10n ** 310n, 4097n))).toBeCloseTo(2.44081034903588e306, -292);
    expect(doubleOf(Rat.of(-1, 3))).toBe(-1 / 3);
    expect([doubleOf(Rat.of(10n ** 400n)), doubleOf(Rat.of(1n, 10n ** 400n)), doubleOf(R(0))]).toEqual([
      Infinity,
      0,
      0,
    ]);
    expect(decimalOf(Rat.of(12345678901234567n, 2n)).text).toBe('6.17283945062 \\cdot 10^{15}');
  });
});

describe('regression against SymPy', () => {
  // computed with SymPy 1.x by minimising the sum of squares: slope, intercept, r², sum of squared residuals, r
  const cases: [string, string[], number][] = [
    ['1,2\n2,3\n3,5\n4,4\n5,7\n6,8', ['41/35', '11/15', '5043/5635', '296/105'], 0.946013913616491],
    ['1,3\n2,2\n3,3\n2,4\n1,2\n12,11', ['141/179', '757/537', '59643/63187', '1772/537'], 0.971551601125725],
    ['-3,9\n-2,4\n-1,1\n0,0\n1,1\n2,4\n3,9', ['0', '4', '0', '84'], 0],
    [
      '1/2,-3/4\n5/3,2\n-7/2,13/5\n4,-1/6',
      ['-667/2124', '144031/127440', '22244450/60854193', '38609743/7646400'],
      -0.604596435397858,
    ],
    ['0,10\n1,7\n3,5\n8,-6', ['-37/19', '187/19', '1369/1387', '36/19'], -0.993489985050951],
  ];
  it.each(cases)('%j', (text, want, r) => {
    const p = pointList(2, 50)(text);
    if (!p.ok) throw new Error('points');
    const g = regression(p.value);
    expect([g.slope, g.intercept, g.r2, g.sse].map(String)).toEqual(want);
    expect(Math.sign(g.sxy.sign()) * surdToNumber(rootOf(g.r2!))).toBeCloseTo(r, 12);
  });
});

describe('LaTeX editor', () => {
  const reads = (tex: string) => readTex(tex).ok;
  it('refuses own macros, among them bombs within the limits of KaTeX', () => {
    for (const x of [
      '\\def\\a{\\a\\a}\\a',
      '\\def\\a{xxxx}' + '\\a'.repeat(250),
      '\\gdef\\a{x}\\a',
      '\\newcommand{\\a}{\\a\\a}\\a',
      '\\renewcommand\\frac{x}',
      '\\let\\a=\\b',
      '\\global\\let\\a\\b',
      'x'.repeat(MAX_TEX + 1),
      '',
      '   ',
    ])
      expect(reads(x), x.slice(0, 30)).toBe(false);
    expect(reads('\\def\\arraystretch{1.3} x')).toBe(true);
    expect(reads('\\delta \\left( x \\right) \\leftarrow')).toBe(true);
  });
  it('makes no link, image, script or attribute out of hostile source', () => {
    for (const x of [
      '\\href{javascript:alert(1)}{x}',
      '\\url{https://example.org}',
      '\\includegraphics{https://example.org/a.png}',
      '\\htmlClass{evil}{x}',
      '\\htmlId{evil}{x}',
      '\\htmlStyle{position:fixed}{x}',
      '\\htmlData{evil=1}{x}',
      '\\text{<script>alert(1)</script><img src=x onerror=alert(1)>}',
      '\\unknowncommand{x}',
      '"onmouseover="alert(1)',
    ])
      for (const display of [true, false]) {
        const html = renderTex(x, display);
        expect(html, x).not.toMatch(
          /<(?:a|img|script|iframe)\b|\son\w+="|position:fixed|(?:class|id)="[^"]*evil|data-evil/,
        );
        const { problem } = inspect(x, display);
        expect(!!problem, x).toBe(!/^\\text|^"/.test(x));
      }
  });
  it('explains errors in both languages', () => {
    const wrong = [
      '\\frac{1',
      '}',
      'x^2^3',
      'x_1_2',
      'a & b',
      '\\left( x',
      '\\begin{nothing}x\\end{nothing}',
      '\\sqrt',
      '#',
    ];
    for (const x of wrong) {
      const { show, problem } = inspect(x, true);
      expect(show, x).toBe(false);
      if (!problem || !('say' in problem)) throw new Error(`${x}: no message`);
      expect(problem.say.en).not.toContain('KaTeX');
      expect(problem.say.ar, x).toMatch(ARABIC);
    }
  });
  // The time depends on the machine; the number of parts does not. A bomb within the limits of KaTeX shows that
  // the measure notices one.
  it('keeps the work small for every source it accepts', () => {
    const nodes = (x: unknown): number =>
      x && typeof x === 'object'
        ? Object.entries(x).reduce((n, [k, y]) => n + (k === 'loc' ? 0 : nodes(y)), 'type' in x ? 1 : 0)
        : 0;
    const { __parse: tree } = katex as unknown as { __parse: (tex: string, o: object) => unknown };
    /** parts of the formula for each typed sign */
    const work = (tex: string) =>
      nodes(tree(tex, { displayMode: true, maxExpand: 500, strict: 'ignore' })) / tex.length;
    const LIMIT = 8;
    const bomb = `\\def\\a{${'x'.repeat(200)}}${'\\a'.repeat(30)}`;
    expect(work(bomb)).toBeGreaterThan(2 * LIMIT);
    expect(reads(bomb)).toBe(false);
    const wide = ['\\begin{matrix}' + '&'.repeat(970) + '\\end{matrix}', '\\KaTeX '.repeat(142)];
    for (const x of wide) {
      expect(reads(x)).toBe(true);
      expect(work(x), x.slice(0, 20)).toBeLessThan(LIMIT);
      const { show, problem } = inspect(x, true);
      expect([show, !!problem], x.slice(0, 20)).toEqual([false, true]);
    }
    const deep = (open: string, close: string, k: number) => open.repeat(k) + 'x' + close.repeat(k);
    for (const [open, close] of [
      ['{', '}'],
      ['\\sqrt{', '}'],
      ['\\frac{1}{', '}'],
      ['\\left(', '\\right)'],
      ['x^{', '}'],
      ['\\hat{', '}^2'],
      ['\\mathchoice{x}{x}{x}{', '}'],
    ]) {
      expect(reads(deep(open, close, MAX_NESTING + 1)), open).toBe(false);
      const x = deep(open, close, MAX_NESTING);
      expect(reads(x), open).toBe(true);
      expect(work(x), open).toBeLessThan(LIMIT);
      expect(renderTex(x, true).length, open).toBeLessThan(MAX_HTML);
    }
    expect(reads('\\{'.repeat(60))).toBe(true);
    // a long formula of the usual kind stays far from the limits
    for (const x of ['x_1^2 + '.repeat(120), `\\begin{pmatrix}${'1&2&3&4&5&6&7&8\\\\'.repeat(50)}\\end{pmatrix}`])
      expect(inspect(x + 'y', true)).toEqual({ show: true, problem: null });
    for (const x of ['\\rule{999999em}{999999em}', 'x^'.repeat(490)])
      expect(renderTex(x, true).length).toBeLessThan(MAX_HTML);
  });
  it('renders every snippet, empty or filled, and puts it at the cursor', () => {
    for (const s of SNIPPETS.flatMap((g) => g.items)) {
      expect(inspect(s.show, false).problem, s.show).toBeNull();
      const tex = 'x' + s.put.replaceAll(HOLE, 'a');
      expect(readTex(tex).ok && inspect(tex, true).problem, tex).toBeNull();
    }
    expect(insertAt('a+b', 2, 3, '\\frac{▢}{▢}')).toEqual({ text: 'a+\\frac{b}{}', at: 11 });
    expect(insertAt('ab', 1, 1, '\\frac{▢}{▢}')).toEqual({ text: 'a\\frac{}{}b', at: 7 });
    expect(insertAt('', 5, 9, '\\pi ')).toEqual({ text: '\\pi ', at: 4 });
    expect(insertAt('$&', 0, 2, '{▢}').text).toBe('{$&}');
  });
});

describe('views', () => {
  const items = { calc, latex, probability, setOps, statCalc, statistics } as Record<string, Panel[]>;
  const texts = (x: unknown): { en: string; ar: string }[] =>
    x && typeof x === 'object'
      ? 'en' in x && 'ar' in x
        ? [x as { en: string; ar: string }]
        : Object.values(x).flatMap(texts)
      : [];
  /** signs of a value that was never calculated or a text that was never filled in */
  const WRONG = /NaN|>undefined|undefined<|"undefined|Infinity<|katex-error|#cc0000|[ >]\{\w\}/;
  it.each(['ar', 'en'] as const)('draw every panel and example in %s', (language) => {
    setSettings({ language });
    for (const [name, panels] of Object.entries(items))
      for (const p of panels) {
        for (const b of texts([p.title, p.how, p.exact, p.presets.map((x) => x.title)])) {
          expect(b.ar, b.en).toMatch(ARABIC);
          expect(b.en).not.toMatch(ARABIC);
        }
        for (const x of p.presets) {
          const html = renderToStaticMarkup(createElement(p.View, { start: x.start }));
          const at = `${name} ${p.id} ${x.title.en}`;
          expect(html.length, at).toBeGreaterThan(500);
          expect(WRONG.exec(html)?.[0], at).toBeUndefined();
          expect(html, at).not.toContain('data-testid="fix-input"');
        }
      }
  });
  it('name outliers, rounded people and the meaning of the confidence level', () => {
    setSettings({ language: 'en' });
    const draw = (panels: Panel[], id: string, start: unknown) =>
      renderToStaticMarkup(createElement(panels.find((p) => p.id === id)!.View, { start: start as never }));
    const part = (html: string, id: string) => html.split(`data-testid="${id}"`)[1].split('data-testid')[0];
    expect(part(draw(statCalc, 'data', '8 3 30 5 11 6 15 9 14'), 'm-outliers')).toContain('>30<');
    expect(part(draw(statCalc, 'data', '1 2 3 4'), 'm-outliers')).toContain('None by this rule');
    const people = draw(probability, 'bayes', { prior: '1/100', sens: '9/10', fpr: '5/100' }).split('bayes-table')[1];
    expect([people.includes('>9<'), people.includes('>≈ 50<'), people.includes('>≈ 940<')]).toEqual([true, true, true]);
    expect(draw(statistics, 'sampling', { pop: '1 2 3', n: 5, count: '100' })).toContain('success rate of the method');
  });
  it('survive hostile and extreme input in every field', () => {
    setSettings({ language: 'en' });
    const draw = (panels: Panel[], id: string, start: unknown) =>
      renderToStaticMarkup(createElement(panels.find((p) => p.id === id)!.View, { start: start as never }));
    const bad = [
      '',
      ' ',
      ',',
      '0',
      '-',
      '1/0',
      '9'.repeat(900),
      '('.repeat(150),
      '<img src=x>',
      '__proto__',
      '\u202e1',
      'م',
    ];
    for (const x of [...bad, '1 '.repeat(500), '7 7', '-100 100 0', '1,1;1,1', '0,0;1e9,1', '0,5\n1,5']) {
      const out = [
        draw(statistics, 'one-value', { text: x, i: 39, v: 0 }),
        draw(statistics, 'regression', x),
        draw(statistics, 'sampling', { pop: x, n: 50, count: '5000' }),
        draw(probability, 'bayes', { prior: x, sens: x, fpr: x }),
        draw(probability, 'bayes', { prior: '0', sens: x, fpr: '0' }),
        draw(probability, 'bayes', { prior: '1', sens: '1', fpr: x }),
        draw(setOps, 'calculate', { A: x, B: '1 2', C: '', U: '', e: "(A u B)'" }),
        draw(setOps, 'calculate', { A: '1', B: '2', C: '3', U: x, e: '∅' }),
        draw(setOps, 'calculate', { A: '1', B: '2', C: '3', U: '', e: x }),
        draw(setOps, 'equal', { l: x, r: 'U' }),
        draw(latex, 'editor', { tex: x, mode: 'display' }),
        draw(calc, 'calculator', { text: x, unit: 'deg' }),
      ];
      out.forEach((html, i) => {
        expect(/NaN|>undefined|undefined<|"undefined|<img/.exec(html)?.[0], `${i} ${x.slice(0, 20)}`).toBeUndefined();
      });
    }
    for (const counts of [
      [0, 0, 0],
      [1, 0, 0],
      [20, 20, 20],
    ])
      for (const replace of ['yes', 'no'])
        expect(WRONG.exec(draw(probability, 'tree', { counts, stages: '3', replace }))?.[0]).toBeUndefined();
  });
});
