// Release Z: how a version is installed, takes over and opens (public/sw.js). A release is many files, and for some
// minutes after it a server or the browser may still answer with one of the release before: such a file never gets into a
// shell, and an old start page never replaces the stored one. In real browsers: tests/e2e/offline.spec.ts.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { installMemoryCaches, ORIGIN, PUBLIC } from '../helpers/publicData.ts';
import { stampWorker } from '../../vite.config.ts';

const source = readFileSync(join(PUBLIC, 'sw.js'), 'utf8');
const LESSONS = 'data/learn/manifest.json';
const STYLE = 'assets/index-SSSSSSSS.css'; // often the same in two versions
const page = (at: number, script: string) =>
  `<html><head><script src="./${script}"></script><link href="./${STYLE}"><meta name="built" content="${at}" /></head></html>`;

/** A release: its files, and what the build writes into its service worker. */
function release(version: string, at: number) {
  const script = `assets/index-${version}.js`;
  const files: Record<string, string> = {
    './': page(at, script),
    [script]: version,
    [STYLE]: 'p {}',
    [LESSONS]: `lessons of ${version}`,
  };
  const sums = { [LESSONS]: createHash('sha256').update(files[LESSONS]).digest('hex') };
  return { version, script, files, build: { version, files: ['./', 'index.html', script, STYLE, LESSONS], sums } };
}
const one = release('AAAAAAAA', 1000);
const two = release('BBBBBBBB', 2000);
type Release = typeof one;

type Answer = Response | undefined;
const text = (body: string, type = 'text/html', status = 200) =>
  new Response(body, { status, headers: { 'content-type': type } });
/** A server with the files of a release; `other` answers instead where it has something to say. */
const serves =
  (r: Release, other: (path: string) => Answer = () => undefined) =>
  (path: string): Answer =>
    other(path) ?? (r.files[path] === undefined ? text('not found', 'text/html', 404) : text(r.files[path]));

let asked: string[];
/** public/sw.js of a release. No answer of the server means that there is no connection. */
function worker(r: Release, server: (path: string) => Answer | Promise<Answer>, wait = globalThis.setTimeout) {
  type Fired = { waitUntil: (p: Promise<unknown>) => void; respondWith: (p: Promise<Response>) => void };
  const on: Record<string, (e: Fired) => void> = {};
  const self = {
    addEventListener: (type: string, f: (e: Fired) => void) => void (on[type] = f),
    clients: { claim: () => Promise.resolve() },
  };
  const fetch = async (input: string | { url: string }) => {
    const path = new URL(typeof input === 'string' ? input : input.url, ORIGIN).pathname.slice(1) || './';
    asked.push(path);
    const res = await server(path);
    if (!res) throw new TypeError('Failed to fetch');
    return res;
  };
  globalThis.fetch = fetch as unknown as typeof globalThis.fetch; // Cache.addAll
  const { caches, crypto, location } = globalThis;
  vm.runInNewContext(stampWorker(source, r.build), { self, caches, crypto, fetch, URL, location, setTimeout: wait });
  const fire = (type: string, event: object = {}) => {
    let done: Promise<unknown> | undefined;
    const keep = (p: Promise<unknown>) => void (done = p);
    on[type]({ ...event, waitUntil: keep, respondWith: keep });
    return done;
  };
  return {
    install: () => fire('install'),
    activate: () => fire('activate'),
    open: (address = ORIGIN) =>
      fire('fetch', { request: { method: 'GET', mode: 'navigate', url: address } }) as Promise<Response>,
  };
}

let stores: ReturnType<typeof installMemoryCaches>;
const kept = () => [...stores.keys()].filter((k) => k.startsWith('algevia-shell-')).map((k) => k.slice(14));
const stored = async (r: Release, file: string) =>
  (await (await caches.open(`algevia-shell-${r.version}`)).match(file))?.text();
const installed = async (r: Release) => {
  const w = worker(r, serves(r));
  await w.install();
  return w;
};

beforeEach(async () => {
  asked = [];
  stores = installMemoryCaches();
  await caches.open('algevia-fonts');
  await caches.open('algevia-data-v2');
});

