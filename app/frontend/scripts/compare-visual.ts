// Compares two runs of the visual evidence tool (tests/visual/pages.visual.ts):
//   node scripts/compare-visual.ts <before> <after>
// Prints, for each language/theme/width, the median time until a page shows its heading and every page with sideways
// overflow, low contrast or a console error. Exits with 1 when the later run has a defect.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

interface Run {
  label: string;
  errors: string[];
  pages: Record<string, { headingMs: number; overflow: number; contrast: unknown[] }>;
}
const read = (dir: string) =>
  new Map(
    readdirSync(dir)
      .filter((f) => /^pages-.*\.json$/.test(f))
      .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Run)
      .map((r) => [r.label, r]),
  );
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

const [before, after] = process.argv.slice(2);
if (!before || !after) {
  console.error('usage: node scripts/compare-visual.ts <before> <after>');
  process.exit(2);
}
const a = read(before);
const b = read(after);
let defects = 0;
for (const [label, now] of b) {
  const old = a.get(label);
  const ms = (r?: Run) => (r ? `${median(Object.values(r.pages).map((p) => p.headingMs))} ms` : '—');
  console.log(`${label.padEnd(16)} pages ${Object.keys(now.pages).length}  heading ${ms(old)} -> ${ms(now)}`);
  for (const e of now.errors) console.log(`  console error: ${e}`);
  defects += now.errors.length;
  for (const [route, p] of Object.entries(now.pages))
    if (p.overflow > 0 || p.contrast.length) {
      defects++;
      console.log(`  ${route}: overflow ${p.overflow} px, low contrast ${JSON.stringify(p.contrast)}`);
    }
}
for (const label of a.keys())
  if (!b.has(label)) {
    defects++;
    console.log(`${label}: missing in the later run`);
  }
console.log(defects ? `${defects} defect(s)` : 'no defects');
process.exit(defects || !b.size ? 1 : 0);
