// Algevia 4.0 Release X (D01–D06, D08–D10, D-87): the rules of docs/ASSESSMENT.md §24–§32 on hand-counted cases. Every
// expected number below was counted from the listed answers, not copied from a run.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../../scripts/evidence.ts';
import { conceptMap } from '../../src/learn/graph.ts';
import type { DomainReference, LearnIndex, PubConcept } from '../../src/learn/types.ts';
import { achievements, pathShownAt } from '../../src/learning/achievements.ts';
import {
  checkStates,
  conceptStates,
  countGroups,
  shown,
  understood,
  type CheckAnswer,
} from '../../src/learning/concepts.ts';
import { computeMastery, evidence } from '../../src/learning/mastery.ts';
import { nextSteps, practiceFor, type StepInput } from '../../src/learning/nextsteps.ts';
import { goalProgress, pathProgress } from '../../src/learning/pathprogress.ts';
import {
  askedPaths,
  diagnosticPlan,
  nextCheck,
  placeLessons,
  readRun,
  runAnswers,
  startingPoint,
  type DiagnosticRun,
} from '../../src/learning/placement.ts';
import {
  buildQueue,
  forecast,
  goalOrder,
  minutesPerQuestion,
  normalizeLearningGoals,
  normalizePlan,
  categoryTurn,
  measuredPace,
  schedule,
  usedToday,
  type LearningGoal,
  type ScheduleInput,
} from '../../src/learning/plan.ts';
import { learningReport, levelsAt, reportJson, reportMarkdown, type ReportInput } from '../../src/learning/report.ts';
import { addDays, buildBank, collectEvents, reviewCompletion } from '../../src/learning/review.ts';
import { openPart, planRevision, planSize, readRevision, type RevisionInput } from '../../src/learning/revision.ts';
import type { LearningSession } from '../../src/learning/types.ts';
import { missedConcepts, weaknesses } from '../../src/learning/weakness.ts';
import { diagnosed } from '../../src/ui/learn/world.tsx';
import { day, exam, freeze, many, midnight, practice, type Q } from './support/sessions.ts';

// ------------------------------------------------------------------ a small curriculum

const b = (x: string) => ({ en: x, ar: x });
const concept = (id: string, requires: string[], more: Partial<PubConcept> = {}): PubConcept =>
  ({ id, name: b(id), requires, ...more }) as PubConcept;
const CONCEPTS = [
  concept('school', [], { assumed: true }),
  concept('eq', ['school'], { lesson: 'L-eq', evidence: ['C04'], tests: [['C04', '*', [1, 2, 3, 4, 5]]] }),
  concept('graph', [], { lesson: 'L-graph', evidence: ['C35'], tests: [['C35', 'handshake', [1]]] }),
  concept('walk', ['graph', 'eq'], {
    lesson: 'L-walk',
    evidence: ['C36', 'C35'],
    tests: [
      ['C35', 'trees', [4]],
      ['C35', 'walks', [5]],
    ],
  }),
  concept('talk', ['walk'], { lesson: 'L-talk' }), // no exercise tests it
];
const REFS = [{ concepts: CONCEPTS }] as unknown as DomainReference[];
const MAP = conceptMap(REFS);
const topic = (id: string, lesson: string, covers?: string[]) => ({
  id,
  title: b(id),
  ...(covers ? { covers } : {}),
  lessons: [{ id: lesson, title: b(lesson), minutes: 20 }],
});
const INDEX = {
  domains: [
    {
      id: 'dom-x',
      subjects: [
        {
          id: 'sub-x',
          topics: [
            topic('t1', 'L-eq', ['C04']),
            topic('t2', 'L-graph', ['C35']),
            topic('t3', 'L-walk', ['C36']),
            topic('t4', 'L-talk', ['sudoku']),
          ],
        },
      ],
    },
  ],
} as unknown as LearnIndex;

const statesOf = (sessions: LearningSession[], answers: CheckAnswer[] = [], read: string[] = []) =>
  conceptStates(MAP.values(), collectEvents(sessions), checkStates(answers), (l) => read.includes(l));
const said = (lesson: string, ok: boolean, at: number, check = 'k1'): CheckAnswer => ({ lesson, check, ok, at });

// ------------------------------------------------------------------ D04

describe('D04 concept mastery (§24)', () => {
  it('counts an answer only for the concepts its exercise type tests', () => {
    // C35: 5 handshakes (4 right), 6 walks (3 right)
    const s = freeze([
      practice([...many('h', 'C35', 'handshake', 1, 5, 4), ...many('w', 'C35', 'walks', 5, 6, 3)], day(0)),
    ]);
    const x = statesOf(s);
    expect(x.get('graph')).toMatchObject({
      status: 'proficient',
      exercises: { correct: 4, n: 5, accuracy: 80, levels: [1] },
    });
    expect(x.get('walk')).toMatchObject({
      status: 'developing',
      exercises: { correct: 3, n: 6, accuracy: 50, levels: [5] },
    });
    expect(x.get('eq')).toMatchObject({ status: 'none', exercises: { n: 0, accuracy: null } });
    expect(x.get('school')!.status).toBe('assumed');
  });
  it('needs five independent answers; help and a second answer on the same day add nothing', () => {
    const qs = many('e', 'C04', 'a', 1, 4, 4);
    const s = [practice(qs, day(0)), practice(qs, day(0, 12)), practice([['x', 'C04', 'a', 1, 'help']], day(0, 13))];
    expect(statesOf(s).get('eq')).toMatchObject({ status: 'insufficient', exercises: { n: 4, assisted: 1 } });
    // the same session twice (a synchronised copy) changes nothing
    expect(statesOf([...s, s[0]])).toEqual(statesOf(s));
  });
  it('counts every concept in exactly one group (Performance and Home, Release Z)', () => {
    const s = [practice([...many('h', 'C35', 'handshake', 1, 5, 4), ...many('w', 'C35', 'walks', 5, 6, 3)], day(0))];
    const x = statesOf(s, [], ['L-talk']);
    // graph 4 of 5 right, walk 3 of 6, talk only read, eq nothing
    expect(countGroups(['graph', 'walk', 'talk', 'eq'], x)).toEqual({ shown: 1, weak: 1, little: 0, read: 1, none: 1 });
    expect(countGroups([], x)).toEqual({ shown: 0, weak: 0, little: 0, read: 0, none: 0 });
  });
  it('reading and opening are shown as reading and never as understanding', () => {
    const x = statesOf([], [], ['L-eq', 'L-talk']);
    expect([x.get('eq')!.status, x.get('talk')!.status]).toEqual(['read', 'read']);
    expect([shown(x.get('eq')), shown(x.get('talk'))]).toEqual([false, false]);
  });
  it('knowledge questions: the first answer of a day counts, the latest day decides', () => {
    const a = [said('L-talk', false, day(0)), said('L-talk', true, day(0, 11))];
    expect(checkStates(a).get('L-talk')).toMatchObject({ asked: 1, right: 0, missed: ['k1'] });
    expect(statesOf([], a).get('talk')!.status).toBe('missed');
    a.push(said('L-talk', true, day(1)));
    expect(statesOf([], a).get('talk')!.status).toBe('checked');
    a.push(said('L-talk', false, day(1, 12), 'k2'));
    expect(checkStates(a).get('L-talk')).toMatchObject({ asked: 2, right: 1, missed: ['k2'] });
  });
  it('a right question does not make a tested concept proficient; an untested one is shown by it', () => {
    const x = statesOf([], [said('L-eq', true, day(0)), said('L-talk', true, day(0))]);
    expect([x.get('eq')!.status, shown(x.get('eq'))]).toEqual(['checked', false]);
    expect(shown(x.get('talk'))).toBe(true);
    expect(understood([])).toBe(false);
  });
});

