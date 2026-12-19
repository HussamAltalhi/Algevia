// Algevia 3.5 Release P (D-78): CS17 ER modelling — reading an entity–relationship schema and mapping it to
// relations by the standard seven-step algorithm (strong entities, weak entities, binary 1:1 and 1:N relationships by
// foreign key, M:N relationships by a new relation, multivalued attributes by a new relation).
// Notation (stated in every instruction): E(k, a, {m}) an entity type with its key k underlined and a multivalued
// attribute {m}; W(p, a) ⇐ O a weak entity type identified through its owner O (p, underlined, is its partial key);
// r: E (min,max) ↔ (min,max) F a binary relationship, (min,max) beside an entity type saying in how many instances of
// r each of its entities takes part (max 1 or N), [a] the relationship's own attributes.
// Levels and answer forms:
//   L1 cardinality    — each relationship to its cardinality ratio 1:1, 1:N, N:1, M:N (matching)
//      participation  — which entity types take part totally (multiple selection)
//   L2 tableCount     — the number of relations the mapping produces (integer)
//   L3 foreignKey     — each relationship to the relation that represents it (matching)
//   L4 primaryKey     — the primary key of one mapped relation (multiple selection of attributes)
//   L5 mappingTable   — every mapped relation: number of attributes, primary key, number of foreign-key attributes
//                       (table; num and token cells)
// Names come from five fixed scenarios (Latin identifiers, the same in both languages). The generator maps the schema
// relationship by relationship; verify() maps it again relation by relation (which relationships each entity's
// relation holds), simulates a maximal relationship set to read the ratio, and counts the relations by formula.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { mtt, value, type ChoiceOption } from '../common.ts';
import { listTex, matchAnswer, multiAnswer, tableAnswer, type TableCell } from '../forms.ts';

export interface ErEnt {
  n: string;
  k: string;
  a: string[];
  mv: string[];
}
export interface ErWeak {
  n: string;
  k: string;
  a: string[];
  o: string;
}
/** lm/rm: min then max of the left/right entity type: '01', '11', '0N' or '1N' */
export interface ErRel {
  n: string;
  l: string;
  r: string;
  lm: string;
  rm: string;
  a: string[];
}
export interface ErData {
  kind: 'cardinality' | 'participation' | 'tableCount' | 'foreignKey' | 'primaryKey' | 'mappingTable';
  ents: ErEnt[];
  weak: ErWeak[];
  rels: ErRel[];
  /** primaryKey: the relation asked about and the attributes shown */
  target?: string;
  opts?: string[];
}

