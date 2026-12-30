// Smoke-checks a deployed (or locally previewed) Algevia static site over HTTP. Read-only; writes nothing.
// Usage: node scripts/verify-deployment.mjs <site-url> [--all-chunks] [--shell <version>]
//   e.g. node scripts/verify-deployment.mjs https://<user>.github.io/Algevia/
//        node scripts/verify-deployment.mjs http://127.0.0.1:4173/
// Checks: start page, service worker and file list are one release (with --shell: that one), index.html (CSP, root
// element, asset URLs inside the base path), every precached shell file,
// service worker, web manifest, root + category dataset manifests (counts vs targets, total 51,000),
// one chunk per category (or every chunk with --all-chunks) against its SHA-256 and record count,
// crossword dictionaries, the index of the Learning Center and its files (one per domain, or every one) against their
// digests. Exit code 0 = all checks passed.
import { createHash } from 'node:crypto';

const arg = process.argv[2];
const ALL_CHUNKS = process.argv.includes('--all-chunks');
const SHELL = process.argv[process.argv.indexOf('--shell') + 1 || Infinity];
if (!arg) {
  console.error('usage: node scripts/verify-deployment.mjs <site-url> [--all-chunks] [--shell <version>]');
  process.exit(2);
}
const base = new URL(arg.endsWith('/') ? arg : `${arg}/`);
const EXPECTED_TOTAL = 51000;
const failures = [];
const checks = [];
const ok = (name, detail = '') => checks.push({ name, ok: true, detail });
const fail = (name, detail = '') => {
  checks.push({ name, ok: false, detail });
  failures.push(`${name}${detail ? `: ${detail}` : ''}`);
};

async function get(path, { attempts = 2, binary = false } = {}) {
  const url = new URL(path, base);
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { cache: 'no-store', redirect: 'follow' });
      if (res.ok) {
        const body = binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
        return { status: res.status, type: res.headers.get('content-type') ?? '', body, url: url.href };
      }
      last = `HTTP ${res.status}`;
    } catch (e) {
      last = String(e?.message ?? e);
    }
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  return { status: 0, error: last, url: url.href };
}

async function pool(items, size, fn) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

