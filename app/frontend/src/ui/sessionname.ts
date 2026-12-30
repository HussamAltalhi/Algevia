// How a recorded session is named (Algevia 4.0 Release AA, D-90): its subject, what it practised and, for a puzzle, how it
// ended. One place for Results History, Home, My Workspace, the daily pack, the search and the links of notes.
import '../i18n/sessions.strings.ts';
import '../i18n/puzzles.strings.ts';
import { ALL_CATEGORIES } from '../engines/catalog.ts';
import type { Lang } from '../i18n/strings.ts';
import { examOf, examPhase } from '../learning/exam.ts';
import { solvedAlone } from '../learning/progress.ts';
import { deadlineOf } from '../learning/tests.ts';
import { isPuzzleKind, type LearningSession, type PuzzleItem } from '../learning/types.ts';

export type T = ((key: string, p?: Record<string, string | number>) => string) & { lang: Lang };
const itemOf = (s: LearningSession) => s.items[0] as PuzzleItem;

/** The name of a puzzle type. */
export function puzzleName(t: T, kind: string): string {
  if (kind === 'sudoku') return t('nav.sudoku');
  if (kind === 'crossword') return t('nav.crosswords');
  if (kind === 'wordsearch') return t('nav.wordsearch');
  return isPuzzleKind(kind) ? t(`logic.kind.${kind}`) : t('history.newerKind', { kind });
}
/** Difficulty as the puzzle's own page names it. */
export function levelName(t: T, kind: string, level: string): string {
  if (kind === 'wordsearch') return ['easy', 'medium', 'hard'].includes(level) ? t(`ws.diff.${level}`) : level;
  const n = Number(level);
  if (!Number.isInteger(n) || n < 1 || n > 5) return '';
  return kind === 'sudoku' || kind === 'crossword' ? `L${n} · ${t(`level.${n}`)}` : t('logic.level', { n });
}
export const levelText = (t: T, { kind, ref: { params: p } }: PuzzleItem): string =>
  levelName(t, kind, String((kind === 'wordsearch' || kind === 'sudoku' ? p.difficulty : p.level) ?? ''));

const categories = (s: LearningSession) => [
  ...new Set((s.batch ?? s.items.flatMap((i) => (i.kind === 'math' ? [i.ref] : []))).map((r) => r.category)),
];
const cs = (category: string) => /^CS\d/.test(category);
/** A practice or test of Computer Science only. */
export function isCs(s: LearningSession): boolean {
  const ids = categories(s);
  return ids.length > 0 && ids.every(cs);
}
/** "Mathematics", "Computer Science", "Sudoku" */
export function subjectOf(t: T, s: LearningSession): string {
  if (s.activity !== 'math') return puzzleName(t, s.activity);
  return t(isCs(s) ? 'nav.cs' : categories(s).some(cs) ? 'session.mixed' : 'nav.mathematics');
}
/** "Mathematics · Practice", "Mathematics · Exam", "Sudoku" */
export const sessionName = (t: T, s: LearningSession): string =>
  s.activity === 'math'
    ? `${subjectOf(t, s)} · ${t(s.config?.exam ? 'session.exam' : `assess.activity.${s.mode}`)}`
    : subjectOf(t, s);
/** What it was about: the title of an exam, two categories and how many more there are, or the level of a puzzle. */
export function topicOf(t: T, s: LearningSession): string {
  if (s.activity !== 'math') return levelText(t, itemOf(s));
  if (s.config?.exam?.title) return s.config.exam.title;
  const ids = categories(s);
  const names = ids
    .slice(0, 2)
    .map((id) => {
      const c = ALL_CATEGORIES.find((x) => x.id === id);
      return c ? (t.lang === 'ar' ? c.nameAr : c.nameEn) : id;
    })
    .join(t.lang === 'ar' ? '، ' : ', ');
  return ids.length > 2 ? t('session.more', { names, n: ids.length - 2 }) : names;
}

export type PuzzleEnd = 'alone' | 'again' | 'tries' | 'helped' | 'finished' | 'shown' | 'time' | 'early' | 'ended';
/** How a puzzle ended (docs/ASSESSMENT.md §6); null while it can go on. */
export function puzzleEnd(s: LearningSession): PuzzleEnd | null {
  const it = itemOf(s);
  if (it.completed) {
    if (it.kind === 'mental') return 'finished'; // its answers are counted beside it
    if (it.hints || it.revealed) return 'helped';
    return it.again ? 'again' : solvedAlone(it) ? 'alone' : 'tries';
  }
  if (it.revealed) return 'shown';
  if (it.stopped) return it.stopped === 'time' ? 'time' : 'early';
  return s.status === 'active' ? null : 'ended';
}
/** How far a puzzle is: while it can go on, what is filled in, right or not. How much of it is right is what "Check" tells, and
 *  that counts as help (D-90). */
export const doneOf = (s: LearningSession): number => {
  const it = itemOf(s);
  return s.status === 'active' ? (it.filled ?? it.correct) : it.correct;
};

const FORM = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } as const;
const dates: Record<Lang, Intl.DateTimeFormat> = {
  ar: new Intl.DateTimeFormat('ar', FORM),
  en: new Intl.DateTimeFormat('en', FORM),
};
export const stamp = (t: T, at: number): string => dates[t.lang].format(at);
/** The clock of a test runs on while it is closed: until when it, or the open section of an exam, can be answered. Without a
 *  time limit: when it was last worked on. */
function testTime(t: T, s: LearningSession, now: number): string {
  const until = (at: number) => (now < at ? t('cont.until', { when: stamp(t, at) }) : t('cont.over'));
  const exam = examOf(s);
  if (!exam) {
    const end = deadlineOf(s);
    return end === null ? stamp(t, s.updatedAt) : until(end);
  }
  const p = examPhase(exam.spec, exam.marks, s.startedAt, now);
  if (p.phase === 'over') return t('cont.over');
  if (p.phase === 'break') return t('cont.break', { when: stamp(t, p.until) });
  return p.deadline === null ? stamp(t, s.updatedAt) : until(p.deadline);
}
/** One line about a test that can go on. */
export const testLine = (t: T, s: LearningSession, answered: number, now: number): string =>
  [
    t(s.config?.exam ? 'cont.exam' : 'cont.test', { name: topicOf(t, s) }),
    t('cont.answered', { a: answered, n: s.items.length }),
    testTime(t, s, now),
  ].join(' · ');
/** A test that was not submitted: its marks, the right answers and the solutions stay hidden (docs/ASSESSMENT.md §4). */
export const isRunningTest = (s: LearningSession) => s.mode === 'test' && s.status === 'active';
/** One line about a recorded session. */
export function sessionLine(t: T, s: LearningSession): string {
  const when = stamp(t, s.startedAt);
  const sum = s.summary;
  const end = sum.kind === 'math' ? null : puzzleEnd(s);
  const result =
    sum.kind === 'math'
      ? isRunningTest(s)
        ? t('cont.answered', { a: sum.answered, n: s.items.length })
        : t('ws.recent.math', { a: sum.answered, c: sum.correct })
      : end
        ? t(`session.end.${end}`)
        : t('ws.recent.progress', { a: doneOf(s), n: sum.total });
  return [sessionName(t, s), topicOf(t, s), result, when].filter(Boolean).join(' · ');
}
