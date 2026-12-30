// What the tests of several devices do and look at (sync-devices.test.ts, sync-rules.test.ts): puzzles with twenty things to find,
// notes, lessons, bookmarks, settings; what a device shows and what the account has.
import type { LessonRecord } from '../../../src/learn/records.ts';
import type { ContentRef } from '../../../src/learn/refs.ts';
import type { PersonalItem, PlayRecord } from '../../../src/learning/store.ts';
import type { LearningSession, PuzzleItem } from '../../../src/learning/types.ts';
import { EVERYTHING, Lab, type App, type Page } from './sync-lab.ts';

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
export const RESULTS = 'algevia-results';

// ---------- puzzles: twenty things to find, every move finds one

/** `futoshiki` is continued from the session's own `progress`, the other two from a play record. */
export type Kind = 'futoshiki' | 'numsearch' | 'mental';
export interface Puzzle {
  session: LearningSession;
  play: PlayRecord | null;
}
export const ALL = Array.from({ length: 20 }, (_, i) => i);
let ids = 0;
/** The ids of a history are the same every time. */
export const firstId = () => void (ids = 0);
export const newId = () => `01KZ${String(++ids).padStart(22, '0')}`;
export const itemOf = (s: LearningSession) => s.items[0] as PuzzleItem;
export const foundIn = (s: LearningSession) => itemOf(s).progress!.split(',').filter(Boolean).map(Number);

export const playRecord = (s: LearningSession): PlayRecord | null =>
  s.activity === 'futoshiki'
    ? null
    : {
        id: s.id,
        schema: 1,
        kind: s.activity,
        puzzleId: itemOf(s).ref.id,
        updatedAt: s.updatedAt,
        puzzle: { id: itemOf(s).ref.id, fingerprint: 'fp', targets: ALL, questions: ALL },
        state: { found: foundIn(s), hints: 0, answers: foundIn(s) },
      };
export function newPuzzle(kind: Kind, found: number[], activeMs: number, at: number): Puzzle {
  const id = newId();
  const ref = { id: `P-${id}`, fingerprint: 'fp', generatorVersion: `${kind}@1.0.0`, seed: 's', params: { level: 1 } };
  const [total, correct, progress] = [ALL.length, found.length, found.join(',')];
  const session: LearningSession = {
    schema: 1,
    id,
    activity: kind,
    mode: 'play',
    status: 'active',
    startedAt: at,
    updatedAt: at,
    endedAt: null,
    activeMs,
    language: 'en',
    items: [{ kind, ref, total, correct, progress, completed: false, hints: 0, revealed: false, activeMs }],
    summary: { kind: 'puzzle', total, correct, completed: false, assisted: false, percent: 0 },
    app: { datasetVersion: null, build: 'test' },
  };
  return { session, play: playRecord(session) };
}
export const save = (app: App, { session, play }: Puzzle) => app.store.saveSession(session, play ? { play } : {});

/** A page that shows a puzzle, as src/ui/play.tsx does: it holds the puzzle and keeps its state in memory, and the answer to a
 *  save tells it the time that other devices spent on it. */
export class Game {
  readonly id: string;
  /** null: solved, left, or another version was chosen */
  session: LearningSession | null;
  private readonly app: App;
  private readonly play: PlayRecord | null;
  private readonly free: () => void;
  constructor(app: App, { session, play }: Puzzle) {
    this.id = session.id;
    this.app = app;
    this.session = session;
    this.play = play;
    this.free = app.puzzlesync.holdPuzzle(session.id, () => this.store());
  }
  /** Finds one more, or all of them. Returns what was saved. */
  async move(found: number | 'all', ms = MINUTE): Promise<LearningSession | null> {
    const s = this.session;
    if (!s) return null;
    const all = found === 'all' ? ALL : [...foundIn(s), found];
    const [now, activeMs] = [Date.now(), s.activeMs + ms];
    const item = { ...itemOf(s), progress: all.join(','), correct: all.length, completed: found === 'all', activeMs };
    const next: LearningSession = { ...s, items: [item], updatedAt: now, activeMs };
    if (found === 'all') Object.assign(next, { status: 'completed', endedAt: now });
    this.session = found === 'all' ? null : next;
    const play = this.play && this.session && { ...playRecord(next)!, puzzle: this.play.puzzle };
    const { cloud } = await save(this.app, { session: next, play });
    if (found === 'all') this.close();
    else if (this.session && cloud) {
      const gain = cloud.added - (this.session.cloud?.added ?? 0);
      const items = this.session.items.map((i) => ({ ...i, activeMs: i.activeMs + gain }));
      this.session = { ...this.session, items, activeMs: this.session.activeMs + gain, cloud };
    }
    return next;
  }
  async leave(): Promise<void> {
    await this.store();
    this.close();
  }
  close(): void {
    this.free();
    this.app.puzzlesync.puzzleSync()?.left();
  }
  private async store(): Promise<void> {
    const s = this.session;
    this.session = null;
    if (s) await this.app.store.saveSession({ ...s, updatedAt: Date.now() });
  }
}
export const stored = (page: Page, id: string) => page.do((app) => app.store.getPuzzle(id));
export const open = (page: Page, id: string) => page.do(async (app) => new Game(app, (await app.store.getPuzzle(id))!));
export async function start(page: Page, kind: Kind = 'futoshiki', found = [1, 2], ms = MINUTE): Promise<string> {
  const p = newPuzzle(kind, found, ms, page.device.now());
  await page.do((app) => save(app, p));
  return p.session.id;
}
/** Opens the puzzle, plays for a minute and leaves it. */
export async function move(page: Page, id: string, found: number | 'all'): Promise<void> {
  const game = await open(page, id);
  await page.do(() => game.move(found));
  if (found !== 'all') await page.do(() => game.leave());
}