// ---------------------------------------------------------------- scenarios
type Ratio = '11' | '1N' | 'N1' | 'MN';
interface Scenario {
  ents: [string, string, string[], string?][];
  weak: [string, string, string[], string][];
  rels: [string, string, string, Ratio[], string[]?][];
}
const SCENARIOS: Scenario[] = [
  {
    ents: [
      ['Student', 'sid', ['sname', 'year'], 'phone'],
      ['Course', 'cid', ['title', 'credits']],
      ['Teacher', 'tid', ['tname', 'office'], 'email'],
      ['Dept', 'did', ['dname', 'budget']],
      ['Room', 'rno', ['building', 'seats']],
    ],
    weak: [['Section', 'secno', ['term'], 'Course']],
    rels: [
      ['enrol', 'Student', 'Course', ['MN'], ['grade']],
      ['teaches', 'Teacher', 'Course', ['1N', 'MN']],
      ['memberOf', 'Teacher', 'Dept', ['N1']],
      ['heads', 'Teacher', 'Dept', ['11']],
      ['offers', 'Dept', 'Course', ['1N']],
      ['majors', 'Student', 'Dept', ['N1']],
      ['advises', 'Teacher', 'Student', ['1N', 'MN']],
      ['heldIn', 'Course', 'Room', ['N1', 'MN']],
    ],
  },
  {
    ents: [
      ['Employee', 'eid', ['ename', 'salary'], 'skill'],
      ['Dept', 'dno', ['dname'], 'location'],
      ['Project', 'pno', ['pname', 'budget']],
      ['Office', 'ono', ['floor', 'area']],
      ['Car', 'plate', ['model', 'color']],
    ],
    weak: [
      ['Dependent', 'depname', ['birth'], 'Employee'],
      ['Payslip', 'month', ['amount'], 'Employee'],
    ],
    rels: [
      ['worksIn', 'Employee', 'Dept', ['N1'], ['since']],
      ['manages', 'Employee', 'Dept', ['11'], ['start']],
      ['worksOn', 'Employee', 'Project', ['MN'], ['hours']],
      ['controls', 'Dept', 'Project', ['1N']],
      ['locatedIn', 'Dept', 'Office', ['11', 'N1']],
      ['drives', 'Employee', 'Car', ['11', '1N']],
      ['sitsIn', 'Employee', 'Office', ['N1']],
    ],
  },
  {
    ents: [
      ['Member', 'mid', ['mname', 'joined'], 'phone'],
      ['Book', 'isbn', ['title', 'year'], 'author'],
      ['Branch', 'bid', ['city', 'opens']],
      ['Publisher', 'pid', ['pname', 'country']],
    ],
    weak: [['Copy', 'copyno', ['shelf'], 'Book']],
    rels: [
      ['borrows', 'Member', 'Book', ['MN'], ['due']],
      ['publishes', 'Publisher', 'Book', ['1N']],
      ['registers', 'Branch', 'Member', ['1N']],
      ['stocks', 'Branch', 'Book', ['MN'], ['qty']],
      ['supplies', 'Publisher', 'Branch', ['MN', '1N']],
    ],
  },
  {
    ents: [
      ['Patient', 'pid', ['pname', 'born'], 'allergy'],
      ['Doctor', 'docid', ['docname', 'specialty'], 'degree'],
      ['Ward', 'wno', ['wname', 'beds']],
      ['Drug', 'code', ['drugname', 'price']],
    ],
    weak: [
      ['Visit', 'visitno', ['vdate'], 'Patient'],
      ['Bed', 'bedno', ['kind'], 'Ward'],
    ],
    rels: [
      ['treats', 'Doctor', 'Patient', ['MN', '1N']],
      ['admittedTo', 'Patient', 'Ward', ['N1'], ['since']],
      ['heads', 'Doctor', 'Ward', ['11']],
      ['prescribes', 'Doctor', 'Drug', ['MN'], ['dose']],
      ['worksIn', 'Doctor', 'Ward', ['N1']],
      ['stocks', 'Ward', 'Drug', ['MN'], ['qty']],
    ],
  },
  {
    ents: [
      ['Customer', 'custid', ['cname', 'city'], 'phone'],
      ['Invoice', 'ino', ['idate', 'total']],
      ['Product', 'pno', ['pname', 'price'], 'tag'],
      ['Supplier', 'sno', ['sname', 'country']],
      ['Store', 'stid', ['address', 'size']],
    ],
    weak: [
      ['Line', 'lineno', ['qty'], 'Invoice'],
      ['Review', 'revno', ['stars'], 'Product'],
    ],
    rels: [
      ['places', 'Customer', 'Invoice', ['1N']],
      ['contains', 'Invoice', 'Product', ['MN'], ['amount']],
      ['supplies', 'Supplier', 'Product', ['MN', '1N'], ['cost']],
      ['sells', 'Store', 'Product', ['MN'], ['stock']],
      ['prefers', 'Customer', 'Store', ['N1']],
      ['issues', 'Store', 'Invoice', ['1N']],
    ],
  },
];

const RATIOS: Ratio[] = ['11', '1N', 'N1', 'MN'];
export const RATIO_OPTS: ChoiceOption[] = [
  { tex: '1{:}1', text: '1:1' },
  { tex: '1{:}\\mathrm{N}', text: '1:N' },
  { tex: '\\mathrm{N}{:}1', text: 'N:1' },
  { tex: '\\mathrm{M}{:}\\mathrm{N}', text: 'M:N' },
];
/** the cardinality ratio left:right read from the two maxima: a left entity with many partners puts N on the right */
const ratioOf = (r: ErRel): Ratio =>
  r.lm[1] === '1' ? (r.rm[1] === '1' ? '11' : 'N1') : r.rm[1] === '1' ? '1N' : 'MN';

