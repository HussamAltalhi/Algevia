// Algevia 4.0 Release Z (D-89): learning progress on two of the owner's devices, in real browsers against the real Worker on a
// local D1. A lesson, its questions and a flashcard are used on both before either knows of the other; then nothing is lost,
// nothing counts twice, and nothing left a device before its owner chose so. Synthetic data only.
import { test, expect, type Page } from '@playwright/test';
import { API } from './cloud.config.ts';
import { APP, expectState, openDevice, setUpSync, signIn, syncOnce } from './device.ts';
import { RealWorker } from './real-worker.ts';

let w: RealWorker;
test.beforeEach(async () => {
  w = await new RealWorker(API, APP).start();
});
test.afterEach(async () => {
  await w.stop();
  expect(w.problems).toEqual([]);
});

const LESSON = 'les-privacy-law'; // four questions with one right option
interface Item {
  id: string;
  kind: string;
  updatedAt: number;
  data: Record<string, unknown>;
}
/** The learning records stored on this device, by id. */
const records = async (page: Page): Promise<Record<string, Item>> => {
  const all = await page.evaluate(async () => {
    if (!(await indexedDB.databases()).some((d) => d.name === 'algevia-results')) return [];
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('algevia-results');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const list = await new Promise<unknown[]>((res) => {
      const q = db.transaction('items').objectStore('items').getAll();
      q.onsuccess = () => res(q.result as unknown[]);
    });
    db.close();
    return list;
  });
  return Object.fromEntries((all as Item[]).map((x) => [x.id, x]));
};
const rows = () => w.rows('SELECT id, kind, body, deleted_at FROM learning_items ORDER BY id');

/** Opens the lesson and answers its n-th question with options. */
async function answer(page: Page, n: number, option: number) {
  await page.goto(`./#/learn?l=${LESSON}`);
  const check = page
    .getByTestId('check')
    .filter({ has: page.getByRole('radio') })
    .nth(n);
  await check.getByRole('radio').nth(option).check();
  await check.getByTestId('check-submit').click();
  await expect(check.getByTestId('check-outcome')).toBeVisible();
}
/** One card of the same small deck. */
async function review(page: Page, grade: 'again' | 'hard' | 'good') {
  await page.goto('./#/cards');
  await page.getByTestId('cards-kind').selectOption('formulas');
  await page.getByTestId('cards-subject').selectOption('sub-number-theory');
  await page.getByTestId('cards-start').click();
  await page.getByTestId('card-turn').click();
  await page.getByTestId(`grade-${grade}`).click();
}
type Lesson = { checks: Record<string, { tries: number }>; finishedAt?: number };
type Card = { reviews: { at: number; g: string }[] };

test('lessons and flashcards used on two devices are joined, only on their own consent', async ({ browser }) => {
  const [a, b] = await Promise.all([openDevice(w, browser), openDevice(w, browser)]);
  await answer(a.page, 0, 0);
  await a.page.getByTestId('lesson-finish').click();
  await expect(a.page.getByTestId('lesson-status')).toHaveAttribute('data-state', 'finished');
  await review(a.page, 'good');
  await signIn(a.page);
  await setUpSync(a.page, { also: ['results', 'items', 'puzzles'] }); // every other choice, not this one
  expect(await rows()).toEqual([]);

  // the second device worked on the same lesson and card without knowing of the first
  await answer(b.page, 1, 0);
  await review(b.page, 'hard');
  await signIn(b.page);
  await setUpSync(b.page, { also: ['learning'] });
  const mine = await records(b.page);
  const card = Object.keys(mine).find((id) => id.startsWith('card:'))!;
  expect((await rows()).map((r) => r.id)).toEqual([card, `lesson:${LESSON}`]);

  await a.page.goto('./#/settings');
  await a.page.getByTestId('sync-learning-toggle').check();
  await syncOnce(a.page);
  await syncOnce(b.page);
  await syncOnce(a.page); // nothing is left to exchange
  const [onA, onB] = [await records(a.page), await records(b.page)];
  expect(onA[card]).toEqual(onB[card]);
  expect(onA[`lesson:${LESSON}`]).toEqual(onB[`lesson:${LESSON}`]);
  const lesson = onB[`lesson:${LESSON}`]!.data as unknown as Lesson;
  expect(Object.values(lesson.checks).map((c) => c.tries)).toEqual([1, 1]); // one question from each device
  expect(lesson.finishedAt).toBeGreaterThan(0); // finished on A, seen on B
  expect((onB[card]!.data as unknown as Card).reviews.map((r) => r.g).sort()).toEqual(['good', 'hard']);
  await b.page.goto(`./#/learn?l=${LESSON}`);
  await expect(b.page.getByTestId('lesson-status')).toHaveAttribute('data-state', 'finished');
  // progress is not a result: nothing was added to the learning sessions of the account
  expect(await w.rows('SELECT id FROM learning_sessions')).toEqual([]);

  // switched off again: what is done from now on stays here
  await b.page.goto('./#/settings');
  await b.page.getByTestId('sync-learning-toggle').uncheck();
  const before = await rows();
  await answer(b.page, 2, 0);
  await b.page.goto('./#/settings');
  await syncOnce(b.page);
  await expectState(b.page, 'synced');
  expect(await rows()).toEqual(before);
  await a.context.close();
  await b.context.close();
});
