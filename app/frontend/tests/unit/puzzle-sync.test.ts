// Algevia 4.0 Release Z (G06, D-89): an unfinished puzzle on several devices. The rules (src/cloud/puzzle-rules.ts) and what a
// save writes (src/learning/store.ts) run here with simulated devices against a model of the server that decides like the
// Worker (cloud/worker/src/sync.ts, snapshotVerdict; the Worker's own tests check the real one). Requests and answers get
// lost, pages keep an older state open, and the app stops between two writes.
import { describe, expect, it } from 'vitest';
import {
  applyStep,
  asNewAttempt,
  chooseVersion,
  decide,
  detached,
  infoOf,
  newPuzzleRecord,
  onMissing,
  onPushed,
  onRestored,
  onRow,
  planPuzzle,
  PLAY_INTERVAL_MS,
  progressKey,
  readRow,
  sendable,
  sending,
  settlePuzzle,
  snapshotOf,
  lineOf,
  type KeptVersion,
  type LocalPuzzle,
  type PuzzleIo,
  type PuzzleRecord,
} from '../../src/cloud/puzzle-rules.ts';
import {
  isChange,
  isPushResponse,
  type Change,
  type EndDoc,
  type PushResult,
  type SnapshotDoc,
} from '../../src/cloud/protocol.ts';
import { savedOver, withAwayTime } from '../../src/learning/store.ts';
import { discarded, ended } from '../../src/learning/continuity.ts';
import type { LearningSession, PuzzleItem } from '../../src/learning/types.ts';
import { ulid } from '../../src/cloud/ulid.ts';

// ---------- a small puzzle: every move adds a token to the board

const session = (id: string, tokens: string[], activeMs: number, over: Partial<LearningSession> = {}) =>
  ({
    schema: 1,
    id,
    activity: 'futoshiki',
    mode: 'play',
    status: 'active',
    startedAt: 1_000,
    updatedAt: 1_000,
    endedAt: null,
    activeMs,
    language: 'en',
    items: [
      {
        kind: 'futoshiki',
        ref: { id: 'FT-1', fingerprint: 'f', generatorVersion: 'futoshiki@1.0.0', seed: 's', params: { level: 1 } },
        total: 20,
        correct: tokens.length,
        completed: false,
        hints: 0,
        revealed: false,
        activeMs,
        progress: tokens.join(','),
      } as PuzzleItem,
    ],
    summary: { kind: 'puzzle', total: 20, correct: 0, completed: false, assisted: false, percent: 0 },
    app: { datasetVersion: null, build: 'test' },
    ...over,
  }) as LearningSession;
const tokensOf = (s: LearningSession) => (s.items[0] as PuzzleItem).progress!.split(',').filter(Boolean);

// ---------- the server, as the Worker decides

interface Row {
  rev: number;
  device_id: string;
  mutation_id: string;
  ended: EndDoc['ended'] | null;
  base_rev: number;
  body: string;
}
interface Mutation {
  id: string;
  base_rev: number;
  doc: SnapshotDoc | EndDoc;
}
class Server {
  rows = new Map<string, Row>();
  rev = 0;
  /** every state a write replaced, with what the writer continued */
  log: { key: string; device: string; before: Row | undefined; after: Row }[] = [];
  change(key: string, r: Row): Change {
    return {
      rev: r.rev,
      entity: 'puzzle_snapshot',
      key,
      deleted: r.ended !== null,
      changed_at: 0,
      device_id: r.device_id,
      data: r.ended !== null ? { ended: r.ended, base_rev: r.base_rev } : { snapshot_json: r.body },
    };
  }
  push(device: string, m: Mutation): PushResult {
    const key = m.doc.id;
    const row = this.rows.get(key);
    const end = 'ended' in m.doc ? m.doc.ended : null;
    if (row?.mutation_id === m.id) return { id: m.id, status: 'duplicate', rev: row.rev };
    if (!row && !end && m.base_rev > 0) return { id: m.id, status: 'rejected', reason: 'unknown_base' };
    if (row?.ended) return { id: m.id, status: 'superseded', rev: row.rev, current: this.change(key, row) };
    if (row && m.base_rev !== row.rev && end !== 'completed')
      return { id: m.id, status: 'conflict', rev: row.rev, current: this.change(key, row) };
    const after: Row = {
      rev: ++this.rev,
      device_id: device,
      mutation_id: m.id,
      ended: end,
      base_rev: end && row?.device_id === device ? row.rev : m.base_rev,
      body: end ? '{}' : JSON.stringify(m.doc),
    };
    this.log.push({ key, device, before: row, after });
    this.rows.set(key, after);
    return { id: m.id, status: 'applied', rev: after.rev };
  }
  feed(since: number, live: boolean): Change[] {
    return [...this.rows]
      .filter(([, r]) => r.rev > since && (!live || !r.ended))
      .sort((a, b) => a[1].rev - b[1].rev)
      .map(([k, r]) => this.change(k, r));
  }
}

// ---------- a device

class Crash extends Error {}
class Lost extends Error {}
let clock = 10_000;