describe('service worker: installation', () => {
  it('stores every file of its own version, the start page under both addresses', async () => {
    await installed(two);
    const shell = await caches.open('algevia-shell-BBBBBBBB');
    expect((await shell.keys()).map((k) => k.url.slice(ORIGIN.length)).sort()).toEqual(
      ['', two.script, STYLE, LESSONS, 'index.html'].sort(),
    );
    expect(await stored(two, './')).toBe(two.files['./']);
    expect(await stored(two, 'index.html')).toBe(two.files['./']);
    expect(await stored(two, LESSONS)).toBe('lessons of BBBBBBBB');
  });

  it.each([
    ['the start page of the version before', './', () => text(one.files['./'])],
    ['a page that is not ours', './', () => text('<html>Sign in to this network</html>')],
    ['an error instead of the start page', './', () => text(two.files['./'], 'text/html', 503)],
    ['the list of lessons of the version before', LESSONS, () => text(one.files[LESSONS])],
    ['a script that is missing', two.script, () => text('not found', 'text/html', 404)],
  ])('with %s it ends, and the version in use stays; later it succeeds', async (_, file, answer) => {
    await installed(one);
    const early = worker(
      two,
      serves(two, (path) => (path === file ? answer() : undefined)),
    );
    await expect(early.install()).rejects.toThrow();
    expect(await stored(two, 'index.html')).toBeUndefined();
    expect(await stored(one, 'index.html')).toBe(one.files['./']);
    await installed(two);
    expect(await stored(two, 'index.html')).toBe(two.files['./']);
  });

  it('checks the start page and the lists before it loads the scripts', async () => {
    const early = worker(
      two,
      serves(two, (path) => (path === './' ? text(one.files['./']) : undefined)),
    );
    await expect(early.install()).rejects.toThrow('./ does not belong to version BBBBBBBB');
    expect(asked).not.toContain(two.script);
  });

  it('the build writes the version and the files into the worker', () => {
    const stamped = stampWorker(source, two.build);
    expect(stamped.startsWith('// shell BBBBBBBB\n')).toBe(true);
    expect(JSON.parse(/^const BUILD = (.*);$/m.exec(stamped)![1])).toEqual(two.build);
    expect(() => stampWorker('self.x = 1;', two.build)).toThrow('BUILD');
  });
});

describe('service worker: taking over', () => {
  it('removes the older shell and nothing else, without asking the network', async () => {
    await installed(one);
    const w = await installed(two);
    asked = [];
    await w.activate();
    expect([...stores.keys()]).toEqual(['algevia-fonts', 'algevia-data-v2', 'algevia-shell-BBBBBBBB']);
    expect(asked).toEqual([]);
  });

  it('leaves a shell alone that was begun later: that version is being installed', async () => {
    await installed(one);
    const w = await installed(two);
    await caches.open('algevia-shell-CCCCCCCC');
    await w.activate();
    expect(kept()).toEqual(['BBBBBBBB', 'CCCCCCCC']);
  });

  it('removes nothing when its own shell is not there any more, and opens with another one', async () => {
    await installed(one);
    await caches.open('algevia-shell-00000000');
    const w = await installed(two);
    await caches.delete('algevia-shell-BBBBBBBB');
    await w.activate();
    expect(kept()).toEqual(['AAAAAAAA', '00000000']);
    expect(await (await worker(two, () => undefined).open()).text()).toBe(one.files['./']);
  });
});

describe('service worker: the start page', () => {
  /** What the app opens with when version two is in charge. */
  const opensWith = async (server: Parameters<typeof worker>[1], wait?: typeof setTimeout) => {
    await installed(two);
    return (await worker(two, server, wait).open()).text();
  };

  it('is the one of the server when that is as new or newer', async () => {
    const again = page(2000, two.script) + '<!-- from the server -->';
    expect(await opensWith(() => text(again))).toBe(again);
    const next = release('CCCCCCCC', 3000);
    expect(await opensWith(serves(next))).toBe(next.files['./']);
  });

  it.each([
    ['there is no connection', () => undefined],
    ['the answer is the start page of the version before', serves(one)],
    ['the answer is a page from before Release Z, which does not say when it was built', () => text('<html></html>')],
    ['the server fails', () => text('<html>unavailable</html>', 'text/html', 503)],
  ])('is the stored one when %s', async (_, server) => {
    expect(await opensWith(server)).toBe(two.files['./']);
  });

  it('is the stored one when no answer comes within four seconds', async () => {
    let limit = 0;
    const soon = ((f: (x: unknown) => void, ms: number, x: unknown) => {
      limit = ms;
      f(x);
    }) as unknown as typeof setTimeout;
    expect(await opensWith(() => new Promise(() => undefined), soon)).toBe(two.files['./']);
    expect(limit).toBe(4000);
  });

  it('is the one of the version in charge while a newer one waits, and before it', async () => {
    const w = await installed(one);
    await installed(two);
    const offline = worker(one, () => undefined);
    expect(await (await offline.open()).text()).toBe(one.files['./']);
    expect(await (await worker(two, () => undefined).open()).text()).toBe(two.files['./']);
    await w.activate();
    expect(kept()).toEqual(['AAAAAAAA', 'BBBBBBBB']);
  });

  it('does not stand in the way of another file or of a redirect', async () => {
    expect(await opensWith(() => text('licences', 'text/plain'))).toBe('licences');
    const redirect = Object.assign(Object.create(null) as Response, { status: 0, headers: new Headers() });
    await installed(two);
    expect(await worker(two, () => redirect).open()).toBe(redirect);
  });

  it('without a stored one it is whatever the server says', async () => {
    expect(await (await worker(two, serves(one)).open()).text()).toBe(one.files['./']);
    await expect(worker(two, () => undefined).open()).rejects.toThrow('Failed to fetch');
  });
});
