// Release Z: taking over from an older version. The service worker keeps the shell it uses, with or without a connection
// (until then a version that took over offline deleted every shell, and the app no longer opened).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { installMemoryCaches, PUBLIC } from '../helpers/publicData.ts';

type Event = { waitUntil: (p: Promise<unknown>) => void };
const source = readFileSync(join(PUBLIC, 'sw.js'), 'utf8');

/** Runs the activation of public/sw.js; `published`: the version the server has, null without a connection. */
async function activate(published: string | null) {
  const on: Record<string, (e: Event) => void> = {};
  const self = {
    addEventListener: (type: string, f: (e: Event) => void) => void (on[type] = f),
    clients: { claim: () => Promise.resolve() },
  };
  const fetch = () =>
    published === null
      ? Promise.reject(new TypeError('Failed to fetch'))
      : Promise.resolve(new Response(JSON.stringify({ version: published, files: [] })));
  vm.runInNewContext(source, { self, caches: globalThis.caches, fetch, Response, URL, location: globalThis.location });
  let done: Promise<unknown> | undefined;
  on.activate({ waitUntil: (p) => void (done = p) });
  await done;
}
let stores: ReturnType<typeof installMemoryCaches>;
const shell = async (version: string, complete = true) => {
  const c = await caches.open(`algevia-shell-${version}`);
  if (complete) await c.put('index.html', new Response(version));
};
const kept = () => [...stores.keys()].map((k) => k.replace('algevia-shell-', ''));

beforeEach(async () => {
  stores = installMemoryCaches();
  await caches.open('algevia-fonts');
  await caches.open('algevia-data-v2');
  await shell('old');
  await shell('new');
});

describe('service worker: activation', () => {
  it('removes the older shell and nothing else', async () => {
    await activate('new');
    expect(kept()).toEqual(['algevia-fonts', 'algevia-data-v2', 'new']);
  });
  it('without a connection it keeps the newest shell', async () => {
    await activate(null);
    expect(kept()).toEqual(['algevia-fonts', 'algevia-data-v2', 'new']);
  });
  it('a still newer version that is published but not stored here deletes nothing that is used', async () => {
    await activate('newer');
    expect(kept()).toEqual(['algevia-fonts', 'algevia-data-v2', 'new']);
  });
  it('a shell that is being installed, or whose installation broke off, is neither used nor removed', async () => {
    await shell('newer', false);
    await activate(null);
    expect(kept()).toEqual(['algevia-fonts', 'algevia-data-v2', 'new', 'newer']);
    await activate('newer');
    expect(kept()).toEqual(['algevia-fonts', 'algevia-data-v2', 'new', 'newer']);
  });
  it('a release that was taken back: the published shell is used although a later one is stored', async () => {
    await activate('old');
    expect(kept()).toEqual(['algevia-fonts', 'algevia-data-v2', 'old', 'new']);
  });
  it('without any complete shell nothing is deleted', async () => {
    for (const k of ['old', 'new']) stores.delete(`algevia-shell-${k}`);
    await shell('broken', false);
    await activate(null);
    expect(kept()).toEqual(['algevia-fonts', 'algevia-data-v2', 'broken']);
  });
});
