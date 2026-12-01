// Public artifact safety audit for the static build (dist/). Explicit allowlist; fails on anything else.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { outputPath, shown } from './evidence.ts';
const DIST = 'dist';
const ALLOW = new Set(['.html', '.js', '.css', '.json', '.woff', '.woff2', '.svg', '.webmanifest', '.txt']);
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const files = walk(DIST);
const problems: string[] = [];
let total = 0;
let largest = { f: '', b: 0 };
for (const f of files) {
  const b = statSync(f).size;
  total += b;
  if (b > largest.b) largest = { f, b };
  const ext = extname(f).toLowerCase();
  const katexTtf = ext === '.ttf' && /KaTeX_[A-Za-z0-9_-]+\.ttf$/.test(f);
  if (!ALLOW.has(ext) && !katexTtf) problems.push(`not allowlisted: ${f}`);
  if (b > 50 * 1024 * 1024) problems.push(`file > 50 MB: ${f}`);
  if (/legacy-9999|library|private|backups|\.sqlite|\.db$|\.env|\.pem/i.test(f)) problems.push(`private path: ${f}`);
  if (['.html', '.js', '.css', '.json', '.txt', '.webmanifest'].includes(ext) && b < 5 * 1024 * 1024) {
    const s = readFileSync(f, 'utf8');
    for (const [re, why] of [
      [/[A-Za-z]:\\?(Users|Algevia)\\?/i, 'local Windows path'],
      [/@[a-z0-9-]+(\.[a-z0-9-]+)*\.(gov|mil)(\.[a-z]{2})?\b/i, 'government or organisational e-mail address'],
      [/(api[_-]?key|secret|password)\s*[:=]\s*["'][^"']{8,}/i, 'secret-like assignment'],
      [/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg\.com|cdnjs/i, 'external CDN reference'],
    ] as [RegExp, string][])
      if (re.test(s)) problems.push(`${why}: ${f}`);
  }
}
// The service worker installs only if every precached file exists (cache.addAll fails on any 404). Static hosts return
// 404 for missing files, while `vite preview` answers them with index.html — so check the list against dist/ directly.
try {
  const pre = JSON.parse(readFileSync(join(DIST, 'precache-manifest.json'), 'utf8')) as { files: string[] };
  const seen = new Set<string>();
  for (const f of pre.files) {
    if (seen.has(f)) problems.push(`precache entry listed twice: ${f}`);
    seen.add(f);
    if (f !== './' && !files.includes(join(DIST, f))) problems.push(`precache entry missing from dist: ${f}`);
  }
} catch (e) {
  problems.push(`precache-manifest.json unreadable: ${(e as Error).message}`);
}
const report = {
  date: new Date().toISOString(),
  files: files.length,
  totalBytes: total,
  totalMB: +(total / 1048576).toFixed(1),
  largest: { file: largest.f, bytes: largest.b },
  problems,
  passed: problems.length === 0,
};
// reports/local/latest/data/ (git-ignored); ALGEVIA_EVIDENCE=1: the tracked reports/data/ (AUD-018)
const reportFile = outputPath('data/public-artifact-audit.json');
writeFileSync(reportFile, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ...report, problems: problems.slice(0, 20) }, null, 1));
console.log(`report written to ${shown(reportFile)}`);
process.exit(report.passed ? 0 : 1);