// ---------------------------------------------------------------- TeX
const maxTex = (s: string) => (s[1] === 'N' ? '\\mathrm{N}' : '1');
const mm = (s: string) => `(${s[0]},${maxTex(s)})`;
const mmText = (s: string) => `(${s[0]},${s[1]})`;
const relTex = (r: ErRel) =>
  `${mtt(r.n)}:\\ ${mtt(r.l)}\\,${mm(r.lm)}\\ \\leftrightarrow\\ ${mm(r.rm)}\\,${mtt(r.r)}${r.a.length ? `\\ [${r.a.map(mtt).join(',\\ ')}]` : ''}`;
const relText = (r: ErRel) =>
  `${r.n}: ${r.l} ${mmText(r.lm)} – ${mmText(r.rm)} ${r.r}${r.a.length ? ` [${r.a.join(', ')}]` : ''}`;
const entTex = (e: ErEnt) =>
  `${mtt(e.n)}(${[`\\underline{${mtt(e.k)}}`, ...e.a.map(mtt), ...e.mv.map((m) => `\\{${mtt(m)}\\}`)].join(',\\ ')})`;
const weakTex = (w: ErWeak) =>
  `${mtt(w.n)}(${[`\\underline{${mtt(w.k)}}`, ...w.a.map(mtt)].join(',\\ ')})\\ \\Leftarrow\\ ${mtt(w.o)}`;
const schemaTex = (d: ErData) =>
  `\\begin{array}{l}${[...d.ents.map(entTex), ...d.weak.map(weakTex), ...d.rels.map(relTex)].join(' \\\\ ')}\\end{array}`;
const plainOf = (d: ErData) =>
  [...d.ents.map((e) => e.n), ...d.weak.map((w) => `${w.n} ⇐ ${w.o}`), ...d.rels.map(relText)].join('; ');
const numTex = (items: ChoiceOption[]) =>
  `\\begin{array}{l}${items.map((o, i) => `${i + 1}.\\; ${o.tex}`).join(' \\\\ ')}\\end{array}`;

// ---------------------------------------------------------------- the mapping (relationship by relationship)
interface Attr {
  n: string;
  pk: boolean;
  fk: boolean;
}
interface Relation {
  name: string;
  rule: 'strong' | 'weak' | 'bridge' | 'multi';
  attrs: Attr[];
}
interface Mapping {
  relations: Relation[];
  /** for every relationship, the relation that represents it */
  holder: string[];
}
export function mapSchema(d: ErData): Mapping {
  const keyOf = new Map(d.ents.map((e) => [e.n, e.k]));
  const strong: Relation[] = d.ents.map((e) => ({
    name: e.n,
    rule: 'strong',
    attrs: [{ n: e.k, pk: true, fk: false }, ...e.a.map((n) => ({ n, pk: false, fk: false }))],
  }));
  const weak: Relation[] = d.weak.map((w) => ({
    name: w.n,
    rule: 'weak',
    attrs: [
      { n: keyOf.get(w.o)!, pk: true, fk: true },
      { n: w.k, pk: true, fk: false },
      ...w.a.map((n) => ({ n, pk: false, fk: false })),
    ],
  }));
  const bridges: Relation[] = [];
  const holder: string[] = [];
  for (const r of d.rels) {
    const ratio = ratioOf(r);
    if (ratio === 'MN') {
      bridges.push({
        name: r.n,
        rule: 'bridge',
        attrs: [
          { n: keyOf.get(r.l)!, pk: true, fk: true },
          { n: keyOf.get(r.r)!, pk: true, fk: true },
          ...r.a.map((n) => ({ n, pk: false, fk: false })),
        ],
      });
      holder.push(r.n);
      continue;
    }
    // the side whose entities have at most one partner holds the other side's key; for 1:1 the total side
    const inRight = ratio === '1N' || (ratio === '11' && r.rm[0] === '1');
    const [t, other] = inRight ? [r.r, r.l] : [r.l, r.r];
    strong
      .find((x) => x.name === t)!
      .attrs.push({ n: keyOf.get(other)!, pk: false, fk: true }, ...r.a.map((n) => ({ n, pk: false, fk: false })));
    holder.push(t);
  }
  const multi: Relation[] = d.ents.flatMap((e) =>
    e.mv.map((m) => ({
      name: `${e.n}_${m}`,
      rule: 'multi' as const,
      attrs: [
        { n: e.k, pk: true, fk: true },
        { n: m, pk: true, fk: false },
      ],
    })),
  );
  return { relations: [...strong, ...weak, ...bridges, ...multi], holder };
}
const attrTex = (a: Attr) => {
  const base = a.pk ? `\\underline{${mtt(a.n)}}` : mtt(a.n);
  return a.fk ? `${base}^{\\mathrm{FK}}` : base;
};
const relationTex = (r: Relation) => `${mtt(r.name.replace('_', '\\_'))}(${r.attrs.map(attrTex).join(',\\ ')})`;
const nameTex = (s: string) => mtt(s.replace('_', '\\_'));