// ------------------------------------------------------------------ D06

describe('D06 weak areas (§25)', () => {
  const s = freeze([
    practice(many('h', 'C35', 'handshake', 1, 5, 2), day(0)), // graph 40 %
    practice(many('w', 'C35', 'walks', 5, 5, 3), day(1)), // walk 60 %
    practice(many('e', 'C04', 'a', 2, 3, 1), day(1)), // eq: 3 answers only
  ]);
  const list = weaknesses(MAP, statesOf(s, [said('L-talk', false, day(1))]), buildBank(s, []));
  it('lists only concepts with five or more answers below 70 %, foundations first', () => {
    expect(list.map((w) => [w.id, w.correct, w.n, w.accuracy, w.supports])).toEqual([
      ['graph', 2, 5, 40, 1],
      ['walk', 3, 5, 60, 0],
    ]);
  });
  it('names the evidence: open mistakes, missing prerequisites and what to repair first', () => {
    expect(list[0]).toMatchObject({ openMistakes: 3, gaps: [], root: 'graph', levels: [1] });
    expect(list[1]).toMatchObject({
      openMistakes: 2,
      root: 'graph',
      gaps: [
        { id: 'graph', status: 'developing' },
        { id: 'eq', status: 'insufficient' },
      ],
    });
  });
  it('a missed question is listed apart; four wrong answers are not enough to call a concept weak', () => {
    expect(missedConcepts(MAP, statesOf([], [said('L-talk', false, day(0))]))).toEqual(['talk']);
    const four = [practice(many('e', 'C04', 'a', 1, 4, 0), day(0))];
    expect(weaknesses(MAP, statesOf(four), buildBank(four, []))).toEqual([]);
  });
});

// ------------------------------------------------------------------ D01

describe('G09: which diagnostic was the last one', () => {
  const answer = { lesson: 'L-talk', check: 'k', ok: true };
  it('counts what was asked for the path itself, in both kinds of records', () => {
    const c04: Q[] = [['a', 'C04', 'x', 2, 'ok']];
    const sessions = [
      exam(c04, day(3), { kind: 'diagnostic', path: 'by-exam' }),
      exam(c04, day(6), { kind: 'diagnostic', path: 'open' }, { status: 'active' }),
      exam(c04, day(7)),
    ];
    const runs: DiagnosticRun[] = [
      { path: 'by-questions', at: day(1), answers: [answer, { ...answer, at: day(2) }] },
      { path: 'by-exam', at: day(1), answers: [answer] },
      { path: 'nothing-answered', at: day(8), answers: [] },
    ];
    expect([...askedPaths(sessions, runs)].sort()).toEqual([
      ['by-exam', sessions[0].endedAt],
      ['by-questions', day(2)],
    ]);
  });
  it('an answer for one path does not make an older diagnostic of another path the last one', () => {
    // both paths contain number bases (C15) and binary arithmetic (CS01)
    const x = JSON.parse(readFileSync(join(REPO_ROOT, 'app/frontend/public/data/learn/manifest.json'), 'utf8')) as LearnIndex; // prettier-ignore
    const both: Q[] = [
      ['a', 'C15', 'x', 2, 'ok'],
      ['b', 'CS01', 'x', 2, 'bad'],
    ];
    const sessions = [
      exam(both, day(1), { kind: 'diagnostic', path: 'pth-computer-numbers' }),
      exam(both, day(9), { kind: 'diagnostic', path: 'pth-inside-computer' }),
    ];
    const k = { sessions, runs: [], events: [], checks: new Map(), lessons: new Map(), mastery: new Map() };
    const map = conceptMap([]);
    const rows = diagnosed({ x, all: [], k: k as never, map, states: new Map(), now: day(10) });
    expect(new Map(rows.map((r) => [r.p.id, r.at]))).toEqual(
      new Map([
        ['pth-computer-numbers', sessions[0].endedAt],
        ['pth-inside-computer', sessions[1].endedAt],
      ]),
    );
  });
});