class Device {
  readonly name: string;
  id = ulid();
  puzzles = new Map<string, LocalPuzzle>();
  recs = new Map<string, PuzzleRecord>();
  outbox = new Map<string, { mutation: string; doc: SnapshotDoc | EndDoc }>();
  copies = new Map<string, KeptVersion>();
  checkpoint = 0;
  /** the puzzle on the page: its own state, written over the stored one with every save */
  page: LearningSession | null = null;
  /** writes until the app stops */
  fuse = Infinity;
  private readonly server: Server;
  constructor(name: string, server: Server) {
    this.name = name;
    this.server = server;
  }
  private write() {
    if (--this.fuse < 0) throw new Crash();
  }
  // --- the page
  save(s: LearningSession): LearningSession {
    const prev = this.puzzles.get(s.id)?.session;
    const next = savedOver(prev, s);
    if (!next) return prev!;
    this.puzzles.set(s.id, { session: next, play: null });
    return next;
  }
  open(s: LearningSession) {
    this.page = s;
  }
  move(token: string, ms = 1_000) {
    const s = this.page!;
    const time = s.activeMs + ms;
    // as usePuzzleSession does: the page counts its own time and takes over what the save adds
    this.page = this.save({
      ...session(s.id, [...tokensOf(s), token], time),
      startedAt: s.startedAt,
      updatedAt: ++clock,
      ...(s.cloud ? { cloud: s.cloud } : {}),
    });
  }
  leave(ms = 0) {
    const s = this.page;
    this.page = null;
    if (!s) return;
    const time = s.activeMs + ms;
    this.save({ ...s, activeMs: time, items: s.items.map((i) => ({ ...i, activeMs: time })), updatedAt: ++clock });
  }
  // --- the cloud layer
  io: PuzzleIo = {
    commit: async (rec, copy) => {
      this.write();
      if (copy) this.copies.set(copy.id, copy);
      this.recs.set(rec.key, rec);
      this.outbox.delete(rec.key);
    },
    keep: async (copy) => {
      this.write();
      this.copies.set(copy.id, copy);
    },
    replace: async (id, seen, next) => {
      this.write();
      const now = this.puzzles.get(id) ?? null;
      if (now?.session.status === 'completed') return false;
      expect(now?.session.updatedAt).toBe(seen?.session.updatedAt);
      if (next) this.puzzles.set(id, next);
      else this.puzzles.delete(id);
      return true;
    },
    addTime: async (id, seen, away) => {
      this.write();
      const next = withAwayTime(this.puzzles.get(id) ?? null, seen, away);
      if (next) this.puzzles.set(id, next);
      return !!next;
    },
  };
  async settle() {
    for (const rec of [...this.recs.values()]) {
      const seen = this.puzzles.get(rec.key) ?? null;
      const step = settlePuzzle(rec, seen, this.page?.id === rec.key);
      expect(await applyStep(this.io, rec.key, seen, step)).toBe(true);
    }
  }
  plan() {
    for (const key of new Set([...this.puzzles.keys(), ...this.recs.keys()])) {
      const local = this.puzzles.get(key) ?? null;
      const rec = this.recs.get(key);
      const p = planPuzzle({
        local,
        device: this.id,
        rec,
        queued: this.outbox.get(key)?.doc ?? null,
        now: clock + PLAY_INTERVAL_MS * 2,
        playing: this.page?.id === key,
      });
      if (p.do === 'forget') {
        this.write();
        this.recs.delete(key);
        this.outbox.delete(key);
      }
      if (p.do !== 'send') continue;
      this.write();
      this.recs.set(key, rec ?? newPuzzleRecord(key, this.id, p.doc.activity, local ? lineOf(local.session) : 0));
      this.outbox.set(key, { mutation: ulid(), doc: p.doc });
    }
  }
  push(lose: 'request' | 'answer' | null) {
    for (let guard = 0; this.outbox.size > 0; guard++) {
      expect(guard).toBeLessThan(50); // it always comes to an end
      const [key, e] = [...this.outbox][0]!;
      const rec = sending(this.recs.get(key)!, e.doc);
      this.write();
      this.recs.set(key, rec);
      if (lose === 'request') throw new Lost();
      const r = this.server.push(this.id, { id: e.mutation, base_rev: rec.rev, doc: e.doc });
      if (lose === 'answer') throw new Lost();
      expect(isPushResponse({ epoch: 1, results: [r] })).toBe(true);
      const out = onPushed(rec, e.doc, r);
      this.write();
      this.recs.set(key, out.rec);
      if (!out.keep) this.outbox.delete(key);
    }
  }
  pull(listing = false) {
    const rows = this.server.feed(listing ? 0 : this.checkpoint, listing);
    this.write();
    for (const c of rows) {
      expect(isChange(c)).toBe(true);
      if (c.deleted && !this.recs.has(c.key)) continue; // it ended before this device knew it (applyPage in local.ts)
      this.recs.set(c.key, onRow(this.recs.get(c.key) ?? newPuzzleRecord(c.key, this.id), c));
    }
    if (listing)
      for (const rec of [...this.recs.values()])
        if (!rows.some((c) => c.key === rec.key)) this.recs.set(rec.key, onMissing(rec));
    this.checkpoint = Math.max(this.checkpoint, this.server.rev);
  }
  async sync(lose: 'request' | 'answer' | null = null, fuse = Infinity, listing = false) {
    this.fuse = fuse;
    try {
      await this.settle();
      this.plan();
      this.push(lose);
      this.pull(listing);
      await this.settle();
      this.plan();
      this.push(null);
    } catch (e) {
      if (!(e instanceof Crash) && !(e instanceof Lost)) throw e;
      if (e instanceof Crash) this.page = null; // the browser was closed: what the page saved is all there is
    } finally {
      this.fuse = Infinity;
    }
  }
  /** "Delete this device's sync data", then sync turned on again: a new device to the account; the puzzles stay. */
  forget() {
    for (const [key, p] of this.puzzles) {
      const rec = this.recs.get(key);
      if (rec && p.session.status === 'active') this.puzzles.set(key, detached(p, rec, this.id, this.page?.id === key));
    }
    this.id = ulid();
    this.recs.clear();
    this.outbox.clear();
    this.copies.clear();
    this.checkpoint = 0;
  }
  state(key: string) {
    const local = this.puzzles.get(key);
    return local
      ? (infoOf(local, this.id, this.recs.get(key), this.outbox.get(key)?.doc ?? null)?.state ?? null)
      : null;
  }
  async choose(key: string, which: 'mine' | 'theirs') {
    const seen = this.puzzles.get(key)!;
    // the page gives the puzzle up before the other version is written
    if (which === 'theirs' && this.page?.id === key) this.leave();
    const now = this.puzzles.get(key) ?? seen;
    await applyStep(this.io, key, now, chooseVersion(this.recs.get(key)!, now, which));
  }
}

