// Algevia 4.0 Release R (D-81): reads and validates the authored educational content (data/source/learn, YAML; rules in
// docs/EDUCATIONAL_CONTENT_SPEC.md). Structure is checked by schemas/learn/source.schema.json; this module checks what
// a schema cannot: identifiers, references, the curriculum, prerequisite cycles, learning-path order, terminology,
// Arabic/English parity, TeX, answers of knowledge checks and repeated text. Whether the worked examples are *right*
// is checked separately by scripts/verify/verify_lessons.py, which recomputes them.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import katex from 'katex';
import { parse as parseYaml } from 'yaml';
import { ALL_CATEGORIES } from '../../src/engines/math/registry.ts';
import { PUZZLE_KINDS } from '../../src/learning/types.ts';
import { readForm } from '../../src/learning/forms.ts';
import { readDiagram } from '../../src/core/diagram.ts';
import { readBoard } from '../../src/learn/board.ts';
import { segments } from '../../src/learn/inline.ts';
import { TOOL_NAMES, readTool } from '../../src/learn/tools.ts';
import { TUTOR_KINDS } from '../../src/learn/tutor.ts';
import type {
  Bi,
  Code,
  Concept,
  Content,
  Domain,
  Formula,
  Lesson,
  Path,
  Reference,
  Term,
} from '../../src/learn/types.ts';

export type * from '../../src/learn/types.ts';

const SCHEMA = fileURLToPath(new URL('../../schemas/learn/source.schema.json', import.meta.url));

export interface ContentReport {
  errors: string[];
  counts: Record<string, number>;
  /** exercise categories and puzzle kinds without a published lesson */
  uncovered: string[];
}

export const emptyContent = (): Content => ({
  meta: { format: 'algevia-learn', schemaVersion: 1, contentVersion: '0.0.0' },
  domains: [],
  concepts: [],
  glossary: [],
  formulas: [],
  references: [],
  paths: [],
  lessons: [],
});

type Part = 'meta' | 'curriculum' | 'concepts' | 'glossary' | 'formulas' | 'references' | 'paths' | 'lesson';
let compiled: Record<Part, ValidateFunction> | undefined;
function validators(): Record<Part, ValidateFunction> {
  if (compiled) return compiled;
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
  const schema = JSON.parse(readFileSync(SCHEMA, 'utf8'));
  ajv.addSchema(schema);
  const names: Part[] = ['meta', 'curriculum', 'concepts', 'glossary', 'formulas', 'references', 'paths', 'lesson'];
  compiled = Object.fromEntries(
    names.map((n) => [n, ajv.compile({ $ref: `${schema.$id}#/$defs/${n}` })]),
  ) as unknown as Record<Part, ValidateFunction>;
  return compiled;
}

/**
 * Readable schema errors. A block, a check or an answer has several allowed shapes; the errors of the shapes that were
 * not meant are left out.
 */
export function schemaProblems(errors: ErrorObject[]): string[] {
  const shape = (e: ErrorObject) => /^(.*\/oneOf\/\d+)\//.exec(e.schemaPath)?.[1];
  const other = new Set(
    errors
      .filter((e) => shape(e) && (e.keyword === 'required' || e.keyword === 'const'))
      .map((e) => `${e.keyword === 'const' ? e.instancePath.replace(/\/[^/]*$/, '') : e.instancePath} ${shape(e)}`),
  );
  const meant = errors.filter((e) => e.keyword !== 'oneOf' && !other.has(`${e.instancePath} ${shape(e)}`));
  const kept = meant.filter((e) => !(e.keyword === 'const' && shape(e)));
  const rest = errors.filter(
    (e) => e.keyword === 'oneOf' && !kept.some((k) => k.instancePath.startsWith(e.instancePath)),
  );
  const out = [...kept, ...rest].map((e) => {
    const at = e.instancePath || '/';
    if (e.keyword === 'additionalProperties') {
      const key = String(e.params.additionalProperty);
      const inText = /\$defs\/bi\//.test(e.schemaPath);
      return `${at} has the unknown key "${key}"${inText ? ' (a text with a comma, a colon or a leading symbol must be quoted)' : ''}`;
    }
    if (e.keyword === 'enum') return `${at} must be one of ${(e.params.allowedValues as unknown[]).join(', ')}`;
    if (e.keyword === 'oneOf')
      return `${at} has none of the allowed shapes (docs/EDUCATIONAL_CONTENT_SPEC.md §4 and §6)`;
    return `${at} ${e.message}`;
  });
  return [...new Set(out)];
}

