// AUD-031 fixture, run only by tests/unit/hang-guard.test.ts. Three tests that each block their worker for 1.5 s
// and then finish: together they take longer than the fixture's 4 s hang limit, so they pass only if the guard
// measures each test on its own.
import { expect, it } from 'vitest';

const block = (ms: number) => {
  const end = Date.now() + ms;
  while (Date.now() < end);
};

for (const n of [1, 2, 3])
  it(`blocks for 1.5 s and finishes (${n})`, () => {
    block(1500);
    expect(n).toBeGreaterThan(0);
  });
