import { CATEGORIES, generateBatch } from '../src/engines/math/registry.ts';
import type { Difficulty } from '../src/core/types.ts';
const t0 = Date.now();
for (const c of CATEGORIES) {
  const row: string[] = [];
  for (const L of [1, 2, 3, 4, 5] as Difficulty[]) {
    const r = generateBatch({ categoryId: c.id, difficulty: L, quantity: 30, seed: 'smoke' });
    row.push(`L${L}:${r.produced}/${r.attempts}a/${r.rejectedInvalid}i`);
    const bad = r.exercises.filter((e) => !e.verification.passed);
    if (bad.length) console.log('UNVERIFIED', c.id, bad[0].verification);
  }
  console.log(c.id.padEnd(6), row.join('  '));
}
const one = generateBatch({ categoryId: process.argv[2] ?? 'C06', difficulty: 5, quantity: 1, seed: 'x' }).exercises[0];
console.log(JSON.stringify(one, null, 1).slice(0, 2500));
console.log('ms', Date.now() - t0);
