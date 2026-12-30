// FB-08 (owner feedback, D-62): Performance Dashboard metrics, computed from local learning sessions only.
// Definitions (also in docs/ASSESSMENT.md §4):
//   question       = one mathematics item of a practice session or a SUBMITTED test (browsing never creates one; a
//                    test still in progress is not graded, so its answers count only after submission);
//   scored outcome = test: the submitted answer; practice: the FIRST check (later checks are retries and never raise
//                    correctness — they are reported separately as "corrected after retry");
//   answered       = scored outcome correct or incorrect (unanswered and unassessable excluded);
//   accuracy       = correct / answered;
//   attempts       = every check made (practice) + every answered test question;
//   unique solved  = distinct exercise ids (id + fingerprint) with at least one correct scored outcome;
//   average score  = mean percentage of completed tests; best score = their maximum;
//   study time     = sum of active time of every session (all activities); time per question = active time of
//                    mathematics sessions / answered questions;
//   assisted       = a hint or the solution was shown before the scored answer (practice) or used at all;
//   puzzle completion rate = completed puzzles / played puzzles (puzzles are never mixed into mathematics scores);
//   mental arithmetic = right answers / answers given in all rounds, and active time / answers given: two figures, kept
//                    apart from each other and from mathematics accuracy; a round without an answer counts for neither.
// A session is counted once (sessions are keyed by their id, so synchronised copies cannot double).
import { PUZZLE_KINDS, type LearningSession, type MathItem, type PuzzleItem } from './types.ts';
import { isCustom } from './custom.ts';
import { finalOutcome } from './scoring.ts';

export interface Filters {
  from: number | null; // inclusive, ms
  to: number | null; // exclusive, ms
  activity: 'all' | LearningSession['activity'];
  mode: 'all' | LearningSession['mode'];
  category: string | 'all';
  difficulty: number | 'all';
  language: 'all' | 'ar' | 'en';
  /** Release K (D-73): only mathematics (C…) or only Computer Science (CS…) exercises; absent = both */
  domain?: 'math' | 'cs';
}
export const ALL_FILTERS: Filters = {
  from: null,
  to: null,
  activity: 'all',
  mode: 'all',
  category: 'all',
  difficulty: 'all',
  language: 'all',
};

export type Scored = 'correct' | 'incorrect' | 'unanswered' | 'unassessable';

/** The outcome a question counts with on the dashboard (see the definitions above). */
export function scoredOutcome(item: MathItem, mode: LearningSession['mode']): Scored {
  if (mode === 'test') return finalOutcome(item, 'test');
  const first = item.attempts[0];
  if (!first) return 'unanswered';
  if (first.outcome === 'unassessable') return 'unassessable';
  return first.outcome === 'correct' ? 'correct' : 'incorrect';
}
const assistedBeforeScore = (item: MathItem, mode: LearningSession['mode']) =>
  mode === 'test'
    ? false
    : item.attempts[0]
      ? item.attempts[0].hints > 0 || item.attempts[0].revealed
      : item.hints > 0 || item.revealed;

export interface Bucket {
  key: string;
  answered: number;
  correct: number;
  accuracy: number | null;
}

export interface Metrics {
  sessions: number;
  attempts: number;
  questions: number;
  answered: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  unassessable: number;
  accuracy: number | null;
  uniqueSolved: number;
  correctedAfterRetry: number;
  assisted: number;
  unassisted: number;
  testsCompleted: number;
  averageScore: number | null;
  bestScore: number | null;
  studyMs: number;
  mathMs: number;
  msPerQuestion: number | null;
  byCategory: Bucket[];
  byDifficulty: Bucket[];
  byDay: (Bucket & { day: number })[];
  puzzles: Record<
    PuzzleItem['kind'],
    { played: number; completed: number; assisted: number; avgPercent: number | null }
  >;
  /** the answers of all rounds of mental arithmetic (Release Y, §33); accuracy null below MIN_EVIDENCE answers */
  mental: { answered: number; correct: number; accuracy: number | null; msPerAnswer: number | null };
  strongest: Bucket[];
  needsPractice: Bucket[];
}

/** The questions answered in a round of mental arithmetic, right or wrong: its answers stand in `progress`. */
export const mentalAnswers = (it: Pick<PuzzleItem, 'progress'>) => (it.progress ? it.progress.split(',').length : 0);

/** Minimum answers without help before a category is called strong or weak. */
export const MIN_EVIDENCE = 5;
/** From here a category can be among the strongest, below it needs practice: the limit of "proficient" (mastery.ts). */
export const STRONG_PERCENT = 70;
const rate = (c: number, n: number) => (n > 0 ? Math.round((c / n) * 1000) / 10 : null);

