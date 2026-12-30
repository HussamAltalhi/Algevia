// Algevia 4.0 Release X (D-87): personal learning in the browser, requirements D01–D10. Synthetic records only.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Exercise } from '../../src/core/types.ts';
import type { LearnIndex } from '../../src/learn/types.ts';
import type { LearningSession, MathItem } from '../../src/learning/types.ts';
import { exam, many, practice } from '../unit/support/sessions.ts';

const data = <T>(file: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../public/data/${file}`, import.meta.url)), 'utf8')) as T;
const index = data<LearnIndex>('learn/manifest.json');

// ------------------------------------------------------------------ published exercises, to answer on purpose

const cache = new Map<string, Exercise[]>();
/** The first published exercises of a category and level (datasets 2.1.0, 3.0.0 and Computer Science 1.0.0). */
function published(category: string, level: number): Exercise[] {
  const key = `${category}-${level}`;
  const known = cache.get(key);
  if (known) return known;
  type Root = { categories: { id: string; manifest: string }[] };
  const c = ['manifest.json', 'mathematics-ext/manifest.json', 'cs/manifest.json']
    .flatMap((f) => data<Root>(f).categories)
    .find((x) => x.id === category)!;
  const files = data<{ files: { path: string; difficulty: number }[] }>(c.manifest).files;
  const list = files
    .filter((f) => f.difficulty === level)
    .flatMap((f) => data<{ exercises: Exercise[] }>(c.manifest.replace('manifest.json', f.path)).exercises);
  cache.set(key, list);
  return list;
}
const byId = (id: string) => {
  const [, category, level] = /^(.+)-L(\d)-\d+$/.exec(id)!;
  return published(category, Number(level)).find((e) => e.id === id)!;
};
/** Synthetic answers to real exercises: the references are those of the published files (type 'x' = any type). */
function real(s: LearningSession): LearningSession {
  return {
    ...s,
    items: s.items.map((it, i) => {
      const m = it as MathItem;
      const type = m.ref.subcategory;
      const e = published(m.ref.category, m.ref.difficulty).filter((q) => type === 'x' || q.subcategory === type)[i];
      return {
        ...m,
        ref: {
          ...m.ref,
          id: e.id,
          subcategory: e.subcategory,
          fingerprint: e.fingerprint,
          generatorVersion: e.generatorVersion,
        },
      } as MathItem;
    }),
  };
}

// ------------------------------------------------------------------ the page

const DAY = 86_400_000;
const ago = (days: number) => Date.now() - days * DAY;
interface Item {
  id: string;
  kind: string;
  updatedAt: number;
  data: unknown;
}
const lesson = (id: string, days: number, finished = true): Item => ({
  id: `lesson:${id}`,
  kind: 'lesson',
  updatedAt: ago(days),
  data: {
    openedAt: ago(days),
    lastAt: ago(days),
    ...(finished ? { finishedAt: ago(days), version: 1 } : {}),
    checks: {},
  },
});
/** Opens a page of a browser that already holds these records. */
async function open(
  page: Page,
  hash: string,
  records: { sessions?: LearningSession[]; items?: Item[] } = {},
  settings: Record<string, unknown> = { language: 'en' },
) {
  await page.goto('./icon.svg');
  await page.evaluate(
    async ([s, sessions, items]) => {
      localStorage.setItem('algevia:v2:settings', JSON.stringify(s));
      const db = await new Promise<IDBDatabase>((ok, no) => {
        const q = indexedDB.open('algevia-results', 3);
        q.onupgradeneeded = () => {
          q.result.createObjectStore('sessions', { keyPath: 'id' }).createIndex('startedAt', 'startedAt');
          q.result.createObjectStore('items', { keyPath: 'id' });
          q.result.createObjectStore('play', { keyPath: 'id' });
        };
        q.onsuccess = () => ok(q.result);
        q.onerror = () => no(q.error);
      });
      const tx = db.transaction(['sessions', 'items'], 'readwrite');
      for (const x of sessions) tx.objectStore('sessions').put(x);
      for (const x of items) tx.objectStore('items').put(x);
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    },
    [settings, records.sessions ?? [], records.items ?? []] as const,
  );
  await page.goto(`./#/${hash}`);
}
const stored = (page: Page, store: 'sessions' | 'items') =>
  page.evaluate(
    (name) =>
      new Promise<unknown[]>((ok) => {
        const q = indexedDB.open('algevia-results');
        q.onsuccess = () => {
          const all = q.result.transaction(name).objectStore(name).getAll();
          all.onsuccess = () => {
            q.result.close();
            ok(all.result);
          };
        };
      }),
    store,
  );
const sessionsOf = async (page: Page) => (await stored(page, 'sessions')) as LearningSession[];
/** What the device holds under an id. A page shows a choice at once and stores it after that: wait before a reload. */
const kept = async <T>(page: Page, id: string) =>
  ((await stored(page, 'items')) as Item[]).find((i) => i.id === id)?.data as T | undefined;
const openTest = async (page: Page) =>
  (await sessionsOf(page)).find((s) => s.mode === 'test' && s.status === 'active')!;

/** Fills the fields with the published answer (or something else) of a question that asks for numbers. */
async function fill(form: Locator, e: Exercise, right = true) {
  const v = e.answer.value as Record<string, number | boolean>;
  const numbers = Object.values(v).filter((x) => typeof x === 'number');
  const inputs = form.locator('input');
  await expect(inputs).toHaveCount(numbers.length);
  for (const [i, n] of numbers.entries()) await inputs.nth(i).fill(String(right ? n : 999_999));
}
const submit = async (page: Page) => {
  await page.getByTestId('review-test').click();
  await page.getByTestId('submit-test').click();
  await page.getByTestId('submit-anyway').click(); // some questions stay empty
};

// ------------------------------------------------------------------ D01

