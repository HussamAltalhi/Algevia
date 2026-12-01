// Exercise record schema v2.0 (see docs/EXERCISE_SCHEMA.md and data/schemas/exercise.schema.json).

export const SCHEMA_VERSION = '2.0';

export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type Handwriting = 'light' | 'moderate' | 'heavy' | 'very_heavy';

export interface TexText {
  latex: string;
  plainText: string;
}

/** One solution step. `k` is a localization key (i18n "step.<k>"); params fill placeholders. */
export interface Step {
  k: string;
  p?: Record<string, string | number>;
  tex?: string;
}

export interface Verification {
  /** Names of independent checks that actually executed and passed. */
  checks: string[];
  passed: boolean;
  verifier: string;
}

/** How an exercise read from an imported batch file was re-checked (AUD-012); set in the app, never exported. */
export type ImportCheck = 'corpus' | 'regenerated' | 'verifier' | 'current';

export interface Provenance {
  source: 'generated' | 'legacy-import';
  legacyId?: string;
  legacyHash?: string;
  importCheck?: ImportCheck;
}

export interface Exercise {
  id: string;
  schemaVersion: string;
  category: string; // registry id, e.g. "C04"
  subcategory: string;
  difficulty: Difficulty;
  handwritingIntensity: Handwriting;
  question: TexText & { instructionKey: string };
  data: unknown; // structured mathematical data (category-specific, documented per category)
  answer: TexText & { value: unknown };
  solutionSteps: Step[];
  verification: Verification;
  seed: string;
  generatorVersion: string;
  fingerprint: string;
  /** Cross-category key of the underlying problem (e.g. the same linear system used by several methods). */
  crossFingerprint?: string;
  provenance: Provenance;
}

export interface GenOptions {
  difficulty: Difficulty;
  subcategory?: string;
  /** Inclusive magnitude for the intended integer answer entries. */
  answerRange?: number;
  allowZero?: boolean;
  allowNegative?: boolean;
  dimension?: 2 | 3;
}

export const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];

export function handwritingFromSteps(steps: number, cells = 0): Handwriting {
  const w = steps + cells / 6;
  if (w <= 4) return 'light';
  if (w <= 8) return 'moderate';
  if (w <= 14) return 'heavy';
  return 'very_heavy';
}