// ---------------------------------------------------------------- generation
function pickSchema(
  rng: Rng,
  sizes: { ents: [number, number]; weak: [number, number]; rels: [number, number]; mv: [number, number] },
): ErData | null {
  const sc = rng.pick(SCENARIOS);
  const ne = Math.min(rng.int(...sizes.ents), sc.ents.length);
  const chosen = rng
    .shuffle(sc.ents.map((_, i) => i))
    .slice(0, ne)
    .sort((a, b) => a - b)
    .map((i) => sc.ents[i]);
  const names = new Set(chosen.map((e) => e[0]));
  // relationships between chosen entity types, at most one per pair
  const pairs = new Set<string>();
  const rels: ErRel[] = [];
  for (const [n, l, r, ratios, a] of rng.shuffle([...sc.rels])) {
    if (rels.length >= rng.int(...sizes.rels)) break;
    const pk = [l, r].sort().join('|');
    if (!names.has(l) || !names.has(r) || pairs.has(pk)) continue;
    pairs.add(pk);
    let ratio = rng.pick(ratios);
    let [L, R] = [l, r];
    if (rng.bool(0.5)) {
      [L, R] = [r, l];
      ratio = ratio === '1N' ? 'N1' : ratio === 'N1' ? '1N' : ratio;
    }
    const lmax = ratio === '1N' || ratio === 'MN' ? 'N' : '1';
    const rmax = ratio === 'N1' || ratio === 'MN' ? 'N' : '1';
    let lmin = rng.bool(0.5) ? '1' : '0';
    let rmin = rng.bool(0.5) ? '1' : '0';
    if (ratio === '11' && lmin === rmin) [lmin, rmin] = rng.bool(0.5) ? ['1', '0'] : ['0', '1'];
    rels.push({ n, l: L, r: R, lm: lmin + lmax, rm: rmin + rmax, a: a && rng.bool(0.7) ? [...a] : [] });
  }
  if (rels.length < sizes.rels[0]) return null;
  // keep the scenario's order of relationships
  const order = sc.rels.map((x) => x[0]);
  rels.sort((x, y) => order.indexOf(x.n) - order.indexOf(y.n));
  const weakPool = sc.weak.filter((w) => names.has(w[3]));
  const nw = Math.min(rng.int(...sizes.weak), weakPool.length);
  const weak = rng
    .shuffle([...weakPool])
    .slice(0, nw)
    .map(([n, k, a, o]) => ({ n, k, a: [...a], o }));
  weak.sort((x, y) => sc.weak.findIndex((w) => w[0] === x.n) - sc.weak.findIndex((w) => w[0] === y.n));
  const mvPool = chosen.filter((e) => e[3]).map((e) => e[0]);
  const mvPick = new Set(rng.shuffle([...mvPool]).slice(0, Math.min(rng.int(...sizes.mv), mvPool.length)));
  const ents = chosen.map(([n, k, a, m]) => ({ n, k, a: [...a], mv: m && mvPick.has(n) ? [m] : [] }));
  return { kind: 'tableCount', ents, weak, rels };
}

