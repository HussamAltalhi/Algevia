// Building and resolving learning records (FB-05–FB-09).
import type { Difficulty, Exercise } from '../core/types.ts';
import { loadById, loadRootManifest } from '../data/corpus.ts';
import { extraDatasetOf, regenerate } from '../engines/math/registry.ts';
import { ulid } from '../cloud/ulid.ts';
import { answerSpec, assess, type TypedAnswer } from './assess.ts';
import { summarize } from './scoring.ts';
import {
  MAX_ATTEMPTS,
  SESSION_SCHEMA,
  type Activity,
  type LearningSession,
  type MathAttempt,
  type MathItem,
  type MathRef,
  type Mode,
  type PuzzleItem,
} from './types.ts';

let datasetVersion: string | null = null;
/** The published dataset version (read once from the root manifest; null when it cannot be read offline). */
export async function currentDatasetVersion(): Promise<string | null> {
  if (datasetVersion) return datasetVersion;
  try {
    datasetVersion = (await loadRootManifest()).datasetVersion;
  } catch {
    /* offline and not cached */
  }
  return datasetVersion;
}

/** Version of the learning-record writer (bumped when the meaning of a recorded field changes). */
const BUILD = 'learning@1';

/** `dataset` is the baseline version; an exercise of the extension dataset (Release C) records the extension's. */
export function mathRef(ex: Exercise, dataset: string | null): MathRef {
  const generated = ex.id.startsWith('G-');
  const extra = extraDatasetOf(ex.category);
  if (extra) dataset = extra.version;
  return {
    id: ex.id,
    category: ex.category,
    subcategory: ex.subcategory,
    difficulty: ex.difficulty,
    fingerprint: ex.fingerprint,
    generatorVersion: ex.generatorVersion,
    source: generated ? 'generated' : 'corpus',
    ...(generated ? { seed: ex.seed } : dataset ? { datasetVersion: dataset } : {}),
  };
}

export function newMathItem(ex: Exercise, dataset: string | null): MathItem {
  return { kind: 'math', ref: mathRef(ex, dataset), points: 1, attempts: [], hints: 0, revealed: false, activeMs: 0 };
}

export function newSession(
  activity: Activity,
  mode: Mode,
  language: 'ar' | 'en',
  items: LearningSession['items'],
  extra: Partial<LearningSession> = {},
): LearningSession {
  const now = Date.now();
  const s: LearningSession = {
    schema: SESSION_SCHEMA,
    id: ulid(),
    activity,
    mode,
    status: 'active',
    startedAt: now,
    updatedAt: now,
    endedAt: null,
    activeMs: 0,
    language,
    items,
    summary: { kind: 'math', questions: 0 } as LearningSession['summary'],
    app: { datasetVersion, build: BUILD },
    ...extra,
  };
  return { ...s, summary: summarize(s) };
}

/** Assess and append a practice attempt (incomplete or malformed answers are not attempts: the caller asks the
 * owner to complete them). Returns the updated item and the attempt. */
export function addAttempt(
  item: MathItem,
  ex: Exercise,
  answer: TypedAnswer,
): { item: MathItem; attempt: MathAttempt } {
  const a = assess(answerSpec(ex), answer);
  const attempt: MathAttempt = {
    at: Date.now(),
    answer,
    outcome: a.outcome,
    correctFields: a.correctFields,
    totalFields: a.totalFields,
    hints: item.hints,
    revealed: item.revealed,
  };
  const attempts = item.attempts.length < MAX_ATTEMPTS ? [...item.attempts, attempt] : item.attempts;
  const moreAttempts = item.attempts.length < MAX_ATTEMPTS ? item.moreAttempts : (item.moreAttempts ?? 0) + 1;
  return { item: { ...item, attempts, ...(moreAttempts ? { moreAttempts } : {}) }, attempt };
}

/** Test: the held answer of a question (assessed on every change so a resumed test keeps its state). */
export function setFinal(item: MathItem, ex: Exercise, answer: TypedAnswer): MathItem {
  const a = assess(answerSpec(ex), answer);
  return {
    ...item,
    final: {
      at: Date.now(),
      answer,
      outcome: a.outcome,
      correctFields: a.correctFields,
      totalFields: a.totalFields,
      hints: 0,
      revealed: false,
    },
  };
}

export type Resolved = { ex: Exercise; changed: boolean } | { ex: null; reason: 'missing' | 'offline' };

/** The exercise a reference points to: the corpus record by id, or the generated exercise from its seed. `changed`
 * means the exercise's fingerprint differs from the recorded one (the dataset or generator changed since). */
export async function resolveRef(ref: MathRef): Promise<Resolved> {
  try {
    const ex =
      ref.source === 'generated' && ref.seed
        ? regenerate(ref.category, ref.seed, ref.difficulty as Difficulty)
        : await loadById(ref.id);
    if (!ex) return { ex: null, reason: 'missing' };
    return { ex, changed: ex.fingerprint !== ref.fingerprint };
  } catch {
    return { ex: null, reason: navigator.onLine ? 'missing' : 'offline' };
  }
}

export const isPuzzleItem = (i: LearningSession['items'][number]): i is PuzzleItem => i.kind !== 'math';