/** Reads every YAML file of a content folder; structural errors are reported and the file is left out. */
export function loadContent(dir: string): { content: Content; errors: string[] } {
  const content = emptyContent();
  const errors: string[] = [];
  const owners: [string, string][] = [];
  if (!existsSync(dir)) return { content, errors };
  const walk = (d: string): string[] =>
    readdirSync(d, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : 1))
      .flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  for (const file of walk(dir)) {
    const name = relative(dir, file).split(sep).join('/');
    const part: Part | null =
      name === 'meta.yaml'
        ? 'meta'
        : name === 'references.yaml'
          ? 'references'
          : name === 'paths.yaml'
            ? 'paths'
            : /^curriculum\/[\w-]+\.yaml$/.test(name)
              ? 'curriculum'
              : /^concepts\/[\w-]+(\.[\w-]+)?\.yaml$/.test(name)
                ? 'concepts'
                : /^glossary\/[\w-]+(\.[\w-]+)?\.yaml$/.test(name)
                  ? 'glossary'
                  : /^formulas\/[\w-]+(\.[\w-]+)?\.yaml$/.test(name)
                    ? 'formulas'
                    : /^lessons\/[\w-]+\/[\w-]+\.yaml$/.test(name)
                      ? 'lesson'
                      : null;
    if (!part) {
      errors.push(`${name}: unexpected file (nothing would read it)`);
      continue;
    }
    let doc: unknown;
    try {
      doc = parseYaml(readFileSync(file, 'utf8'), { strict: true, uniqueKeys: true });
    } catch (e) {
      const m = (e as Error).message.split('\n')[0];
      const hint = /flow|implicit|mapping|plain|quote|scalar/i.test(m)
        ? ' (quote a text that holds a colon, a comma or TeX)'
        : '';
      errors.push(`${name}: YAML ${m}${hint}`);
      if (part === 'lesson') (content.broken ??= []).push(name.replace(/^.*\/|\.yaml$/g, ''));
      continue;
    }
    const v = validators()[part];
    if (!v(doc)) {
      for (const m of schemaProblems(v.errors!)) errors.push(`${name}: ${m} [schema]`);
      if (part === 'lesson') (content.broken ??= []).push(name.replace(/^.*\/|\.yaml$/g, ''));
      continue;
    }
    // files are grouped by domain, so that a term or lesson is found where its curriculum is
    const owner = /^(?:concepts|glossary|formulas|curriculum)\/([\w-]+)(?:\.[\w-]+)?\.yaml$|^lessons\/([\w-]+)\//.exec(
      name,
    );
    if (owner) owners.push([name, owner[1] ?? owner[2]]);
    if (owner?.[1] && part !== 'curriculum')
      for (const x of doc as { id: string }[]) (content.home ??= {})[x.id] = owner[1];
    if (part === 'meta') content.meta = doc as Content['meta'];
    else if (part === 'curriculum') content.domains.push(doc as Domain);
    else if (part === 'concepts') content.concepts.push(...(doc as Concept[]));
    else if (part === 'glossary') content.glossary.push(...(doc as Term[]));
    else if (part === 'formulas') content.formulas.push(...(doc as Formula[]));
    else if (part === 'references') content.references.push(...(doc as Reference[]));
    else if (part === 'paths') content.paths.push(...(doc as Path[]));
    else {
      const l = doc as Lesson;
      if (!name.endsWith(`/${l.id}.yaml`)) errors.push(`${name}: the file must be named after its id ${l.id}`);
      content.lessons.push(l);
    }
  }
  const domains = new Set(content.domains.map((d) => d.id));
  // the order of the domains is a decision (meta.yaml), not the alphabet
  const order = content.meta.domains;
  if (order) {
    for (const d of order) if (!domains.has(d)) errors.push(`meta.yaml: domain ${d} has no curriculum`);
    for (const d of domains) if (!order.includes(d)) errors.push(`meta.yaml: domain ${d} is missing in domains`);
    content.domains.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }
  if (domains.size)
    for (const [name, d] of owners)
      if (!domains.has(d))
        errors.push(`${name}: ${d} is not a domain id (files and lesson folders are named after one)`);
  return { content, errors };
}

