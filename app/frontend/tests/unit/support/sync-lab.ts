// Several devices of one owner in one test (O-09, D-89). Every page runs the app's own sync service with module instances, a
// clock and timers of its own; the tabs of a device share an in-memory IndexedDB, LocalStorage and the Web Locks. The account
// is the Worker's own push and change feed (cloud/worker/src/sync.ts) on SQLite with the real migrations.
// What goes wrong in real life can be asked for: lost requests and answers, a page that is closed at any step of its database
// work, storage that is full, clocks that are apart. Nothing waits for real time, and random numbers come from a seed.
// Only the sign-in (cloud/session.ts) and the look-up of favourite exercises (cloud/resolve.ts) are replaced.
import { AsyncLocalStorage } from 'node:async_hooks';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { SQLInputValue, StatementSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import { Rng } from '../../../src/core/rng.ts';
import type { SyncStatus } from '../../../src/cloud/sync.ts';
import type { FavRef } from '../../../src/settings/store.ts';

/** The repository whose app and Worker run here. SYNC_LAB_ROOT names another copy of the sources. */
const ROOT = resolve(process.env.SYNC_LAB_ROOT ?? fileURLToPath(new URL('../../../../../', import.meta.url)));
const source = (path: string) => join(ROOT, path).replaceAll('\\', '/');
const appSource = (path: string) => source(`app/frontend/src/${path}`);

/** The modules of the app that tests work with, one instance of each per page. */
export interface App {
  bookmarks: typeof import('../../../src/learn/bookmarks.ts');
  continuity: typeof import('../../../src/learning/continuity.ts');
  idb: typeof import('../../../src/cloud/idb.ts');
  local: typeof import('../../../src/cloud/local.ts');
  lock: typeof import('../../../src/cloud/lock.ts');
  puzzles: typeof import('../../../src/cloud/puzzles.ts');
  puzzlesync: typeof import('../../../src/learning/puzzlesync.ts');
  records: typeof import('../../../src/learn/records.ts');
  service: typeof import('../../../src/cloud/service.ts');
  settings: typeof import('../../../src/settings/store.ts');
  store: typeof import('../../../src/learning/store.ts');
  sync: typeof import('../../../src/cloud/sync.ts');
}
const FILES: Record<keyof App, string> = {
  bookmarks: 'learn/bookmarks.ts',
  continuity: 'learning/continuity.ts',
  idb: 'cloud/idb.ts',
  local: 'cloud/local.ts',
  lock: 'cloud/lock.ts',
  puzzles: 'cloud/puzzles.ts',
  puzzlesync: 'learning/puzzlesync.ts',
  records: 'learn/records.ts',
  service: 'cloud/service.ts',
  settings: 'settings/store.ts',
  store: 'learning/store.ts',
  sync: 'cloud/sync.ts',
};

/** What the owner can choose to synchronise. */
export const EVERYTHING = { results: true, items: true, puzzles: true, learning: true };
export type Consents = typeof EVERYTHING;

// ------------------------------------------------------------------ the page whose code is running

const context = new AsyncLocalStorage<Page | undefined>();
const here = () => context.getStore();
/** One turn of the event loop: the promises that are ready have run. */
const turn = () => new Promise<void>((r) => setImmediate(r));
const never = () => new Promise<never>(() => undefined);
export async function turns(n: number): Promise<void> {
  for (let i = 0; i < n; i++) await turn();
}
/** Waits until something is true, for at most `n` turns; the result says whether it is. */
export async function until(check: () => boolean | Promise<boolean>, n = 2000): Promise<boolean> {
  for (let i = 0; i < n; i++) {
    if (await check()) return true;
    await turn();
  }
  return false;
}

type Handler = ((event: object) => void) | null;
type Listener = (event: object) => void;

/** A global that is another object in every page; outside a page it is what it was. */
function perPage(name: string, value: (p: Page) => unknown): void {
  const real = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, {
    configurable: true,
    get(): unknown {
      const p = here();
      return p ? value(p) : real?.get ? (real.get.call(globalThis) as unknown) : real?.value;
    },
  });
}

// ------------------------------------------------------------------ IndexedDB in memory

type Key = string | number;
type Query = Key | KeyRange | null | undefined;
const compare = (a: Key, b: Key) => (a < b ? -1 : a > b ? 1 : 0);

class KeyRange {
  readonly has: (k: Key) => boolean;
  constructor(has: (k: Key) => boolean) {
    this.has = has;
  }
  static lowerBound(lower: Key, open = false) {
    return new KeyRange((k) => (open ? k > lower : k >= lower));
  }
  static upperBound(upper: Key, open = false) {
    return new KeyRange((k) => (open ? k < upper : k <= upper));
  }
  static bound(lower: Key, upper: Key, lowerOpen = false, upperOpen = false) {
    const [l, u] = [KeyRange.lowerBound(lower, lowerOpen), KeyRange.upperBound(upper, upperOpen)];
    return new KeyRange((k) => l.has(k) && u.has(k));
  }
  static only(key: Key) {
    return new KeyRange((k) => k === key);
  }
}
const matches = (q: Query, k: Key) =>
  q === undefined || q === null ? true : q instanceof KeyRange ? q.has(k) : q === k;

