// Algevia 4.0 Release T (D-83): the shapes of the educational content (docs/EDUCATIONAL_CONTENT_SPEC.md). The authored
// form is read by scripts/learn/model.ts; the published form is written by scripts/build-learn.ts and read by content.ts.
import type { BoardSource } from './board.ts';

export interface Bi {
  en: string;
  ar: string;
}
export type Check =
  { by: 'claims'; claims: string[] } | { by: 'script' } | { by: 'code' } | { by: 'review'; why: string };
export interface Code {
  lang: string;
  src: string;
  setup?: string;
  out?: string;
}
export type Block = {
  p?: Bi;
  list?: Bi[];
  ordered?: boolean;
  math?: string;
  code?: Code;
  table?: { caption?: Bi; head: Bi[]; rows: (string | number | Bi)[][] };
  note?: Bi;
  tone?: 'info' | 'warning';
  diagram?: unknown;
  alt?: Bi;
  tool?: string;
  preset?: string;
  caption?: Bi;
  /** a puzzle board (board.ts) */
  board?: BoardSource;
};
export interface Example {
  id: string;
  title: Bi;
  problem: Block[];
  given?: Record<string, unknown>;
  /** keys of `given` that the problem states in another way than with their digits */
  stated?: string[];
  steps: { text: Bi; math?: string; code?: Code; board?: BoardSource }[];
  /** intermediate quantities the steps name, with the expression that recomputes them */
  values?: Record<string, string>;
  result: Bi;
  answer?: unknown;
  check: Check;
}
export interface KnowledgeCheck {
  id: string;
  ask: Block[];
  options?: Bi[];
  correct?: number[];
  form?: unknown;
  given?: Record<string, unknown>;
  stated?: string[];
  explain: Bi;
  check: Check;
}
export interface Lesson {
  id: string;
  version: number;
  level: 'beginner' | 'intermediate' | 'advanced';
  minutes: number;
  title: Bi;
  teaches: string[];
  intro: Block[];
  objectives: Bi[];
  definitions?: string[];
  theory: { title: Bi; body: Block[] }[];
  formulas?: string[];
  examples: Example[];
  applications?: Block[];
  mistakes?: { wrong: Bi; right: Bi }[];
  summary: Bi[];
  checks: KnowledgeCheck[];
  /** `level`: the puzzle level at which what the lesson teaches is needed (1 when absent) */
  practice?: { categories?: string[]; tutor?: string; puzzle?: string; level?: 1 | 2 | 3 | 4 | 5 };
  related?: string[];
  references?: string[];
  provenance: { text: 'original'; data: 'none' | 'synthetic' | 'referenced' };
}
export interface Concept {
  id: string;
  name: Bi;
  requires: string[];
  assumed?: true;
  /** what tests it: an exercise category ("C35") or one type of its exercises ("C35/walks"); published: categories */
  evidence?: string[];
}
export interface Term {
  id: string;
  term: Bi;
  abbr?: string;
  definition: Bi;
  context?: Bi;
  domains: string[];
  related?: string[];
  variantOf?: string;
}
export interface Formula {
  id: string;
  name: Bi;
  tex: string;
  variables: { tex: string; means: Bi }[];
  assumptions?: Bi[];
  conditions: Bi[];
  example: Example;
}
export interface Domain {
  id: string;
  title: Bi;
  summary: Bi;
  subjects: {
    id: string;
    title: Bi;
    objectives: Bi[];
    assessment: Bi[];
    topics: { id: string; title: Bi; covers?: string[]; lessons: { id: string; status: 'planned' | 'published' }[] }[];
  }[];
}
export interface Reference {
  id: string;
  kind: string;
  title: string;
  by: string;
  year: number;
  version?: string;
  url?: string;
  accessed?: string;
}
export interface Path {
  id: string;
  title: Bi;
  summary: Bi;
  level: Lesson['level'];
  lessons: string[];
}
export interface Content {
  meta: { format: string; schemaVersion: number; contentVersion: string; domains?: string[] };
  domains: Domain[];
  concepts: Concept[];
  glossary: Term[];
  formulas: Formula[];
  references: Reference[];
  paths: Path[];
  lessons: Lesson[];
  /** lessons whose file exists but was left out because of a structural error */
  broken?: string[];
  /** the domain whose file holds a concept, term or formula */
  home?: Record<string, string>;
}