describe('D01 diagnostic (§26)', () => {
  const PATH = ['L-walk', 'L-talk'];
  const plan = diagnosticPlan(PATH, INDEX, REFS);
  const asked = (a2: Q[4], a4: Q[4], cat: string, at = day(0)) =>
    exam(
      [
        [`${cat}2`, cat, 't', 2, a2],
        [`${cat}4`, cat, 't', 4, a4],
      ],
      at,
      { kind: 'diagnostic' },
    );
  it('asks two questions per category of the path and of what it builds on, one question for other lessons', () => {
    expect(plan).toEqual({
      before: ['L-graph', 'L-eq'],
      lessons: PATH,
      categories: ['C35', 'C04', 'C36'],
      checks: ['L-talk'],
    });
  });
  it('places every lesson from its answers and suggests the first gap', () => {
    const s = freeze([asked('ok', 'bad', 'C35'), asked('ok', 'ok', 'C04'), asked('bad', 'blank', 'C36')]);
    const runs: DiagnosticRun[] = [{ path: 'p', at: day(0), answers: [{ lesson: 'L-talk', check: 'k', ok: true }] }];
    const got = placeLessons(plan, INDEX, s, runs);
    expect(got.map((p) => [p.lesson, p.placement, p.level])).toEqual([
      ['L-graph', 'partly', 3],
      ['L-eq', 'known', 5],
      ['L-walk', 'start', 1],
      ['L-talk', 'known', null],
    ]);
    // a topic without any right answer comes before one that was solved at level 2
    expect(startingPoint(got)).toEqual({ lesson: 'L-walk', why: 'start' });
    expect(placeLessons(plan, INDEX, s, runs)).toEqual(got);
  });
  it('asks a lesson without exercises another question each time: one never answered, else the oldest (D-90)', () => {
    const checks = [{ id: 'k1' }, { id: 'k2' }, { id: 'k3' }];
    const a = (check: string, n: number, lesson = 'L-talk') => ({ lesson, check, ok: true, at: day(n) });
    const ask = (...answers: ReturnType<typeof a>[]) => nextCheck('L-talk', checks, freeze(answers)).id;
    expect(ask()).toBe('k1');
    expect(ask(a('k1', 1))).toBe('k2');
    expect(ask(a('k1', 1), a('k2', 1), a('k3', 9, 'L-walk'))).toBe('k3'); // another lesson has questions of the same name
    expect(ask(a('k1', 1), a('k2', 3), a('k3', 2))).toBe('k1');
    expect(ask(a('k1', 1), a('k2', 3), a('k3', 2), a('k1', 8))).toBe('k3');
    // the last answer places the lesson, whichever question it was
    const run = (check: string, ok: boolean, n: number): DiagnosticRun => ({
      path: 'p',
      at: day(n),
      answers: [{ lesson: 'L-talk', check, ok }],
    });
    const placed = (...runs: DiagnosticRun[]) => placeLessons(plan, INDEX, [], runs).at(-1)!.placement;
    expect(placed(run('k1', false, 1), run('k2', true, 5))).toBe('known');
    expect(placed(run('k1', true, 1), run('k2', false, 5))).toBe('start');
    // but on the same day the first answer counts, also when the second one is to another question
    const later = { ...run('k2', true, 1), at: day(1) + 3_600_000 };
    expect(placed(run('k1', false, 1), later)).toBe('start');
    expect(placed(later, run('k1', false, 1))).toBe('start');
    expect(placed(run('k1', false, 1), later, run('k3', true, 2))).toBe('known');
  });
  it('says "not enough evidence" when nothing was asked or answered, and counts only submitted diagnostics', () => {
    const open = { ...asked('ok', 'ok', 'C04'), status: 'active' as const };
    const plain = exam(many('q', 'C35', 'handshake', 2, 2, 2), day(0));
    const got = placeLessons(plan, INDEX, [open, plain, asked('blank', 'blank', 'C36')], []);
    expect(got.map((p) => p.placement)).toEqual(['notAsked', 'notAsked', 'unanswered', 'notAsked']);
    expect(startingPoint(got)).toEqual({ lesson: null, why: 'noEvidence' });
  });
  it('uses the latest diagnostic of a category; everything right means no gap was found', () => {
    const s = [asked('bad', 'bad', 'C35', day(0)), asked('ok', 'ok', 'C35', day(3))];
    const got = placeLessons(plan, INDEX, s, []);
    expect(got[0]).toMatchObject({ placement: 'known', at: s[1].endedAt });
    expect(startingPoint(got)).toEqual({ lesson: null, why: 'solved' });
  });
  it('counts the first answer of a day to a lesson question; a later day decides', () => {
    const run = (at: number, ok: boolean, own?: number): DiagnosticRun => ({
      path: 'p',
      at,
      answers: [{ lesson: 'L-talk', check: 'k', ok, ...(own === undefined ? {} : { at: own }) }],
    });
    const place = (...r: DiagnosticRun[]) => placeLessons(plan, INDEX, [], r)[3];
    expect(place(run(day(0, 9), false), run(day(0, 12), true))).toMatchObject({ placement: 'start', at: day(0, 9) });
    expect(place(run(day(0, 9), false), run(day(1), true))).toMatchObject({ placement: 'known', at: day(1) });
    // opened at 9, answered at 11: the wrong answer in the lesson at 10 came first
    const late = runAnswers([run(day(0, 9), true, day(0, 11))]);
    expect(late).toEqual([{ lesson: 'L-talk', check: 'k', ok: true, at: day(0, 11) }]);
    const inLesson = { lesson: 'L-talk', check: 'k', ok: false, at: day(0, 10) };
    expect(checkStates([...late, inLesson]).get('L-talk')).toMatchObject({ asked: 1, right: 0 });
  });
  it('ignores damaged stored runs', () => {
    for (const x of [null, 1, {}, { path: 'p', at: NaN, answers: [] }, { path: 'p', at: 1 }])
      expect(readRun(x)).toBeNull();
    expect(readRun({ path: 'p', at: 1, answers: [null, { lesson: 'a', check: 'k', ok: 'x' }] })?.answers).toEqual([]);
  });
});

// ------------------------------------------------------------------ D03