export function sessionMatches(s: LearningSession, f: Filters): boolean {
  if (s.status === 'abandoned') return false;
  if (f.from !== null && s.startedAt < f.from) return false;
  if (f.to !== null && s.startedAt >= f.to) return false;
  if (f.activity !== 'all' && s.activity !== f.activity) return false;
  if (f.mode !== 'all' && s.mode !== f.mode) return false;
  // language: a puzzle's own language (Sudoku: the interface language it was played in); mathematics exercises are
  // language-independent and are never filtered out by it
  if (f.language !== 'all' && s.activity !== 'math') {
    const it = s.items[0] as PuzzleItem | undefined;
    if ((it?.ref.language ?? s.language) !== f.language) return false;
  }
  return true;
}
const isCs = (category: string) => /^CS\d/.test(category);
const inDomain = (it: MathItem, f: Filters) => !f.domain || isCs(it.ref.category) === (f.domain === 'cs');
export const itemMatches = (it: MathItem, f: Filters) =>
  inDomain(it, f) &&
  (f.category === 'all' || it.ref.category === f.category) &&
  (f.difficulty === 'all' || it.ref.difficulty === f.difficulty);

/** Local midnight of a timestamp (days are the owner's calendar days). */
export const dayOf = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const DAY = 86_400_000;
/** Local midnight `n` calendar days after the day of `at` — any time of that day (safe across daylight-saving changes). */
export const addDays = (at: number, n: number) => dayOf(dayOf(at) + n * DAY + DAY / 2);

/** The part of a session's active time that belongs to some of its questions: by the questions' own time, or by their
 *  number where none was recorded (practice). */
export function timeOf(s: LearningSession, items: readonly MathItem[]): number {
  const all = s.items.filter((i): i is MathItem => i.kind === 'math');
  if (items.length === all.length) return s.activeMs;
  const sum = (xs: readonly MathItem[]) => xs.reduce((a, i) => a + i.activeMs, 0);
  const total = sum(all);
  return Math.round((s.activeMs * (total ? sum(items) : items.length)) / (total || all.length));
}