function draft(rng: Rng, opts: GenOptions): Draft | null {
  const L = opts.difficulty;
  let d: ErData | null;
  let answer;
  let steps: Step[];
  let q: string[];
  let plain: string;
  if (L === 1) {
    d = pickSchema(rng, { ents: [4, 5], weak: [0, 0], rels: [3, 4], mv: [0, 0] });
    if (!d) return null;
    const part = rng.bool(0.4);
    d = { ...d, kind: part ? 'participation' : 'cardinality', ents: [], weak: [] };
    const ratios = d.rels.map(ratioOf);
    if (new Set(ratios).size < 2) return null;
    plain = d.rels.map(relText).join('; ');
    if (!part) {
      const left = d.rels.map((r) => ({ tex: relTex(r), text: relText(r) }));
      const map = ratios.map((x) => RATIOS.indexOf(x));
      answer = matchAnswer(left, RATIO_OPTS, map);
      steps = d.rels.map((r) => ({
        k: 'er.ratio',
        tex: `${mtt(r.n)}:\\ \\max(${mtt(r.l)}) = ${maxTex(r.lm)},\\ \\max(${mtt(r.r)}) = ${maxTex(r.rm)} \\Rightarrow ${RATIO_OPTS[RATIOS.indexOf(ratioOf(r))].tex}`,
      }));
      q = [numTex(left), listTex(RATIO_OPTS)];
    } else {
      const pairs = d.rels.flatMap((r) => [
        [r.l, r.n, r.lm],
        [r.r, r.n, r.rm],
      ]);
      const options = pairs.map(([e, r]) => ({ tex: `(${mtt(e)},\\ ${mtt(r)})`, text: `(${e}, ${r})` }));
      const ks = pairs.flatMap((p, i) => (p[2][0] === '1' ? [i] : []));
      if (!ks.length || ks.length === pairs.length || new Set(options.map((o) => o.text)).size !== options.length)
        return null;
      answer = multiAnswer(options, ks);
      steps = pairs.map(([e, r, m]) => ({
        k: m[0] === '1' ? 'er.total' : 'er.partial',
        tex: `(${mtt(e)},\\ ${mtt(r)}):\\ \\min = ${m[0]}`,
      }));
      q = [`\\begin{array}{l}${d.rels.map(relTex).join(' \\\\ ')}\\end{array}`, listTex(options)];
    }
    steps.push({ k: 'result', tex: answer.latex });
  } else if (L === 2) {
    d = pickSchema(rng, { ents: [3, 5], weak: [0, 1], rels: [2, 4], mv: [0, 2] });
    if (!d) return null;
    const m = mapSchema(d);
    const nb = m.relations.filter((r) => r.rule === 'bridge').length;
    const extra = m.relations.length - d.ents.length;
    if (extra < 1 || (extra < 2 && rng.bool(0.5))) return null;
    if (nb === d.rels.length) return null; // at least one relationship absorbed by a foreign key
    answer = value(m.relations.length);
    steps = mappingSteps(d, m);
    const cnt = (rule: Relation['rule']) => m.relations.filter((r) => r.rule === rule).length;
    steps.push({
      k: 'result',
      tex: `${cnt('strong')} + ${cnt('weak')} + ${cnt('bridge')} + ${cnt('multi')} = ${m.relations.length}`,
    });
    q = [schemaTex(d)];
    plain = plainOf(d);
  } else if (L === 3) {
    d = pickSchema(rng, { ents: [3, 4], weak: [0, 0], rels: [3, 4], mv: [0, 1] });
    if (!d) return null;
    d.kind = 'foreignKey';
    const m = mapSchema(d);
    const bridges = m.relations.filter((r) => r.rule === 'bridge').length;
    if (bridges < 1 || bridges === d.rels.length) return null;
    const left = d.rels.map((r) => ({ tex: relTex(r), text: relText(r) }));
    const right = [...d.ents.map((e) => e.n), ...d.rels.map((r) => r.n)].map((n) => ({ tex: mtt(n), text: n }));
    if (right.length > 8 || new Set(right.map((o) => o.text)).size !== right.length) return null;
    const map = m.holder.map((h) => right.findIndex((o) => o.text === h));
    answer = matchAnswer(left, right, map);
    steps = d.rels.map((r, i) => holderStep(d!, m, r, i));
    steps.push({ k: 'result', tex: answer.latex });
    q = [schemaTex({ ...d, rels: [] }), numTex(left), listTex(right)];
    plain = d.rels.map(relText).join('; ');
  } else if (L === 4) {
    d = pickSchema(rng, { ents: [2, 4], weak: [0, 1], rels: [1, 3], mv: [0, 1] });
    if (!d) return null;
    d.kind = 'primaryKey';
    const m = mapSchema(d);
    const cands = m.relations.filter((r) => r.rule !== 'strong' || r.attrs.some((a) => a.fk));
    if (!cands.length) return null;
    const t = rng.pick(cands);
    const own = new Set(t.attrs.map((a) => a.n));
    const others = [...new Set(m.relations.flatMap((r) => r.attrs.map((a) => a.n)).filter((n) => !own.has(n)))];
    const k = Math.min(8 - t.attrs.length, rng.int(1, 3), others.length);
    if (k < 1 || (t.attrs.every((a) => a.pk) && k < 2)) return null;
    const shown = [...t.attrs.map((a) => a.n), ...rng.shuffle(others).slice(0, k)].sort();
    d.target = t.name;
    d.opts = shown;
    const options = shown.map((n) => ({ tex: mtt(n), text: n }));
    const pk = new Set(t.attrs.filter((a) => a.pk).map((a) => a.n));
    answer = multiAnswer(
      options,
      shown.flatMap((n, i) => (pk.has(n) ? [i] : [])),
    );
    steps = [
      targetStep(d, t),
      { k: 'er.pk', tex: `\\mathrm{PK}(${nameTex(t.name)}) = \\{${[...pk].map(mtt).join(',\\ ')}\\}` },
      { k: 'result', tex: answer.latex },
    ];
    q = [schemaTex(d), `\\mathrm{PK}(${nameTex(t.name)}) = \\;?`, listTex(options)];
    plain = `${plainOf(d)}; PK(${t.name}) = ?`;
  } else {
    d = pickSchema(rng, { ents: [3, 3], weak: [0, 1], rels: [2, 3], mv: [0, 1] });
    if (!d) return null;
    d.kind = 'mappingTable';
    const m = mapSchema(d);
    if (m.relations.length < 4 || m.relations.length > 8) return null;
    if (!m.relations.some((r) => r.rule !== 'strong')) return null;
    const t = mappingTableOf(m);
    answer = tableAnswer(t.cols, t.rows, t.cells, t.text);
    steps = mappingSteps(d, m);
    steps.push({ k: 'result', tex: answer.latex });
    q = [schemaTex(d), skeletonTex(t)];
    plain = plainOf(d);
  }
  return {
    subcategory: d.kind,
    difficulty: L as Difficulty,
    question: {
      latex: `\\begin{array}{c}${q.join(' \\\\[6pt] ')}\\end{array}`,
      plainText: plain,
      instructionKey: `q.er.${d.kind}`,
    },
    data: d,
    answer,
    solutionSteps: steps,
    canonical: `${d.kind}|${JSON.stringify(d)}`,
    handwritingCells: steps.length * 6,
  };
}

