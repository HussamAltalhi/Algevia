// The frame of the laboratories and tools (Algevia 4.0 Release W, D-86): registry, texts, input readers, elimination.
import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  add,
  det,
  equal,
  identity,
  inverse,
  mat,
  matVec,
  mul,
  rank,
  rref,
  scale,
  type Mat,
} from '../../src/core/matrix.ts';
import { Rat } from '../../src/core/rational.ts';
import { Rng } from '../../src/core/rng.ts';
import { ALL_CATEGORIES } from '../../src/engines/math/registry.ts';
import { LABS_STRINGS } from '../../src/i18n/labs.strings.ts';
import { detFrom, eliminate, opTex, solutionOf, type RowOp } from '../../src/labs/elimination.ts';
import { int, intList, latinDigits, rat, ratList, ratOf } from '../../src/labs/read.ts';
import { labHref, labOf, LABS } from '../../src/labs/registry.ts';
import { viewsOf } from '../../src/labs/views.ts';
import { refHref } from '../../src/learn/refs.ts';
import type { Panel } from '../../src/ui/labs/kit.tsx';
import manifest from '../../public/data/learn/manifest.json' with { type: 'json' };

const ARABIC = /[\u0600-\u06ff]/;

describe('registry of laboratories and tools', () => {
  const lessons = new Set(
    manifest.domains.flatMap((d) => d.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons.map((l) => l.id)))),
  );
  it('has one entry for every requirement B01–B15 and E01–E12', () => {
    const wanted = [
      ...Array.from({ length: 15 }, (_, i) => `B${String(i + 1).padStart(2, '0')}`),
      ...Array.from({ length: 12 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`),
    ];
    // and the page "Graphing & Visualisation" (D-67), a laboratory since Release AA
    expect(LABS.map((x) => x.req)).toEqual(['D-67', ...wanted]);
    expect(new Set(LABS.map((x) => x.id)).size).toBe(28);
  });
  it.each(LABS)('$id: code, texts in both languages, links that exist', (x) => {
    expect(existsSync(`src/ui/labs/items/${x.id}.tsx`)).toBe(true);
    for (const b of [x.title, x.goal]) {
      expect(b.en).not.toMatch(ARABIC);
      expect(b.ar).toMatch(ARABIC);
    }
    expect(x.lessons.length).toBeGreaterThan(0);
    expect(x.lessons.filter((l) => !lessons.has(l))).toEqual([]);
    expect(x.categories.filter((c) => !ALL_CATEGORIES.some((q) => q.id === c))).toEqual([]);
    expect(x.related.filter((r) => !labOf(r) || r === x.id)).toEqual([]);
    expect(labHref(x)).toBe(`#/${x.page ?? (x.kind === 'lab' ? 'labs' : 'tools')}?l=${x.id}`);
    // a lesson or a category opens the view that shows its subject, and the first view needs no name
    for (const [who, view] of Object.entries(x.at)) {
      expect([...x.lessons, ...x.categories], who).toContain(who);
      expect(
        viewsOf(x.id)
          .map((v) => v.id)
          .slice(1),
        who,
      ).toContain(view);
      expect(labHref(x, view)).toBe(`${labHref(x)}&p=${view}`);
    }
  });
  it('knows the views of every entry by the names their code gives them', async () => {
    const code = import.meta.glob<{ default: Panel[] }>('../../src/ui/labs/items/*.tsx');
    for (const x of LABS) {
      const panels = (await code[`../../src/ui/labs/items/${x.id}.tsx`]!()).default;
      expect(viewsOf(x.id), x.id).toEqual(panels.map((p) => ({ id: p.id, title: p.title })));
      for (const p of panels)
        expect(refHref({ type: 'lab', id: x.id, part: `${p.id}.2` })).toBe(`${labHref(x)}&p=${p.id}&x=2`);
    }
  });
  it('has no code file without an entry', () => {
    const files = readdirSync('src/ui/labs/items').map((f) => f.replace(/\.tsx$/, ''));
    expect(files.filter((f) => !labOf(f))).toEqual([]);
  });
  it('has the shared texts in both languages', () => {
    expect(Object.keys(LABS_STRINGS.en)).toEqual(Object.keys(LABS_STRINGS.ar));
    for (const v of Object.values(LABS_STRINGS.ar)) expect(v).toMatch(ARABIC);
  });
});

describe('reading input', () => {
  it('reads whole numbers, fractions and decimals exactly', () => {
    const s = (x: string) => ratOf(x)?.toString() ?? null;
    expect([s('3'), s('-6/8'), s('0.25'), s(' +7 '), s('-0.5'), s('٣'), s('−٢/٤'), s('١٫٥')]).toEqual([
      '3',
      '-3/4',
      '1/4',
      '7',
      '-1/2',
      '3',
      '-1/2',
      '3/2',
    ]);
  });
  it('refuses everything else', () => {
    for (const x of [
      '',
      ' ',
      '1/0',
      '1/',
      '/2',
      '1e5',
      '0x10',
      '1.2.3',
      '1/2/3',
      '--1',
      'NaN',
      'Infinity',
      'x',
      '1 2',
      '9'.repeat(16),
      '1.' + '1'.repeat(15),
    ])
      expect(ratOf(x), x).toBeNull();
    expect(ratOf('9'.repeat(100_000))).toBeNull();
  });
  it('says what to correct', () => {
    const key = (r: { ok: boolean; problem?: unknown }) => (r.ok ? 'ok' : (r.problem as { key: string }).key);
    expect(key(int(1, 5)(''))).toBe('labs.err.empty');
    expect(key(int(1, 5)('1.5'))).toBe('labs.err.int');
    expect(key(int(1, 5)('6'))).toBe('labs.err.range');
    expect(key(int(1, 5)('٥'))).toBe('ok');
    expect(key(rat(0, 1)('3/2'))).toBe('labs.err.range');
    expect(key(ratList(2, 3)('1'))).toBe('labs.err.count');
    expect(key(ratList(2, 3)('1, 2; 3 4'))).toBe('labs.err.count');
    expect(key(ratList(3, 3)('1 2'))).toBe('labs.err.countIs');
    expect(key(ratList(2, 3)('1، x'))).toBe('labs.err.item');
    expect(key(ratList(2, 3)('1 '.repeat(5000)))).toBe('labs.err.long');
    expect(key(intList(1, 3, 0, 9)('1 1/2'))).toBe('labs.err.int');
    expect(key(intList(1, 3, 0, 9)('1،2 ؛3'))).toBe('ok');
  });
  it('turns digits and signs of an Arabic keyboard into Latin ones', () => {
    expect(latinDigits('۱۲٣٫٥ − ٤')).toBe('123.5 - 4');
  });
});

// ---- elimination
const E = (n: number) => identity(n);
/** The elementary matrix of a row operation, written down independently of the module. */
function elementary(op: RowOp, n: number): Mat {
  const e = E(n);
  if (op.k === 'swap') [e[op.i], e[op.j]] = [e[op.j], e[op.i]];
  if (op.k === 'scale') e[op.i][op.i] = op.f;
  if (op.k === 'add') e[op.i][op.j] = op.f;
  return e;
}
const random = (rng: Rng, r: number, c: number): Mat =>
  Array.from({ length: r }, () => Array.from({ length: c }, () => Rat.of(rng.int(-4, 4), rng.int(1, 3))));

describe('elimination step by step', () => {
  it('every step is one elementary row operation, and the end is the reduced form of the engine', () => {
    const rng = new Rng('labs-elimination');
    for (let k = 0; k < 150; k++) {
      const a = random(rng, rng.int(1, 5), rng.int(1, 5));
      if (k % 3 === 0 && a.length > 1) a[a.length - 1] = a[0].map((x) => x.mul(2)); // dependent rows
      const e = eliminate(a, 'reduced');
      e.steps.slice(1).forEach((s, i) => expect(equal(mul(elementary(s.op, a.length), e.steps[i].m), s.m)).toBe(true));
      const want = rref(a);
      expect(equal(e.steps[e.steps.length - 1].m, want.m)).toBe(true);
      expect(e.pivots.map(([, c]) => c)).toEqual(want.pivots);
      const ech = eliminate(a, 'echelon');
      expect(ech.pivots).toHaveLength(rank(a));
      const last = ech.steps[ech.steps.length - 1].m;
      for (const [r, c] of ech.pivots) for (let i = r + 1; i < last.length; i++) expect(last[i][c].isZero()).toBe(true);
    }
  });
  it('gives the determinant and, beside the identity, the inverse', () => {
    const rng = new Rng('labs-det');
    for (let k = 0; k < 120; k++) {
      const n = rng.int(1, 4);
      const a = random(rng, n, n);
      if (k % 5 === 0) a[0] = a[n - 1].map((x) => x.mul(n > 1 ? 3 : 0));
      expect(detFrom(eliminate(a, 'echelon')).det.toString()).toBe(det(a).toString());
      const e = eliminate(
        a.map((r, i) => [...r, ...E(n)[i]]),
        'reduced',
        n,
      );
      const inv = inverse(a);
      expect(e.pivots.length === n).toBe(inv !== null);
      if (inv)
        expect(
          equal(
            e.steps[e.steps.length - 1].m.map((r) => r.slice(n)),
            inv,
          ),
        ).toBe(true);
    }
  });
  it('describes the solutions of a system correctly', () => {
    const rng = new Rng('labs-solution');
    const seen = new Set<string>();
    for (let k = 0; k < 300; k++) {
      const [r, n] = [rng.int(1, 4), rng.int(1, 4)];
      const a = random(rng, r, n);
      if (k % 2 && r > 1) a[r - 1] = a[0].map((x) => x.mul(2));
      const b = Array.from({ length: r }, () => Rat.of(rng.int(-3, 3)));
      const s = solutionOf(
        eliminate(
          a.map((q, i) => [...q, b[i]]),
          'reduced',
          n,
        ),
        n,
      );
      seen.add(s.k);
      const [ra, rb] = [rank(a), rank(a.map((q, i) => [...q, b[i]]))];
      expect(s.k).toBe(ra < rb ? 'none' : ra === n ? 'one' : 'many');
      if (s.k === 'none') continue;
      expect(matVec(a, s.x).map(String)).toEqual(b.map(String));
      if (s.k === 'many') {
        expect(s.dirs).toHaveLength(n - ra);
        for (const d of s.dirs) expect(matVec(a, d).every((x) => x.isZero())).toBe(true);
        expect(rank(s.dirs)).toBe(n - ra);
      }
    }
    expect([...seen].sort()).toEqual(['many', 'none', 'one']);
  });
  it('writes the operations as they are usually written', () => {
    expect(opTex({ k: 'swap', i: 0, j: 2 })).toBe('R_{1} \\leftrightarrow R_{3}');
    expect(opTex({ k: 'scale', i: 1, f: Rat.of(1, 2) })).toBe('R_{2} \\to \\left(\\frac{1}{2}\\right)R_{2}');
    expect(opTex({ k: 'add', i: 1, j: 0, f: Rat.of(-1) })).toBe('R_{2} \\to R_{2} - R_{1}');
    expect(opTex({ k: 'add', i: 1, j: 0, f: Rat.of(3) })).toBe('R_{2} \\to R_{2} + 3R_{1}');
  });
  it('leaves its input unchanged', () => {
    const a = mat([
      [0, 2],
      [3, 4],
    ]);
    eliminate(a, 'reduced');
    expect(
      equal(
        a,
        mat([
          [0, 2],
          [3, 4],
        ]),
      ),
    ).toBe(true);
    expect(
      equal(
        add(a, scale(-1, a)),
        mat([
          [0, 0],
          [0, 0],
        ]),
      ),
    ).toBe(true);
  });
});