class Request {
  result: unknown = undefined;
  error: unknown = null;
  transaction: Transaction | null = null;
  onsuccess: Handler = null;
  onerror: Handler = null;
  onupgradeneeded: Handler = null;
  onblocked: Handler = null;
}

interface Table {
  keyPath: string | null;
  rows: Map<Key, unknown>;
  /** name → the field it orders by */
  indexes: Map<string, string>;
}
interface Database {
  name: string;
  /** 0: it does not exist */
  version: number;
  tables: Map<string, Table>;
  connections: Set<Connection>;
  /** the transactions, one after the other */
  work: Promise<unknown>;
  /** requests to open or delete it, one after the other */
  opens: Promise<unknown>;
}

class Transaction {
  error: unknown = null;
  oncomplete: Handler = null;
  onerror: Handler = null;
  onabort: Handler = null;
  /** true: committed */
  readonly finished: Promise<boolean>;
  private readonly page: Page;
  private readonly database: Database;
  private readonly mode: string;
  private readonly names: string[] | null;
  private readonly requests: { request: Request; work: () => unknown }[] = [];
  private readonly undo: (() => void)[] = [];
  private readonly written: unknown[] = [];
  /** requests are possible right after the start and while one is being answered, as in a browser */
  private active = true;
  private aborted = false;
  private over = false;
  /** ended by the page: what it asked for is done even if the page is gone */
  private ending = false;

  constructor(page: Page, database: Database, mode: string, names: string[] | null) {
    this.page = page;
    this.database = database;
    this.mode = mode;
    this.names = names;
    const before = database.work;
    void turn().then(() => (this.active = false));
    this.finished = page.track(async () => {
      await before;
      return this.run();
    });
    database.work = this.finished;
  }
  objectStore(name: string): Store {
    const table = this.database.tables.get(name);
    if (!table || (this.names && !this.names.includes(name))) throw new DOMException(name, 'NotFoundError');
    return new Store(this, table);
  }
  ask(work: () => unknown, writes = false): Request {
    if (!this.active) throw new DOMException('the transaction is not active', 'TransactionInactiveError');
    if (writes && this.mode === 'readonly') throw new DOMException('the transaction only reads', 'ReadOnlyError');
    const request = new Request();
    this.requests.push({ request, work });
    return request;
  }
  /** Sets a row (undefined: removes it) until the transaction is undone. */
  set(table: Table, key: Key, row: unknown): void {
    const [had, old] = [table.rows.has(key), table.rows.get(key)];
    this.undo.push(() => (had ? table.rows.set(key, old) : table.rows.delete(key)));
    if (row === undefined) table.rows.delete(key);
    else {
      table.rows.set(key, row);
      this.written.push(row);
    }
  }
  abort(): void {
    if (this.over || this.aborted) throw new DOMException('the transaction is over', 'InvalidStateError');
    this.aborted = true;
  }
  commit(): void {
    if (!this.active || this.over || this.aborted)
      throw new DOMException('the transaction is over', 'InvalidStateError');
    this.ending = true;
    this.active = false;
  }
  private async run(): Promise<boolean> {
    const { page } = this;
    await turn();
    while ((!page.closed || this.ending) && !this.aborted) {
      const next = this.requests.shift();
      if (!next || (!page.step() && !this.ending)) break;
      const { request, work } = next;
      this.active = !this.ending;
      try {
        request.result = work();
      } catch (e) {
        request.error = this.error = e;
        this.aborted = true;
      }
      page.emit(this.aborted ? request.onerror : request.onsuccess, { target: request });
      await turn();
      this.active = false;
    }
    if (!this.aborted && this.undo.length > 0 && page.device.full?.(this.database.name, this.written)) {
      this.error = new DOMException('the storage is full', 'QuotaExceededError');
      this.aborted = true;
    }
    if ((page.closed && !this.ending) || this.aborted) {
      for (const back of this.undo.reverse()) back();
      for (const { request } of this.requests.splice(0)) {
        request.error = new DOMException('aborted', 'AbortError');
        page.emit(request.onerror, { target: request });
      }
      page.emit(this.onabort, { target: this });
      return false;
    }
    // the page can be closed after the change is stored and before it hears of it
    if (this.written.length > 0) page.step();
    this.over = true;
    page.emit(this.oncomplete, { target: this });
    return true;
  }
}

