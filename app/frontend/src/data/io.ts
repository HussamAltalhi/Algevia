// Portable JSON import/export with defensive validation (size limits, schema checks, prototype-pollution guard).
import type { Exercise } from '../core/types.ts';
import { SCHEMA_VERSION } from '../core/types.ts';
import { ALL_CATEGORIES } from '../engines/math/registry.ts';
import { withoutImportMark } from './importCheck.ts';

export const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
export const MAX_BATCH = 5000;

/** JSON.parse that drops __proto__/constructor/prototype keys. */
export function safeParse(text: string): unknown {
  return JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
}

/** Release I (D-71): the network could not be reached. `navigator.onLine` alone is not enough: it stays true on a
 * network without internet access (or a captive portal), where a fetch fails with a TypeError — "Failed to fetch"
 * (Chromium), "NetworkError when attempting to fetch resource." (Firefox), "Load failed" (Safari). Errors that crossed
 * a Web Worker arrive as text, so the text is checked too. */
export function isNetworkFailure(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return /Failed to fetch|NetworkError|Load failed|ERR_INTERNET_DISCONNECTED/i.test(String(e));
}

export function download(name: string, data: string, type = 'application/json') {
  const safe = name.replace(/[^\w.-]+/g, '_').slice(0, 80);
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = safe;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** AUD-024: why a batch file was refused, as a code the interface translates (`import.error.<code>` with `params`);
 * the English message stays for logs. */
export type ImportErrorCode = 'tooLarge' | 'format' | 'schemaVersion' | 'exercises' | 'tooMany' | 'invalidRecord';
export class ImportError extends Error {
  code: ImportErrorCode;
  params: Record<string, string | number>;
  constructor(code: ImportErrorCode, message: string, params: Record<string, string | number> = {}) {
    super(message);
    this.name = 'ImportError';
    this.code = code;
    this.params = params;
  }
}

export async function readFileText(file: File): Promise<string> {
  const mb = MAX_IMPORT_BYTES / 1024 / 1024;
  if (file.size > MAX_IMPORT_BYTES) throw new ImportError('tooLarge', `file larger than ${mb} MB`, { mb });
  return file.text();
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const CAT_IDS = new Set(ALL_CATEGORIES.map((c) => c.id));
const HANDWRITING = new Set(['light', 'moderate', 'heavy', 'very_heavy']);
const SOURCES = new Set(['generated', 'legacy-import']);
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

const validStep = (s: unknown) =>
  isObj(s) &&
  isStr(s.k) &&
  s.k.length < 80 &&
  (s.tex === undefined || (isStr(s.tex) && s.tex.length < 20000)) &&
  (s.p === undefined || (isObj(s.p) && Object.values(s.p).every((v) => isStr(v) || typeof v === 'number')));

/** Structural validation of one exercise record (rendered content goes through KaTeX with trust=false).
 * Every field the views read is required with its type, so a hand-edited or truncated file is rejected with a
 * message instead of crashing a view later (AUD-008: a record without `verification` blanked the app). */
export function validateExercise(e: unknown): e is Exercise {
  if (!isObj(e)) return false;
  const x = e;
  const q = x.question;
  const a = x.answer;
  const v = x.verification;
  const p = x.provenance;
  return (
    isStr(x.id) &&
    ID_RE.test(x.id) &&
    isStr(x.category) &&
    CAT_IDS.has(x.category) &&
    isStr(x.subcategory) &&
    x.subcategory.length < 80 &&
    typeof x.difficulty === 'number' &&
    [1, 2, 3, 4, 5].includes(x.difficulty) &&
    isStr(x.handwritingIntensity) &&
    HANDWRITING.has(x.handwritingIntensity) &&
    isObj(q) &&
    isStr(q.latex) &&
    isStr(q.plainText) &&
    isStr(q.instructionKey) &&
    q.latex.length < 20000 &&
    isObj(a) &&
    isStr(a.latex) &&
    a.latex.length < 20000 &&
    isStr(a.plainText) &&
    Array.isArray(x.solutionSteps) &&
    x.solutionSteps.length < 400 &&
    x.solutionSteps.every(validStep) &&
    isObj(v) &&
    typeof v.passed === 'boolean' &&
    Array.isArray(v.checks) &&
    v.checks.length < 50 &&
    v.checks.every(isStr) &&
    isObj(p) &&
    isStr(p.source) &&
    SOURCES.has(p.source) &&
    (p.legacyId === undefined || isStr(p.legacyId)) &&
    isStr(x.seed) &&
    x.seed.length < 200 &&
    isStr(x.fingerprint) &&
    x.fingerprint.length < 200
  );
}

export interface BatchFile {
  format: 'algevia-batch';
  schemaVersion: string;
  exported: string;
  exercises: Exercise[];
}
/** The in-app import marker (AUD-012) is dropped: a re-imported file is checked again from scratch. */
export const exportBatch = (exercises: Exercise[]): string =>
  JSON.stringify({
    format: 'algevia-batch',
    schemaVersion: SCHEMA_VERSION,
    exported: new Date().toISOString(),
    exercises: exercises.map(withoutImportMark),
  } satisfies BatchFile);

export function importBatch(text: string): Exercise[] {
  let doc: Partial<BatchFile> | null;
  try {
    doc = safeParse(text) as Partial<BatchFile> | null;
  } catch {
    doc = null; // not JSON at all
  }
  if (!doc || doc.format !== 'algevia-batch') throw new ImportError('format', 'missing "format": "algevia-batch"');
  if (doc.schemaVersion !== SCHEMA_VERSION)
    throw new ImportError('schemaVersion', `unsupported schemaVersion ${String(doc.schemaVersion)}`, {
      v: String(doc.schemaVersion),
    });
  if (!Array.isArray(doc.exercises)) throw new ImportError('exercises', '"exercises" must be an array');
  if (doc.exercises.length > MAX_BATCH)
    throw new ImportError('tooMany', `more than ${MAX_BATCH} exercises`, { n: MAX_BATCH });
  const bad = doc.exercises.findIndex((e) => !validateExercise(e));
  if (bad >= 0) throw new ImportError('invalidRecord', `exercise #${bad + 1} is invalid`, { n: bad + 1 });
  return doc.exercises;
}

// ---------------------------------------------------------------- copy / text export
export type CopyContent = 'q' | 'qa' | 'qs';
export type CopyFormat = 'plain' | 'markdown' | 'latex' | 'json';

export function formatExercises(
  list: Exercise[],
  content: CopyContent,
  format: CopyFormat,
  stepLabel: (k: string, p?: Record<string, string | number>) => string,
): string {
  if (format === 'json') {
    const strip = list.map((e) =>
      content === 'q'
        ? { id: e.id, category: e.category, difficulty: e.difficulty, question: e.question }
        : content === 'qa'
          ? {
              id: e.id,
              category: e.category,
              difficulty: e.difficulty,
              question: e.question,
              answer: { latex: e.answer.latex, plainText: e.answer.plainText },
            }
          : withoutImportMark(e),
    );
    return JSON.stringify(strip, null, 1);
  }
  return list
    .map((e, i) => {
      const n = i + 1;
      const q =
        format === 'latex'
          ? e.question.latex
          : format === 'markdown'
            ? `$$${e.question.latex}$$`
            : e.question.plainText;
      const lines = [format === 'markdown' ? `**${n}. ${e.id}**` : `${n}. [${e.id}]`, q];
      if (content !== 'q')
        lines.push(
          format === 'plain'
            ? `= ${e.answer.plainText}`
            : format === 'markdown'
              ? `Answer: $${e.answer.latex}$`
              : `% answer\n${e.answer.latex}`,
        );
      if (content === 'qs')
        for (const s of e.solutionSteps) {
          const label = stepLabel(s.k, s.p);
          lines.push(
            format === 'markdown'
              ? `- ${label}${s.tex ? `: $${s.tex}$` : ''}`
              : format === 'latex'
                ? `% ${label}${s.tex ? `\n${s.tex}` : ''}`
                : `  - ${label}${s.tex ? `: ${s.tex}` : ''}`,
          );
        }
      return lines.join('\n');
    })
    .join('\n\n');
}
