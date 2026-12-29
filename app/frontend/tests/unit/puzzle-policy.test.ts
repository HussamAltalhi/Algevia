// Release Y (F08, brief §34 and §36, D-88): the table "What each type can do" in docs/PUZZLE_POLICY.md states what the code
// does: every puzzle type once, its editor and the proof behind it, staged hints, and what can be printed.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CUSTOM_KINDS, CUSTOM_PROOF, NO_EDITOR } from '../../src/engines/custom.ts';
import { PRINTABLE_KINDS, type LogicKind } from '../../src/engines/logic/common.ts';
import { steps, type HintPuzzle } from '../../src/engines/logic/hints.ts';
import { PUZZLE_KINDS } from '../../src/learning/types.ts';
import { make } from './support/logic-context.ts';

const text = readFileSync('../../docs/PUZZLE_POLICY.md', 'utf8');
const rows = [...text.matchAll(/^\| [^|]+ \| `(\w+)` \| ([^|]+) \| ([^|]+) \| ([^|]+) \| (yes|no) \|$/gm)].map(
  ([, kind, solutions, hints, editor, print]) => ({ kind, solutions, hints, editor, print }),
);
const WORDS = ['sudoku', 'crossword', 'wordsearch'];

describe('docs/PUZZLE_POLICY.md', () => {
  it('names every puzzle type once', () => {
    expect(rows.map((r) => r.kind).sort()).toEqual([...PUZZLE_KINDS].sort());
  });
  it('editor: the same proof, or the same reason why there is none', () => {
    const stated = Object.fromEntries(rows.map((r) => [r.kind, r.editor]));
    const real = { ...CUSTOM_PROOF, ...NO_EDITOR } as Record<string, string>;
    expect(stated).toEqual(
      Object.fromEntries(
        PUZZLE_KINDS.map((k) => [k, `${(CUSTOM_KINDS as string[]).includes(k) ? 'yes' : 'no'}: ${real[k]}`]),
      ),
    );
  });
  it('print: the types of the workbook', () => {
    const printable = rows.filter((r) => r.print === 'yes').map((r) => r.kind);
    expect(printable.sort()).toEqual([...WORDS, ...PRINTABLE_KINDS].sort());
  });
  it('staged hints: "where, why, value" stands exactly at the types with an explained step', () => {
    for (const r of rows.filter((x) => !WORDS.includes(x.kind))) {
      const p = make(r.kind as LogicKind, 1, 'policy');
      // arithmetic crosswords explain their steps in the play view itself (E2E: "every type that is solved by steps …")
      const explained = r.kind === 'arithcross' || Array.isArray(steps(p as HintPuzzle, []));
      expect(r.hints === 'where, why, value', r.kind).toBe(explained);
    }
  });
});