/** An object store, or one of its indexes. */
class View {
  protected readonly tx: Transaction;
  protected readonly table: Table;
  private readonly field: string | null;
  constructor(tx: Transaction, table: Table, field: string | null = null) {
    this.tx = tx;
    this.table = table;
    this.field = field;
  }
  protected find(q: Query, limit = Infinity): [Key, unknown][] {
    const { rows } = this.table;
    if (this.field === null && (typeof q === 'string' || typeof q === 'number'))
      return rows.has(q) ? [[q, rows.get(q)]] : [];
    const by = ([key, row]: [Key, unknown]) => (this.field === null ? key : (row as Record<string, Key>)[this.field]!);
    const found = [...rows].filter((r) => by(r) !== undefined && matches(q, by(r)));
    return found.sort((a, b) => compare(by(a), by(b)) || compare(a[0], b[0])).slice(0, limit);
  }
  get(q: Query): Request {
    return this.tx.ask(() => structuredClone(this.find(q, 1)[0]?.[1]));
  }
  getAll(q?: Query, limit?: number): Request {
    return this.tx.ask(() => this.find(q, limit).map(([, row]) => structuredClone(row)));
  }
  getAllKeys(q?: Query, limit?: number): Request {
    return this.tx.ask(() => this.find(q, limit).map(([key]) => key));
  }
  count(q?: Query): Request {
    return this.tx.ask(() => this.find(q).length);
  }
}
class Store extends View {
  private keyOf(row: unknown, key: Key | undefined): Key {
    const k = this.table.keyPath === null ? key : (row as Record<string, Key>)[this.table.keyPath];
    if (typeof k !== 'string' && typeof k !== 'number') throw new DOMException('no valid key', 'DataError');
    return k;
  }
  put(value: unknown, key?: Key): Request {
    const row: unknown = structuredClone(value);
    const k = this.keyOf(row, key);
    return this.tx.ask(() => (this.tx.set(this.table, k, row), k), true);
  }
  add(value: unknown, key?: Key): Request {
    const row: unknown = structuredClone(value);
    const k = this.keyOf(row, key);
    return this.tx.ask(() => {
      if (this.table.rows.has(k)) throw new DOMException('the key exists', 'ConstraintError');
      this.tx.set(this.table, k, row);
      return k;
    }, true);
  }
  delete(q: Query): Request {
    return this.tx.ask(() => this.find(q).forEach(([k]) => this.tx.set(this.table, k, undefined)), true);
  }
  clear(): Request {
    return this.delete(null);
  }
  createIndex(name: string, field: string): void {
    this.table.indexes.set(name, field);
  }
  index(name: string): View {
    return new View(this.tx, this.table, this.table.indexes.get(name)!);
  }
}

class Connection {
  onversionchange: Handler = null;
  onclose: Handler = null;
  upgrade: Transaction | null = null;
  readonly page: Page;
  private readonly database: Database;
  constructor(page: Page, database: Database) {
    this.page = page;
    this.database = database;
    database.connections.add(this);
  }
  get version(): number {
    return this.database.version;
  }
  get objectStoreNames() {
    return { contains: (name: string) => this.database.tables.has(name) };
  }
  createObjectStore(name: string, options: { keyPath?: string } = {}): Store {
    const table: Table = { keyPath: options.keyPath ?? null, rows: new Map(), indexes: new Map() };
    this.database.tables.set(name, table);
    return new Store(this.upgrade!, table);
  }
  deleteObjectStore(name: string): void {
    this.database.tables.delete(name);
  }
  transaction(names: string | string[], mode = 'readonly'): Transaction {
    if (!this.database.connections.has(this)) throw new DOMException('the connection is closed', 'InvalidStateError');
    return new Transaction(this.page, this.database, mode, [names].flat());
  }
  close(): void {
    this.database.connections.delete(this);
  }
}

/** `indexedDB` of a page. */
class Factory {
  private readonly page: Page;
  constructor(page: Page) {
    this.page = page;
  }
  private queue(database: Database, job: () => Promise<void>): void {
    const { page } = this;
    const before = database.opens;
    database.opens = page.track(async () => {
      await before;
      await turn();
      if (!page.closed) await job();
    });
  }
  /** Asks the open connections to close, and waits until they have and their transactions are over. */
  private async alone(database: Database, newVersion: number | null, request: Request): Promise<void> {
    const event = { oldVersion: database.version, newVersion, target: request };
    for (const c of [...database.connections]) c.page.emit(c.onversionchange, event);
    await turn();
    if (database.connections.size > 0) this.page.emit(request.onblocked, event);
    while (database.connections.size > 0 && !this.page.closed) await turn();
    await database.work;
  }
  open(name: string, version?: number): Request {
    const { page } = this;
    const request = new Request();
    const database = page.device.database(name);
    const fail = (kind: string) => {
      request.error = new DOMException(`${name}: ${kind}`, kind);
      page.emit(request.onerror, { target: request });
    };
    this.queue(database, async () => {
      if (page.device.broken?.(name)) return fail('UnknownError');
      const wanted = version ?? Math.max(database.version, 1);
      if (wanted < database.version) return fail('VersionError');
      const upgrades = wanted > database.version;
      if (upgrades) await this.alone(database, wanted, request);
      if (page.closed) return;
      const connection = new Connection(page, database);
      request.result = connection;
      if (upgrades) {
        const [oldVersion, tables] = [database.version, new Map(database.tables)];
        request.transaction = connection.upgrade = new Transaction(page, database, 'versionchange', null);
        database.version = wanted;
        page.emit(request.onupgradeneeded, { oldVersion, newVersion: wanted, target: request });
        if (!(await connection.upgrade.finished)) {
          Object.assign(database, { version: oldVersion, tables });
          connection.close();
          return fail('AbortError');
        }
      }
      page.emit(request.onsuccess, { target: request });
    });
    return request;
  }
  deleteDatabase(name: string): Request {
    const request = new Request();
    const database = this.page.device.database(name);
    this.queue(database, async () => {
      await this.alone(database, null, request);
      if (this.page.closed) return;
      Object.assign(database, { version: 0, tables: new Map() });
      this.page.emit(request.onsuccess, { target: request });
    });
    return request;
  }
  async databases(): Promise<{ name: string; version: number }[]> {
    await this.page.track(turn);
    if (this.page.closed) return never();
    return [...this.page.device.databases.values()]
      .filter((d) => d.version > 0)
      .map(({ name, version }) => ({ name, version }));
  }
}