describe('D03 next steps on a path (§27)', () => {
  const input = (
    sessions: LearningSession[],
    more: Partial<StepInput> & { answers?: CheckAnswer[]; read?: string[] } = {},
  ) => {
    const { answers = [], read = [], ...rest } = more;
    return {
      before: ['L-graph', 'L-eq'],
      path: ['L-walk', 'L-talk'],
      map: MAP,
      states: statesOf(sessions, answers, read),
      mastery: computeMastery(sessions),
      finished: (l: string) => read.includes(l),
      placement: new Map(),
      lessonMinutes: () => 20,
      minutesPerQuestion: 2,
      now: day(5),
      ...rest,
    } satisfies StepInput;
  };
  const brief = (x: StepInput) => nextSteps(x).map((s) => `${s.id} ${s.why.code} ${s.minutes}`);
  it('without records: what the path builds on, then lesson and practice in order', () => {
    expect(brief(input([]))).toEqual([
      'lesson:L-graph prerequisite 20',
      'lesson:L-eq prerequisite 20',
      'lesson:L-walk next 20',
      'practice:L-walk:walk little 10',
      'lesson:L-talk next 20',
    ]);
  });
  it('asks for the missing answers only, at the lowest level that is open, from the right types', () => {
    const s = [practice(many('w', 'C35', 'trees', 4, 3, 3), day(0))];
    const step = nextSteps(input(s, { read: ['L-graph', 'L-eq', 'L-walk'] })).find((x) => x.kind === 'practice')!;
    expect(step.why).toEqual({ code: 'little', n: 3 });
    expect(step.practice).toEqual({ category: 'C35', level: 4, types: ['trees'], n: 2 });
    expect(step.minutes).toBe(4);
  });
  it('a weak concept is practised again; found weak today, it waits until after the others', () => {
    const s = [practice(many('w', 'C35', 'walks', 5, 5, 1), day(0))];
    const read = ['L-graph', 'L-eq', 'L-walk'];
    expect(brief(input(s, { read }))).toEqual(['practice:L-walk:walk weak 10', 'lesson:L-talk next 20']);
    expect(brief(input(s, { read, now: day(0, 20) }))).toEqual([
      'lesson:L-talk next 20',
      'practice:L-walk:walk weak 10',
    ]);
  });
  it('a lesson without exercises asks for its questions, again after a wrong answer, and then is done', () => {
    const s = [practice(many('w', 'C35', 'walks', 5, 5, 5), day(0))];
    const read = ['L-graph', 'L-eq', 'L-walk', 'L-talk'];
    expect(brief(input(s, { read }))).toEqual(['check:L-talk confirm 3']);
    expect(brief(input(s, { read, answers: [said('L-talk', false, day(1))] }))).toEqual(['check:L-talk missed 3']);
    expect(brief(input(s, { read, answers: [said('L-talk', true, day(1))] }))).toEqual([]);
  });
  it('a diagnostic skips the reading of what was solved and starts practice where it left off', () => {
    const at = (placement: 'known' | 'start', level: number | null) => ({
      before: false,
      placement,
      asked: [],
      level,
      at: day(0),
      lesson: '',
    });
    const placement = new Map([
      ['L-graph', at('known', 5)],
      ['L-eq', at('known', 5)],
      ['L-walk', at('known', 5)],
      ['L-talk', at('start', null)],
    ]);
    const steps = nextSteps(input([], { placement }));
    expect(steps.map((s) => s.id)).toEqual(['practice:L-walk:walk', 'lesson:L-talk']);
    expect(steps[0].practice).toMatchObject({ level: 5, types: ['walks'] });
    expect(steps[1].why).toEqual({ code: 'placed', placement: 'start' });
  });
  it('works on a gap the diagnostic found before the path, and asks about what it could not test', () => {
    const at = (placement: 'known' | 'start' | 'partly', level: number | null) => ({
      before: false,
      placement,
      asked: [],
      level,
      at: day(0),
      lesson: '',
    });
    const placement = new Map([
      ['L-graph', at('start', 1)],
      ['L-eq', at('partly', 3)],
      ['L-walk', at('known', 5)],
      ['L-talk', at('known', null)],
    ]);
    // one wrong answer to each prerequisite: no longer "nothing recorded", and still a gap
    const s = [
      practice(
        [
          ['g', 'C35', 'handshake', 1, 'bad'],
          ['e', 'C04', 'a', 2, 'bad'],
        ],
        day(0),
      ),
    ];
    expect(brief(input(s, { placement }))).toEqual([
      'lesson:L-graph placed 20',
      'practice:L-graph:graph little 8',
      'lesson:L-eq placed 20',
      'practice:L-eq:eq little 8',
      'practice:L-walk:walk little 10',
      'check:L-talk confirm 3',
    ]);
    // read since then: only the practice is left; without the diagnostic a prerequisite with some evidence is left alone
    const read = ['L-graph', 'L-eq'];
    expect(brief(input(s, { placement, read })).slice(0, 2)).toEqual([
      'practice:L-graph:graph little 8',
      'practice:L-eq:eq little 8',
    ]);
    expect(brief(input(s))[0]).toBe('lesson:L-walk next 20');
  });
  it('on every published path, whatever a diagnostic says, no concept is left without a step or evidence', () => {
    const data = join(REPO_ROOT, 'app/frontend/public/data/learn');
    const read = <T>(f: string) => JSON.parse(readFileSync(join(data, f), 'utf8')) as T;
    const index = read<LearnIndex>('manifest.json');
    const refs = index.domains.map((d) => read<DomainReference>(`${d.id}/reference.json`));
    const map = conceptMap(refs);
    const states = conceptStates(map.values(), [], new Map(), () => false);
    for (const p of index.paths)
      for (const placement of ['known', 'partly', 'start', 'unanswered', 'notAsked'] as const) {
        const before = diagnosticPlan(p.lessons, index, refs).before;
        const all = [...before, ...p.lessons];
        const place = new Map(
          all.map((lesson) => [lesson, { lesson, before: false, placement, asked: [], level: null, at: null }]),
        );
        const steps = nextSteps({
          ...input([]),
          before,
          path: p.lessons,
          map,
          states,
          placement: place,
        });
        const helped = (c: PubConcept) =>
          steps.some(
            (s) => s.lesson === c.lesson && (s.concept ? s.concept === c.id : s.kind === 'lesson' || !c.tests),
          );
        const left = [...map.values()].filter((c) => c.lesson && p.lessons.includes(c.lesson) && !helped(c));
        expect(
          left.map((c) => c.id),
          `${p.id} ${placement}`,
        ).toEqual([]);
        if (placement === 'start') expect(before.filter((l) => !steps.some((s) => s.lesson === l))).toEqual([]);
      }
  });
  it("picks the level: lowest open, or the diagnostic's, or the highest when all are proficient", () => {
    const m = computeMastery([practice(many('a', 'C04', 'x', 1, 5, 5), day(0))]);
    const all: PubConcept['tests'] = [['C04', '*', [1, 2, 3]]];
    expect(practiceFor(all!, m, 5)).toEqual({ category: 'C04', level: 2, types: null, n: 5 });
    expect(practiceFor(all!, m, 5, 3).level).toBe(3);
    expect(practiceFor(all!, m, 5, 5).level).toBe(2); // no level 5 is published for it: the lowest open one
    expect(practiceFor([['C04', '*', [1]]], m, 5).level).toBe(1);
  });
});

// ------------------------------------------------------------------ D02, D09

