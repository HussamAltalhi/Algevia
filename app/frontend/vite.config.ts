import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';

// GitHub Pages project sites are served from /<repo>/. Override with ALGEVIA_BASE (e.g. "/" for a user site).
const base = process.env.ALGEVIA_BASE ?? './';

/** Emit precache-manifest.json listing built app-shell assets (data and fonts are cached on demand).
 * `enforce: 'post'` is required: Vite's CSS plugin deletes the empty JS stubs of CSS-only chunks (e.g. Fontsource
 * `arabic-400-*.js`) in its own generateBundle hook. Listing the bundle before that deletion put 76 non-existent files
 * in the precache list, so `cache.addAll` failed on GitHub Pages (404) and the service worker never installed. */
function precacheManifest(): Plugin {
  return {
    name: 'algevia-precache-manifest',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !/\.(woff2?|ttf|map)$/.test(f) && f !== 'index.html');
      const version = createHash('sha256').update(files.sort().join('|')).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify({ version, files: ['./', 'index.html', ...files] }),
      });
    },
  };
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

export default defineConfig({
  base,
  plugins: [react(), precacheManifest(), cspMeta(), siteUrl()],
  // a constant: in a default build every `if (API_ORIGIN)` branch, and the cloud module it imports, is removed
  define: { __ALGEVIA_API_ORIGIN__: JSON.stringify(API_ORIGIN) },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 900 },
  worker: { format: 'es' },
  server: { port: 5173, strictPort: false },
  preview: { port: 4173 },
});