// ------------------------------------------------------------------ Web Locks and BroadcastChannel of a device

interface Held {
  name: string;
  mode: string;
  page: Page;
}
class Locks {
  private held: Held[] = [];
  private waiting: (Held & { begin: (release: () => void) => void })[] = [];
  request<T>(page: Page, name: string, mode: string, work: (lock: object) => T | Promise<T>): Promise<T> {
    return new Promise<T>((done, failed) => {
      const begin = (release: () => void) =>
        void context
          .run(page, async () => work({ name, mode }))
          .finally(release)
          .then(done, failed);
      this.waiting.push({ name, mode, page, begin });
      this.next();
    });
  }
  query(): Promise<{ held: { name: string; mode: string }[]; pending: object[] }> {
    return Promise.resolve({ held: this.held.map(({ name, mode }) => ({ name, mode })), pending: [] });
  }
  /** The page works under a lock of its own, or waits for one. */
  busy(page: Page): boolean {
    return [...this.held.filter((h) => h.mode === 'exclusive'), ...this.waiting].some((h) => h.page === page);
  }
  drop(page: Page): void {
    this.waiting = this.waiting.filter((w) => w.page !== page);
    this.held = this.held.filter((h) => h.page !== page);
    this.next();
  }
  private next(): void {
    for (const w of [...this.waiting]) {
      const conflicts = (h: Held) => h.name === w.name && (h.mode === 'exclusive' || w.mode === 'exclusive');
      const first = this.waiting.slice(0, this.waiting.indexOf(w));
      if (this.held.some(conflicts) || first.some(conflicts)) continue;
      const h: Held = { name: w.name, mode: w.mode, page: w.page };
      this.waiting.splice(this.waiting.indexOf(w), 1);
      this.held.push(h);
      w.begin(() => {
        this.held = this.held.filter((x) => x !== h);
        this.next();
      });
    }
  }
}

class Channel {
  onmessage: Handler = null;
  private readonly name: string;
  private readonly page = here()!;
  private readonly listeners = new Set<Listener>();
  constructor(name: string) {
    this.name = name;
    this.page.device.channels.add(this);
  }
  addEventListener(_type: string, f: Listener): void {
    this.listeners.add(f);
  }
  removeEventListener(_type: string, f: Listener): void {
    this.listeners.delete(f);
  }
  postMessage(message: unknown): void {
    for (const c of this.page.device.channels)
      if (c !== this && c.name === this.name) {
        const event = { data: structuredClone(message) };
        void c.page.track(turn).then(() => [c.onmessage, ...c.listeners].forEach((f) => c.page.emit(f, event)));
      }
  }
  close(): void {
    this.page.device.channels.delete(this);
  }
  belongsTo(page: Page): boolean {
    return this.page === page;
  }
}

// ------------------------------------------------------------------ the account: the Worker on SQLite

interface Owner {
  statements: Statement[];
  check(): void;
}
interface Worker {
  push(db: Account, body: unknown, owner: Owner, now: number): Promise<Response>;
  changes(db: Account, query: unknown, owner: Owner): Promise<Response>;
  validateChangesQuery(params: URLSearchParams): unknown;
  ApiError: new () => Error;
  errorResponse(e: Error): Response;
}
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
// (a path in a variable: the Worker's own types stay out of the app's type check)
const workerSource = (file: string): Promise<object> =>
  import(/* @vite-ignore */ source(`cloud/worker/src/${file}`)) as Promise<object>;
const worker = Object.assign(
  {},
  ...(await Promise.all(['sync.ts', 'validate.ts', 'http.ts'].map(workerSource))),
) as Worker;
const MIGRATIONS = source('cloud/worker/migrations');
const SCHEMA = readdirSync(MIGRATIONS)
  .sort()
  .map((f) => readFileSync(join(MIGRATIONS, f), 'utf8'));