const isBi = (x: unknown): x is Bi =>
  !!x &&
  typeof x === 'object' &&
  typeof (x as Bi).en === 'string' &&
  typeof (x as Bi).ar === 'string' &&
  Object.keys(x).length === 2;

/** Every bilingual text of a value, with its path. */
function* texts(x: unknown, path = ''): Generator<[string, Bi]> {
  if (isBi(x)) yield [path, x];
  else if (Array.isArray(x)) for (let i = 0; i < x.length; i++) yield* texts(x[i], `${path}[${i}]`);
  else if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x))
      if (k !== 'given' && k !== 'answer' && k !== 'values') yield* texts(v, path ? `${path}.${k}` : k);
}
/** Every displayed TeX string (block, step and formula fields named math or tex). */
function* displayed(x: unknown, path = ''): Generator<[string, string]> {
  if (Array.isArray(x)) for (let i = 0; i < x.length; i++) yield* displayed(x[i], `${path}[${i}]`);
  else if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) {
      const p = path ? `${path}.${k}` : k;
      if ((k === 'math' || k === 'tex') && typeof v === 'string') yield [p, v];
      else if (k !== 'given' && k !== 'answer' && k !== 'values' && k !== 'form' && k !== 'diagram')
        yield* displayed(v, p);
    }
}

const ARABIC = /[\u0600-\u06FF]/;
const EASTERN_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/;
/** Splits inline markup: $math$, `code` and the plain rest. Unbalanced markers give null. */
export function inline(s: string): { math: string[]; code: string[]; plain: string } | null {
  const parts = segments(s);
  if (!parts) return null;
  const of = (k: string) => parts.filter((x) => x.k === k).map((x) => x.s);
  const math = of('math');
  const code = of('code');
  const plain = parts.map((x) => (x.k === 'text' ? x.s : ' ')).join('');
  return { math, code, plain };
}
/** Words inside \text{} may be translated; everything else in a formula must be the same in both languages. */
const mathKey = (m: string) => m.replace(/\\text\{[^{}]*\}/g, '\\text{}').replace(/\s+/g, '');
const sameItems = (a: string[], b: string[]) => {
  const x = [...a].sort();
  const y = [...b].sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
};
const numbersIn = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ''));

function texProblem(tex: string): string | null {
  try {
    katex.renderToString(tex, { throwOnError: true, strict: 'ignore', trust: false, maxSize: 50, maxExpand: 500 });
    return null;
  } catch (e) {
    return (e as Error).message.replace(/\s+/g, ' ').slice(0, 160);
  }
}

const NUMBER = String.raw`[-−]?\d+(?:[.,]\d+)*`;
const TURNED = new RegExp(
  [
    `(?<a>${NUMBER})(?: ?[×+−*^=<>≤≥≠≈] ?| / )(?<b>${NUMBER})`,
    `[(\\[]${NUMBER}(?:, ${NUMBER})+[)\\]]`,
    String.raw`(?<![\d\p{L}])[-−]\d`,
    '<?[-=]>',
    String.raw`\d!`,
    String.raw`(?<prime>[A-Za-z][′’']|(?<!\p{L})[A-Za-z]!)(?=[^\p{L}\d]*(?:$|[\u0600-\u06FF]))`,
  ].join('|'),
  'gu',
);
/** The parts of an Arabic text that a browser draws in another order than they are written, because the text around them
 *  runs from the right: "2×3" as "3×2", "(1, 10)" as "(10, 1)", "-7" as "7-", "->" as "<-", "f′" as "′f", "n!" as "!n".
 *  In lessons such a part is a formula or code; in the interface it stands between U+2066 and U+2069. After a Latin word it
 *  is safe. Dates and C# are isolated by the page itself (`words` in src/ui/learn/names.tsx). */
