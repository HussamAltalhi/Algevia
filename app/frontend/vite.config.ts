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

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; " +
  "frame-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'self'";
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

export default defineConfig({
  base,
  plugins: [react(), precacheManifest(), cspMeta()],
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 900 },
  worker: { format: 'es' },
  server: { port: 5173, strictPort: false },
  preview: { port: 4173 },
});