/** A prepared statement of D1. */
class Statement {
  private readonly account: Account;
  private readonly sql: string;
  private readonly values: SQLInputValue[];
  constructor(account: Account, sql: string, values: SQLInputValue[] = []) {
    this.account = account;
    this.sql = sql;
    this.values = values;
  }
  bind(...values: SQLInputValue[]): Statement {
    return new Statement(this.account, this.sql, values);
  }
  all() {
    return Promise.resolve(this.execute());
  }
  execute() {
    // (some versions of Node 22 take ?1, ?2 only by their names)
    const named = Object.fromEntries(this.values.map((v, i) => [`?${i + 1}`, v]));
    const rows = this.account.compiled(this.sql).all(named);
    return { results: rows.map((r) => ({ ...r })), success: true, meta: {} };
  }
}

/** A change that a device sent, with the answer. */
export interface Sent {
  device: string;
  entity: string;
  op: string;
  key: string;
  base_rev: number | undefined;
  changed_at: number;
  data: Record<string, unknown>;
  status: string;
  /** the revision of the row afterwards */
  rev: number | undefined;
}
interface Verdict {
  status: string;
  reason?: string;
  rev?: number;
}
interface Mutation {
  id: string;
  entity: string;
  op: string;
  base_rev?: number;
  changed_at: number;
  data: Record<string, unknown>;
}
const keyOf = (data: Record<string, unknown>): string => {
  const { id, exercise_id } = Object.values(data)[0] as { id?: string; exercise_id?: string };
  return typeof data.key === 'string' ? data.key : (id ?? exercise_id ?? '');
};
interface FeedRow {
  rev: number;
  entity: string;
  key: string;
  data: Record<string, unknown>;
}

export class Account {
  /** the changes that arrived, in order, and how many requests the devices made */
  readonly sent: Sent[] = [];
  requests = 0;
  private readonly lab: Lab;
  private readonly db = new DatabaseSync(':memory:');
  private readonly statements = new Map<string, StatementSync>();
  constructor(lab: Lab) {
    this.lab = lab;
    for (const sql of SCHEMA) this.db.exec(sql);
  }
  // the part of D1 that the Worker uses
  prepare(sql: string): Statement {
    return new Statement(this, sql);
  }
  compiled(sql: string): StatementSync {
    const known = this.statements.get(sql) ?? this.db.prepare(sql);
    this.statements.set(sql, known);
    return known;
  }
  async batch(list: Statement[]) {
    this.db.exec('BEGIN');
    try {
      const results = list.map((s) => s.execute());
      this.db.exec('COMMIT');
      return await Promise.resolve(results);
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  /** Answers a request of a device whose owner is signed in. */
  async answer(device: string, url: string, body?: string): Promise<Response> {
    if (device) this.requests++;
    const { pathname, searchParams } = new URL(url);
    const owner: Owner = { statements: [this.prepare('SELECT 1'), this.prepare('SELECT 1')], check: () => undefined };
    try {
      if (pathname.endsWith('/changes'))
        return await worker.changes(this, worker.validateChangesQuery(searchParams), owner);
      const push = JSON.parse(body!) as { mutations: Mutation[] };
      const res = await worker.push(this, push, owner, this.lab.now);
      const { results } = (await res.clone().json()) as { results: (Verdict & { id: string })[] };
      for (const m of push.mutations) {
        const r = results.find((x) => x.id === m.id);
        this.sent.push({
          device,
          entity: m.entity,
          op: m.op,
          key: keyOf(m.data),
          base_rev: m.base_rev,
          changed_at: m.changed_at,
          data: m.data,
          status: r ? (r.reason ?? r.status) : 'another epoch',
          rev: r?.rev,
        });
      }
      return res;
    } catch (e) {
      if (!(e instanceof worker.ApiError)) throw e;
      return worker.errorResponse(e);
    }
  }
  /** Every living row by "<entity>:<key>", as a new device would be told. */
  async living(): Promise<Map<string, FeedRow>> {
    const rows = new Map<string, FeedRow>();
    for (let since = 0, more = true; more;) {
      const query = `since=${since}&limit=200${since ? '&snapshot=1' : ''}&with=puzzle_snapshot,learning_item`;
      const res = await this.answer('', `https://account/v1/sync/changes?${query}`);
      const page = (await res.json()) as { changes: FeedRow[]; next: number; more: boolean };
      for (const c of page.changes) {
        const [name, value] = Object.entries(c.data)[0]!;
        const data = (name.endsWith('_json') ? JSON.parse(value as string) : c.data) as FeedRow['data'];
        rows.set(`${c.entity}:${c.key}`, { ...c, data });
      }
      since = page.next;
      more = page.more;
    }
    return rows;
  }
  /** Copies the account. The result puts the copy back as the owner does after a loss (docs/cloud/BACKUP_AND_RESTORE.md §3):
   *  under a new epoch, with a revision above every one that a device can have seen. */
  backup(): () => void {
    const tables = this.db
      .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all();
    const copy = tables.map(({ name }) => ({ name, rows: this.db.prepare(`SELECT * FROM "${String(name)}"`).all() }));
    const meta = (key: string) => Number(this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key)!.value);
    return () => {
      const [rev, epoch] = [meta('rev') + 1_000_000, meta('epoch') + 1];
      this.db.exec('PRAGMA foreign_keys = OFF');
      for (const { name, rows } of copy) {
        this.db.exec(`DELETE FROM "${String(name)}"`);
        for (const row of rows) {
          const columns = Object.keys(row);
          const [names, marks] = [columns.map((c) => `"${c}"`).join(), columns.map(() => '?').join()];
          this.db.prepare(`INSERT INTO "${String(name)}" (${names}) VALUES (${marks})`).run(...Object.values(row));
        }
      }
      this.db.exec('PRAGMA foreign_keys = ON');
      for (const [key, value] of Object.entries({ rev, epoch }))
        this.db.prepare('UPDATE meta SET value = ? WHERE key = ?').run(value, key);
    };
  }
  /** Sends changes past the app, for example as an older version of it does. */
  async push(device_id: string, mutations: object[]): Promise<Verdict[]> {
    const { value: epoch } = this.db.prepare("SELECT value FROM meta WHERE key = 'epoch'").get()!;
    const res = await this.answer('', 'https://account/v1/sync/push', JSON.stringify({ device_id, epoch, mutations }));
    if (!res.ok) throw new Error(await res.text());
    return ((await res.json()) as { results: Verdict[] }).results;
  }
}

// ------------------------------------------------------------------ pages and devices

/** The page was closed before it finished what the test asked for. */
export class PageClosed extends Error {}

interface Timer {
  at: number;
  every: number | null;
  run: () => void;
}
/** A browser keeps a delay in 32 bits: a longer one wraps around, and a negative one fires at once. */
const delay = (ms: number | undefined) => Math.max((ms ?? 0) | 0, 0);

export class Page {
  readonly device: Device;
  app!: App;
  closed = false;
  readonly timers = new Map<number, Timer>();
  readonly indexedDB = new Factory(this);
  readonly window = new EventTarget();
  readonly document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  /** what the sync service does when the owner signs in or out */
  readonly onSession = new Set<() => void>();
  /** the steps of database work so far */
  steps = 0;
  private lastStep = Infinity;
  private busy = 0;
  private leave: () => void = () => undefined;
  private readonly end = new Promise<never>((_, no) => (this.leave = () => no(new PageClosed(this.device.name))));