describe('D02 and D09 plan and goals (§28)', () => {
  const step = (id: string, minutes: number) =>
    ({ id, kind: 'lesson', lesson: id, why: { code: 'next' }, minutes }) as const;
  const base: ScheduleInput = {
    plan: { ...normalizePlan({}), days: [1, 3], minutes: 30, share: 30 }, // Monday and Wednesday
    now: day(0),
    used: 0,
    today: { reviews: 0, category: false },
    mistakes: [],
    cards: [],
    minutesPerQuestion: 2,
    categories: [],
    queue: buildQueue([
      { goal: 'g1', path: 'p1', steps: [step('A', 20), step('B', 25)] },
      { goal: 'g2', path: 'p2', steps: [step('B', 25), step('C', 10)] },
    ]),
  };
  const show = (x: ScheduleInput, n = 14) =>
    schedule(x, n)
      .filter((d) => d.items.length)
      .map((d) => [
        Math.round((d.day - midnight(0)) / 86_400_000),
        d.items
          .map((i) => (i.kind === 'step' ? `${i.step.id}${i.minutes}${i.part ? '…' : ''}` : `${i.kind}${i.minutes}`))
          .join(' '),
      ]);
  it('fills the study days with the steps in order; a shared step appears once', () => {
    // Mon 30 = A 20 + B 10 of 25 · Wed 30 = B 15 + C 10
    expect(show(base)).toEqual([
      [0, 'A20 B10…'],
      [2, 'B15… C10'],
    ]);
    expect(Object.fromEntries(forecast(base))).toEqual({ g1: midnight(2), g2: midnight(2) });
  });
  it('gives reviews at most their share, on the day they are due or the next study day', () => {
    // share 30 % of 30 = 9 minutes: 4 mistakes (8), then 2 cards (1); the rest on Wednesday
    const x = {
      ...base,
      queue: [],
      mistakes: Array(6).fill(midnight(0)),
      cards: [midnight(0), midnight(0), midnight(9)],
    };
    expect(show(x)).toEqual([
      [0, 'mistakes8 cards1'],
      [2, 'mistakes4'],
      [9, 'cards0.5'],
    ]);
    expect(show({ ...x, plan: { ...x.plan, mistakes: false } }).map((r) => r[1])).toEqual(['cards1', 'cards0.5']);
  });
  it('subtracts what was already done today and never plans a scrap of a step', () => {
    expect(schedule({ ...base, used: 12 }, 1)[0]).toMatchObject({
      budget: 18,
      items: [{ minutes: 18, part: true, rest: 2 }],
    });
    // 5 minutes left: a 20-minute lesson is not started for them
    expect(schedule({ ...base, used: 25 }, 1)[0].items).toEqual([]);
    expect(schedule({ ...base, used: 99 }, 1)[0]).toMatchObject({ budget: 0, items: [] });
  });
  const work = (goal: string, lastAt: number | null) => ({ goal, category: goal, lastAt, n: 5 });
  it('one category goal a day, in turn, the longest unpractised first', () => {
    const x = { ...base, queue: [], categories: [work('C04', day(-1)), work('C07', null)] };
    const got = schedule(x, 10).flatMap((d) => d.items.map((i) => (i.kind === 'category' ? i.work.category : '')));
    expect(got).toEqual(['C07', 'C04', 'C07', 'C04']); // days 0, 2, 7 and 9
    // practised today: the next turn is on the next study day
    const done = { ...x, today: { reviews: 0, category: true } };
    expect(schedule(done, 3).map((d) => d.items.length)).toEqual([0, 0, 1]);
    expect(categoryTurn(x.plan, 2, 5)).toBe(5); // 21 minutes without reviews hold ten questions
    expect(categoryTurn({ ...x.plan, minutes: 15 }, 4, 5)).toBe(2); // 10.5 minutes hold two
  });
  it("counts today's reviews against today's share", () => {
    // share 9 minutes, 6 already reviewed: one more mistake (2), then two cards (1)
    const x = { ...base, queue: [], used: 6, mistakes: Array(9).fill(midnight(0)), cards: Array(9).fill(midnight(0)) };
    const items = (reviews: number) => show({ ...x, today: { reviews, category: false } }, 1);
    expect(items(6)).toEqual([[0, 'mistakes2 cards1']]);
    expect(items(9)).toEqual([]);
    expect(items(20)).toEqual([]);
  });
  it('drops nothing on short days: smaller parts, fewer questions, one review, and turns between goals and paths', () => {
    const days = [0, 1, 2, 3, 4, 5, 6];
    const ten = { ...base, plan: { ...base.plan, days, minutes: 10 } };
    // 10 minutes, a review of 2 each day: the lesson of 20 goes on in parts of 8
    const due = days.map((d) => midnight(d));
    expect(show({ ...ten, mistakes: due }, 3).map((r) => r[1])).toEqual([
      'mistakes2 A8…',
      'mistakes2 A8…',
      'mistakes2 A4…', // 4 minutes are left, a part needs half of 10
    ]);
    // a share of 3 minutes with 4 minutes per question still gives one review
    expect(show({ ...ten, minutesPerQuestion: 4, mistakes: due }, 1)).toEqual([[0, 'mistakes4 A6…']]);
    // 15 minutes, 4 per question: three questions; then the goal and the path alternate, seen from any day
    const x = { ...ten, plan: { ...ten.plan, minutes: 15 }, minutesPerQuestion: 4, categories: [work('C04', null)] };
    const kinds = (now: number) => schedule({ ...x, now }, 6).map((d) => d.items[0].kind);
    const a = kinds(day(0));
    expect([a[0], a[1]].sort()).toEqual(['category', 'step']);
    expect(a.slice(0, 4)).toEqual([a[0], a[1], a[0], a[1]]);
    expect(kinds(day(1))[0]).toBe(a[1]);
    const c = schedule(x, 2).flatMap((d) => d.items.filter((i) => i.kind === 'category'));
    expect(c.map((i) => [i.n, i.minutes])).toEqual([[3, 12]]);
    // a day that holds both has both
    const roomy = { ...x, plan: { ...x.plan, minutes: 60 } };
    expect(schedule(roomy, 1)[0].items.map((i) => i.kind)).toEqual(['category', 'step', 'step']);
  });
  it('has no date when no study day is chosen, or when a year is not enough', () => {
    // without a study day nothing is said, not "more than a year"
    expect(forecast({ ...base, plan: { ...base.plan, days: [] } }).size).toBe(0);
    const long = buildQueue([{ goal: 'g', path: 'p', steps: [step('X', 30 * 200)] }]);
    expect([...forecast({ ...base, queue: long }).values()]).toEqual([null]);
  });
  it('is the same on every call and leaves its input alone', () => {
    const x = freeze(structuredClone({ ...base, mistakes: [midnight(2), midnight(0)], cards: [midnight(1)] }));
    expect(schedule(x)).toEqual(schedule(x));
  });
  it('measures the pace from five answers on, and today from sessions, lessons and cards', () => {
    const s = [practice(many('a', 'C04', 'x', 1, 4, 4), day(0))];
    expect(minutesPerQuestion(s)).toBe(2);
    expect([measuredPace(s), measuredPace([...s, s[0]])]).toEqual([null, null]); // a stored copy adds no answer
    s.push(practice(many('b', 'C04', 'x', 1, 1, 1), day(0, 12)));
    expect(minutesPerQuestion(s)).toBe(1); // five questions of one minute
    // 5 minutes of exercises + a lesson of 20 + 4 cards of half a minute
    expect(usedToday([...s, s[0]], [20], 4, day(0, 20))).toBe(27);
    expect(usedToday(s, [], 0, day(1))).toBe(0);
    // half an hour of Sudoku leaves the plan of the day as it was
    const sudoku = { ...s[0], id: 'puzzle', activity: 'sudoku', activeMs: 30 * 60_000 } as LearningSession;
    expect(usedToday([...s, sudoku], [20], 4, day(0, 20))).toBe(27);
  });
  it('reads stored settings and goals defensively', () => {
    expect(
      normalizePlan({ days: [3, 9, 1, 1, 'x'], minutes: 9999, share: -4, domains: ['dom-ai', 'x'], cards: false }),
    ).toEqual({
      domains: ['dom-ai'],
      days: [1, 3],
      minutes: 480,
      mistakes: true,
      cards: false,
      share: 0,
    });
    const goals = normalizeLearningGoals({
      goals: [
        { id: 'a', kind: 'lessons', target: 'pth-x', createdAt: 2, date: '2026-02-30' },
        { id: 'a', kind: 'lessons', target: 'pth-y', createdAt: 3 },
        { id: 'b', kind: 'category', target: 'C04', createdAt: 1 },
        { id: 'c', kind: 'understanding', target: 'pth-z', createdAt: 9, date: '2026-03-01' },
        { id: 'd', kind: 'category', target: 'pth-x', createdAt: 1 },
        null,
      ],
    });
    expect(goals).toEqual([
      { id: 'a', kind: 'lessons', target: 'pth-x', createdAt: 2 },
      { id: 'b', kind: 'category', target: 'C04', level: 'proficient', createdAt: 1 },
      { id: 'c', kind: 'understanding', target: 'pth-z', createdAt: 9, date: '2026-03-01' },
    ]);
    expect(goalOrder(goals).map((g) => g.id)).toEqual(['c', 'b', 'a']);
  });
  it('progress: lessons and concepts stay two numbers; a category goal needs its level', () => {
    const s = [practice([...many('e', 'C04', 'a', 1, 5, 4), ...many('h', 'C35', 'handshake', 1, 5, 1)], day(0))];
    const path = ['L-eq', 'L-graph', 'L-walk', 'L-talk'];
    const p = pathProgress(path, MAP, statesOf(s, [], ['L-graph']), (l) => l === 'L-graph');
    // eq is proficient without reading (done), graph is read but weak
    expect(p).toEqual({ lessons: 4, finished: 1, done: 2, concepts: 4, shown: 1 });
    const goal = (g: Partial<LearningGoal>) => ({ id: 'g', target: 'pth-x', createdAt: 0, ...g }) as LearningGoal;
    const m = computeMastery(s);
    expect(goalProgress(goal({ kind: 'lessons' }), m, p)).toEqual({
      unit: 'lessons',
      done: 2,
      total: 4,
      reached: false,
    });
    expect(goalProgress(goal({ kind: 'understanding' }), m, p)).toMatchObject({ unit: 'concepts', done: 1, total: 4 });
    expect(goalProgress(goal({ kind: 'category', target: 'C04' }), m, null)).toMatchObject({ reached: true });
    expect(goalProgress(goal({ kind: 'category', target: 'C04', level: 'strong' }), m, null)).toMatchObject({
      reached: false,
    });
    expect(goalProgress(goal({ kind: 'category', target: 'C35' }), m, null)).toMatchObject({ reached: false });
  });
});

