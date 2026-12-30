import { defineConfig, type Plugin, type Rollup } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// GitHub Pages project sites are served from /<repo>/. Override with ALGEVIA_BASE (e.g. "/" for a user site).
const base = process.env.ALGEVIA_BASE ?? './';

/** Emit precache-manifest.json listing built app-shell assets (data and fonts are cached on demand).
 * `enforce: 'post'` is required: Vite's CSS plugin deletes the empty JS stubs of CSS-only chunks (e.g. Fontsource
 * `arabic-400-*.js`) in its own generateBundle hook. Listing the bundle before that deletion put 76 non-existent files
 * in the precache list, so `cache.addAll` failed on GitHub Pages (404) and the service worker never installed. */
function precacheManifest(): Plugin {
  let outDir = 'dist';
  let build: ShellBuild | undefined;
  return {
    name: 'algevia-precache-manifest',
    apply: 'build',
    enforce: 'post',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    transformIndexHtml(html) {
      // Release Z (D-89): of two start pages the service worker uses the newer one (public/sw.js)
      const built = `  <meta name="built" content="${Date.now()}" />`;
      // Release AA (D-90): behind the main script and the style sheet, so that all three load together: as long as a
      // browser waits for a script it loads nothing ahead in a page that carries its own content policy
      const tag = /\n *<script src="[^"]*first\.js"><\/script>/;
      const [first] = tag.exec(html) ?? [];
      if (!first) throw new Error('index.html does not load first.js');
      return html.replace(tag, '').replace('</head>', () => `${built}${first}\n  </head>`);
    },
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !/\.(woff2?|ttf|map)$/.test(f) && f !== 'index.html');
      // Release I (D-71): the current crossword/word-search dictionaries belong to the shell, so both puzzles work
      // offline from the first visit (they were fetched on demand and never stored: offline they failed once the
      // browser's HTTP cache had expired). Older dictionary versions are stored by the service worker when used.
      const dictionaries = currentDictionaryFiles();
      // Release T (D-83): the index of the Learning Center (titles, places and digests; lessons are stored when read or
      // when a subject area is downloaded). Its content is part of the version, because its name never changes.
      const learn = 'data/learn/manifest.json';
      // Release Z (D-89): the same for the dictionaries; the service worker compares all of them before it stores them
      const first = 'first.js'; // Release AA (D-90): language and theme before the first picture
      const sums = Object.fromEntries(
        [...dictionaries, learn, first].map((f) => [
          f,
          createHash('sha256')
            .update(readFileSync(fileURLToPath(new URL(`./public/${f}`, import.meta.url))))
            .digest('hex'),
        ]),
      );
      const version = createHash('sha256')
        .update([...files.sort(), ...Object.entries(sums).flat()].join('|'))
        .digest('hex')
        .slice(0, 12);
      build = { version, files: ['./', 'index.html', ...files, ...Object.keys(sums)], sums };
      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify({ version, files: build.files }),
      });
    },
    // Release I (D-71): a browser installs a new service worker only when sw.js itself changes byte for byte. sw.js
    // was the same file in every release, so a device kept the shell it first installed (offline it ran that old
    // version) and the update prompt never appeared. Stamping the shell version into sw.js makes every release a
    // service-worker update. `scripts/audit-public.ts` checks the stamp.
    closeBundle() {
      const sw = join(outDir, 'sw.js');
      if (build && existsSync(sw)) writeFileSync(sw, stampWorker(readFileSync(sw, 'utf8'), build));
    },
  };
}

/** What the service worker must know about the build it belongs to. */
export interface ShellBuild {
  version: string;
  files: string[];
  /** SHA-256 of the files that have the same name in every version, except the start page */
  sums: Record<string, string>;
}
/** Release Z (D-89): the worker carries its file list itself. A list in a file of its own could be one of another
 * release for some minutes. */
export function stampWorker(source: string, build: ShellBuild): string {
  const empty = /^const BUILD = .*$/m;
  if (!empty.test(source)) throw new Error('public/sw.js has no line "const BUILD = …"');
  return `// shell ${build.version}\n${source.replace(empty, () => `const BUILD = ${JSON.stringify(build)};`)}`;
}