const COLS = ['\\#\\,\\mathrm{attr}', '\\mathrm{PK}', '\\#\\,\\mathrm{FK}'];
function mappingTableOf(m: Mapping) {
  const num = (x: number): TableCell => ({ a: { t: 'num', d: 1, c: [String(x), '0', '0', '0'] } });
  const text: string[] = [];
  const cells: TableCell[][] = m.relations.map((r) => {
    const pk = r.attrs.filter((a) => a.pk).map((a) => a.n);
    const nfk = r.attrs.filter((a) => a.fk).length;
    const row: TableCell[] = [num(r.attrs.length)];
    text.push(String(r.attrs.length));
    if (r.rule === 'strong') row.push({ g: mtt(pk[0]) });
    else {
      row.push({
        a: { t: 'tok', v: pk.join(','), ...(pk.length > 1 ? { alts: [[...pk].reverse().join(',')] } : {}) },
      });
      text.push(pk.join(','));
    }
    row.push(num(nfk));
    text.push(String(nfk));
    return row;
  });
  return { cols: COLS, rows: m.relations.map((r) => nameTex(r.name)), cells, text };
}
const skeletonTex = (t: ReturnType<typeof mappingTableOf>) =>
  `\\begin{array}{cccc}${[
    ['', ...t.cols].join(' & '),
    ...t.cells.map((row, i) => [t.rows[i], ...row.map((c) => ('g' in c ? c.g : '?'))].join(' & ')),
  ].join(' \\\\ ')}\\end{array}`;

