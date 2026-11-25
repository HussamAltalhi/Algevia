// Portable JSON import/export with defensive validation (size limits, schema checks, prototype-pollution guard).
import type { Exercise } from '../core/types.ts';
import { SCHEMA_VERSION } from '../core/types.ts';
import { CATEGORIES } from '../engines/math/registry.ts';

export const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
export const MAX_BATCH = 5000;

/** JSON.parse that drops __proto__/constructor/prototype keys. */
export function safeParse(text: string): unknown {
  return JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
}

export function download(name: string, data: string, type = 'application/json') {
  const safe = name.replace(/[^\w.\-]+/g, '_').slice(0, 80);
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = safe;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function readFileText(file: File): Promise<string> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error(`file larger than ${MAX_IMPORT_BYTES / 1024 / 1024} MB`);
  return file.text();
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const CAT_IDS = new Set(CATEGORIES.map((c) => c.id));

/** Structural validation of one exercise record (rendered content goes through KaTeX with trust=false). */
export function validateExercise(e: unknown): e is Exercise {
  if (typeof e !== 'object' || e === null) return false;
  const x = e as Record<string, unknown>;
  const q = x.question as Record<string, unknown> | undefined;
  const a = x.answer as Record<string, unknown> | undefined;
  return (
    isStr(x.id) && x.id.length <= 40 &&
    isStr(x.category) && CAT_IDS.has(x.category) &&
    typeof x.difficulty === 'number' && [1, 2, 3, 4, 5].includes(x.difficulty) &&
    !!q && isStr(q.latex) && isStr(q.plainText) && q.latex.length < 20000 &&
    !!a && isStr(a.latex) && isStr(a.plainText) &&
    Array.isArray(x.solutionSteps) && x.solutionSteps.length < 400 &&
    x.solutionSteps.every((s) => typeof s === 'object' && s !== null && isStr((s as Record<string, unknown>).k) && (((s as Record<string, unknown>).tex === undefined) || isStr((s as Record<string, unknown>).tex)))
  );
}

export interface BatchFile {
  format: 'algevia-batch';
  schemaVersion: string;
  exported: string;
  exercises: Exercise[];
}
export const exportBatch = (exercises: Exercise[]): string =>
  JSON.stringify({ format: 'algevia-batch', schemaVersion: SCHEMA_VERSION, exported: new Date().toISOString(), exercises } satisfies BatchFile);

export function importBatch(text: string): Exercise[] {
  const doc = safeParse(text) as Partial<BatchFile> | null;
  if (!doc || doc.format !== 'algevia-batch') throw new Error('missing "format": "algevia-batch"');
  if (doc.schemaVersion !== SCHEMA_VERSION) throw new Error(`unsupported schemaVersion ${String(doc.schemaVersion)}`);
  if (!Array.isArray(doc.exercises)) throw new Error('"exercises" must be an array');
  if (doc.exercises.length > MAX_BATCH) throw new Error(`more than ${MAX_BATCH} exercises`);
  const bad = doc.exercises.findIndex((e) => !validateExercise(e));
  if (bad >= 0) throw new Error(`exercise #${bad + 1} is invalid`);
  return doc.exercises;
}

// ---------------------------------------------------------------- copy / text export
export type CopyContent = 'q' | 'qa' | 'qs';
export type CopyFormat = 'plain' | 'markdown' | 'latex' | 'json';

export function formatExercises(list: Exercise[], content: CopyContent, format: CopyFormat, stepLabel: (k: string, p?: Record<string, string | number>) => string): string {
  if (format === 'json') {
    const strip = list.map((e) =>
      content === 'q'
        ? { id: e.id, category: e.category, difficulty: e.difficulty, question: e.question }
        : content === 'qa'
          ? { id: e.id, category: e.category, difficulty: e.difficulty, question: e.question, answer: { latex: e.answer.latex, plainText: e.answer.plainText } }
          : e,
    );
    return JSON.stringify(strip, null, 1);
  }
  return list
    .map((e, i) => {
      const n = i + 1;
      const q = format === 'latex' ? e.question.latex : format === 'markdown' ? `$$${e.question.latex}$$` : e.question.plainText;
      const lines = [format === 'markdown' ? `**${n}. ${e.id}**` : `${n}. [${e.id}]`, q];
      if (content !== 'q') lines.push(format === 'plain' ? `= ${e.answer.plainText}` : format === 'markdown' ? `Answer: $${e.answer.latex}$` : `% answer\n${e.answer.latex}`);
      if (content === 'qs')
        for (const s of e.solutionSteps) {
          const label = stepLabel(s.k, s.p);
          lines.push(format === 'markdown' ? `- ${label}${s.tex ? `: $${s.tex}$` : ''}` : format === 'latex' ? `% ${label}${s.tex ? `\n${s.tex}` : ''}` : `  - ${label}${s.tex ? `: ${s.tex}` : ''}`);
        }
      return lines.join('\n');
    })
    .join('\n\n');
}