// 0. One release. For ten minutes after a deployment GitHub Pages may still answer with files of the release before,
// whatever a request says (max-age=600). The three files that name the others are read until they fit together.
let index, sw, pre;
const problem = () => {
  const build = JSON.parse(/^const BUILD = (.*);$/m.exec(sw.body ?? '')?.[1] ?? '{}');
  const { version, files = [] } = JSON.parse(pre.body ?? '{}');
  const foreign = (index.body?.match(/assets\/[^"']+/g) ?? []).filter((f) => !files.includes(f));
  if (SHELL && version !== SHELL) return `the server delivers ${version}, not ${SHELL}`;
  if (JSON.stringify(build.files) !== JSON.stringify(files)) return 'sw.js and precache-manifest.json differ';
  return foreign.length ? `index.html names ${foreign.join(', ')}` : '';
};
for (let round = 0; round < 36; round++) {
  if (round) await new Promise((r) => setTimeout(r, 20_000));
  // index.html is retried longer because a fresh Pages deployment can take a moment to propagate
  [index, sw, pre] = await Promise.all([
    get('index.html', { attempts: 8 }),
    get('sw.js'),
    get('precache-manifest.json'),
  ]);
  if (!index.body || !problem()) break;
  if (!round) console.error(`Not one release yet (${problem()}). Waiting, 12 minutes at most.`);
}

// 1. index.html
if (!index.body) {
  fail('index.html reachable', index.error);
  console.log(JSON.stringify({ site: base.href, passed: false, failures }, null, 1));
  process.exit(1);
} else {
  ok('index.html reachable', index.url);
  if (problem()) fail('start page, service worker and file list are one release', problem());
  else ok('start page, service worker and file list are one release', JSON.parse(pre.body).version);
  if (/<meta http-equiv="Content-Security-Policy"/.test(index.body)) ok('CSP meta present');
  else fail('CSP meta present');
  if (/id="root"/.test(index.body)) ok('React root element present');
  else fail('React root element present');
  const refs = [...index.body.matchAll(/(?:src|href)="([^"#]+)"/g)]
    .map((m) => m[1])
    .filter((u) => !/^(https?:|data:|mailto:)/.test(u));
  const external = [...index.body.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]);
  if (external.length) fail('no external script/style references', external.join(', '));
  else ok('no external script/style references');
  const outside = refs.filter((u) => u.startsWith('/') && !u.startsWith(base.pathname));
  if (outside.length) fail('asset URLs inside base path', `${base.pathname} vs ${outside.join(', ')}`);
  else ok('asset URLs inside base path', `${refs.length} references, base ${base.pathname}`);
  const missing = (await pool(refs, 8, async (u) => ({ u, r: await get(u) }))).filter((x) => !x.r.body);
  if (missing.length) fail('index.html references load', missing.map((x) => x.u).join(', '));
  else ok('index.html references load');
}

// 2. Service worker and app shell precache list.
if (sw.body && /javascript/.test(sw.type)) ok('service worker served as JavaScript');
else fail('service worker served as JavaScript', sw.error ?? sw.type);
const wm = await get('manifest.webmanifest');
if (wm.body) ok('web app manifest reachable');
else fail('web app manifest reachable', wm.error);
// AUD-028: every manifest icon, the Apple touch icon and the link-preview image load as images; on the live site the
// preview image URL is absolute (social sites ignore relative ones)
if (wm.body) {
  const icons = (JSON.parse(wm.body).icons ?? []).map((i) => i.src);
  const brand = [...icons, 'apple-touch-icon.png', 'og-image.png'];
  const bad = [];
  for (const p of brand) {
    const r = await get(p, { binary: true });
    const png = r.body && r.body.subarray(1, 4).toString() === 'PNG';
    const svg = r.body && /<svg[\s>]/.test(r.body.toString('utf8', 0, 200));
    if (!(png || svg)) bad.push(`${p} (${r.error ?? 'not an image'})`);
  }
  const og = /<meta property="og:image" content="([^"]+)"/.exec(index.body ?? '')?.[1] ?? '';
  const ogAbsolute = /^https?:\/\//.test(og) || /^https?:\/\/(localhost|127\.0\.0\.1)/.test(base.href);
  if (!bad.length && ogAbsolute) ok('brand icons and link-preview image', `${brand.length} images; og:image ${og}`);
  else
    fail('brand icons and link-preview image', [...bad, ogAbsolute ? '' : `og:image not absolute: ${og}`].join('; '));
}
if (!pre.body) fail('precache-manifest.json reachable', pre.error);
else {
  const { version, files } = JSON.parse(pre.body);
  const bad = (await pool(files, 8, async (f) => ({ f, r: await get(f) }))).filter((x) => !x.r.body);
  if (bad.length)
    fail(
      'every precached shell file loads',
      bad
        .map((x) => x.f)
        .slice(0, 10)
        .join(', '),
    );
  else ok('every precached shell file loads', `${files.length} files, shell version ${version}`);
}

// 3. Datasets: manifests, counts, checksums.
const rootManifest = await get('data/manifest.json');
if (!rootManifest.body) fail('data/manifest.json reachable', rootManifest.error);
else {
  const root = JSON.parse(rootManifest.body);
  const total = root.categories.reduce((s, c) => s + c.count, 0);
  const targets = root.categories.reduce((s, c) => s + c.target, 0);
  if (root.categories.length === 15) ok('15 tracked categories');
  else fail('15 tracked categories', String(root.categories.length));
  if (total === EXPECTED_TOTAL && targets === EXPECTED_TOTAL) ok('corpus total equals approved target', String(total));
  else fail('corpus total equals approved target', `count ${total}, target ${targets}, expected ${EXPECTED_TOTAL}`);
  let chunksChecked = 0;
  for (const c of root.categories) {
    const mr = await get(`data/${c.manifest}`);
    if (!mr.body) {
      fail(`${c.id} manifest reachable`, mr.error);
      continue;
    }
    const m = JSON.parse(mr.body);
    const sum = m.files.reduce((s, f) => s + f.count, 0);
    if (m.exerciseCount !== c.target || sum !== m.exerciseCount)
      fail(`${c.id} counts`, `manifest ${m.exerciseCount}, chunks ${sum}, target ${c.target}`);
    const dir = c.manifest.replace(/manifest\.json$/, '');
    const files = ALL_CHUNKS ? m.files : m.files.slice(0, 1);
    const results = await pool(files, 6, async (f) => ({ f, r: await get(`data/${dir}${f.path}`, { binary: true }) }));
    for (const { f, r } of results) {
      chunksChecked++;
      if (!r.body) {
        fail(`${c.id} ${f.path} reachable`, r.error);
        continue;
      }
      const sha = createHash('sha256').update(r.body).digest('hex');
      if (sha !== f.sha256) fail(`${c.id} ${f.path} sha256`, `${sha} != ${f.sha256}`);
      else {
        const recs = JSON.parse(r.body.toString('utf8'));
        const n = Array.isArray(recs) ? recs.length : (recs.exercises ?? recs.items ?? []).length;
        if (n !== f.count) fail(`${c.id} ${f.path} record count`, `${n} != ${f.count}`);
      }
    }
  }
  ok('dataset chunks verified against manifest checksums', `${chunksChecked} chunk(s)`);
}

// 3b. Extra datasets beside the baseline, each with its own root manifest: the mathematics extension 3.0.0 (Algevia 3.0
// Release C, D-65) and the Computer Science dataset 1.0.0 (Release D, D-66, a domain of its own).
const EXTRA = [
  {
    label: 'extension',
    path: 'mathematics-ext/manifest.json',
    kind: 'extension',
    categories: 6,
    total: 10500,
    version: '3.0.0',
  },
  { label: 'computer science', path: 'cs/manifest.json', kind: 'domain', categories: 9, total: 9000, version: '1.0.0' },
  // Algevia 3.1 Release J (D-72): the second mathematics extension, answers as answer forms
  {
    label: 'extension 3.1',
    path: 'mathematics-31/manifest.json',
    kind: 'extension',
    categories: 3,
    total: 6000,
    version: '3.1.0',
  },
  // Algevia 3.5 Release O (D-77): the third mathematics extension, answers as answer forms
  {
    label: 'extension 3.2',
    path: 'mathematics-32/manifest.json',
    kind: 'extension',
    categories: 13,
    total: 32500,
    version: '3.2.0',
  },
  // Algevia 3.1 Release K (D-73): the second Computer Science dataset
  {
    label: 'computer science 1.1',
    path: 'cs-11/manifest.json',
    kind: 'domain',
    categories: 7,
    total: 7000,
    version: '1.1.0',
  },
  // Algevia 3.5 Release P (D-78): the third Computer Science dataset, the formats of Release P
  {
    label: 'computer science 1.2',
    path: 'cs-12/manifest.json',
    kind: 'domain',
    categories: 13,
    total: 13000,
    version: '1.2.0',
  },
];
for (const X of EXTRA) {
  const rm = await get(`data/${X.path}`);
  if (!rm.body) {
    fail(`data/${X.path} reachable`, rm.error);
    continue;
  }
  const ext = JSON.parse(rm.body);
  const total = ext.categories.reduce((s, c) => s + c.count, 0);
  if (ext.kind === X.kind && ext.datasetVersion === X.version && (X.kind !== 'extension' || ext.baseline === '2.1.0'))
    ok(`${X.label} dataset declared`, `${ext.datasetId} ${ext.datasetVersion} (${ext.kind})`);
  else fail(`${X.label} dataset declared`, `${ext.kind} ${ext.datasetVersion} ${ext.baseline}`);
  if (ext.categories.length === X.categories && total === X.total)
    ok(`${X.label} categories and total`, `${ext.categories.length} categories, ${total}`);
  else fail(`${X.label} categories and total`, `${ext.categories.length} categories, ${total}`);
  let extChunks = 0;
  for (const c of ext.categories) {
    const mr = await get(`data/${c.manifest}`);
    if (!mr.body) {
      fail(`${c.id} manifest reachable`, mr.error);
      continue;
    }
    const m = JSON.parse(mr.body);
    if (!String(m.validation?.sympy).startsWith('passed')) fail(`${c.id} SymPy stamp`, String(m.validation?.sympy));
    const dir = c.manifest.replace(/manifest\.json$/, '');
    const files = ALL_CHUNKS ? m.files : m.files.slice(0, 1);
    const results = await pool(files, 6, async (f) => ({ f, r: await get(`data/${dir}${f.path}`, { binary: true }) }));
    for (const { f, r } of results) {
      extChunks++;
      if (!r.body) fail(`${c.id} ${f.path} reachable`, r.error);
      else if (createHash('sha256').update(r.body).digest('hex') !== f.sha256) fail(`${c.id} ${f.path} sha256`);
    }
  }
  ok(`${X.label} chunks verified against manifest checksums`, `${extChunks} chunk(s)`);
}
for (const lang of ['ar', 'en']) {
  const d = await get(`data/dictionaries/${lang}.json`);
  const app = await get(`data/dictionaries/app/${lang}-3.json`); // the compact copy the app loads (D-88)
  if (d.body && app.body && [d, app].every((x) => JSON.parse(x.body).entries?.length > 0))
    ok(`crossword dictionary ${lang}`);
  else fail(`crossword dictionary ${lang}`, d.error ?? app.error ?? 'no entries');
}

{
  const r = await get('data/learn/manifest.json');
  const index = r.body ? JSON.parse(r.body) : null;
  if (index?.format !== 'algevia-learn') fail('Learning Center index', r.error ?? 'unknown format');
  else {
    const files = index.domains.flatMap((d) => {
      const lessons = d.subjects.flatMap((s) => s.topics.flatMap((t) => t.lessons));
      return [
        [`${d.id}/reference.json`, d.reference],
        ...(ALL_CHUNKS ? lessons : lessons.slice(0, 1)).map((l) => [`${d.id}/${l.id}.json`, l]),
      ];
    });
    const got = await pool(files, 6, async ([p, f]) => ({ p, f, r: await get(`data/learn/${p}`, { binary: true }) }));
    const bad = got.filter((x) => !x.r.body || !createHash('sha256').update(x.r.body).digest('hex').startsWith(x.f.h));
    if (bad.length) fail('Learning Center files', bad.map((x) => x.p).join(', '));
    else
      ok('Learning Center files verified against the index', `content ${index.contentVersion}, ${got.length} file(s)`);
  }
}

const summary = {
  site: base.href,
  date: new Date().toISOString(),
  passed: failures.length === 0,
  checks: checks.length,
  failures,
};
console.log(JSON.stringify(summary, null, 1));
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
process.exit(failures.length ? 1 : 0);