test('D01: the diagnostic asks two questions per topic; the placement follows from the answers alone', async ({
  page,
}) => {
  await open(page, 'diagnostic');
  await page.getByTestId('diagnostic-path-select').selectOption('pth-computer-numbers');
  await expect(page.getByTestId('diagnostic-result')).toContainText('Not enough evidence');
  await expect(page.getByTestId('placement')).toHaveCount(0);
  await page.getByTestId('diagnostic-start').click();
  const nav = page.getByTestId('test-nav').getByRole('button');
  await expect(nav).toHaveCount(4);
  const asked = (await openTest(page)).items as MathItem[];
  expect(asked.map((i) => [i.ref.category, i.ref.difficulty])).toEqual([
    ['C15', 2],
    ['C15', 4],
    ['CS01', 2],
    ['CS01', 4],
  ]);
  // number bases: only the easy question is right; binary arithmetic stays empty
  for (const [i, ok] of [true, false].entries()) {
    await nav.nth(i).click();
    await fill(page.getByTestId('answer-form'), byId(asked[i].ref.id), ok);
  }
  await submit(page);
  await page.getByTestId('diagnostic-back').click();
  const place = (l: string) => page.locator(`[data-testid=placement][data-lesson=${l}]`);
  await expect(place('les-number-bases')).toHaveAttribute('data-placement', 'partly');
  await expect(place('les-binary-arithmetic')).toHaveAttribute('data-placement', 'unanswered');
  const start = page.getByTestId('diagnostic-result').getByRole('link');
  await expect(start).toHaveAttribute('href', '#/learn?l=les-number-bases');
  await page.reload();
  await expect(place('les-number-bases')).toHaveAttribute('data-placement', 'partly');
  await expect(start).toHaveAttribute('href', '#/learn?l=les-number-bases');
  // the path uses it, says so, and every lesson stays open
  await page.getByTestId('diagnostic-path').click();
  await expect(page.getByTestId('step').first()).toHaveAttribute('data-step', 'lesson:les-number-bases');
  await expect(page.getByTestId('step').first()).toHaveAttribute('data-why', 'placed');
  await page.locator('[data-lesson=les-binary-arithmetic]').click();
  await expect(page.getByTestId('example').first()).toBeVisible();
});

test('D01: a lesson without exercises is placed by one question, which is no exercise result', async ({ page }) => {
  await open(page, 'diagnostic?p=pth-data-governance');
  await page.getByTestId('diagnostic-questions').click();
  const checks = page.getByTestId('diagnostic-checks').getByTestId('check');
  await expect(checks.first()).toBeVisible();
  const first = checks.filter({ has: page.getByRole('radio') }).first();
  await first.getByRole('radio').first().check();
  await first.getByTestId('check-submit').click();
  const ok = await first.getByTestId('check-outcome').getAttribute('data-ok');
  const placed = page.locator(`[data-testid=placement][data-placement=${ok === 'true' ? 'known' : 'start'}]`);
  await expect(placed).toHaveCount(1);
  await expect(page.locator('[data-testid=placement][data-placement=notAsked]')).toHaveCount(
    (await page.getByTestId('placement').count()) - 1,
  );
  await expect.poll(async () => ((await stored(page, 'items')) as Item[]).map((i) => i.kind)).toEqual(['diagnostic']);
  expect(await sessionsOf(page)).toEqual([]);
  // the next diagnostic asks that lesson something else; the question answered here did not change under the answer
  const ids = () =>
    page
      .getByTestId('diagnostic-checks')
      .locator('[data-check]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-check')!));
  const before = await ids();
  await page.reload();
  await page.getByTestId('diagnostic-questions').click();
  await expect(checks.first()).toBeVisible();
  const after = await ids();
  expect(after.length).toBe(before.length);
  expect(after.filter((c, i) => c !== before[i])).toHaveLength(1);
});

// ------------------------------------------------------------------ D02, D09

test('D02, D09: goals and free time become a plan that explains itself and forces nothing', async ({ page }) => {
  await open(page, 'dashboard');
  await page.getByTestId('home-plan').click();
  await expect(page.getByTestId('goals-none')).toBeVisible();
  await expect(page.getByTestId('plan-proposed')).toBeVisible();
  for (const d of [0, 1, 2, 3, 4, 5, 6]) await page.getByTestId(`plan-day-${d}`).check();
  await page.getByTestId('plan-minutes').selectOption('45');
  await expect(page.getByTestId('plan-budget')).toContainText('45 of 45');

  await page.getByTestId('goal-add').click();
  await expect(page.getByTestId('goal-save')).toBeDisabled();
  await page.getByTestId('goal-path').selectOption('pth-computer-numbers');
  await page.getByTestId('goal-date').fill('2020-01-31');
  await page.getByTestId('goal-save').click();
  const goal = page.getByTestId('goal');
  await expect(goal.getByTestId('goal-progress')).toContainText('0 of 5');
  // a date that cannot be met is said once, calmly
  await expect(goal.getByTestId('goal-later')).toBeVisible();
  await expect(goal).not.toContainText(/overdue|late\b|missed/i);
  await expect(page.getByTestId('plan-proposed')).toHaveCount(0);
  const steps = page.getByTestId('plan-today').getByTestId('step');
  await expect(steps.first()).toHaveAttribute('data-step', 'lesson:les-number-bases');
  await expect(steps.first()).toContainText('Next in the path.');
  await expect(page.getByTestId('plan-day').first()).toBeVisible();

  await page.getByTestId('goal-add').click();
  await page.getByTestId('goal-kind').selectOption('category');
  await page.getByTestId('goal-category').selectOption('C04');
  await page.getByTestId('goal-save').click();
  await expect(goal).toHaveCount(2);
  // the same goal twice would be counted twice: the form says so
  await page.getByTestId('goal-add').click();
  await page.getByTestId('goal-kind').selectOption('category');
  await page.getByTestId('goal-category').selectOption('C04');
  await expect(page.getByTestId('goal-form')).toContainText('You already have this goal.');
  await expect(page.getByTestId('goal-save')).toBeDisabled();
  await page.getByTestId('goal-category').selectOption('C05');
  await expect(page.getByTestId('goal-save')).toBeEnabled();
  await page.getByTestId('goal-add').click();
  await expect(page.getByTestId('goal-form')).toHaveCount(0);
  await expect.poll(async () => (await kept<{ goals: [] }>(page, 'learning-goals'))?.goals.length).toBe(2);
  await page.reload();
  await expect(goal).toHaveCount(2);
  await expect(page.getByTestId('plan-minutes')).toHaveValue('45');

  // D-90: the date can move and the level of a category goal can change; what the goal is about stays
  await expect(goal.nth(0)).toHaveAttribute('data-goal', /./);
  await goal.nth(0).getByTestId('goal-edit').click();
  await goal.nth(0).getByTestId('goal-date').fill('2099-05-31');
  await goal.nth(0).getByTestId('goal-edit-save').click();
  await expect(page.getByTestId('goal-later')).toHaveCount(0);
  await expect(goal.nth(0).getByTestId('goal-dates')).toContainText('2099');
  await expect(goal.nth(0).getByTestId('goal-edit')).toBeFocused();
  await goal.nth(1).getByTestId('goal-edit').click();
  await expect(goal.nth(1).getByTestId('goal-level')).toHaveValue('proficient');
  await goal.nth(1).getByTestId('goal-level').selectOption('strong');
  await goal.nth(1).getByTestId('goal-edit-save').click();
  await expect(goal.nth(1).getByTestId('goal-progress')).toContainText('Strong mastery needed');
  await expect
    .poll(async () => (await kept<{ goals: { date?: string; level?: string }[] }>(page, 'learning-goals'))?.goals)
    .toEqual([
      expect.objectContaining({ target: 'pth-computer-numbers', date: '2099-05-31' }),
      expect.objectContaining({ target: 'C04', level: 'strong' }),
    ]);

  for (const d of [0, 1, 2, 3, 4, 5, 6]) await page.getByTestId(`plan-day-${d}`).uncheck();
  // without a study day there is no pace, so no date is estimated
  await expect(goal.nth(0).getByTestId('goal-dates')).toHaveText(/^Target: [^·]*2099$/);
  await expect(page.getByTestId('plan-note')).toBeVisible();
  await expect(page.getByTestId('plan-today').getByRole('listitem')).toHaveCount(0);
  await goal.first().getByTestId('goal-delete').click();
  await goal.first().getByTestId('goal-delete-confirm').click();
  await expect(goal).toHaveCount(1);
});