// ------------------------------------------------------------------ the published form (public/data/learn/)

/** How a result was checked: "executed" (recomputed by scripts/verify/verify_lessons.py) or "review" (by a reader). */
export type Checked = 'executed' | 'review';
export type PubExample = Pick<Example, 'id' | 'title' | 'problem' | 'steps' | 'result'> & { checked: Checked };
export type PubCheck = Pick<KnowledgeCheck, 'id' | 'ask' | 'options' | 'correct' | 'form' | 'explain'> & {
  checked: Checked;
};
export type PubLesson = Omit<Lesson, 'examples' | 'checks' | 'references'> & {
  examples: PubExample[];
  checks: PubCheck[];
  references?: Reference[];
};
/** exercises that test a concept: category, type ("*" = every type), the levels it is asked at */
export type ConceptTest = [category: string, type: string, levels: number[]];
export interface PubConcept extends Concept {
  tests?: ConceptTest[];
  /** the lesson that teaches it (absent: assumed knowledge, or its lesson is not written yet) */
  lesson?: string;
  /** what to recall about it: the summary of that lesson */
  recall?: Bi[];
}
/** What the rules of personal learning read of a concept. graph.json holds this of every concept (Release Z, G09). */
export type GraphConcept = Pick<PubConcept, 'id' | 'lesson' | 'requires' | 'tests' | 'assumed'>;
export interface Graph {
  concepts: GraphConcept[];
}
export type PubTerm = Omit<Term, 'variantOf'> & { lessons: string[] };
export type PubFormula = Omit<Formula, 'example'> & { example: PubExample; lessons: string[] };
/** <domain>/reference.json: everything of a domain except the lessons themselves */
export interface DomainReference {
  id: string;
  concepts: PubConcept[];
  terms: PubTerm[];
  formulas: PubFormula[];
  subjects: { id: string; objectives: Bi[]; assessment: Bi[] }[];
}
export interface FileStamp {
  /** the first 20 hexadecimal digits of the file's SHA-256: the version in its address, and its check after loading */
  h: string;
  /** bytes */
  b: number;
}
export interface LessonEntry extends FileStamp {
  id: string;
  title: Bi;
  level: Lesson['level'];
  minutes: number;
  version: number;
  /** Release Z (G10): the lessons that teach what this one requires, as positions in curriculum order (places.ts
   *  allPlaces); computed from the concept graph, absent when there are none */
  needs?: number[];
}
export interface IndexTopic {
  id: string;
  title: Bi;
  covers?: string[];
  lessons: LessonEntry[];
  /** lessons of the curriculum that are not written yet */
  planned: number;
}
export interface IndexDomain {
  id: string;
  title: Bi;
  summary: Bi;
  reference: FileStamp;
  subjects: { id: string; title: Bi; topics: IndexTopic[] }[];
}
/** manifest.json: the only file of the Learning Center that belongs to the offline shell */
export interface LearnIndex {
  format: 'algevia-learn';
  schemaVersion: 1;
  contentVersion: string;
  domains: IndexDomain[];
  paths: Path[];
  /** Release Z (G01): names.json, see Names */
  names: FileStamp;
  /** Release Z (G09): graph.json, see Graph: Home computes with it what the other pages read from the references */
  graph: FileStamp;
}
/** Names of concepts, terms and formulas for the search, by domain: identifier, English, Arabic, abbreviation. The search
 *  needs no more; the entries themselves are read from the reference file of their domain when one is opened. */
export type Name = [id: string, en: string, ar: string, abbr?: string];
export type Names = Record<string, { concepts: Name[]; terms: Name[]; formulas: Name[] }>;