  constructor(device: Device) {
    this.device = device;
    this.end.catch(() => undefined);
    device.pages.add(this);
  }

  /** Does something in this page, like a click, and waits until nothing of the page is under way. */
  async do<T>(f: (app: App) => T | Promise<T>): Promise<T> {
    const result = await this.start(f);
    await this.idle();
    return result;
  }
  /** The same without waiting for what follows from it. */
  start<T>(f: (app: App) => T | Promise<T>): Promise<T> {
    if (this.closed) return Promise.reject(new PageClosed(this.device.name));
    return Promise.race([context.run(this, async () => f(this.app)), this.end]);
  }
  async idle(): Promise<void> {
    for (let quiet = 0, turns = 0; quiet < 6 && !this.closed; turns++) {
      if (turns > 200_000) throw new Error(`${this.device.name}: the page never comes to rest`);
      await turn();
      quiet = this.busy > 0 || this.device.locks.busy(this) ? 0 : quiet + 1;
    }
  }
  /** The owner turns synchronisation on and chooses what takes part. */
  async turnOn(consents: Consents = EVERYTHING, keepAccount = false): Promise<void> {
    this.device.syncs = true;
    await this.do((app) => {
      app.service.startSync();
      return app.sync.adopt({ display: false, keepAccount, ...consents });
    });
  }
  /** A full cycle ("Sync now"). */
  async sync(): Promise<SyncStatus> {
    await this.do((app) => app.sync.runSync('manual'));
    return this.status();
  }
  status(): SyncStatus {
    return this.app.sync.getStatus();
  }
  async signIn(on: boolean): Promise<void> {
    this.device.signedIn = on;
    await this.do(() => this.onSession.forEach((f) => f()));
  }
  /** The page is gone at once: nothing it had not stored by now exists. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.timers.clear();
    this.device.forget(this);
    this.leave();
  }
  /** The page is closed when it has done `steps` more steps of database work. */
  closeAfter(steps: number): void {
    this.lastStep = this.steps + steps;
  }
  /** Closes the page and opens the app again. */
  async reopen(): Promise<Page> {
    this.close();
    return this.device.open();
  }

