// AUD-013: the practice pages keep their state while the user visits other pages — the batch, which answers and
// solutions are shown, the display mode, filters, page and position, and the form that produced the batch. Held in
// memory for the open tab only (no storage, no database): a reload starts afresh. Mathematics and Mixed Practice keep
// separate states. Saved batches remain the JSON export/import files.
import type { Difficulty, Exercise } from '../core/types.ts';
import type { CopyContent, CopyFormat } from '../data/io.ts';
import type { GenConstraints } from '../engines/math/options.ts';

export type PracticeMode = 'single' | 'batch' | 'questions' | 'solutions';
/** FB-05: browse (the original page, records nothing), practice (answer and check) or test. */
export type Activity = 'browse' | 'practice' | 'test';

export interface PracticeSession {
  category: string;
  cats: string[];
  level: Difficulty | 'mixed';
  qtyChoice: number | 'custom';
  custom: number;
  source: 'corpus' | 'generate';
  /** AUD-014: generation options (source "generate", one category) */
  genOpts?: GenConstraints;
  seed: string;
  mode: PracticeMode;
  activity?: Activity;
  filter: string;
  levelFilter: number | 'all';
  page: number;
  pageSize: number;
  single: number;
  selected: Set<string>;
  copyContent: CopyContent;
  copyFormat: CopyFormat;
  items: Exercise[];
  answers: Set<string>;
  solutions: Set<string>;
}

const sessions = new Map<'math' | 'mixed' | 'cs', PracticeSession>();

export const practiceSession = (page: 'math' | 'mixed' | 'cs'): PracticeSession | undefined => sessions.get(page);
export const savePracticeSession = (page: 'math' | 'mixed' | 'cs', state: PracticeSession): void =>
  void sessions.set(page, state);