function holderStep(d: ErData, m: Mapping, r: ErRel, i: number): Step {
  const h = m.holder[i];
  const rel = m.relations.find((x) => x.name === h)!;
  if (rel.rule === 'bridge') return { k: 'er.bridge', tex: relationTex(rel), p: { r: r.n } };
  const other = h === r.l ? r.r : r.l;
  const key = d.ents.find((e) => e.n === other)!.k;
  return {
    k: ratioOf(r) === '11' ? 'er.fk11' : 'er.fk',
    tex: `${[`${mtt(key)}^{\\mathrm{FK}}`, ...r.a.map(mtt)].join(',\\ ')} \\in ${mtt(h)}`,
    p: { r: r.n, t: h },
  };
}
function targetStep(d: ErData, t: Relation): Step {
  if (t.rule === 'strong') return { k: 'er.strong', tex: relationTex(t), p: { e: t.name } };
  if (t.rule === 'weak')
    return { k: 'er.weak', tex: relationTex(t), p: { e: t.name, o: d.weak.find((w) => w.n === t.name)!.o } };
  if (t.rule === 'bridge') return { k: 'er.bridge', tex: relationTex(t), p: { r: t.name } };
  const [e, a] = t.name.split('_');
  return { k: 'er.multi', tex: relationTex(t), p: { e, a } };
}
/** strong and weak entity relations, then each relationship (new relation or foreign key), then multivalued
 * attributes; every relation shown with its final attributes */
function mappingSteps(d: ErData, m: Mapping): Step[] {
  const rel = (n: string) => m.relations.find((r) => r.name === n)!;
  return [
    ...d.ents.map((e) => targetStep(d, rel(e.n))),
    ...d.weak.map((w) => targetStep(d, rel(w.n))),
    ...d.rels.map((r, i) => holderStep(d, m, r, i)),
    ...m.relations.filter((r) => r.rule === 'multi').map((r) => targetStep(d, r)),
  ];
}

// ---------------------------------------------------------------- verification (relation by relation)
/** The relationships whose foreign key the entity type's relation holds: it is on a side with at most one partner,
 * the other side has many (or, for 1:1, it takes part totally). */
function holds(e: string, r: ErRel): boolean {
  if (r.l === r.r) return false;
  const [mine, theirs] = r.l === e ? [r.lm, r.rm] : r.r === e ? [r.rm, r.lm] : ['', ''];
  if (!mine) return false;
  return mine[1] === '1' && (theirs[1] === 'N' || mine[0] === '1');
}
/** the largest relationship set on two entities a side under the maxima (N read as 2): who ends up with two partners */
function simulatedRatio(r: ErRel): Ratio {
  const capL = r.lm[1] === '1' ? 1 : 2;
  const capR = r.rm[1] === '1' ? 1 : 2;
  const degL = [0, 0];
  const degR = [0, 0];
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 2; b++)
      if (degL[a] < capL && degR[b] < capR) {
        degL[a]++;
        degR[b]++;
      }
  const manyR = Math.max(...degL) > 1; // a left entity with several right partners
  const manyL = Math.max(...degR) > 1;
  return manyL ? (manyR ? 'MN' : 'N1') : manyR ? '1N' : '11';
}
export function remap(d: ErData) {
  const ent = new Map(d.ents.map((e) => [e.n, e]));
  const out: { name: string; attrs: string[]; pk: string[]; fk: number }[] = [];
  for (const e of d.ents) {
    const held = d.rels.filter((r) => holds(e.n, r));
    out.push({
      name: e.n,
      attrs: [e.k, ...e.a, ...held.flatMap((r) => [ent.get(r.l === e.n ? r.r : r.l)!.k, ...r.a])],
      pk: [e.k],
      fk: held.length,
    });
  }
  for (const w of d.weak)
    out.push({ name: w.n, attrs: [ent.get(w.o)!.k, w.k, ...w.a], pk: [ent.get(w.o)!.k, w.k], fk: 1 });
  for (const r of d.rels)
    if (!d.ents.some((e) => holds(e.n, r))) {
      const keys = [ent.get(r.l)!.k, ent.get(r.r)!.k];
      out.push({ name: r.n, attrs: [...keys, ...r.a], pk: keys, fk: 2 });
    }
  for (const e of d.ents) for (const m of e.mv) out.push({ name: `${e.n}_${m}`, attrs: [e.k, m], pk: [e.k, m], fk: 1 });
  const holderOf = (r: ErRel) => d.ents.find((e) => holds(e.n, r))?.n ?? r.n;
  return { out, holderOf };
}