// ------------------------------------------------------------------ D03, D04, D06

// only systems with two unknowns count for the concept "linear system"
const MIXED = () => ({
  sessions: [
    real(practice(many('a', 'C04', 'x', 1, 6, 6), ago(9))),
    real(practice(many('b', 'C04', 'x', 2, 6, 6), ago(8))),
    real(practice(many('c', 'C03', 'two_equations_two_unknowns', 1, 8, 3), ago(4))),
    real(practice(many('d', 'C01-A', 'x', 1, 2, 2), ago(3))),
    real(exam(many('e', 'C05', 'x', 2, 10, 9), ago(2))),
  ],
  items: [lesson('les-linear-equation', 20), lesson('les-matrix-polynomial', 20)],
});

const WEAK = 'practice:les-linear-system:con-linear-system';
test('D03: the next steps of a path give their reason, and practice asks exactly for the weak concept', async ({
  page,
}) => {
  await open(page, 'paths?p=pth-linear-algebra-start', MIXED());
  const steps = page.getByTestId('step');
  await expect(page.getByTestId('path-shown')).toHaveText('Concepts shown by answers: 1 of 7');
  await page.getByTestId('steps-all').click();
  const list = () =>
    steps.evaluateAll((els) => els.map((e) => [e.getAttribute('data-step'), e.getAttribute('data-why')]));
  const before = await list();
  // the first lesson is finished and shown by answers, so nothing about it is left
  expect(before.map(([id]) => id)).not.toContain('lesson:les-linear-equation');
  expect(before).toContainEqual([WEAK, 'weak']);
  await page.reload();
  await page.getByTestId('steps-all').click();
  await expect.poll(list).toEqual(before);
  const weak = page.locator(`[data-step="${WEAK}"]`);
  await expect(weak).toContainText('3 of 8 answers right');
  await weak.getByTestId('step-go').click();
  await expect(page).toHaveURL(/#\/math/);
  const items = page.getByTestId('practice-item');
  await expect(items).toHaveCount(5);
  for (const id of await items.evaluateAll((els) => els.map((e) => e.getAttribute('data-id')!)))
    expect(id).toMatch(/^C03-/);
});

test('D04, D06: concepts show their evidence; reading is none, and few answers get no label', async ({ page }) => {
  await open(page, 'performance?v=knowledge', MIXED());
  const weak = page.getByTestId('weak');
  await expect(weak).toHaveCount(1);
  await expect(weak).toHaveAttribute('data-concept', 'con-linear-system');
  await expect(weak.getByTestId('weak-evidence')).toContainText('3 of 8 right');
  const status = (c: string) => page.locator(`[data-testid=concept][data-concept=${c}] [data-status]`);
  await expect(status('con-linear-equation')).toHaveAttribute('data-status', /proficient|strong/);
  await expect(status('con-linear-system')).toHaveAttribute('data-status', 'developing');
  await expect(status('con-det-2x2')).toHaveAttribute('data-status', 'insufficient');
  await expect(status('con-matrix-product')).toHaveAttribute('data-status', 'read');
  const row = page.locator('[data-subject=sub-linear-algebra] td');
  const cells = (await row.allTextContents()).map(Number);
  expect(cells.slice(1).reduce((a, b) => a + b, 0)).toBe(cells[0]);
  await page.getByTestId('weak-practise').click();
  await expect(page.getByTestId('practice-item').first()).toHaveAttribute('data-id', /^C03-/);
});

// ------------------------------------------------------------------ G09 (Release Z, D-89): the parts of Home

test('G09: every part of Home shows what the page behind it shows', async ({ page }) => {
  const { sessions, items } = MIXED();
  const pref = (id: string, data: unknown): Item => ({ id, kind: 'pref', updatedAt: ago(1), data });
  const goal = {
    id: 'g1',
    kind: 'understanding',
    target: 'pth-linear-algebra-start',
    date: '2099-05-31',
    createdAt: ago(1),
  };
  const later = ['pth-computer-numbers', 'pth-calculus'].map((target, i) => ({
    ...goal,
    id: `g${i + 2}`,
    target,
    date: undefined,
  }));
  // a diagnostic of a path: number bases on level 2 right and on level 4 wrong, binary arithmetic wrong
  const asked = real(
    exam(
      ['C15', 'CS01'].flatMap((c) => [
        ...many(c, c, 'x', 2, 1, c === 'C15' ? 1 : 0),
        ...many(`${c}h`, c, 'x', 4, 1, 0),
      ]),
      ago(1),
      { kind: 'diagnostic', path: 'pth-computer-numbers' },
    ),
  );
  await open(page, 'dashboard', {
    sessions: [...sessions, asked],
    items: [...items, pref('learning-goals', { goals: [goal, ...later] })],
  });
  await page.getByTestId('home-arrange').click();
  await page.getByTestId('home-preset-learning').click();
  await page.keyboard.press('Escape');
  const lessons = page.getByTestId('home-lessons').getByRole('listitem');
  // every part loads on its own: all of them are there before anything is read
  const groups = page.getByTestId('home-concepts').locator('dd');
  const diagnosed = page.getByTestId('home-diagnostic').getByRole('link');
  const recent = page.getByTestId('home-results').getByRole('listitem');
  await expect(lessons).toHaveCount(3);
  await expect(groups).toHaveCount(5);
  await expect(diagnosed).toHaveCount(2);
  await expect(recent).toHaveCount(5);
  const attr = (l: Locator, name: string) => l.evaluateAll((els, n) => els.map((e) => e.getAttribute(n)!), name);
  const numbers = async (l: Locator) => (await l.allInnerTexts()).map(Number);
  const next = await lessons.getByRole('link').allInnerTexts();
  // the nearest goals with their dates, and how many there are
  // beside small parts they would make a high row: with goals of one's own the part has a row to itself
  const goalsPart = page.locator('[data-widget=goals]');
  const small = page.locator('[data-widget=reviews]');
  const goals = page.getByTestId('home-learning-goals');
  await expect(goals.getByTestId('goal-progress')).toHaveCount(2);
  await expect(goals.getByRole('listitem').first()).toContainText(/Target: .*2099/);
  await expect(page.getByTestId('home-all-goals')).toHaveText('All goals (3)');
  expect((await goalsPart.boundingBox())!.width).toBeGreaterThan(1.9 * (await small.boundingBox())!.width);
  const reached = await goals.getByTestId('goal-progress').first().innerText();
  const concepts = await numbers(groups);
  const start = await attr(diagnosed, 'href');
  const results = await attr(recent, 'data-session');
  const due = await page.getByTestId('home-due').innerText();
  expect(Number(due)).toBeGreaterThan(0);

  // the study plan has the same lessons in the same order, and the same progress of the goal
  await page.goto('./#/plan');
  await expect(page.getByTestId('goal-progress').first()).toHaveText(reached);
  await expect(page.getByTestId('plan-day').first()).toBeVisible();
  const days = page.getByTestId('plan-today').or(page.getByTestId('plan-day'));
  const planned = (await days.allInnerTexts()).join('\n');
  const places = next.map((title) => planned.indexOf(title));
  expect(places[0]).toBeGreaterThanOrEqual(0);
  expect(places).toEqual([...places].sort((a, b) => a - b));
  // the numbers of the concepts are the sums over all subjects
  await page.goto('./#/performance?v=knowledge');
  await page.getByTestId('subjects-all').click();
  await expect(page.locator('tr[data-subject]').nth(5)).toBeVisible();
  const rows = await page.locator('tr[data-subject]').all();
  const sums = concepts.map(() => 0);
  for (const row of rows) (await numbers(row.locator('td'))).slice(1).forEach((n, i) => (sums[i] += n));
  expect(sums).toEqual(concepts);
  // My Workspace counts the same goals
  await page.goto('./#/workspace');
  await expect(page.getByTestId('ws-learning-goals')).toContainText('3');
  // the diagnostic suggests the same lesson
  await page.goto('./#/diagnostic?p=pth-computer-numbers');
  // a lesson without a right answer comes before one that is partly known
  expect(start).toEqual(['#/diagnostic?p=pth-computer-numbers', '#/learn?l=les-binary-arithmetic']);
  await expect(page.getByTestId('diagnostic-result').getByRole('link')).toHaveAttribute('href', start[1]);
  // the last results are the first rows of the history
  await page.goto('./#/history');
  await expect(page.getByTestId('history-row').first()).toBeVisible();
  expect((await attr(page.getByTestId('history-row'), 'data-session')).slice(0, 5)).toEqual(results);
});

test('Home says when the next reviews are due, and how many this week', async ({ page }) => {
  await open(page, 'dashboard', { sessions: [real(practice(many('w', 'C04', 'x', 1, 3, 0), ago(0)))] });
  await expect(page.getByTestId('home-due')).toHaveText('0');
  await expect(page.getByTestId('home-coming')).toContainText(/^Next: .+ · .*3/);
  await page.goto('./#/review');
  await expect(page.getByTestId('rv-upcoming')).toHaveText('3');
});

test('Results History shows the results of the chosen subject only (D-90)', async ({ page }) => {
  const cs = real(practice(many('s', 'CS01', 'x', 1, 2, 1), ago(1)));
  await open(page, 'history', { sessions: [...MIXED().sessions, cs] });
  const row = page.getByTestId('history-row');
  await expect(row).toHaveCount(6);
  await page.getByTestId('filter-domain').selectOption('cs');
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute('data-session', cs.id);
  await page.getByTestId('filter-domain').selectOption('math');
  await expect(row).toHaveCount(5);
});

test('an unfinished test is discarded only after a question, and is not listed afterwards (D-90)', async ({ page }) => {
  await open(page, 'math');
  await page.locator('select').first().selectOption('C04');
  await page.locator('select').nth(2).selectOption('10');
  await page.getByRole('radio', { name: 'Test' }).click();
  await page.getByTestId('start-test').click();
  await expect(page.getByTestId('test-question')).toBeVisible();
  await page.goto('./#/tests');
  await expect(page.getByTestId('test-question')).toHaveCount(0);
  await page.goto('./#/math');
  await page.getByRole('radio', { name: 'Test' }).click();
  await page.getByTestId('discard-test').click();
  await expect(page.getByText('Discard this test? Its answers are not scored')).toBeVisible();
  expect((await sessionsOf(page)).map((s) => s.status)).toEqual(['active']);
  await page.getByTestId('discard-test-confirm').click();
  await expect(page.getByTestId('resume-test')).toHaveCount(0);
  expect((await sessionsOf(page)).map((s) => s.status)).toEqual(['abandoned']);
  await page.goto('./#/history');
  await expect(page.getByRole('heading', { level: 1, name: 'Results History' })).toBeVisible();
  await expect(page.getByTestId('history-row')).toHaveCount(0);
});

test('a running test says how much is answered, never how much is right (D-90)', async ({ page }) => {
  await open(page, 'math?c=C04');
  await page.locator('select').nth(2).selectOption('10');
  await page.getByRole('radio', { name: 'Test' }).click();
  await page.getByTestId('start-test').click();
  const question = page.getByTestId('test-question');
  await question.locator('input').first().fill('987654');
  await page.getByTestId('test-next').click();
  await expect(question.locator('input').first()).toHaveValue('');
  await page.goto('./#/history');
  const row = page.getByTestId('history-row');
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('row-score')).toContainText('1 of 10');
  await expect(row).not.toContainText(/correct/i);
  await row.getByRole('button').first().click();
  await expect(page.getByTestId('history-details')).toBeVisible();
  await expect(page.getByTestId('history-details')).not.toContainText(/incorrect|987654/i);
  await page.getByTestId('history-resume').click();
  await expect(question).toBeVisible();
});