// ------------------------------------------------------------------ D08

describe('D08 revision session (§29)', () => {
  const spec = (concept: string, n: number) => ({ concept, category: 'C04', level: 1, types: null, n });
  const x: RevisionInput = {
    minutes: 15,
    parts: ['mistakes', 'checks', 'cards', 'recap', 'practice'],
    minutesPerQuestion: 2,
    mistakes: ['m1', 'm2', 'm3'],
    checks: [{ lesson: 'L-talk', check: 'k1' }],
    cards: ['c1', 'c2', 'c3', 'c4', 'c5'],
    recap: ['L-eq'],
    practice: [spec('eq', 5), spec('graph', 5)],
  };
  it('shares the minutes: the part with the least time gets the next item that fits', () => {
    // m1 2 · k1 1.5 · 4 cards 2 · recap 3 · q 2 (10.5) · then mistakes, cards and practice at 2: m2 2 (12.5) · c5 0.5 (13) · q 2 (15)
    const { plan, minutes } = planRevision(x);
    expect(minutes).toEqual({ mistakes: 4, checks: 1.5, cards: 2.5, recap: 3, practice: 4 });
    expect(planSize(plan)).toEqual({ mistakes: 2, checks: 1, cards: 5, recap: 1, practice: 2 });
    expect(plan.practice.map((p) => [p.concept, p.n])).toEqual([
      ['eq', 1],
      ['graph', 1],
    ]);
    expect(planRevision(freeze(structuredClone(x)))).toEqual({ plan, minutes });
  });
  it('uses only the chosen parts and never more than the time or the material', () => {
    const only = planRevision({ ...x, parts: ['cards'], minutes: 60 });
    expect(planSize(only.plan)).toEqual({ mistakes: 0, checks: 0, cards: 5, recap: 0, practice: 0 });
    expect(Object.values(planRevision({ ...x, minutes: 1 }).minutes).every((n) => n === 0)).toBe(true);
  });
  it('continues with the first part that is not done, and keeps the results apart', () => {
    const run = {
      at: day(0),
      minutes: 15,
      plan: planRevision(x).plan,
      done: { mistakes: day(0) },
      sessions: {},
      answers: [],
      cards: { again: 0, hard: 0, good: 0 },
    };
    expect(openPart(run)).toBe('checks');
    expect(openPart({ ...run, endedAt: day(1) })).toBeNull();
    expect(readRevision(JSON.parse(JSON.stringify(run)))).toEqual(run);
    for (const bad of [null, {}, { at: 1, minutes: 5 }, { at: 1, minutes: 5, plan: { mistakes: [] } }])
      expect(readRevision(bad)).toBeNull();
    // damaged entries are left out, the rest can still be done
    const plan = {
      ...run.plan,
      checks: [null, ...run.plan.checks],
      practice: [null, { n: 'x' }, ...run.plan.practice],
      cards: [1, 'c1'],
    };
    const read = readRevision(JSON.parse(JSON.stringify({ ...run, plan })))!;
    expect(read.plan).toEqual({ ...run.plan, cards: ['c1'] });
    expect(openPart(read)).toBe('checks');
  });
});