  // for the parts of the browser above
  emit(handler: Handler | undefined, event: object): void {
    if (!this.closed && handler) context.run(this, () => handler(event));
  }
  async track<T>(work: () => Promise<T>): Promise<T> {
    this.busy++;
    try {
      return await work();
    } finally {
      this.busy--;
    }
  }
  step(): boolean {
    if (++this.steps > this.lastStep) this.close();
    return !this.closed;
  }
}

/** What happens to a request: it is lost on the way, or its answer is. */
export type Fault = 'request' | 'answer' | null | undefined;

export class Device {
  readonly lab: Lab;
  readonly name: string;
  /** how far its clock is ahead (negative: behind) */
  skew = 0;
  online = true;
  signedIn = true;
  /** the owner turned synchronisation on: the app starts it with every page */
  syncs = false;
  /** called with every request before it leaves; what it does meanwhile happens during the cycle */
  network: ((path: string, body?: string) => Fault | void | Promise<Fault | void>) | null = null;
  /** whether the storage refuses to write these rows into this database (none: something is only deleted) */
  full: ((database: string, rows: unknown[]) => boolean) | null = null;
  /** whether the browser fails to open this database */
  broken: ((database: string) => boolean) | null = null;
  readonly pages = new Set<Page>();
  readonly databases = new Map<string, Database>();
  readonly locks = new Locks();
  readonly channels = new Set<Channel>();
  private readonly localStorage = new Map<string, string>();
  constructor(lab: Lab, name: string) {
    this.lab = lab;
    this.name = name;
  }
  now(): number {
    return this.lab.now + this.skew;
  }
  /** A tab without the app. */
  blank(): Page {
    return new Page(this);
  }
  /** Opens the app in a new tab. */
  async open(): Promise<Page> {
    const page = this.blank();
    vi.resetModules();
    vi.doMock(appSource('cloud/session.ts'), async (original) => ({ ...(await original<object>()), ...signIn(page) }));
    vi.doMock(appSource('cloud/resolve.ts'), () => ({ resolveFavorites }));
    // (one after the other: asked for at the same time, a file that nobody has loaded yet can become two modules)
    page.app = await context.run(page, async () => {
      const app: Record<string, unknown> = {};
      for (const [name, file] of Object.entries(FILES)) app[name] = await import(/* @vite-ignore */ appSource(file));
      return app as unknown as App;
    });
    await page.do((app) => (this.syncs ? app.service.startSync() : undefined));
    return page;
  }
  database(name: string): Database {
    const known = this.databases.get(name);
    if (known) return known;
    const work = Promise.resolve();
    const created: Database = { name, version: 0, tables: new Map(), connections: new Set(), work, opens: work };
    this.databases.set(name, created);
    return created;
  }
  /** The rows of a store, to look at them (or to damage them) from outside. */
  rows<T>(database: string, store: string): Map<string, T> {
    const table = this.databases.get(database)?.tables.get(store);
    if (!table) throw new Error(`${this.name} has no ${database}/${store}`);
    return table.rows as Map<string, T>;
  }
  forget(page: Page): void {
    this.pages.delete(page);
    for (const d of this.databases.values()) for (const c of d.connections) if (c.page === page) c.close();
    for (const c of this.channels) if (c.belongsTo(page)) c.close();
    this.locks.drop(page);
  }
  /** LocalStorage as one page sees it: the other tabs are told what it writes. */
  storageOf(page: Page): object {
    const all = this.localStorage;
    const tell = (key: string) => {
      for (const p of this.pages)
        if (p !== page)
          void p
            .track(turn)
            .then(() => p.emit(() => p.window.dispatchEvent(Object.assign(new Event('storage'), { key })), {}));
    };
    return {
      getItem: (key: string) => all.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (all.get(key) === value) return;
        all.set(key, value);
        tell(key);
      },
      removeItem: (key: string) => void (all.delete(key) && tell(key)),
    };
  }
  async fetch(page: Page, url: string, init?: { body?: string }): Promise<Response> {
    return page.track(async () => {
      await turn();
      const fault = this.online ? await this.network?.(new URL(url).pathname, init?.body) : 'request';
      if (fault === 'request') throw new TypeError('network');
      if (page.closed) return never();
      // (the Worker's code runs outside the page)
      const res = await context.run(undefined, () => this.lab.account.answer(this.name, url, init?.body));
      await turn();
      if (fault === 'answer') throw new TypeError('network');
      return page.closed ? never() : res;
    });
  }
}