/** Files of the newest dictionary version, as data paths relative to the site root (public/data/dictionaries). */
function currentDictionaryFiles(): string[] {
  const m = JSON.parse(
    readFileSync(fileURLToPath(new URL('./public/data/dictionaries/manifest.json', import.meta.url)), 'utf8'),
  ) as {
    dictionaries: { file: string; version: string }[];
  };
  const newest = m.dictionaries.map((d) => d.version).sort((a, b) => Number(b) - Number(a))[0];
  // Release Y (D-88): the compact copies, which are the files the app loads
  return m.dictionaries.filter((d) => d.version === newest).map((d) => `data/dictionaries/app/${d.file}`);
}

/** CL-003 (O-09): origin of the optional private Worker API. Absent — the default, and the Pages build today — means
 * no cloud code in the bundle and the CSP below unchanged; set, it must be one https origin (no path, no wildcard). */
export function apiOrigin(raw = process.env.ALGEVIA_API_ORIGIN ?? ''): string {
  if (raw === '') return '';
  let ok = /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/.test(raw);
  try {
    ok &&= new URL(raw).origin === raw;
  } catch {
    ok = false;
  }
  if (!ok)
    throw new Error(`ALGEVIA_API_ORIGIN must be an https origin without path, e.g. https://api.example.dev: ${raw}`);
  return raw;
}
const API_ORIGIN = apiOrigin();

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; " +
  `frame-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' blob:${API_ORIGIN ? ' ' + API_ORIGIN : ''}; object-src 'none'; base-uri 'self'`;
/** Strict CSP only for production builds (the dev server injects inline scripts). */
function cspMeta(): Plugin {
  return {
    name: 'algevia-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace(
        '<head>',
        `<head>
    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      ),
  };
}

/** AUD-028: link previews need absolute URLs. The Pages build passes the site URL (ALGEVIA_SITE_URL, from
 * actions/configure-pages); elsewhere (local builds, CI) the preview tags get relative URLs. */
function siteUrl(): Plugin {
  const raw = process.env.ALGEVIA_SITE_URL ?? '';
  const site = raw && !raw.endsWith('/') ? `${raw}/` : raw;
  if (site && !/^https:\/\/[^\s"<>]+\/$/.test(site)) throw new Error(`ALGEVIA_SITE_URL is not an https URL: ${raw}`);
  return { name: 'algevia-site-url', transformIndexHtml: (html) => html.replaceAll('%SITE%', site || './') };
}

/** What the start page needs beyond the main script is one file (D-90). Left to itself, Rollup makes many small files of the
 * modules that pages share and joins them by their size only: Home then loaded 26 files, a third of it drawing code and puzzle
 * generators that it never runs, and any new import dealt the files anew. The other pages take what they share from here. */
function divide(): Rollup.GetManualChunk {
  let graph: unknown;
  let main = new Set<string>();
  let home = new Set<string>();
  return (id, { getModuleIds, getModuleInfo }) => {
    if (graph !== getModuleInfo) {
      graph = getModuleInfo;
      const needs = (start: string) => {
        const all = new Set<string>();
        const open = [...getModuleIds()].filter((m) => m.replaceAll('\\', '/').endsWith(start));
        for (let m = open.pop(); m; m = open.pop())
          if (!all.has(m)) {
            all.add(m);
            open.push(...(getModuleInfo(m)?.importedIds ?? []));
          }
        return all;
      };
      main = needs('/index.html');
      home = needs('/src/ui/pages/Dashboard.tsx');
    }
    return main.has(id) ? 'index' : home.has(id) ? 'home' : undefined;
  };
}

export default defineConfig({
  base,
  plugins: [react(), precacheManifest(), cspMeta(), siteUrl()],
  // a constant: in a default build every `if (API_ORIGIN)` branch, and the cloud module it imports, is removed
  define: { __ALGEVIA_API_ORIGIN__: JSON.stringify(API_ORIGIN) },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    // of the other scripts the small ones join one that is loaded under similar conditions; the size counts before minifying
    rollupOptions: { output: { manualChunks: divide(), experimentalMinChunkSize: 12000 } },
  },
  worker: { format: 'es' },
  server: { port: 5173, strictPort: false },
  preview: { port: 4173 },
});