const devices = (...names: string[]) => {
  const server = new Server();
  return { server, d: names.map((n) => new Device(n, server)) };
};
const tokens = (d: Device, key: string) => tokensOf(d.puzzles.get(key)!.session);

describe('an unfinished puzzle on several devices (G06)', () => {
  it('goes on elsewhere with its board and time, and back again', async () => {
    const { d } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1', 5_000);
    a.move('a2', 5_000);
    expect(a.state(key)).toBe('pending');
    a.leave(2_000);
    await a.sync();
    expect(a.state(key)).toBe('synced');
    await b.sync();
    expect(tokens(b, key)).toEqual(['a1', 'a2']);
    expect(b.puzzles.get(key)!.session).toMatchObject({ activeMs: 12_000, cloud: { line: 1 } });
    b.open(b.puzzles.get(key)!.session);
    b.move('b1', 8_000);
    b.leave();
    await b.sync();
    await a.sync();
    expect(tokens(a, key)).toEqual(['a1', 'a2', 'b1']);
    expect(a.puzzles.get(key)!.session.activeMs).toBe(20_000);
    expect(a.puzzles.get(key)!.session.items[0].activeMs).toBe(20_000);
    expect(a.copies.size + b.copies.size).toBe(0);
    // nothing is sent again when nothing changed
    const { rev } = a['server' as never] as Server;
    await a.sync();
    await b.sync();
    expect((a['server' as never] as Server).rev).toBe(rev);
  });

  it('finished once: the result stays where it was made, the unfinished copy disappears elsewhere, nothing revives', async () => {
    const { d, server } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1');
    a.leave();
    await a.sync();
    await b.sync();
    const s = b.puzzles.get(key)!.session;
    const done = { ...s, status: 'completed' as const, endedAt: ++clock, updatedAt: clock };
    done.items = [{ ...(s.items[0] as PuzzleItem), completed: true }];
    b.save(done);
    expect(b.puzzles.get(key)!.session.cloud).toBeUndefined(); // the bookkeeping goes with the end
    await b.sync();
    expect(server.rows.get(key)!.ended).toBe('completed');
    await a.sync();
    expect(a.puzzles.has(key)).toBe(false);
    expect(a.copies.size).toBe(0); // it had nothing the finished puzzle did not know
    await a.sync();
    await b.sync();
    expect(b.puzzles.get(key)!.session.status).toBe('completed');
  });

  it('both went on: the owner chooses, the other version is kept and can become a new attempt', async () => {
    for (const which of ['mine', 'theirs'] as const) {
      const { d } = devices('A', 'B');
      const [a, b] = d as [Device, Device];
      const key = ulid();
      a.open(session(key, [], 0));
      a.move('a1');
      a.leave();
      await a.sync();
      await b.sync();
      a.open(a.puzzles.get(key)!.session);
      a.move('a2', 60_000);
      a.leave();
      b.open(b.puzzles.get(key)!.session);
      b.move('b2', 30_000);
      b.leave();
      await a.sync();
      await b.sync();
      expect(b.state(key)).toBe('conflict');
      expect(infoOf(b.puzzles.get(key)!, b.id, b.recs.get(key), null)).toMatchObject({
        mine: { correct: 2, activeMs: 31_000 },
        theirs: { correct: 2, activeMs: 61_000 },
      });
      // it waits: nothing is sent and nothing is replaced, however often it syncs
      await b.sync();
      expect(tokens(b, key)).toEqual(['a1', 'b2']);
      await b.choose(key, which);
      expect(tokens(b, key)).toEqual(['a1', which === 'mine' ? 'b2' : 'a2']);
      const copy = [...b.copies.values()][0]!;
      expect(tokensOf(copy.snapshot.session)).toEqual(['a1', which === 'mine' ? 'a2' : 'b2']);
      await b.sync();
      await a.sync();
      expect(tokens(a, key)).toEqual(tokens(b, key));
      expect(a.copies.size).toBe(0); // the choice was made once
      // each version keeps its own time, on every device and also when it goes on
      const time = which === 'mine' ? 31_000 : 61_000;
      for (const x of [a, b]) expect(x.puzzles.get(key)!.session.activeMs, `${x.name} ${which}`).toBe(time);
      a.open(a.puzzles.get(key)!.session);
      a.leave(7_000);
      await a.sync();
      await b.sync();
      for (const x of [a, b]) expect(x.puzzles.get(key)!.session.activeMs, `${x.name} ${which}`).toBe(time + 7_000);
      const again = asNewAttempt(copy.snapshot, ulid(), 5);
      expect(again.session).toMatchObject({ status: 'active', repeatOf: key, items: [{ again: true }] });
      expect(again.session.id).not.toBe(key);
      expect(sendable(again)).toBe(true);
    }
  });

  it('discarded here while the other device went on: the newer progress comes back', async () => {
    const { d } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1');
    a.leave();
    await a.sync();
    await b.sync();
    b.open(b.puzzles.get(key)!.session);
    b.move('b1');
    b.leave();
    await b.sync();
    a.save(discarded(a.puzzles.get(key)!.session, ++clock));
    await a.sync();
    expect(a.puzzles.get(key)!.session.status).toBe('active');
    expect(tokens(a, key)).toEqual(['a1', 'b1']);
    // discarding it now, with all of it known, is final everywhere
    a.save(discarded(a.puzzles.get(key)!.session, ++clock));
    await a.sync();
    await b.sync();
    expect(b.puzzles.has(key)).toBe(false);
    expect(b.copies.size).toBe(0);
  });

  it('restarted here while the other device went on: the closed attempt stays closed, the newer state is kept', async () => {
    const { d, server } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1');
    a.leave();
    await a.sync();
    await b.sync();
    b.open(b.puzzles.get(key)!.session);
    b.move('b1');
    b.leave();
    await b.sync();
    a.save(ended(a.puzzles.get(key)!.session, ++clock));
    await a.sync();
    expect(a.puzzles.get(key)!.session.status).toBe('completed');
    expect([...a.copies.values()].map((c) => [c.why, tokensOf(c.snapshot.session)])).toEqual([
      ['restart', ['a1', 'b1']],
    ]);
    expect(server.rows.get(key)!.ended).toBe('abandoned');
    await b.sync();
    expect(b.puzzles.has(key)).toBe(false);
  });

  it('ended elsewhere without knowing the progress made here: that version is kept', async () => {
    const { d } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1');
    a.leave();
    await a.sync();
    await b.sync();
    a.open(a.puzzles.get(key)!.session);
    a.move('a2'); // offline
    b.save(discarded(b.puzzles.get(key)!.session, ++clock));
    await b.sync();
    await a.sync();
    expect(a.state(key)).toBe('ended'); // it is open: nothing is taken away under the player's hands
    expect(tokens(a, key)).toEqual(['a1', 'a2']);
    a.leave();
    await a.sync();
    expect(a.puzzles.has(key)).toBe(false);
    expect(tokensOf([...a.copies.values()][0]!.snapshot.session)).toEqual(['a1', 'a2']);
  });

  it('open on a page: the newer state waits, and a page that knew nothing of a take-over never overwrites it silently', async () => {
    const { d } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1');
    a.leave();
    await a.sync();
    await b.sync();
    b.open(b.puzzles.get(key)!.session);
    b.move('b1');
    b.leave();
    await b.sync();
    const before = a.puzzles.get(key)!.session;
    a.open(before);
    await a.sync();
    expect(a.state(key)).toBe('newer');
    expect(tokens(a, key)).toEqual(['a1']);
    // another tab without the lock takes it over; the page here still holds the older line
    a.page = null;
    await a.sync();
    expect(tokens(a, key)).toEqual(['a1', 'b1']);
    a.open(before);
    a.move('a2');
    await a.sync();
    expect(a.state(key)).toBe('conflict');
    const theirs = infoOf(a.puzzles.get(key)!, a.id, a.recs.get(key), null)!.theirs!;
    expect(theirs.correct).toBe(2);
    await a.choose(key, 'theirs');
    expect(tokens(a, key)).toEqual(['a1', 'b1']);
  });

  it('time of both devices is added once, also while the puzzle is open', async () => {
    const { d } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1', 10_000);
    a.leave();
    await a.sync();
    await b.sync();
    b.open(b.puzzles.get(key)!.session);
    b.leave(30_000); // looked at it for 30 s without a move
    await b.sync();
    a.open(a.puzzles.get(key)!.session);
    await a.sync(); // the 30 s arrive while the page is open
    expect(a.puzzles.get(key)!.session.activeMs).toBe(40_000);
    a.move('a2', 5_000);
    expect(a.puzzles.get(key)!.session.activeMs).toBe(45_000);
    a.move('a3', 5_000);
    a.leave(1_000);
    expect(a.puzzles.get(key)!.session.activeMs).toBe(51_000);
    await a.sync();
    await b.sync();
    expect(b.puzzles.get(key)!.session.activeMs).toBe(51_000);
    await b.sync();
    await a.sync();
    expect(a.puzzles.get(key)!.session.activeMs).toBe(51_000);
  });

  it('a lost answer is not taken for another device, a lost row starts again, a restored server learns the end again', async () => {
    const { d, server } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1');
    await a.sync('answer'); // the account has it, the device does not know
    a.move('a2');
    a.leave();
    await a.sync();
    expect(a.state(key)).toBe('synced');
    expect(server.rows.get(key)!.rev).toBe(2);
    server.rows.delete(key); // e.g. purged
    a.open(a.puzzles.get(key)!.session);
    a.move('a3');
    a.leave();
    await a.sync();
    expect(a.state(key)).toBe('synced');
    await b.sync();
    expect(tokens(b, key)).toEqual(['a1', 'a2', 'a3']);
    // a backup from before the end is restored
    const old = new Map([...server.rows].map(([k, r]) => [k, { ...r }]));
    a.save(discarded(a.puzzles.get(key)!.session, ++clock));
    await a.sync();
    server.rows = old;
    a.recs.set(key, onRestored(a.recs.get(key)!));
    a.checkpoint = 0;
    await a.sync();
    expect(a.puzzles.get(key)!.session.status).toBe('abandoned');
    expect(server.rows.get(key)!.ended).toBe('abandoned');
  });

  it('a restored account is behind: a puzzle goes on without a question, unless another device wrote it since', async () => {
    const { server, d } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const [key, closed] = [ulid(), ulid()];
    const play = async (x: Device, id: string, token: string) => {
      x.open(x.puzzles.get(id)?.session ?? session(id, [], 0));
      x.move(token, 10_000);
      x.leave();
      await x.sync();
    };
    for (const id of [key, closed]) await play(a, id, 'a1');
    const backup = new Map([...server.rows].map(([k, r]) => [k, { ...r }]));
    for (const id of [key, closed]) await play(a, id, 'a2');
    await b.sync();
    await play(b, key, 'b1'); // (A does not know it)
    a.save(discarded(a.puzzles.get(closed)!.session, ++clock)); // (nor does the account know this)
    server.rows = backup;
    server.rev += 1_000;
    for (const x of [a, b]) {
      for (const [id, rec] of x.recs) x.recs.set(id, onRestored(rec));
      x.checkpoint = 0;
    }
    await a.sync();
    expect([a.state(key), tokens(a, key)]).toEqual(['synced', ['a1', 'a2']]);
    expect([a.puzzles.get(closed)!.session.status, server.rows.get(closed)!.ended]).toEqual(['abandoned', 'abandoned']);
    await b.sync();
    expect([b.state(key), tokens(b, key)]).toEqual(['conflict', ['a1', 'a2', 'b1']]);
    await b.choose(key, 'mine');
    await b.sync();
    await a.sync();
    expect(tokens(a, key)).toEqual(['a1', 'a2', 'b1']);
  });

  it('time whose answer was lost is not added again when another device went on from it', async () => {
    const { d } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1', 10_000);
    a.leave();
    await a.sync();
    a.open(a.puzzles.get(key)!.session);
    a.leave(5_000);
    await a.sync('answer');
    await b.sync();
    b.open(b.puzzles.get(key)!.session);
    b.move('b1', 3_000);
    b.leave();
    await b.sync();
    await a.sync();
    expect(tokens(a, key)).toEqual(['a1', 'b1']);
    expect(a.puzzles.get(key)!.session.activeMs).toBe(18_000);
  });

  it('an interrupted take-over is finished, and playing on after it is no conflict', async () => {
    for (const play of [false, true]) {
      const { d } = devices('A', 'B');
      const [a, b] = d as [Device, Device];
      const key = ulid();
      a.open(session(key, [], 0));
      a.move('a1');
      a.leave();
      await a.sync();
      await b.sync();
      a.open(a.puzzles.get(key)!.session);
      a.move('a2');
      a.leave();
      await a.sync();
      await b.sync(null, 2); // the row is stored and the puzzle replaced, then the app stops
      expect(tokens(b, key)).toEqual(['a1', 'a2']);
      expect(b.recs.get(key)).toMatchObject({ rev: 1, incoming: { rev: 2 } });
      if (play) {
        b.open(b.puzzles.get(key)!.session);
        b.move('b1');
        b.leave();
      }
      await b.sync();
      expect(b.state(key)).toBe('synced');
      await a.sync();
      expect(tokens(a, key)).toEqual(play ? ['a1', 'a2', 'b1'] : ['a1', 'a2']);
      expect(a.copies.size + b.copies.size).toBe(0);
    }
  });

  it('sync data deleted on a device: its unfinished puzzles go on, with the time counted once', async () => {
    const { d } = devices('A', 'B');
    const [a, b] = d as [Device, Device];
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1', 10_000);
    a.leave();
    await a.sync();
    await b.sync();
    b.open(b.puzzles.get(key)!.session);
    b.move('b1', 20_000);
    b.leave();
    await b.sync();
    b.forget(); // it was the last one to write
    b.open(b.puzzles.get(key)!.session);
    b.move('b2', 8_000);
    b.leave();
    await b.sync();
    await a.sync();
    a.open(a.puzzles.get(key)!.session);
    a.forget(); // while a page has it open
    a.leave(6_000);
    await a.sync();
    await b.sync();
    for (const x of [a, b]) {
      expect(x.state(key)).toBe('synced');
      expect(tokens(x, key)).toEqual(['a1', 'b1', 'b2']);
      expect(x.puzzles.get(key)!.session.activeMs).toBe(44_000);
      expect(x.copies.size).toBe(0);
    }
  });

  it('a copied browser profile (the same device twice) is another device: nothing is taken for an own write', async () => {
    const { d } = devices('A', 'B');
    const [a, twin] = d as [Device, Device];
    Object.assign(twin, { id: a.id });
    const key = ulid();
    a.open(session(key, [], 0));
    a.move('a1');
    a.leave();
    await a.sync();
    for (const m of ['puzzles', 'recs'] as const)
      (twin[m] as Map<string, unknown>) = new Map(a[m] as Map<string, unknown>);
    twin.checkpoint = a.checkpoint;
    for (const [x, t] of [
      [a, 'a2'],
      [twin, 't2'],
    ] as const) {
      x.open(x.puzzles.get(key)!.session);
      x.move(t);
      x.leave();
    }
    await twin.sync('request'); // its state waits for an answer
    await a.sync();
    await twin.sync();
    expect(twin.state(key)).toBe('conflict');
    expect(tokens(twin, key)).toEqual(['a1', 't2']);
  });

  it('what a save writes: a completed puzzle is final, time of a revision is added once', () => {
    const key = ulid();
    const s = session(key, ['a'], 10_000);
    const done = { ...s, status: 'completed' as const };
    expect(savedOver(done, s)).toBeNull();
    expect(savedOver(done, done)).toBeNull();
    expect(savedOver(done, s, true)).toBeNull(); // an older active row of the account
    expect(savedOver(done, { ...done, updatedAt: 5 }, true)).toMatchObject({ status: 'completed', updatedAt: 5 });
    const other = ulid();
    const away = { add: 4_000, times: { [other]: 4_000 } };
    const once = withAwayTime({ session: s, play: null }, s, away)!;
    expect(once.session).toMatchObject({
      activeMs: 14_000,
      items: [{ activeMs: 14_000 }],
      cloud: { line: 0, added: 4_000, times: { [other]: 4_000 } },
    });
    expect(withAwayTime(once, s, away)).toBeUndefined(); // decided on an older state
    expect(withAwayTime({ session: done, play: null }, done, away)).toBeUndefined();
    // the page did not know of the 4 s when it counted 12 s; the next save knows them
    const saved = savedOver(once.session, { ...s, activeMs: 12_000 })!;
    expect(saved.activeMs).toBe(16_000);
    expect(savedOver(saved, { ...saved, activeMs: 17_000 })!.activeMs).toBe(17_000);
    expect(savedOver(saved, { ...done, activeMs: 17_000 })!.cloud).toBeUndefined();
  });

  it('a state of a newer version or a damaged one is left alone', () => {
    const me = ulid();
    const p: LocalPuzzle = { session: session(ulid(), ['x'], 5), play: null };
    const doc = snapshotOf(p, ulid());
    const row = (d: unknown): Change => ({
      rev: 5,
      entity: 'puzzle_snapshot',
      key: p.session.id,
      deleted: false,
      changed_at: 0,
      device_id: ulid(),
      data: { snapshot_json: typeof d === 'string' ? d : JSON.stringify(d) },
    });
    expect(readRow(row(doc))).toEqual(doc);
    const bad: unknown[] = [
      { ...doc, format: 2 },
      { ...doc, id: ulid() },
      { ...doc, session: { ...doc.session, schema: 2 } },
      { ...doc, session: { ...doc.session, status: 'completed' } },
      { ...doc, session: { ...doc.session, items: [{ ...doc.session.items[0], kind: 'halma' }] } },
      { ...doc, session: { ...doc.session, items: [{ ...doc.session.items[0], kind: 'sudoku' }] } }, // without its board
      { ...doc, play: { id: p.session.id } },
      { ...doc, times: undefined },
      { ...doc, times: { [ulid()]: 6 } }, // not the time of the session
      { ...doc, times: { someone: 5 } },
      { ...doc, times: { [ulid()]: 6, [ulid()]: -1 } },
      '{',
      'null',
      '[]',
    ];
    for (const d of bad) {
      expect(readRow(row(d)), JSON.stringify(d)).toBeNull();
      const rec = onRow(newPuzzleRecord(p.session.id, me), row(d));
      expect(settlePuzzle(rec, null, false)).toMatchObject({ do: 'wait', why: 'unreadable' });
      expect(planPuzzle({ local: p, device: me, rec, queued: null, now: 1e12, playing: false })).toEqual({
        do: 'nothing',
      });
      expect(infoOf(p, me, rec, null)).toMatchObject({ state: 'pending' });
    }
  });

  it('what counts as progress', () => {
    const p: LocalPuzzle = { session: session(ulid(), ['x'], 5), play: null };
    const doc = snapshotOf(p, ulid());
    const item = doc.session.items[0] as PuzzleItem;
    const change = (over: Partial<PuzzleItem>): SnapshotDoc => ({
      ...doc,
      session: { ...doc.session, items: [{ ...item, ...over }] },
    });
    expect(progressKey(change({ activeMs: 99 }))).toBe(progressKey(doc));
    for (const over of [{ hints: 1 }, { progress: 'x,y' }, { revealed: true }, { correct: 2 }] as Partial<PuzzleItem>[])
      expect(progressKey(change(over)), JSON.stringify(over)).not.toBe(progressKey(doc));
    const more = change({ progress: 'x,y' });
    const other = change({ progress: 'x,z' });
    expect(decide(doc, doc, null)).toBe('same');
    expect(decide(more, doc, doc)).toBe('mine');
    expect(decide(doc, more, doc)).toBe('theirs');
    expect(decide(more, other, doc)).toBe('choose');
    expect(decide(more, doc, null)).toBe('choose');
  });

  it('sends no move by move: at most every two minutes while it is played, and time alone only from 5 s', () => {
    const key = ulid();
    const me = ulid();
    const p: LocalPuzzle = { session: session(key, ['x'], 60_000, { startedAt: 1_000_000 }), play: null };
    const at = (now: number, playing: boolean, rec?: PuzzleRecord, queued: SnapshotDoc | null = null) =>
      planPuzzle({ local: p, device: me, rec, queued, now, playing }).do;
    expect(at(1_060_000, true)).toBe('wait');
    expect(at(1_060_000, false)).toBe('send'); // left
    expect(at(1_120_000, true)).toBe('send');
    const rec: PuzzleRecord = {
      ...newPuzzleRecord(key, me),
      rev: 3,
      queuedAt: 1_120_000,
      data: { snapshot: snapshotOf({ session: session(key, ['x'], 56_000), play: null }, me) },
    };
    expect(at(2_000_000, false, rec)).toBe('nothing'); // 4 s more
    const less = { ...rec, data: { snapshot: snapshotOf({ session: session(key, ['x'], 50_000), play: null }, me) } };
    expect(at(2_000_000, false, less)).toBe('send');
    expect(at(2_000_000, true, less)).toBe('nothing');
    expect(at(2_000_000, false, less, snapshotOf(p, me))).toBe('nothing'); // the same state already waits
    // never: a puzzle of the owner's own, a refused one, one without a board that can be continued
    const own = session(key, ['x'], 60_000);
    (own.items[0] as PuzzleItem).ref.params.custom = 'mine';
    const once = (s: LearningSession) =>
      planPuzzle({
        local: { session: s, play: null },
        device: me,
        rec: undefined,
        queued: null,
        now: 9e12,
        playing: false,
      });
    expect(once(own)).toEqual({ do: 'nothing' });
    expect(at(9e12, false, { ...less, refused: 'too_large' })).toBe('nothing');
    const big = session(key, ['x'.repeat(50_000)], 60_000);
    expect(once(big)).toEqual({ do: 'refuse', reason: 'too_large' });
    expect(infoOf({ session: big, play: null }, me, undefined, null)).toEqual({ state: 'failed', reason: 'too_large' });
  });
});

