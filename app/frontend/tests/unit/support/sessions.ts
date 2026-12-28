// Synthetic learning sessions for the personal-learning tests (Release X). Fixed times, no real data.
import type { Difficulty } from '../../../src/core/types.ts';
import { summarize } from '../../../src/learning/scoring.ts';
import type { LearningSession, MathAttempt, MathItem, TestConfig } from '../../../src/learning/types.ts';

/** Day n after Monday 5 January 2026, at `hour` local time. */
export const day = (n: number, hour = 10) => new Date(2026, 0, 5 + n, hour, 0, 0).getTime();
export const midnight = (n: number) => day(n, 0);

let seq = 0;
export const sessionId = () => `01K${String(++seq).padStart(23, '0')}`;
export type Answer = 'ok' | 'bad' | 'help' | 'blank';
/** exercise id, category, type, level, answer */
export type Q = [id: string, category: string, type: string, level: number, answer: Answer];

const ref = ([id, category, subcategory, difficulty]: Q) => ({
  id,
  category,
  subcategory,
  difficulty: difficulty as Difficulty,
  fingerprint: `fp-${id}`,
  generatorVersion: '1',
  source: 'corpus' as const,
  datasetVersion: '1',
});
const attempt = (a: Answer, at: number): MathAttempt => ({
  at,
  answer: { x: [a === 'bad' ? '9' : '1'] },
  outcome: a === 'bad' ? 'incorrect' : a === 'blank' ? 'unanswered' : 'correct',
  correctFields: a === 'bad' ? 0 : 1,
  totalFields: 1,
  hints: a === 'help' ? 1 : 0,
  revealed: false,
});
function session(items: MathItem[], at: number, extra: Partial<LearningSession>): LearningSession {
  const s: LearningSession = {
    schema: 1,
    id: sessionId(),
    activity: 'math',
    mode: 'practice',
    status: 'completed',
    startedAt: at,
    updatedAt: at,
    endedAt: at + 60_000 * items.length,
    activeMs: 60_000 * items.length,
    language: 'en',
    items,
    summary: { kind: 'math' } as LearningSession['summary'],
    app: { datasetVersion: '1', build: 'test' },
    ...extra,
  };
  return { ...s, summary: summarize(s) };
}
/** One minute of active time per question. */
export const practice = (qs: Q[], at: number, extra: Partial<LearningSession> = {}) =>
  session(
    qs.map((q, i) => ({
      kind: 'math',
      ref: ref(q),
      points: 1,
      attempts: q[4] === 'blank' ? [] : [attempt(q[4], at + i * 1000)],
      hints: q[4] === 'help' ? 1 : 0,
      revealed: false,
      activeMs: 60_000,
    })),
    at,
    extra,
  );
export const exam = (qs: Q[], at: number, config: Partial<TestConfig> = {}, extra: Partial<LearningSession> = {}) =>
  session(
    qs.map((q) => ({
      kind: 'math',
      ref: ref(q),
      points: 1,
      attempts: [],
      hints: 0,
      revealed: false,
      activeMs: 60_000,
      final: attempt(q[4], at),
    })),
    at,
    {
      mode: 'test',
      config: {
        categories: [...new Set(qs.map((q) => q[1]))],
        level: 'mixed',
        quantity: qs.length,
        source: 'corpus',
        seed: '1',
        ...config,
      },
      ...extra,
    },
  );
/** n questions of one type: the first `ok` right, the others wrong. */
export const many = (prefix: string, category: string, type: string, level: number, n: number, ok: number): Q[] =>
  Array.from({ length: n }, (_, i): Q => [`${prefix}-${i}`, category, type, level, i < ok ? 'ok' : 'bad']);
export const freeze = <T>(x: T): T => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x);
    Object.values(x).forEach(freeze);
  }
  return x;
};