// ------------------------------------------------------------------ D05

describe('D05 report (§31)', () => {
  const wrong: Q = ['m', 'C04', 'a', 1, 'bad'];
  const right: Q = ['m', 'C04', 'a', 1, 'ok'];
  it('review completion: on the day, late and open, counted on the day they were due', () => {
    // mistake on day 0 → due 1 (answered, on time) → due 2 (answered on 4, late) → due 7 (open on day 10)
    const s = [
      practice([wrong], day(0)),
      practice([right], day(1)),
      practice([right], day(2)),
      practice([right], day(7)),
    ];
    const bank = buildBank(s, []);
    expect(bank[0].due).toBe(addDays(midnight(7), 7));
    // day 1: box 1, due 2 · day 2: box 2, due 5 · day 7: late
    expect(reviewCompletion(bank, midnight(0), midnight(30), day(10))).toEqual({
      scheduled: 3,
      onTime: 2,
      late: 1,
      open: 0,
    });
    expect(reviewCompletion(bank, midnight(0), midnight(30), day(20))).toEqual({
      scheduled: 4,
      onTime: 2,
      late: 1,
      open: 1,
    });
    expect(reviewCompletion(bank, midnight(2), midnight(3), day(20))).toEqual({
      scheduled: 1,
      onTime: 1,
      late: 0,
      open: 0,
    });
    // a day the owner set is no review of the schedule: mistake on 0 (due 1), moved on day 1 to day 4, done on 4
    const key = bank[0].key;
    const moved = (at: number, to: number) => [{ key, ref: bank[0].ref, dueOverride: { day: midnight(to), at } }];
    const two = [s[0], practice([right], day(4))];
    const all = (b: ReturnType<typeof buildBank>, now = day(5)) => reviewCompletion(b, midnight(0), midnight(30), now);
    expect(all(buildBank(two, []))).toMatchObject({ scheduled: 1, late: 1 });
    expect(all(buildBank(two, moved(day(1), 4)))).toMatchObject({ scheduled: 0, late: 0 });
    // taken out of the bank on day 3: what was done before stays, nothing is added
    const out = buildBank(s, [{ key, ref: bank[0].ref, removedAt: day(3) }]);
    expect(all(out, day(20))).toEqual({ scheduled: 2, onTime: 2, late: 0, open: 0 });
    // due today and still possible: not counted yet
    expect(reviewCompletion(bank, midnight(0), midnight(30), day(14)).open).toBe(0);
  });
  const s = freeze([
    practice(many('p', 'C04', 'a', 1, 5, 2), day(-5)),
    practice([...many('q', 'C04', 'a', 1, 6, 6), ['h', 'C04', 'a', 2, 'help']], day(1)),
    exam(many('t', 'CS05', 'stack', 1, 4, 3), day(2)),
  ]);
  const x: ReportInput = {
    sessions: s,
    bank: buildBank(s, []),
    lessons: new Map([['L-eq', { openedAt: day(1), lastAt: day(1), finishedAt: day(1), checks: {} }]]),
    cards: new Map([
      [
        'c',
        [
          { at: day(1), g: 'good' as const },
          { at: day(-3), g: 'again' as const },
        ],
      ],
    ]),
    answers: [said('L-talk', true, day(2))],
    map: MAP,
    from: midnight(0),
    days: 7,
    now: day(6),
  };
  const r = learningReport(x);
  const row = (sec: string, key: string) => r.sections.find((q) => q.key === sec)!.rows.find((q) => q.key === key)!;
  it('puts two periods of equal length side by side, each value with its denominator', () => {
    expect([r.from, r.to, r.previousFrom]).toEqual([midnight(0), midnight(7), midnight(-7)]);
    expect(row('math', 'answered')).toMatchObject({ now: { v: 7 }, before: { v: 5 } });
    expect(row('math', 'independent')).toMatchObject({
      now: { correct: 6, n: 6, pct: 100 },
      before: { correct: 2, n: 5, pct: 40 },
    });
    expect(row('math', 'assisted').now).toEqual({ k: 'rate', correct: 1, n: 1, pct: null }); // below five answers
    expect(row('cs', 'tests').now).toEqual({ k: 'score', pct: 75, n: 1 });
    expect(row('time', 'total')).toMatchObject({ now: { ms: 11 * 60_000 }, before: { ms: 5 * 60_000 } });
    expect(row('reading', 'lessons')).toMatchObject({ now: { v: 1 }, before: { v: 0 } });
    // the same question twice on one day is one answer (§24)
    const twice = { ...x, answers: [said('L-talk', false, day(2, 8)), ...x.answers] };
    const checks = learningReport(twice)
      .sections.find((q) => q.key === 'reading')!
      .rows.find((q) => q.key === 'checks')!;
    expect(checks.now).toMatchObject({ correct: 0, n: 1 });
    expect(row('reading', 'known')).toMatchObject({ now: { correct: 1, n: 1 }, before: { correct: 0, n: 1 } });
  });
  it('names what changed: 2 of 5 was developing, 8 of 11 is proficient', () => {
    expect(r.categories).toEqual([
      { id: 'C04', from: 'developing', to: 'proficient' },
      { id: 'CS05', from: 'none', to: 'insufficient' },
    ]);
    expect(r.concepts).toEqual([
      { id: 'eq', from: 'developing', to: 'proficient' },
      { id: 'talk', from: 'none', to: 'checked' },
    ]);
    expect(learningReport({ ...x, map: null }).concepts).toBeNull();
    expect(levelsAt(collectEvents(s), midnight(-9)).size).toBe(0);
  });
  it('exports the rows that are on the screen', () => {
    const j = JSON.parse(reportJson(r));
    expect(j.period).toEqual({ first: '2026-01-05', last: '2026-01-11', days: 7 });
    expect(j.previous).toEqual({ first: '2025-12-29', last: '2026-01-04', days: 7 });
    expect(j.sections.math.answered).toEqual({ value: { k: 'count', v: 7 }, previous: { k: 'count', v: 5 } });
    const md = reportMarkdown(r, {
      title: 'Report',
      period: 'P',
      head: ['Measure', 'Now', 'Before'],
      section: (k) => k,
      row: (_, k) => (k === 'answered' ? 'a|b' : k),
      note: (k) => `note ${k}`,
      value: (v) => (v.k === 'count' ? String(v.v) : v.k === 'rate' ? `${v.correct}/${v.n}` : '-'),
      changes: { title: 'Changes', category: (c) => c, concept: (c) => c, none: 'none' },
      level: (l) => l,
      arrow: '→',
    });
    expect(md).toContain('| a\\|b | 7 | 5 |');
    expect(md).toContain('| independent | 6/6 | 2/5 |');
    expect(md).toContain('- C04: developing → proficient');
  });
});