/** How an attempt can end, the best end first: solved; given up by showing the solution, or a stopped round; closed with "End" or
 *  "Restart"; discarded. */
export type End = 'solved' | 'shown' | 'stopped' | 'ended' | 'discarded';
export const outcome = (s: LearningSession): End | 'active' => {
  const it = itemOf(s);
  if (s.status === 'completed')
    return it.completed ? 'solved' : it.revealed ? 'shown' : it.stopped ? 'stopped' : 'ended';
  return s.status === 'abandoned' ? 'discarded' : 'active';
};
export async function finish(page: Page, id: string, end: End): Promise<void> {
  if (end === 'solved') return move(page, id, 'all');
  const { session } = (await stored(page, id))!;
  await page.do((app) => {
    if (end === 'discarded') return app.store.saveSession(app.continuity.discarded(session));
    const flags = end === 'shown' ? { revealed: true } : end === 'stopped' ? { stopped: 'player' as const } : {};
    return app.store.saveSession({ ...app.continuity.ended(session), items: [{ ...itemOf(session), ...flags }] });
  });
}
export const show = (s: LearningSession | undefined) =>
  s ? `${outcome(s)} [${foundIn(s)}] ${s.activeMs / SECOND} s` : 'none';
export const board = async (page: Page, id: string) => show((await stored(page, id))?.session);
export const end = async (page: Page, id: string) => (await board(page, id)).split(' ')[0];
export const kept = async (page: Page) =>
  (await page.do((app) => app.local.keptVersions())).map((k) => show(k.snapshot.session)).sort();

// ---------- lessons, cards and the other personal items

export const answer = (page: Page, lesson: string, check: string, ok = true) =>
  page.do((app) => app.records.answeredCheck(lesson, check, ok));
export const item = (page: Page, id: string) => page.do((app) => app.store.getItem(id));
export const checksOf = (i: PersonalItem | undefined) =>
  Object.keys((i?.data as LessonRecord | undefined)?.checks ?? {}).sort();
export const gradesOf = (i: PersonalItem | undefined) =>
  ((i?.data as { reviews: { g: string }[] } | undefined)?.reviews ?? []).map((r) => r.g);
export const note = (id: string, text: string): PersonalItem => ({
  id: `note:${id}`,
  kind: 'note',
  updatedAt: Date.now(),
  data: { text },
});
export const write = (page: Page, id: string, text: string) => page.do((app) => app.store.putItem(note(id, text)));
export const textOf = async (page: Page, id: string) =>
  ((await item(page, `note:${id}`))?.data as { text: string } | undefined)?.text;
export const BOOKMARK: ContentRef = { type: 'lesson', id: 'L1', title: { en: 'One', ar: 'واحد' } };
export const bookmark = (page: Page, on: boolean) => page.do((app) => app.bookmarks.setBookmark(BOOKMARK, on));
export const FAVOURITE = { id: 'C01-L1-000001', category: 'C01', kind: 'math' as const };
export const favourites = (page: Page, list: (typeof FAVOURITE)[]) => page.do((app) => app.settings.setFavorites(list));
export const quantity = (page: Page, defaultQuantity: number) =>
  page.do((app) => app.settings.setSettings({ defaultQuantity }));

// ---------- the account

export const accountItem = async (lab: Lab, id: string) => {
  const rows = await lab.account.living();
  return (rows.get(`learning_item:${id}`) ?? rows.get(`personal_item:${id}`))?.data as PersonalItem | undefined;
};
export const accountResult = async (lab: Lab, id: string) =>
  (await lab.account.living()).get(`practice_session:${id}`)?.data as LearningSession | undefined;
export const accountPuzzle = async (lab: Lab, id: string) =>
  ((await lab.account.living()).get(`puzzle_snapshot:${id}`)?.data as { session: LearningSession } | undefined)
    ?.session;
export const accountSetting = async (lab: Lab, key: string) =>
  (await lab.account.living()).get(`preference:${key}`)?.data.value;

export async function twoDevices(consents = EVERYTHING): Promise<{ lab: Lab; a: Page; b: Page }> {
  const lab = new Lab();
  return { lab, a: await lab.device(consents), b: await lab.device(consents) };
}
/** Full cycles, one after the other. */
export const sync = async (...pages: Page[]) => {
  for (const page of pages) await page.sync();
};