export function computeMetrics(all: LearningSession[], f: Filters): Metrics {
  const seen = new Set<string>();
  const sessions = all.filter((s) => {
    if (seen.has(s.id)) return false;
    seen.add(s.id);
    return !isCustom(s) && sessionMatches(s, f);
  });
  const m: Metrics = {
    sessions: sessions.length,
    attempts: 0,
    questions: 0,
    answered: 0,
    correct: 0,
    incorrect: 0,
    unanswered: 0,
    unassessable: 0,
    accuracy: null,
    uniqueSolved: 0,
    correctedAfterRetry: 0,
    assisted: 0,
    unassisted: 0,
    testsCompleted: 0,
    averageScore: null,
    bestScore: null,
    studyMs: 0,
    mathMs: 0,
    msPerQuestion: null,
    byCategory: [],
    byDifficulty: [],
    byDay: [],
    puzzles: Object.fromEntries(
      PUZZLE_KINDS.map((k) => [k, { played: 0, completed: 0, assisted: 0, avgPercent: null }]),
    ) as Metrics['puzzles'],
    mental: { answered: 0, correct: 0, accuracy: null, msPerAnswer: null },
    strongest: [],
    needsPractice: [],
  };
  const cats = new Map<string, Bucket>();
  const alone = new Map<string, Bucket>(); // by category, only answers without help
  const levels = new Map<string, Bucket>();
  const days = new Map<number, Bucket & { day: number }>();
  const solved = new Set<string>();
  const testScores: number[] = [];
  let mentalMs = 0;
  const puzzlePct: Record<string, number[]> = Object.fromEntries(PUZZLE_KINDS.map((k) => [k, []]));
  const bump = (map: Map<string, Bucket>, key: string, ok: boolean) => {
    const b = map.get(key) ?? { key, answered: 0, correct: 0, accuracy: null };
    b.answered++;
    if (ok) b.correct++;
    map.set(key, b);
  };
  for (const s of sessions) {
    m.studyMs += s.activeMs;
    if (s.activity === 'math') {
      const items = s.items.filter((i): i is MathItem => i.kind === 'math' && itemMatches(i, f));
      if (!items.length && (f.category !== 'all' || f.difficulty !== 'all' || f.domain)) continue;
      m.mathMs += timeOf(s, items);
      // a test counts under a filter only when all its questions match, as in progress.ts
      if (s.mode === 'test' && s.status === 'completed' && items.length === s.items.length) {
        m.testsCompleted++;
        if (s.summary.kind === 'math' && s.summary.percent !== null) testScores.push(s.summary.percent);
      }
      if (s.mode === 'test' && s.status !== 'completed') continue; // answers stay hidden until submission
      for (const it of items) {
        m.questions++;
        const o = scoredOutcome(it, s.mode);
        m.attempts +=
          s.mode === 'test'
            ? o === 'correct' || o === 'incorrect'
              ? 1
              : 0
            : it.attempts.length + (it.moreAttempts ?? 0);
        if (o === 'unassessable') {
          m.unassessable++;
          continue;
        }
        if (o === 'unanswered') {
          m.unanswered++;
          continue;
        }
        m.answered++;
        const ok = o === 'correct';
        if (ok) {
          m.correct++;
          solved.add(`${it.ref.id}|${it.ref.fingerprint}`);
        } else {
          m.incorrect++;
          if (s.mode !== 'test' && it.attempts.some((a) => a.outcome === 'correct')) m.correctedAfterRetry++;
        }
        if (assistedBeforeScore(it, s.mode)) m.assisted++;
        else {
          m.unassisted++;
          bump(alone, it.ref.category, ok);
        }
        bump(cats, it.ref.category, ok);
        bump(levels, String(it.ref.difficulty), ok);
        const d = dayOf(s.startedAt);
        const b = days.get(d) ?? { key: String(d), day: d, answered: 0, correct: 0, accuracy: null };
        b.answered++;
        if (ok) b.correct++;
        days.set(d, b);
      }
    } else if (f.category === 'all' && f.difficulty === 'all') {
      const it = s.items[0] as PuzzleItem | undefined;
      if (!it) continue;
      const p = m.puzzles[it.kind] as Metrics['puzzles'][PuzzleItem['kind']] | undefined;
      if (!p) continue; // a kind from a newer app version (synced from another device): not counted here
      p.played++;
      if (it.completed) p.completed++;
      if (it.hints > 0 || it.revealed) p.assisted++;
      if (it.total > 0) puzzlePct[it.kind].push((it.correct / it.total) * 100);
      if (it.kind === 'mental' && mentalAnswers(it)) {
        m.mental.answered += mentalAnswers(it);
        m.mental.correct += it.correct;
        mentalMs += s.activeMs;
      }
    }
  }
  m.uniqueSolved = solved.size;
  m.accuracy = rate(m.correct, m.answered);
  m.msPerQuestion = m.answered > 0 ? Math.round(m.mathMs / m.answered) : null;
  m.averageScore = testScores.length
    ? Math.round((testScores.reduce((a, b) => a + b, 0) / testScores.length) * 10) / 10
    : null;
  m.bestScore = testScores.length ? Math.max(...testScores) : null;
  for (const k of PUZZLE_KINDS) {
    const xs = puzzlePct[k];
    m.puzzles[k].avgPercent = xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;
  }
  if (m.mental.answered >= MIN_EVIDENCE) m.mental.accuracy = rate(m.mental.correct, m.mental.answered);
  if (m.mental.answered) m.mental.msPerAnswer = Math.round(mentalMs / m.mental.answered);
  const fin = (b: Bucket) => ({ ...b, accuracy: rate(b.correct, b.answered) });
  m.byCategory = [...cats.values()].map(fin).sort((a, b) => a.key.localeCompare(b.key));
  m.byDifficulty = [...levels.values()].map(fin).sort((a, b) => a.key.localeCompare(b.key));
  m.byDay = [...days.values()].map((b) => ({ ...fin(b), day: b.day })).sort((a, b) => a.day - b.day);
  // from answers without help: an answer typed after its solution was shown says nothing about strength
  const byAcc = [...alone.values()]
    .map(fin)
    .filter((b) => b.answered >= MIN_EVIDENCE)
    .sort((a, b) => b.accuracy! - a.accuracy! || b.answered - a.answered || a.key.localeCompare(b.key));
  m.strongest = byAcc.filter((b) => b.accuracy! >= STRONG_PERCENT).slice(0, 3);
  m.needsPractice = byAcc
    .filter((b) => b.accuracy! < STRONG_PERCENT)
    .reverse()
    .slice(0, 3);
  return m;
}

/** Filters for "the last n days" ending now. */
export const lastDays = (n: number, now = Date.now()): Pick<Filters, 'from' | 'to'> => ({
  from: addDays(dayOf(now), 1 - n),
  to: null,
});