// ---------- many random histories

/** Deterministic random numbers (mulberry32). */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe('random histories of two or three devices', () => {
  const RUNS = 1_500;
  it(`${RUNS} histories: no move is lost, no choice is made silently, nothing finished revives, all devices agree`, async () => {
    const seen = { conflict: 0, copies: 0, crashes: 0, revived: 0, finished: 0, ended: 0, timed: 0, forgot: 0 };
    for (let run = 0; run < RUNS; run++) {
      const rnd = random(run);
      const pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]!;
      const { d, server } = devices(...['A', 'B', 'C'].slice(0, rnd() < 0.3 ? 3 : 2));
      /** every move ever made, per puzzle, and the moves the owner gave up on purpose while seeing them */
      const made = new Map<string, Set<string>>();
      const givenUp = new Map<string, Set<string>>();
      const finished = new Set<string>();
      /** time spent on a puzzle by all devices together, and the puzzles where the owner chose between two versions */
      const spent = new Map<string, number>();
      const chosen = new Set<string>();
      const spend = (key: string, ms: number) => spent.set(key, (spent.get(key) ?? 0) + ms);
      let n = 0;
      const giveUp = (key: string, s: LearningSession) => tokensOf(s).forEach((x) => givenUp.get(key)!.add(x));
      const act = async (dev: Device) => {
        const active = [...dev.puzzles.values()].filter((p) => p.session.status === 'active');
        const r = rnd();
        if (r < 0.38) {
          if (!dev.page) {
            if (active.length && rnd() < 0.85) dev.open(pick(active).session);
            else {
              const key = ulid();
              made.set(key, new Set());
              givenUp.set(key, new Set());
              dev.open(session(key, [], 0));
            }
          }
          // a page may show a puzzle that ended or was replaced in another tab: its save decides
          const key = dev.page!.id;
          const token = `${dev.name}${++n}`;
          const was = dev.puzzles.get(key)?.session.status;
          dev.move(token);
          if (was === 'completed') dev.page = null;
          else {
            made.get(key)!.add(token);
            spend(key, 1_000);
          }
        } else if (r < 0.52) {
          const ms = Math.floor(rnd() * 20_000);
          if (dev.page && dev.puzzles.get(dev.page.id)?.session.status === 'active') spend(dev.page.id, ms);
          dev.leave(ms);
        } else if (r < 0.57 && active.length) {
          const p = pick(active);
          if (dev.page?.id === p.session.id) dev.page = null;
          giveUp(p.session.id, p.session);
          dev.save((rnd() < 0.5 ? discarded : ended)(p.session, ++clock));
        } else if (r < 0.6 && active.length) {
          const p = pick(active);
          if (dev.page?.id === p.session.id) dev.page = null;
          giveUp(p.session.id, p.session);
          finished.add(`${dev.name}|${p.session.id}`);
          seen.finished++;
          dev.save({
            ...p.session,
            status: 'completed',
            endedAt: ++clock,
            updatedAt: clock,
            items: [{ ...(p.session.items[0] as PuzzleItem), completed: true }],
          });
        } else if (r < 0.62 && active.length) {
          // deleted in the history: the hook leaves the wanted end in the record
          const p = pick(active);
          const key = p.session.id;
          if (dev.page?.id === key) dev.page = null;
          giveUp(key, p.session);
          dev.puzzles.delete(key);
          const rec = dev.recs.get(key);
          if (rec && !rec.deleted) dev.recs.set(key, { ...rec, ending: 'deleted' });
        } else if (r < 0.625) {
          // the kept versions are part of what the owner deletes with it
          for (const c of dev.copies.values()) giveUp(c.snapshot.id, c.snapshot.session);
          dev.forget();
          seen.forgot++;
        } else if (r < 0.7) {
          for (const p of active)
            if (['conflict', 'newer'].includes(dev.state(p.session.id) ?? '')) {
              chosen.add(p.session.id);
              await dev.choose(p.session.id, rnd() < 0.5 ? 'mine' : 'theirs');
            }
        } else {
          const lose = rnd();
          const crash = rnd() < 0.15;
          if (crash) seen.crashes++;
          await dev.sync(
            lose < 0.1 ? 'request' : lose < 0.25 ? 'answer' : null,
            crash ? Math.floor(rnd() * 8) : Infinity,
            rnd() < 0.05,
          );
        }
        for (const p of dev.puzzles.values()) if (dev.state(p.session.id) === 'conflict') seen.conflict++;
      };
      for (let i = 0; i < 45; i++) await act(pick(d));
      // everybody comes online, the owner answers every open question
      for (let round = 0; round < 8; round++)
        for (const dev of d) {
          dev.leave();
          await dev.sync();
          for (const p of [...dev.puzzles.values()])
            if (dev.state(p.session.id) === 'conflict') {
              chosen.add(p.session.id);
              await dev.choose(p.session.id, pick(['mine', 'theirs']));
            }
          await dev.sync();
        }
      const label = `run ${run}`;
      for (const [key, all] of made) {
        const row = server.rows.get(key);
        const live = d.flatMap((x) => {
          const s = x.puzzles.get(key)?.session;
          return s?.status === 'active' ? [s] : [];
        });
        // all devices agree with the account
        for (const dev of d) {
          const s = dev.puzzles.get(key)?.session;
          if (s?.status === 'active') {
            expect(dev.state(key), label).toBe('synced');
            expect(progressKey(snapshotOf({ session: s, play: null }, dev.id)), label).toBe(
              progressKey(JSON.parse(row!.body) as SnapshotDoc),
            );
          }
        }
        if (row && !row.ended) expect(live.length, label).toBe(d.length);
        else expect(live.length, label).toBe(0);
        // time is never counted twice; where no version was given up or chosen, none is missing (up to 5 s per device wait
        // for the next change)
        for (const s of live) {
          expect(s.activeMs, `${label}: time`).toBeLessThanOrEqual(spent.get(key)!);
          expect(s.items[0].activeMs, label).toBe(s.activeMs);
          if (!chosen.has(key) && givenUp.get(key)!.size === 0) {
            expect(s.activeMs, `${label}: time`).toBeGreaterThanOrEqual(spent.get(key)! - 5_000 * d.length);
            seen.timed++;
          }
        }
        // a finished puzzle never becomes unfinished again
        for (const dev of d)
          if (finished.has(`${dev.name}|${key}`)) {
            expect(dev.puzzles.get(key)!.session.status, label).toBe('completed');
            // (the account may have learned another end first: a deletion on the other device)
            expect(row === undefined || row.ended !== null, `${label}: finished here, unfinished in the account`).toBe(
              true,
            );
          }
        // every move is in a living version, in a kept one, or in one the owner gave up while seeing it
        const kept = new Set<string>(givenUp.get(key));
        for (const s of live) tokensOf(s).forEach((x) => kept.add(x));
        for (const dev of d)
          for (const c of dev.copies.values())
            if (c.snapshot.id === key) tokensOf(c.snapshot.session).forEach((x) => kept.add(x));
        expect(
          [...all].filter((x) => !kept.has(x)),
          `${label}: lost moves`,
        ).toEqual([]);
        if (row?.ended) seen.ended++;
      }
      for (const dev of d) seen.copies += dev.copies.size;
      // no write of the server replaced a state its writer did not continue, except the end of a finished puzzle
      for (const w of server.log)
        if (w.before && w.after.ended !== 'completed' && !w.after.ended)
          expect(w.after.base_rev, label).toBe(w.before.rev);
    }
    // the histories really contained the hard cases
    expect(seen.conflict).toBeGreaterThan(300);
    expect(seen.copies).toBeGreaterThan(300);
    expect(seen.crashes).toBeGreaterThan(1_000);
    expect(seen.finished).toBeGreaterThan(300);
    expect(seen.ended).toBeGreaterThan(300);
    expect(seen.timed).toBeGreaterThan(300);
    expect(seen.forgot).toBeGreaterThan(200);
  });
});
