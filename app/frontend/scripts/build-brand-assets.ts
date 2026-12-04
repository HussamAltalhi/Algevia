// AUD-028: raster brand assets derived from the one brand mark, public/icon.svg (white "A" and "+" on emerald).
// Writes into public/: PWA icons (192/512, "any" with transparent corners; "maskable" full-bleed, the mark inside the
// 80 % safe circle), the Apple touch icon (180, opaque: iOS fills transparency with black and rounds the corners
// itself) and the social preview image (1200 × 630). Rendered by the browser the E2E tests use (Edge locally,
// Chromium in CI); fonts are the self-hosted Fontsource files, embedded, so nothing is fetched. Run on purpose only:
//   node scripts/build-brand-assets.ts
// and commit the PNGs (the build copies public/ as is; CI does not regenerate them).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const FRONT = resolve(import.meta.dirname, '..');
const PUBLIC = resolve(FRONT, 'public');
const svg = readFileSync(resolve(PUBLIC, 'icon.svg'), 'utf8');
// the mark's shapes, without its rounded background
const glyph = [...svg.matchAll(/<path[^>]*\/>/g)].map((m) => m[0]).join('');
const EMERALD = /fill="(#[0-9a-f]{6})"/i.exec(svg)![1];

// scale < 1 shrinks the mark about the centre: in the maskable icons the tip of the "+" (about 41 % of the size from
// the centre at full scale) must stay inside the 40 % safe circle that every mask shape keeps
const square = (size: number, rounded: boolean, scale = 1) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">` +
  `<rect width="64" height="64" ${rounded ? 'rx="14"' : ''} fill="${EMERALD}"/>` +
  `<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${glyph}</g></svg>`;

const font = (pkg: string, file: string) =>
  `data:font/woff;base64,${readFileSync(resolve(FRONT, `node_modules/@fontsource/${pkg}/files/${file}`)).toString('base64')}`;

const ogHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Inter;font-weight:400;src:url(${font('inter', 'inter-latin-400-normal.woff')})}
@font-face{font-family:Inter;font-weight:800;src:url(${font('inter', 'inter-latin-800-normal.woff')})}
@font-face{font-family:Baloo;font-weight:400;src:url(${font('baloo-bhaijaan-2', 'baloo-bhaijaan-2-arabic-400-normal.woff')})}
@font-face{font-family:Baloo;font-weight:800;src:url(${font('baloo-bhaijaan-2', 'baloo-bhaijaan-2-arabic-800-normal.woff')})}
html,body{margin:0;width:1200px;height:630px;background:#f0fdf4;overflow:hidden}
.wrap{display:flex;align-items:center;gap:72px;height:600px;padding:0 96px;box-sizing:border-box}
.bar{height:30px;background:${EMERALD}}
h1{margin:0;font:800 120px/1 Inter;color:#064e3b;letter-spacing:-2px}
.ar{margin:8px 0 0;font:800 104px/1.25 Baloo;color:${EMERALD}}
.tag{margin:28px 0 0;font:400 34px/1.4 Inter;color:#334155}
.tag-ar{margin:4px 0 0;font:400 36px/1.4 Baloo;color:#334155}
</style></head><body><div class="wrap">${square(300, true)}<div>
<h1>Algevia</h1><p class="ar" dir="rtl" lang="ar">ألجيفيا</p>
<p class="tag">Generate · Solve · Practice · Master</p>
<p class="tag-ar" dir="rtl" lang="ar">وَلِّد · حُلّ · تدرّب · أتقِن</p>
</div></div><div class="bar"></div></body></html>`;

const jobs: { file: string; w: number; h: number; html: string; transparent: boolean }[] = [
  ...[192, 512].map((s) => ({ file: `icon-${s}.png`, w: s, h: s, html: square(s, true), transparent: true })),
  ...[192, 512].map((s) => ({
    file: `icon-maskable-${s}.png`,
    w: s,
    h: s,
    html: square(s, false, 0.88),
    transparent: false,
  })),
  { file: 'apple-touch-icon.png', w: 180, h: 180, html: square(180, false), transparent: false },
  { file: 'og-image.png', w: 1200, h: 630, html: ogHtml, transparent: false },
];

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL === 'chromium' ? undefined : (process.env.PLAYWRIGHT_CHANNEL ?? 'msedge'),
});
try {
  for (const j of jobs) {
    const page = await browser.newPage({ viewport: { width: j.w, height: j.h }, deviceScaleFactor: 1 });
    const doc = j.html.startsWith('<!doctype') ? j.html : `<!doctype html><body style="margin:0">${j.html}</body>`;
    await page.setContent(doc);
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot({ omitBackground: j.transparent, clip: { x: 0, y: 0, width: j.w, height: j.h } });
    writeFileSync(resolve(PUBLIC, j.file), png);
    console.log(`${j.file} ${j.w}×${j.h} ${png.length} bytes`);
    await page.close();
  }
} finally {
  await browser.close();
}