// ------------------------------------------------------------------ D10

describe('D10 achievements (§32)', () => {
  const get = (
    sessions: LearningSession[],
    more: { answers?: CheckAnswer[]; paths?: { id: string; lessons: string[] }[] } = {},
  ) =>
    Object.fromEntries(
      achievements({
        sessions,
        bank: buildBank(sessions, []),
        answers: more.answers ?? [],
        paths: more.paths ?? [],
        map: MAP,
      }).map((a) => [a.id, a]),
    );
  it('nothing is reached by reading, opening, help or an unsubmitted test', () => {
    const none = get([
      practice(
        [
          ['a', 'C04', 'x', 5, 'help'],
          ['b', 'C04', 'x', 5, 'blank'],
        ],
        day(0),
      ),
      exam(many('t', 'C04', 'x', 5, 12, 12), day(1), {}, { status: 'active' }),
    ]);
    for (const a of Object.values(none)) expect([a.id, a.value, a.reached]).toEqual([a.id, 0, []]);
  });
  it('a strong category: ten answers, 90 %, three days; the date is that of the tenth answer', () => {
    const s = freeze([0, 1, 2].map((d) => practice(many(`d${d}`, 'C04', 'x', 1, 4, 4), day(d))));
    const a = get(s);
    expect(a.strongCategories).toMatchObject({ value: 1, next: 5, reached: [{ step: 1, at: day(2) + 1000 }] });
    expect(a.independentRun).toMatchObject({ value: 12, reached: [{ step: 10, at: day(2) + 1000 }] });
    expect(a.independentCorrect).toMatchObject({ value: 12, reached: [], next: 100 });
    expect(a.hard.value).toBe(0);
    expect(get([...s, s[0]])).toEqual(a);
  });
  it('a submitted test counts as a whole: 10 of 28 was never strong, whatever the order of its answers', () => {
    const s = [0, 1].map((d) => practice(many(`d${d}`, 'C04', 'x', 1, 4, 4), day(d)));
    const t = many('t', 'C04', 'x', 1, 20, 2);
    for (const q of [t, [...t].reverse()]) {
      expect(get([...s, exam(q, day(2))]).strongCategories.value).toBe(0);
      const five = exam(many('w', 'C35', 'handshake', 1, 20, 5), day(2));
      expect(get([five], { paths: [{ id: 'p', lessons: ['L-graph'] }] }).paths.value).toBe(0);
    }
  });
  it('a path is understood when the questions of its lessons were all right, not one of them', () => {
    const p = { paths: [{ id: 'p', lessons: ['L-talk'] }] };
    const k = (check: string, ok: boolean, at: number): CheckAnswer => ({ lesson: 'L-talk', check, ok, at });
    expect(get([], { ...p, answers: [k('k2', false, day(0, 9)), k('k1', true, day(0, 10))] }).paths.value).toBe(0);
    expect(get([], { ...p, answers: [k('k1', false, day(0, 9)), k('k1', true, day(0, 11))] }).paths.value).toBe(0);
    const later = [k('k1', false, day(0)), k('k1', true, day(1))];
    expect(get([], { ...p, answers: later }).paths.reached).toEqual([{ step: 1, at: day(1) }]);
  });
  it('long memory counts every exercise, in the Mistake Bank or not', () => {
    const q: Q = ['m', 'C04', 'x', 1, 'ok'];
    const s = [practice([q], day(0)), practice([q], day(14)), practice([q], day(27))];
    expect(get(s).remembered).toMatchObject({ value: 1, reached: [{ step: 1, at: day(14) }] });
  });
  it('a mistake is mastered after five spaced right answers; long memory needs fourteen days', () => {
    // due: 1, 2, 5, 12, 26 → boxes 1–5
    const at = [1, 2, 5, 12, 26];
    const s = [
      practice([['m', 'C04', 'x', 1, 'bad']], day(0)),
      ...at.map((d) => practice([['m', 'C04', 'x', 1, 'ok']], day(d))),
    ];
    expect(buildBank(s, [])[0].box).toBe(5);
    const a = get(s);
    expect(a.mistakesMastered.reached).toEqual([{ step: 1, at: day(26) }]);
    expect(a.remembered.reached).toEqual([{ step: 1, at: day(26) }]); // 12 → 26 is the only gap of fourteen days
  });
  it('a test counts from ten questions and 90 %', () => {
    const t = (n: number, ok: number, d: number) => exam(many(`t${d}`, 'C04', 'x', 1, n, ok), day(d));
    expect(get([t(9, 9, 0), t(10, 8, 1), t(10, 9, 2)]).tests).toMatchObject({ value: 1, next: 5 });
  });
  it('a path is shown when the last of its concepts was shown', () => {
    const s = [
      practice(many('h', 'C35', 'handshake', 1, 5, 5), day(0)),
      practice(many('w', 'C35', 'walks', 5, 5, 4), day(3)),
    ];
    const ev = evidence(collectEvents(s));
    const path = ['L-graph', 'L-walk', 'L-talk'];
    expect(pathShownAt(path, MAP, ev, [])).toBeNull();
    expect(pathShownAt(path, MAP, ev, [said('L-talk', true, day(1))])).toBe(day(3) + 4000);
    const a = get(s, { answers: [said('L-talk', true, day(8))], paths: [{ id: 'p', lessons: path }] });
    expect(a.paths).toMatchObject({ value: 1, reached: [{ step: 1, at: day(8) }] });
  });
});