test('a result has an address of its own; one that is not on this device is explained', async ({ page }) => {
  const { sessions } = MIXED();
  await open(page, `history?s=${sessions[2].id}`, { sessions });
  const row = page.getByTestId('history-row');
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute('data-session', sessions[2].id);
  await expect(row.getByRole('button').first()).toHaveAttribute('aria-expanded', 'true');
  await page.getByTestId('history-all').click();
  await expect(row).toHaveCount(5);
  await page.goto('./#/history?s=not-here');
  await expect(page.getByTestId('history-gone')).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.getByRole('link', { name: 'Show all results' }).click();
  await expect(row).toHaveCount(5);
});

for (const language of ['en', 'ar'])
  test(`G09: Home on an empty device in ${language}: every part, no part, and no sideways scroll at 360 px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page, 'dashboard', {}, { language });
    await expect(page.getByTestId('home-nothing-begun')).toBeVisible();
    await expect(page.getByTestId('home-lessons').getByRole('listitem')).toHaveCount(3);
    const boxes = page.getByTestId('home-layout').getByRole('checkbox');
    const parts = page.locator('main [data-widget]');
    await page.getByTestId('home-arrange').click();
    await expect(boxes).toHaveCount(14);
    for (const box of await boxes.all()) await box.check();
    await expect(parts).toHaveCount(14);
    await expect(parts.last()).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/\b(home|dash|pv|goal|cont|ws|learn)\.[a-z]+/);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    expect(await fits()).toBe(true);
    for (const box of await boxes.all()) await box.uncheck();
    await expect(parts).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.getByTestId('home-arrange')).toBeVisible();
    await expect(parts).toHaveCount(0);
    await page.getByTestId('home-arrange').click();
    await page.getByTestId('home-preset-short').click();
    await expect(parts).toHaveCount(5);
    expect(await fits()).toBe(true);
  });

// ------------------------------------------------------------------ D05, D10

test('My Workspace lists a paused puzzle once; a puzzle type of a newer version is named as that', async ({ page }) => {
  const board = (kind: string, id: string, hours: number): LearningSession =>
    ({
      ...practice([], ago(hours / 24)),
      activity: kind,
      mode: 'play',
      status: 'active',
      batch: undefined,
      items: [
        {
          kind,
          ref: { id, seed: 's1', generatorVersion: `${kind}@1.0.0`, params: { level: 2 } },
          total: 25,
          correct: 7,
          completed: false,
          hints: 0,
          revealed: false,
          progress: '1010',
          activeMs: 60_000,
        },
      ],
      summary: { kind: 'puzzle', completed: false, correct: 7, total: 25 },
    }) as unknown as LearningSession;
  // "tapa" stands for a type that a later version may bring to the account
  await open(page, 'workspace', { sessions: [board('nonogram', 'NON-L2-1', 1), board('tapa', 'TAPA-L2-1', 2)] });
  await expect(page.getByTestId('unfinished-item')).toHaveCount(1);
  await expect(page.getByTestId('unfinished-item')).toContainText('Picture logic');
  await expect(page.getByTestId('continue-item')).toHaveCount(0);
  await expect(page.getByText('Nothing unfinished.')).toBeVisible();
  const recent = page.getByTestId('ws-recent').locator('li');
  await expect(recent).toHaveCount(2);
  await expect(recent.nth(1)).toContainText('Puzzle from a newer version (tapa)');
  await page.goto('./#/history');
  await expect(page.getByTestId('history-row').nth(1)).toContainText('Puzzle from a newer version (tapa)');
});

test('D05: the report shows the numbers of the overview, on the page and in both files', async ({ page }) => {
  await open(page, 'performance?v=report', MIXED());
  const cell = (row: string) => page.locator(`[data-testid=report-math] [data-row=${row}] td`).first();
  await page.getByTestId('report-days').selectOption('7');
  await expect(cell('answered')).toHaveText('20'); // 8 + 2 + 10
  await expect(cell('independent')).toHaveText('14/20 · 70%'); // 3 + 2 + 9
  await expect(cell('tests')).toContainText('90%');
  const [md] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-markdown').click()]);
  expect(md.suggestedFilename()).toMatch(/^algevia-report-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.md$/);
  const text = readFileSync(await md.path(), 'utf8');
  expect(text).toContain('| 14/20 · 70% |');
  const [js] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-json').click()]);
  expect(readFileSync(await js.path(), 'utf8')).toContain('"correct": 14');
  // the same days in the overview
  await page.getByTestId('performance-view').getByRole('tab', { name: 'Overview' }).click();
  await page.getByTestId('filter-period').selectOption('7');
  await expect(page.getByTestId('perf-answered')).toContainText('20');
  await expect(page.getByTestId('perf-correct')).toContainText('14');
});

test('D10: achievements come from the history; opening pages and reading earn nothing', async ({ page }) => {
  await open(page, 'performance?v=achievements', { items: MIXED().items });
  const all = page.getByTestId('achievement');
  await expect(all).toHaveCount(9);
  for (const v of await all.evaluateAll((els) => els.map((e) => e.getAttribute('data-value')))) expect(v).toBe('0');
  await open(page, 'performance?v=achievements', { sessions: MIXED().sessions });
  await page.reload();
  const value = (id: string) => page.locator(`[data-testid=achievement][data-id=${id}]`);
  await expect(value('independentCorrect')).toHaveAttribute('data-value', '26'); // 12 + 3 + 2 + 9
  await expect(value('tests')).toHaveAttribute('data-value', '1'); // ten questions, 90%
  await expect(value('tests').locator('[data-reached=true]')).toHaveCount(1);
});

// ------------------------------------------------------------------ D07

async function buildExam(page: Page, o: { minutes: string; breakMin?: string; forward?: boolean }) {
  await page.getByTestId('exam-title').fill('Midterm');
  await page.getByTestId('exam-instructions').fill('No calculator.');
  if (o.breakMin) await page.getByTestId('exam-break-minutes').selectOption(o.breakMin);
  if (o.forward) await page.getByTestId('exam-review-rule').selectOption('forward');
  await expect(page.getByTestId('exam-prepare')).toBeDisabled();
  await page.getByTestId('exam-add').click();
  const s = page.getByTestId('exam-section');
  for (const [i, c, n] of [
    [0, 'C04', '3'],
    [1, 'C03', '2'],
  ] as const) {
    await s.nth(i).getByTestId('exam-section-category').selectOption(c);
    await s.nth(i).getByTestId('exam-section-quantity').fill(n);
    await s.nth(i).getByTestId('exam-section-level').selectOption('1');
    await s.nth(i).getByTestId('exam-section-minutes').selectOption(o.minutes);
  }
  await s.nth(0).getByTestId('exam-section-title').fill('Equations');
}
const answer = async (page: Page, right = true) => {
  const s = await openTest(page);
  const n = Number(/\d+/.exec(await page.locator('main h2').first().innerText())![0]);
  await fill(page.getByTestId('answer-form'), byId((s.items[n - 1] as MathItem).ref.id), right);
};

test('D07: sections, a break, moving within a section only, one result like every test', async ({ page }) => {
  await open(page, 'tests');
  await page.getByTestId('tests-view').getByRole('tab', { name: 'Exam simulator' }).click();
  await buildExam(page, { minutes: '10', breakMin: '5' });
  await expect(page.getByTestId('exam-total')).toHaveText('Questions: 5. Time: 25 min.');
  await page.getByTestId('exam-save').click();
  await page.getByTestId('exam-prepare').click();
  await expect(page.getByTestId('exam-intro')).toContainText('No calculator.');
  expect(await sessionsOf(page)).toEqual([]); // nothing runs before the start
  await page.getByTestId('exam-begin').click();
  const now = page.getByTestId('exam-now');
  await expect(now).toHaveText('Section 1 of 2: Equations');
  await expect(page.getByTestId('test-timer')).toContainText(/(9:5\d|10:00)/);
  const nav = page.getByTestId('test-nav').getByRole('button');
  await expect(nav).toHaveCount(3);
  await answer(page);
  await nav.nth(1).click();
  await answer(page);
  await nav.nth(0).click(); // back is allowed here
  await expect(page.getByTestId('answer-form').locator('input').first()).not.toHaveValue('');
  await page.getByTestId('exam-end').click();
  await expect(page.getByTestId('exam-open')).toContainText('1');
  await page.getByTestId('exam-end-sure').click();
  await expect(page.getByTestId('exam-break')).toBeVisible();
  // the page shows the exam alone: the choices of a new batch come back after it
  await expect(page.getByTestId('mode')).toBeHidden();
  await expect(page.getByLabel('Seed', { exact: true })).toBeHidden();
  // closed and opened again: the exam goes on where it stands, and every place names it
  await page.goto('./#/tests?v=exam');
  await expect(page.getByTestId('continue-item')).toContainText(
    /^Unfinished exam: Midterm · answered 2 of 5 · break until /,
  );
  await page.goto('./#/dashboard');
  await expect(page.getByTestId('continue-item')).toContainText('Unfinished exam: Midterm');
  await page.getByTestId('home-resume').click();
  await expect(page.getByTestId('exam-break')).toBeVisible();
  await page.getByTestId('exam-skip-break').click();
  await expect(now).toHaveText('Section 2 of 2');
  await expect(nav).toHaveCount(2);
  await answer(page);
  await page.getByTestId('test-next').click();
  await answer(page, false);
  await page.getByTestId('exam-end').click();
  await page.getByTestId('exam-end-sure').click();
  const rows = page.getByTestId('exam-section-row');
  await expect(rows).toHaveCount(2);
  await expect(page.getByLabel('Seed', { exact: true })).toBeVisible();
  await expect(rows.nth(0)).toContainText('2/3');
  await expect(rows.nth(1)).toContainText('1/2 · 50%');
  const [s] = await sessionsOf(page);
  expect(s.status).toBe('completed');
  expect(s.summary).toMatchObject({ kind: 'math', questions: 5, correct: 3 });
  await page.getByTestId('retake').click();
  await expect(page.getByTestId('exam-intro')).toBeVisible();
  await page.goto('./#/history');
  await page.getByTestId('history-row').first().getByRole('button').first().click();
  await expect(page.getByTestId('exam-sections')).toBeVisible();
});

test('D07: when the time is up the exam moves on and is submitted once; forward only means forward', async ({
  page,
}) => {
  await page.clock.install();
  await open(page, 'tests?v=exam');
  await buildExam(page, { minutes: '5', forward: true });
  await page.getByTestId('exam-prepare').click();
  await page.getByTestId('exam-begin').click();
  const nav = page.getByTestId('test-nav').getByRole('button');
  await expect(nav).toHaveCount(3);
  await expect(nav.nth(1)).toBeDisabled();
  await answer(page);
  await page.getByTestId('test-next').click();
  await expect(nav.nth(0)).toBeDisabled();
  await answer(page);
  await page.clock.runFor(5 * 60_000 + 2000);
  await expect(page.getByTestId('exam-now')).toHaveAttribute('data-section', '1');
  await answer(page);
  await page.clock.runFor(5 * 60_000 + 2000);
  await expect(page.getByTestId('time-up')).toBeVisible();
  const rows = page.getByTestId('exam-section-row');
  await expect(rows.nth(0)).toContainText('2/3');
  await expect(rows.nth(1)).toContainText('1/2');
  const all = await sessionsOf(page);
  expect(all).toHaveLength(1);
  expect(all[0].endedAt! - all[0].startedAt).toBe(10 * 60_000);
});

test('D07: what is typed is stored; double clicks start one exam and end no section; two tabs do not undo each other', async ({
  page,
  context,
}) => {
  await open(page, 'tests?v=exam');
  await buildExam(page, { minutes: '10', breakMin: '5' });
  // the draft is still there after a look at the other tab
  const view = page.getByTestId('tests-view');
  await view.getByRole('tab').first().click();
  await expect(page.getByTestId('exam-setup')).toHaveCount(0);
  await view.getByRole('tab', { name: 'Exam simulator' }).click();
  await expect(page.getByTestId('exam-title')).toHaveValue('Midterm');
  await page.getByTestId('exam-prepare').click();
  await expect(page.locator('main h2').first()).toBeFocused();
  await page.getByTestId('exam-begin').dblclick();
  await expect(page.getByTestId('exam-now')).toBeVisible();
  await expect(page.locator('main h2').first()).toBeFocused();
  expect(await sessionsOf(page)).toHaveLength(1);

  // typed, then the page is loaded again without pressing anything
  const first = page.getByTestId('answer-form').locator('input').first();
  await answer(page);
  const typed = await first.inputValue();
  const final = async (i: number) => ((await openTest(page)).items[i] as MathItem).final?.answer;
  await expect.poll(async () => Object.values((await final(0)) ?? {}).flat()[0]).toBe(typed);
  await page.reload();
  await page.goto('./#/dashboard');
  await page.getByTestId('home-resume').click();
  await expect(first).toHaveValue(typed);

  // the same exam in a second tab
  const other = await context.newPage();
  await other.goto('./#/dashboard');
  await other.getByTestId('home-resume').click();
  await expect(other.getByTestId('answer-form').locator('input').first()).toHaveValue(typed);
  await other.getByTestId('test-nav').getByRole('button').nth(1).click();
  await answer(other);
  const second = await other.getByTestId('answer-form').locator('input').first().inputValue();
  await page.getByTestId('test-nav').getByRole('button').nth(1).click();
  await expect(first).toHaveValue(second); // it arrived here

  // a double click asks, it does not end the section
  await page.getByTestId('exam-end').dblclick();
  await expect(page.getByTestId('exam-end-sure')).toBeVisible();
  await page.waitForTimeout(600); // longer than a double click
  await page.getByTestId('exam-end-sure').click();
  await expect(page.getByTestId('exam-break')).toBeVisible();
  await expect(other.getByTestId('exam-break')).toBeVisible();
  await other.getByTestId('exam-skip-break').click();
  await expect(page.getByTestId('exam-now')).toHaveAttribute('data-section', '1');
  await expect(page.locator('main h2').first()).toBeFocused();
  await answer(page);
  await page.getByTestId('exam-end').click();
  await page.waitForTimeout(600);
  await page.getByTestId('exam-end-sure').click();
  for (const p of [page, other]) {
    await expect(p.getByTestId('exam-section-row').nth(0)).toContainText('2/3');
    await expect(p.getByTestId('exam-section-row').nth(1)).toContainText('1/2');
  }
  const [s, ...more] = await sessionsOf(page);
  expect(more).toEqual([]);
  expect(s.summary).toMatchObject({ kind: 'math', questions: 5, correct: 3 });
});

test('D07: a break is not working time, also when the learner ends it', async ({ page }) => {
  await page.clock.install();
  await open(page, 'tests?v=exam');
  await buildExam(page, { minutes: '10', breakMin: '5' });
  await page.getByTestId('exam-prepare').click();
  await page.getByTestId('exam-begin').click();
  await expect(page.getByTestId('exam-now')).toBeVisible();
  await page.clock.runFor(30_000);
  await page.getByTestId('exam-end').click();
  await page.getByTestId('exam-end-sure').click();
  await expect(page.getByTestId('exam-break')).toBeVisible();
  await page.keyboard.press('Shift'); // someone is there
  await page.clock.runFor(100_000);
  await page.getByTestId('exam-skip-break').click();
  await expect(page.getByTestId('exam-now')).toHaveAttribute('data-section', '1');
  await page.clock.runFor(20_000);
  await page.getByTestId('exam-end').click();
  await page.getByTestId('exam-end-sure').click();
  await expect(page.getByTestId('exam-sections')).toBeVisible();
  const [s] = await sessionsOf(page);
  expect(s.activeMs).toBeGreaterThan(48_000);
  expect(s.activeMs).toBeLessThan(75_000); // with the break it would be 150 s
});

test('damaged records of exams and revision sessions do not stop their pages', async ({ page }) => {
  const at = ago(1);
  const template = {
    name: 'Broken exam',
    config: { categories: ['C04'], level: 2, quantity: 5, source: 'corpus', exam: {} },
  };
  await open(page, 'tests', {
    items: [
      { id: 'test-template:x', kind: 'test-template', updatedAt: at, data: template },
      {
        id: 'revision:x',
        kind: 'revision',
        updatedAt: at,
        data: { at, minutes: 20, plan: {}, done: {}, sessions: {}, answers: [], cards: { again: 0, hard: 0, good: 0 } },
      },
    ],
    sessions: [real(practice(many('m', 'C04', 'x', 1, 8, 2), ago(4)))],
  });
  await expect(page.getByText('Broken exam')).toBeVisible();
  await page.goto('./#/revision');
  await expect(page.getByTestId('revision-start')).toBeVisible();
  await page.getByTestId('revision-start').dblclick();
  await expect(page.getByTestId('revision')).toBeVisible();
  await expect(page.locator('main h2').first()).toBeFocused();
  const runs = ((await stored(page, 'items')) as Item[]).filter((i) => i.kind === 'revision');
  expect(runs).toHaveLength(2); // the damaged one and one new one
});

// ------------------------------------------------------------------ D08

test('D08: a revision session joins its sources and keeps every result on its own scale', async ({ page }) => {
  const s = real(practice(many('m', 'C04', 'x', 1, 8, 2), ago(4)));
  await open(page, 'revision', { sessions: [s], items: [lesson('les-linear-equation', 30)] });
  await expect(page.getByTestId('revision-part').first()).toBeVisible();
  await page.getByTestId('revision-minutes').selectOption('30');
  await page.getByTestId('revision-start').click();
  const run = page.getByTestId('revision');
  await expect(run).toHaveAttribute('data-part', 'mistakes');
  const item = page.getByTestId('practice-item').first();
  await fill(item.getByTestId('answer-form'), byId((await item.getAttribute('data-id'))!));
  await item.getByTestId('check').click();
  await expect(item.getByTestId('outcome')).toHaveText(/Correct/);
  // left and opened again: the same part, the same answers
  await page.goto('./#/dashboard');
  await page.goto('./#/revision');
  await expect(page.getByTestId('practice-item').first().getByTestId('outcome')).toHaveText(/Correct/);
  await page.getByTestId('revision-next').click();
  await expect(run).not.toHaveAttribute('data-part', 'mistakes');
  while (await run.isVisible()) {
    const part = await run.getAttribute('data-part');
    await page.getByTestId('revision-next').click();
    await expect(run.and(page.locator(`[data-part=${part}]`))).toHaveCount(0);
  }
  const result = (p: string) => page.locator(`[data-testid=revision-result][data-part=${p}]`);
  await expect(result('mistakes')).toContainText('1 of 1 answered');
  await expect(result('practice')).toContainText('Left out');
  const all = await sessionsOf(page);
  const review = all.find((x) => x.origin?.kind === 'review')!;
  expect(review.status).toBe('completed');
  expect(all).toHaveLength(2); // a part that was skipped leaves no session
  await page.getByTestId('revision-again').click();
  await expect(page.getByTestId('revision-start')).toBeVisible();
});

// ------------------------------------------------------------------ Release AA: Performance with real amounts of data

test('Performance in Arabic on a phone: whole names in their order, named levels, the newest weeks in sight', async ({
  page,
}) => {
  const solved = (kind: 'wordsearch' | 'sudoku', difficulty: string | number, days: number): LearningSession => ({
    ...practice([], ago(days)),
    activity: kind,
    mode: 'play',
    activeMs: 300_000,
    items: [
      {
        kind,
        ref: {
          id: `${kind}-1`,
          fingerprint: '1',
          generatorVersion: `${kind}@1`,
          seed: '1',
          params: { size: 9, difficulty },
        },
        total: 10,
        correct: 10,
        completed: true,
        hints: 0,
        revealed: false,
        activeMs: 300_000,
      },
    ],
    summary: { kind: 'puzzle', total: 10, correct: 10, completed: true, assisted: false, percent: 100 },
  });
  const sql = real(practice(many('s', 'CS03', 'x', 2, 8, 3), ago(2)));
  const algebra = real(practice(many('a', 'C04', 'x', 1, 8, 8), ago(3)));
  await page.setViewportSize({ width: 375, height: 800 });
  await open(
    page,
    'performance',
    { sessions: [sql, algebra, solved('wordsearch', 'medium', 1), solved('sudoku', 3, 1)] },
    { language: 'ar' },
  );
  // "CS03 · استعلامات SQL — 37.5%": a name that begins or ends with Latin letters keeps its place in the line
  const weak = page.getByTestId('perf-weakest').getByRole('listitem').first();
  await expect(weak).toHaveText('CS03 · استعلامات SQL — 37.5%');
  const [name, share] = await weak
    .locator('bdi')
    .evaluateAll((els) => els.map((e) => ({ x: e.getBoundingClientRect().x, dir: getComputedStyle(e).direction })));
  expect(name.dir).toBe('rtl');
  expect(share.x).toBeLessThan(name.x);
  // the levels have the names of the puzzle pages
  await expect(page.getByTestId('prog-fastest')).toContainText('البحث عن الكلمات · متوسط — 5:00');
  await expect(page.getByTestId('prog-fastest')).toContainText('سودوكو · L3 · متوسط — 5:00');
  // the calendar is wider than the phone and shows the end of the 26 weeks
  const calendar = page.getByTestId('prog-calendar');
  const box = await calendar
    .locator('..')
    .evaluate((e) => ({ left: e.scrollLeft, end: e.scrollWidth - e.clientWidth }));
  expect(box.end).toBeGreaterThan(0);
  expect(Math.abs(box.left - box.end)).toBeLessThan(2);
  // the bars: the name is whole and the numbers stand on one line
  const row = page.getByRole('row', { name: /C04 · معادلات الدرجة الأولى/ });
  await expect(row.first()).toBeVisible();
  const cells = await row
    .first()
    .getByRole('cell')
    .evaluateAll((els) => els.map((e) => e.scrollWidth > e.clientWidth + 1));
  expect(cells).toEqual([false, false, false]);
  await expect(row.first().getByRole('cell').last()).toHaveCSS('white-space', 'nowrap');
  // the mastery map lists what was answered, and everything on request
  await expect(page.getByTestId('ins-map-row')).toHaveCount(2);
  await page.getByTestId('ins-map-all').check();
  await expect(page.getByTestId('ins-map-row')).toHaveCount(66);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

// ------------------------------------------------------------------ both languages, small screens

const PAGES = [
  'plan',
  'diagnostic?p=pth-computer-numbers',
  'revision',
  'paths?p=pth-linear-algebra-start',
  'tests?v=exam',
  'performance?v=knowledge',
  'performance?v=report',
  'performance?v=achievements',
];
for (const language of ['ar', 'en'] as const)
  test(`Release X pages in ${language}: complete texts, one heading, no sideways scroll at 360 px`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 360, height: 800 });
    await open(page, 'plan', MIXED(), { language });
    for (const p of PAGES) {
      await page.goto(`./#/${p}`);
      await expect(page.locator('main h1')).toHaveCount(1);
      await expect(page.getByTestId('loading').or(page.getByTestId('page-skeleton'))).toHaveCount(0);
      await page.locator('main h2, main [data-testid=revision-part]').first().waitFor();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p).toBeLessThanOrEqual(0);
      const text = await page.locator('main').innerText();
      expect(text.match(/\b(why|step|plan|goal|rev|dia|pv|rep|ach|exam|st)\.[a-z]\w*/g) ?? [], p).toEqual([]);
      if (language === 'ar')
        expect(text.match(/\b(?!SQL|JSON|Markdown|DevOps|English)[A-Za-z]{4,}\b/g) ?? [], p).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
test('the paths are those of the index', () => {
  for (const id of ['pth-computer-numbers', 'pth-data-governance', 'pth-linear-algebra-start'])
    expect(index.paths.some((p) => p.id === id)).toBe(true);
});
