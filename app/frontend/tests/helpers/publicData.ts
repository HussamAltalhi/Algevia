// Test doubles for the browser APIs the dataset loader uses: fetch() served from app/frontend/public like the static
// site (query strings ignored, every request recorded) and a minimal in-memory Cache API.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const PUBLIC = resolve(import.meta.dirname, '../../public');
export const ORIGIN = 'http://localhost/';
export interface Requested {
  url: string;
  cache?: RequestCache;
}

const abs = (u: string | URL | Request) => new URL(u instanceof Request ? u.url : String(u), ORIGIN).href;

/** Install fetch() serving public/; `override(url)` may return other bytes for a request (e.g. a stale file). */
export function servePublicData(override?: (url: string) => Uint8Array | string | undefined): Requested[] {
  const log: Requested[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = abs(input);
    log.push({ url, cache: init?.cache });
    const file = new URL(url).pathname.replace(/^\//, '');
    const body = override?.(url) ?? readFileSync(join(PUBLIC, decodeURIComponent(file)));
    return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return log;
}

class MemoryCache {
  entries = new Map<string, { body: ArrayBuffer; headers: [string, string][] }>();
  async match(req: string | URL | Request, options?: CacheQueryOptions) {
    const path = (u: string) => u.split('?')[0];
    const same = options?.ignoreSearch ? [...this.entries.keys()].find((u) => path(u) === path(abs(req))) : abs(req);
    const e = same === undefined ? undefined : this.entries.get(same);
    return e ? new Response(e.body.slice(0), { headers: e.headers }) : undefined;
  }
  async put(req: string | URL | Request, res: Response) {
    this.entries.set(abs(req), { body: await res.arrayBuffer(), headers: [...res.headers] });
  }
  async add(req: string | URL | Request) {
    await this.put(req, await fetch(abs(req)));
  }
  /** all of them or none, as a browser does it */
  async addAll(list: string[]) {
    const all = await Promise.all(list.map(async (f) => [f, await fetch(abs(f))] as const));
    if (!all.every(([, res]) => res.ok)) throw new TypeError('Request failed');
    for (const [f, res] of all) await this.put(f, res);
  }
  async delete(req: string | URL | Request) {
    return this.entries.delete(abs(req));
  }
  async keys() {
    return [...this.entries.keys()].map((u) => new Request(u));
  }
}

/** Install an empty in-memory CacheStorage plus the `location` the loader resolves URLs against. */
export function installMemoryCaches() {
  const stores = new Map<string, MemoryCache>();
  const storage = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new MemoryCache());
      return stores.get(name)!;
    },
    async has(name: string) {
      return stores.has(name);
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
    async match(req: string | URL | Request, options?: MultiCacheQueryOptions) {
      for (const [name, cache] of stores)
        if (!options?.cacheName || options.cacheName === name) {
          const hit = await cache.match(req, options);
          if (hit) return hit;
        }
    },
  };
  Object.assign(globalThis, { caches: storage, location: new URL(ORIGIN) });
  return stores;
}
