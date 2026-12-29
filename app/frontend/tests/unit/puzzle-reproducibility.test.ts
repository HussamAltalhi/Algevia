// Release M (D-75): historical puzzle reproducibility. History rebuilds a logic puzzle, crossword or word search from
// its seed and accepts it only when the fingerprint matches the recorded one, so a generator that changes its output
// without a new version would silently make every earlier result impossible to reopen. These fingerprints were
// recorded from the released generators; a mismatch at the same version fails here.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateLogic } from '../../src/engines/logic/index.ts';
import { FIXTURE, goldenNow, type Golden } from './support/puzzle-golden.ts';

const recorded = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Golden[];

describe('historical puzzle reproducibility (D-75)', () => {
  it('every recorded case regenerates the same puzzle at the same generator version', () => {
    const now = new Map(goldenNow().map((g) => [g.case, g]));
    // 14 logic kinds × 5 levels, 4 crosswords, 4 word searches; Release Y: 3 kinds × 5 and 2 kinds × 2 languages × 5
    expect(recorded.length).toBe(78 + 15 + 20);
    for (const r of recorded) {
      const g = now.get(r.case);
      expect(g, r.case).toBeDefined();
      // a new generator version is allowed only together with a way to rebuild the old puzzles (as crosswords keep
      // the 2.0 candidate order); then the fixture is rewritten on purpose (support/puzzle-golden.ts --write)
      expect(g!.generatorVersion, `${r.case}: generator version changed`).toBe(r.generatorVersion);
      expect(g!.fingerprint, `${r.case}: same version, different puzzle`).toBe(r.fingerprint);
      expect(g!.id).toBe(r.id);
    }
  });

  it('a puzzle opened on the live site in Release F still has the id recorded then', () => {
    // docs/PROGRESS.md, Release F released: #/logic?k=kakuro&l=2&s=live1 showed KAK-L2-D419AC63
    expect(generateLogic('kakuro', 2, 'live1')?.id).toBe('KAK-L2-D419AC63');
  });
});