export const turned = (text: string): string[] =>
  ARABIC.test(text)
    ? [...text.matchAll(TURNED)].flatMap((m) => {
        const { a, b, prime } = m.groups!;
        const afterLatin = /[A-Za-z][^\p{L}]*$/u.test(text.slice(0, m.index));
        return (a && a === b) || (afterLatin && !prime) ? [] : m[0];
      })
    : [];

/** The problems of one bilingual text. */
export function biProblems({ en, ar }: Bi): string[] {
  const out: string[] = [];
  const e = inline(en);
  const a = inline(ar);
  if (!e || !a) return [`unbalanced $ or \` in the ${e ? 'Arabic' : 'English'} text`];
  if (ARABIC.test(e.plain)) out.push('Arabic letters in the English text');
  // a text that is only a formula, a number or a name (SQL, Python) needs no Arabic letters
  if (/[a-z]{4,}.*\s.*[a-z]{4,}/i.test(e.plain) && !ARABIC.test(a.plain)) out.push('the Arabic text is not Arabic');
  for (const x of turned(a.plain))
    out.push(`"${x}" is drawn the other way round in the Arabic text (write $…$ in both)`);
  if (EASTERN_DIGITS.test(ar)) out.push('Eastern Arabic digits (the app writes 0–9 in both languages)');
  for (const s of [e.plain, a.plain]) {
    if (/<\/?[a-z][^>]*>/i.test(s)) out.push('HTML in a text');
    if (/https?:\/\//i.test(s)) out.push('a web address in a text (use references.yaml)');
  }
  if (!sameItems(e.math.map(mathKey), a.math.map(mathKey))) out.push('the two languages show different formulas');
  if (!sameItems(e.code, a.code)) out.push('the two languages show different code');
  if (!sameItems(numbersIn(e.plain), numbersIn(a.plain))) out.push('the two languages show different numbers');
  for (const m of new Set([...e.math, ...a.math])) {
    const p = texProblem(m);
    if (p) out.push(`TeX "${m.slice(0, 40)}": ${p}`);
  }
  return out;
}

/** A cycle in a directed graph as a list of nodes, or null. */
export function findCycle(edges: Map<string, readonly string[]>): string[] | null {
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (n: string): string[] | null => {
    state.set(n, 1);
    stack.push(n);
    for (const m of edges.get(n) ?? []) {
      if (state.get(m) === 1) return [...stack.slice(stack.indexOf(m)), m];
      if (!state.has(m) && edges.has(m)) {
        const c = visit(m);
        if (c) return c;
      }
    }
    stack.pop();
    state.set(n, 2);
    return null;
  };
  for (const n of edges.keys())
    if (!state.has(n)) {
      const c = visit(n);
      if (c) return c;
    }
  return null;
}

/** Lesson prerequisites follow from concepts: a lesson needs the lessons that teach what its concepts require. */
export function lessonPrerequisites(c: Pick<Content, 'lessons' | 'concepts'>): Map<string, string[]> {
  const teacher = new Map(c.lessons.flatMap((l) => l.teaches.map((x) => [x, l.id] as const)));
  const concept = new Map(c.concepts.map((x) => [x.id, x]));
  return new Map(
    c.lessons.map((l) => [
      l.id,
      [
        ...new Set(
          l.teaches
            .flatMap((x) => concept.get(x)?.requires ?? [])
            .map((x) => teacher.get(x))
            .filter((x): x is string => !!x && x !== l.id),
        ),
      ],
    ]),
  );
}

export function validateContent(c: Content): ContentReport {
  const errors: string[] = [];
  const categories = new Set(ALL_CATEGORIES.map((x) => x.id));
  const kinds = new Set<string>(PUZZLE_KINDS);
  const err = (where: string, m: string) => errors.push(`${where}: ${m}`);

  // identifiers are unique over the whole content, so that a link never depends on its context
  const seen = new Map<string, string>();
  const register = (id: string, where: string) => {
    const first = seen.get(id);
    if (first) err(where, `duplicate identifier ${id} (first in ${first})`);
    else seen.set(id, where);
  };
  for (const d of c.domains) {
    register(d.id, d.id);
    for (const s of d.subjects) {
      register(s.id, d.id);
      for (const t of s.topics) register(t.id, s.id);
    }
  }
  const examples = [
    ...c.lessons.flatMap((l) => l.examples.map((e) => [l.id, e] as const)),
    ...c.formulas.map((f) => [f.id, f.example] as const),
  ];
  for (const x of c.lessons) register(x.id, x.id);
  for (const x of c.concepts) register(x.id, x.id);
  for (const x of c.glossary) register(x.id, x.id);
  for (const x of c.formulas) register(x.id, x.id);
  for (const x of c.references) register(x.id, x.id);
  for (const x of c.paths) register(x.id, x.id);
  for (const [w, e] of examples) register(e.id, w);
  for (const l of c.lessons) for (const k of l.checks) register(k.id, l.id);

  const ids = <T extends { id: string }>(l: T[]) => new Map(l.map((x) => [x.id, x]));
  const lessons = ids(c.lessons);
  const concepts = ids(c.concepts);
  const terms = ids(c.glossary);
  const formulas = ids(c.formulas);
  const references = ids(c.references);
  const domains = ids(c.domains);
  const link = (where: string, what: string, id: string, m: Map<string, unknown>) => {
    if (!m.has(id)) err(where, `${what} ${id} does not exist`);
  };
  const category = (where: string, id: string) => {
    if (!categories.has(id)) err(where, `${id} is not an exercise category`);
  };

  // curriculum: each lesson has exactly one place; a published one exists, a planned one does not yet
  const placed = new Map<string, string>();
  const covered = new Set<string>();
  for (const d of c.domains)
    for (const s of d.subjects)
      for (const t of s.topics) {
        for (const x of t.covers ?? [])
          if (!categories.has(x) && !kinds.has(x)) err(t.id, `covers ${x}, which is no category or puzzle kind`);
        for (const l of t.lessons) {
          if (placed.has(l.id)) err(t.id, `lesson ${l.id} is already placed in ${placed.get(l.id)}`);
          placed.set(l.id, t.id);
          if (l.status === 'published' && !lessons.has(l.id) && !c.broken?.includes(l.id))
            err(t.id, `published lesson ${l.id} has no file`);
          if (l.status === 'planned' && lessons.has(l.id)) err(t.id, `lesson ${l.id} exists but is marked planned`);
        }
        if (t.lessons.some((l) => l.status === 'published')) for (const x of t.covers ?? []) covered.add(x);
      }
  for (const l of c.lessons) if (!placed.has(l.id)) err(l.id, 'is not placed in any curriculum');

  // concepts: links, one teaching lesson each, no cycles
  const taught = new Map<string, string>();
  for (const l of c.lessons)
    for (const x of l.teaches) {
      link(l.id, 'concept', x, concepts);
      if (taught.has(x)) err(l.id, `concept ${x} is already taught by ${taught.get(x)}`);
      else taught.set(x, l.id);
    }
  for (const x of c.concepts) {
    for (const r of x.requires) link(x.id, 'required concept', r, concepts);
    for (const k of x.evidence ?? []) category(x.id, k.split('/')[0]);
    if (x.assumed && taught.has(x.id)) err(x.id, `is marked as assumed knowledge but ${taught.get(x.id)} teaches it`);
    if (x.assumed && x.requires.length) err(x.id, 'assumed knowledge cannot require other concepts');
  }
  const needed = new Set(c.concepts.filter((x) => taught.has(x.id)).flatMap((x) => x.requires));
  const planned = [...placed.keys()].some((l) => !lessons.has(l));
  for (const x of needed) {
    const k = concepts.get(x);
    if (k && !k.assumed && !taught.has(x) && !planned)
      err(x, 'is required by a published lesson but no lesson teaches it and it is not marked assumed');
  }
  const conceptCycle = findCycle(new Map(c.concepts.map((x) => [x.id, x.requires])));
  if (conceptCycle) err('concepts', `prerequisite cycle ${conceptCycle.join(' → ')}`);
  const pre = lessonPrerequisites(c);
  const lessonCycle = conceptCycle ? null : findCycle(pre);
  if (lessonCycle) err('lessons', `prerequisite cycle ${lessonCycle.join(' → ')} (split a lesson or move a concept)`);

  for (const p of c.paths) {
    p.lessons.forEach((id, i) => {
      link(p.id, 'lesson', id, lessons);
      for (const r of pre.get(id) ?? [])
        if (p.lessons.indexOf(r) > i) err(p.id, `${id} comes before its prerequisite ${r}`);
    });
  }

  // terminology: one Arabic equivalent per English term, unless a variant is explained
  const byTerm = new Map<string, Term>();
  for (const t of c.glossary) {
    for (const d of t.domains) if (c.domains.length) link(t.id, 'domain', d, domains);
    for (const r of t.related ?? []) link(t.id, 'related term', r, terms);
    if ((t.related ?? []).includes(t.id)) err(t.id, 'is related to itself');
    const key = t.term.en.trim().toLowerCase();
    const o = byTerm.get(key);
    if (!o) byTerm.set(key, t);
    else if (o.term.ar === t.term.ar) err(t.id, `repeats the term "${t.term.en}" of ${o.id}`);
    else if (!t.variantOf && !o.variantOf)
      err(t.id, `"${t.term.en}" is "${t.term.ar}" here but "${o.term.ar}" in ${o.id}; explain it with variantOf`);
  }

  const sentences = new Map<string, string>();
  for (const l of c.lessons) {
    for (const x of l.definitions ?? []) link(l.id, 'term', x, terms);
    for (const x of l.formulas ?? []) link(l.id, 'formula', x, formulas);
    for (const x of l.references ?? []) link(l.id, 'reference', x, references);
    for (const x of l.related ?? []) {
      if (x === l.id) err(l.id, 'is related to itself');
      else if (!placed.has(x)) err(l.id, `related lesson ${x} does not exist`);
    }
    for (const x of l.practice?.categories ?? []) category(l.id, x);
    const tutor = l.practice?.tutor;
    if (tutor && !(TUTOR_KINDS as readonly string[]).includes(tutor)) err(l.id, `${tutor} is no kind of the tutor`);
    if (l.practice?.puzzle && !kinds.has(l.practice.puzzle)) err(l.id, `${l.practice.puzzle} is no puzzle kind`);
    if (l.practice?.level && !l.practice.puzzle) err(l.id, 'practice names a level without a puzzle');
    if (l.provenance.data === 'referenced' && !l.references?.length)
      err(l.id, 'uses referenced data without a reference');
    for (const k of l.checks) {
      if (k.form !== undefined && !readForm(k.form)) err(k.id, 'the answer form is not valid (docs/ANSWER_FORMS.md)');
      if (k.options) {
        for (const i of k.correct ?? []) if (i >= k.options.length) err(k.id, `correct option ${i} does not exist`);
        if ((k.correct ?? []).length === k.options.length) err(k.id, 'every option is correct');
        for (const lang of ['en', 'ar'] as const)
          if (new Set(k.options.map((o) => o[lang].trim())).size !== k.options.length)
            err(k.id, `two options are the same (${lang})`);
      }
    }
    // no filler: a long sentence is written once
    for (const [, t] of texts(l))
      for (const s of t.en.split(/(?<=[.!?])\s+/)) {
        const key = s.trim().toLowerCase();
        if (key.length < 60) continue;
        const first = sentences.get(key);
        if (first) err(l.id, `repeats a sentence of ${first}: "${s.trim().slice(0, 60)}…"`);
        else sentences.set(key, l.id);
      }
  }
  for (const [where, e] of [...examples, ...c.lessons.flatMap((l) => l.checks.map((k) => [l.id, k] as const))]) {
    const code = [...codeOf(e)];
    if (e.check.by === 'code' && !code.some((x) => x.out !== undefined && x.lang !== 'pseudocode' && x.lang !== 'text'))
      err(where, `${e.id} is checked by code but shows no runnable code with an expected output`);
    const boards = [...keyed(e, 'board')].length > 0; // the verifier adds the shown boards to `given`
    if (e.check.by === 'claims' && !e.given && !boards)
      err(where, `${e.id} has claims but no given data, so nothing ties them to the shown problem`);
    for (const k of e.stated ?? [])
      if (!(k in (e.given ?? {}))) err(where, `${e.id}: stated names ${k}, which given does not hold`);
    if (e.check.by === 'script' && !e.given && !boards)
      err(where, `${e.id} is checked by a script but has no given data`);
  }

  const everything: [string, unknown][] = [
    ...c.domains.map((x) => [x.id, x] as [string, unknown]),
    ...c.concepts.map((x) => [x.id, x] as [string, unknown]),
    ...c.glossary.map((x) => [x.id, x] as [string, unknown]),
    ...c.formulas.map((x) => [x.id, x] as [string, unknown]),
    ...c.paths.map((x) => [x.id, x] as [string, unknown]),
    ...c.lessons.map((x) => [x.id, x] as [string, unknown]),
  ];
  for (const [id, x] of everything) {
    for (const [path, t] of texts(x)) for (const p of biProblems(t)) err(id, `${path}: ${p}`);
    for (const [path, tex] of displayed(x)) {
      const p = texProblem(tex);
      if (p) err(id, `${path}: TeX ${p}`);
    }
    for (const b of keyed(x, 'board')) if (!readBoard(b)) err(id, 'a board is not valid (src/learn/board.ts)');
    for (const d of keyed(x, 'diagram'))
      if (!readDiagram({ diagram: d })) err(id, 'a diagram is not valid (core/diagram.ts)');
    for (const b of toolsOf(x))
      if (!(TOOL_NAMES as readonly string[]).includes(b.tool))
        err(id, `${b.tool} is not an interactive example (src/learn/tools.ts: ${TOOL_NAMES.join(', ')})`);
      else if (!readTool(b.tool, b.preset ?? '')) err(id, `the preset "${b.preset ?? ''}" of ${b.tool} is not valid`);
  }

  const checked = [...examples.map(([, e]) => e.check), ...c.lessons.flatMap((l) => l.checks.map((k) => k.check))];
  const counts = {
    domains: c.domains.length,
    subjects: c.domains.reduce((n, d) => n + d.subjects.length, 0),
    topics: c.domains.reduce((n, d) => n + d.subjects.reduce((m, s) => m + s.topics.length, 0), 0),
    lessons: c.lessons.length,
    plannedLessons: [...placed.keys()].filter((l) => !lessons.has(l)).length,
    concepts: c.concepts.length,
    terms: c.glossary.length,
    formulas: c.formulas.length,
    paths: c.paths.length,
    examples: examples.length,
    knowledgeChecks: c.lessons.reduce((n, l) => n + l.checks.length, 0),
    executedChecks: checked.filter((k) => k.by !== 'review').length,
    reviewOnly: checked.filter((k) => k.by === 'review').length,
  };
  return { errors, counts, uncovered: [...categories, ...kinds].filter((x) => !covered.has(x)) };
}

function* codeOf(x: unknown): Generator<Code> {
  if (Array.isArray(x)) for (const v of x) yield* codeOf(v);
  else if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) {
      if (k === 'code' && v && typeof v === 'object') yield v as Code;
      else yield* codeOf(v);
    }
}
/** Every value stored under a key, wherever it stands (diagrams, boards); the data of a check is not shown. */
function* keyed(x: unknown, key: string): Generator<unknown> {
  if (Array.isArray(x)) for (const v of x) yield* keyed(v, key);
  else if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) {
      if (k === key) yield v;
      else if (k !== 'given') yield* keyed(v, key);
    }
}
function* toolsOf(x: unknown): Generator<{ tool: string; preset?: string }> {
  if (Array.isArray(x)) for (const v of x) yield* toolsOf(v);
  else if (x && typeof x === 'object') {
    // a block, not the laboratory a lesson links to (practice.tool)
    if (
      'tool' in x &&
      !('categories' in x) &&
      !('puzzle' in x) &&
      Object.keys(x).every((k) => /^(tool|preset|caption)$/.test(k))
    )
      yield x as { tool: string; preset?: string };
    else for (const [k, v] of Object.entries(x)) if (k !== 'practice') yield* toolsOf(v);
  }
}