export class Lab {
  /** the right time */
  now = 1_800_000_000_000;
  readonly random: Rng;
  readonly account: Account;
  readonly devices: Device[] = [];
  private timers = 0;
  constructor(seed = 'lab') {
    this.random = new Rng(seed);
    this.account = new Account(this);
  }
  /** A new device with the app open; with `consents`, synchronisation is turned on and has run once. */
  async device(consents: Consents | null = EVERYTHING, skew = 0): Promise<Page> {
    const device = new Device(this, String.fromCharCode(65 + this.devices.length));
    device.skew = skew;
    this.devices.push(device);
    const page = await device.open();
    if (consents) {
      await page.turnOn(consents);
      await page.sync();
    }
    return page;
  }
  /** Time passes while every page sleeps: no timer fires. */
  sleep(ms: number): void {
    this.now += ms;
  }
  /** Time passes, and the pages do what they had planned. More than `limit` timers are an error: a page that never rests. */
  async elapse(ms: number, limit = 1000): Promise<void> {
    const end = this.now + ms;
    for (let fired = 0; ; fired++) {
      const due = this.devices
        .flatMap((d) => [...d.pages])
        .flatMap((page) => [...page.timers].map(([id, timer]) => ({ page, id, timer })))
        .filter(({ timer }) => timer.at <= end)
        .sort((a, b) => a.timer.at - b.timer.at || a.id - b.id)[0];
      if (!due) break;
      if (fired >= limit) throw new Error(`more than ${limit} timers fired within ${ms / 1000} s`);
      const { page, id, timer } = due;
      this.now = Math.max(this.now, timer.at);
      if (timer.every === null) page.timers.delete(id);
      else timer.at = this.now + timer.every;
      await page.do(timer.run).catch((e: unknown) => {
        if (!(e instanceof PageClosed)) throw e;
      });
    }
    this.now = end;
  }
  plan(page: Page, f: () => void, ms: number | undefined, repeat: boolean): number {
    const id = ++this.timers;
    page.timers.set(id, { at: this.now + delay(ms), every: repeat ? Math.max(delay(ms), 4) : null, run: f });
    return id;
  }
}

// ------------------------------------------------------------------ what is replaced in the app

/** The session of the owner: here the device knows whether there is one. */
const signIn = (page: Page) => ({
  getAccessToken: () => Promise.resolve(page.device.signedIn ? 'token' : null),
  dropAccessToken: () => undefined,
  onSessionChange: (f: () => void) => {
    page.onSession.add(f);
    return () => page.onSession.delete(f);
  },
  // as in cloud/session.ts, with the modules of this page
  deleteDeviceData: () =>
    page.app.lock.withLock(async () => {
      if (await page.app.idb.hasDatabase()) await page.app.puzzles.detachPuzzles().catch(() => undefined);
      await page.app.idb.deleteDatabase();
    }),
});
/** Every favourite is an exercise of the published dataset. */
const resolveFavorites = (favs: FavRef[]) =>
  Promise.resolve({
    resolved: favs.map((fav) => ({
      fav,
      ref: {
        kind: 'corpus',
        exercise_id: fav.id,
        fingerprint: '00000000',
        generator_version: '1.0.0',
        dataset_version: '2.1.0',
        seed: null,
        category: fav.category,
        difficulty: 3,
      },
    })),
    unresolved: [],
  });

// ------------------------------------------------------------------ the globals of a page

Object.assign(globalThis, { __ALGEVIA_API_ORIGIN__: 'https://account', IDBKeyRange: KeyRange });
perPage('indexedDB', (p) => p.indexedDB);
perPage('localStorage', (p) => p.device.storageOf(p));
perPage('window', (p) => p.window);
perPage('document', (p) => p.document);
perPage('addEventListener', (p) => p.window.addEventListener.bind(p.window));
perPage('removeEventListener', (p) => p.window.removeEventListener.bind(p.window));
perPage('BroadcastChannel', () => Channel);
perPage('fetch', (p) => p.device.fetch.bind(p.device, p));
perPage('navigator', (p) => ({
  onLine: p.device.online,
  locks: {
    request: (name: string, a: { mode?: string } | (() => unknown), b?: () => unknown) =>
      typeof a === 'function'
        ? p.device.locks.request(p, name, 'exclusive', a)
        : p.device.locks.request(p, name, a.mode ?? 'exclusive', b!),
    query: () => p.device.locks.query(),
  },
}));
// (the test runner puts these back itself, so they are ordinary functions)
const timer =
  (real: typeof setTimeout | typeof setInterval, repeat: boolean) =>
  (f: () => void, ms?: number, ...rest: unknown[]) => {
    const p = here();
    return p ? p.device.lab.plan(p, f, ms, repeat) : real(f, ms, ...rest);
  };
const clear = (real: typeof clearTimeout) => (id: number) => {
  const p = here();
  if (p) p.timers.delete(id);
  else real(id);
};
Object.assign(globalThis, {
  setTimeout: timer(setTimeout, false),
  setInterval: timer(setInterval, true),
  clearTimeout: clear(clearTimeout),
  clearInterval: clear(clearInterval),
});

const [realNow, realRandom, realBytes] = [Date.now, Math.random, crypto.getRandomValues.bind(crypto)];
Date.now = () => here()?.device.now() ?? realNow();
Math.random = () => here()?.device.lab.random.next() ?? realRandom();
Object.defineProperty(crypto, 'getRandomValues', {
  configurable: true,
  value: (bytes: Uint8Array<ArrayBuffer>) => {
    const p = here();
    if (!p) return realBytes(bytes);
    for (let i = 0; i < bytes.length; i++) bytes[i] = p.device.lab.random.int(0, 255);
    return bytes;
  },
});
