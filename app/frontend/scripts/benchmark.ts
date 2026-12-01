// Measured generation + validation benchmarks (Node, single thread). Writes data/benchmark-node.json in
// reports/local/latest/ (git-ignored); ALGEVIA_EVIDENCE=1 refreshes the tracked reports/data/ copy (AUD-018).
import { writeFileSync } from 'node:fs';
import { outputPath, shown } from './evidence.ts';
import { generateBatch, byId } from '../src/engines/math/registry.ts';
import { generateSudoku } from '../src/engines/puzzles/sudoku.ts';
const out: Record<string, unknown>[] = [];
const sizes = [50, 100, 500, 1000, 5000];
for (const cat of ['C04', 'C13']) {
  for (const n of sizes) {
    const t0 = performance.now();
    const r = generateBatch({ categoryId: cat, difficulty: 'mixed', quantity: n, seed: `bench-${n}` });
    const t1 = performance.now();
    let ok = 0;
    for (const e of r.exercises) if (byId(cat).engine.verify(e).passed) ok++;
    const t2 = performance.now();
    const mem = process.memoryUsage().heapUsed;
    out.push({
      kind: 'math',
      category: cat,
      quantity: n,
      produced: r.produced,
      generationMsIncludingInlineValidation: Math.round(t1 - t0),
      revalidationMs: Math.round(t2 - t1),
      revalidated: ok,
      heapMB: Math.round(mem / 1048576),
    });
    console.log(out[out.length - 1]);
  }
}
for (const n of [50, 100, 500]) {
  const t0 = performance.now();
  let made = 0;
  for (let i = 0; i < n; i++) if (generateSudoku(9, 2, `bench-${i}`, 8)) made++;
  out.push({ kind: 'sudoku-9x9-L2', quantity: n, produced: made, generationMs: Math.round(performance.now() - t0) });
  console.log(out[out.length - 1]);
}
const file = outputPath('data/benchmark-node.json');
writeFileSync(
  file,
  JSON.stringify(
    {
      date: new Date().toISOString(),
      node: process.version,
      cpu: (await import('node:os')).cpus()[0].model,
      results: out,
    },
    null,
    1,
  ),
);
console.log(`benchmark written to ${shown(file)}`);