type Form = {
  t: string;
  options?: ChoiceOption[];
  ks?: number[];
  map?: number[];
  right?: ChoiceOption[];
  cells?: TableCell[][];
  rows?: string[];
};
export const erEngine: CategoryEngine = {
  id: 'CS17',
  version: '1.0.0',
  subcategories: ['cardinality', 'participation', 'tableCount', 'foreignKey', 'primaryKey', 'mappingTable'],
  generate: draft,
  verify(ex: Exercise) {
    const d = ex.data as ErData;
    const v = ex.answer.value as { value?: number; form?: Form };
    const f = v.form;
    const l1 = d.kind === 'cardinality' || d.kind === 'participation';
    const { out, holderOf } = l1 ? { out: [], holderOf: () => '' } : remap(d);
    const check: Record<ErData['kind'], () => boolean> = {
      cardinality: () =>
        JSON.stringify(f!.map) === JSON.stringify(d.rels.map((r) => RATIOS.indexOf(simulatedRatio(r)))),
      participation: () => {
        const mins = d.rels.flatMap((r) => [r.lm, r.rm]);
        return JSON.stringify(f!.ks) === JSON.stringify(mins.flatMap((m, i) => (m.startsWith('1') ? [i] : [])));
      },
      // formula: entity types + weak entity types + M:N relationships + multivalued attributes
      tableCount: () =>
        v.value === out.length &&
        v.value ===
          d.ents.length +
            d.weak.length +
            d.rels.filter((r) => r.lm[1] === 'N' && r.rm[1] === 'N').length +
            d.ents.reduce((s, e) => s + e.mv.length, 0),
      foreignKey: () =>
        JSON.stringify(d.rels.map((r) => f!.right![f!.map![d.rels.indexOf(r)]].text)) ===
        JSON.stringify(d.rels.map(holderOf)),
      primaryKey: () => {
        const t = out.find((r) => r.name === d.target)!;
        return (
          t.attrs.every((a) => d.opts!.includes(a)) &&
          JSON.stringify(f!.ks) === JSON.stringify(d.opts!.flatMap((a, i) => (t.pk.includes(a) ? [i] : [])))
        );
      },
      mappingTable: () => {
        if (f!.rows!.length !== out.length) return false;
        return out.every((r, i) => {
          const row = f!.cells![i];
          const num = (c: TableCell) => ('a' in c && c.a.t === 'num' ? Number(c.a.c[0]) : NaN);
          const pkOk =
            'g' in row[1]
              ? r.pk.length === 1 && row[1].g === mtt(r.pk[0]) && !d.weak.some((w) => w.n === r.name)
              : row[1].a.t === 'tok' && row[1].a.v === r.pk.join(',');
          return f!.rows![i] === nameTex(r.name) && num(row[0]) === r.attrs.length && pkOk && num(row[2]) === r.fk;
        });
      },
    };
    return runChecks('er-remap@1', [
      ['attribute names distinct per relation', () => out.every((r) => new Set(r.attrs).size === r.attrs.length)],
      ['names distinct', () => new Set(out.map((r) => r.name)).size === out.length],
      ['recomputed', check[d.kind]],
    ]);
  },
};
