// Release G (D-69): logic puzzles in the PDF workbook. The renderer works in "units" (one cell = one unit); logicDims
// is its contract — every line, box and character of a board must stay inside logicDims(p) × u — so the page layout
// (logicArrangement) can place boards without overlap. Checked here for every kind and level, puzzle and answer key.
import { PDFDocument, type PDFPage } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  PRINTABLE_KINDS as LOGIC_KINDS,
  generateLogic,
  type PrintableKind as LogicKind,
  type PrintableLogic,
} from '../../src/engines/logic/index.ts';
import { numberedLine, sanLine } from '../../src/engines/logic/chess-board.ts';
import type { Difficulty } from '../../src/core/types.ts';
import { normalizeWord } from '../../src/engines/puzzles/wordsearch.ts';
import { translate } from '../../src/i18n/strings.ts';
import { checkCustom } from '../../src/engines/custom.ts';
import {
  GAP_PT,
  KEY_CELL,
  LABEL_PT,
  MIN_CELL_PT,
  MIN_KEY_CELL_PT,
  contentBox,
  type WorkbookOptions,
} from '../../src/pdf/layout.ts';
import { newSectionDims } from '../../src/pdf/logic-y.ts';
import { logicLayoutFits, logicPerPage } from '../../src/pdf/workbook.ts';
import {
  LOGIC_PER_PAGE,
  MIN_CLUE_PT,
  drawLogic,
  logicArrangement,
  logicDims,
  logicKeyMinUnit,
  type LogicDrawOptions,
  type TextInk,
} from '../../src/pdf/logic.ts';
import { make } from './support/logic-context.ts';

type Box = { x0: number; y0: number; x1: number; y1: number };
const LEVELS = [1, 2, 3, 4, 5] as Difficulty[];

/** A page and an ink that record the extent of everything drawn. */
async function recorder() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  const ext: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = (x: number, y: number) => {
    ext.x0 = Math.min(ext.x0, x);
    ext.x1 = Math.max(ext.x1, x);
    ext.y0 = Math.min(ext.y0, y);
    ext.y1 = Math.max(ext.y1, y);
  };
  const rect = page.drawRectangle.bind(page);
  const line = page.drawLine.bind(page);
  page.drawRectangle = (o) => {
    add(o!.x!, o!.y!);
    add(o!.x! + o!.width!, o!.y! + o!.height!);
    rect(o);
  };
  page.drawLine = (o) => {
    add(o.start.x, o.start.y);
    add(o.end.x, o.end.y);
    line(o);
  };
  let colours = 0;
  // glyph boxes: width 0.55 em per character, from the baseline down 0.2 em to up 0.8 em
  const width = (s: string, size: number) => [...s].length * size * 0.55;
  const ink: TextInk = {
    width,
    draw: (_p, s, x, y, size, _b, _r, color) => {
      if (color) colours++;
      add(x, y - size * 0.2);
      add(x + width(s, size), y + size * 0.8);
      return width(s, size);
    },
    centered: (_p, s, cx, y, size) => {
      add(cx - width(s, size) / 2, y - size * 0.2);
      add(cx + width(s, size) / 2, y + size * 0.8);
    },
  };
  return { page: page as PDFPage, ink, ext, colours: () => colours };
}

const opts = (inkSaving = false): LogicDrawOptions => ({
  gridLine: 0.8,
  inkSaving,
  language: 'en',
  magicLabel: (m) => `Magic sum ${m}`,
  t: (key, params) => translate('en', key, params),
});

describe('logic puzzles in PDF workbooks (Release G, D-69)', () => {
  for (const kind of LOGIC_KINDS)
    it(`${kind}: every board and answer key stays inside its logicDims box, all levels`, async () => {
      for (const level of LEVELS)
        for (const seed of ['a', 'b', 'c']) {
          const p = make(kind, level, `pdf/${seed}`, seed === 'b' ? 'ar' : 'en') as PrintableLogic | null;
          expect(p, `${kind} L${level} ${seed}`).not.toBeNull();
          for (const solution of [false, true]) {
            const d = logicDims(p!, solution);
            const r = await recorder();
            const u = 20;
            const x = 50;
            const yTop = 700;
            drawLogic(r.page, r.ink, p!, x, yTop, u, opts(), solution);
            // half a line width of tolerance for strokes on the outer edge
            const tol = 1;
            expect(r.ext.x0, `${p!.id} left`).toBeGreaterThanOrEqual(x - tol);
            expect(r.ext.x1, `${p!.id} right`).toBeLessThanOrEqual(x + d.w * u + tol);
            expect(r.ext.y1, `${p!.id} top`).toBeLessThanOrEqual(yTop + tol);
            expect(r.ext.y0, `${p!.id} bottom`).toBeGreaterThanOrEqual(yTop - d.h * u - tol);
          }
        }
    });

  it('the answer key prints the whole solution (more drawn than the puzzle)', async () => {
    // a logic-grid or number-search key leaves out the clues and the list, and the keys of chess, anagrams and
    // arithmetic crosswords leave out the board, the letters or the numbers to place: these are checked below
    for (const kind of LOGIC_KINDS.filter(
      (k) => !['logicgrid', 'numsearch', 'chess', 'anagram', 'arithcross'].includes(k),
    )) {
      const p = make(kind, 3, 'key') as PrintableLogic;
      const count = async (solution: boolean) => {
        const r = await recorder();
        // characters drawn plus filled cells (a nonogram key shades cells instead of printing digits)
        let n = 0;
        const draw = r.ink.draw;
        r.ink.draw = (...a) => {
          n++;
          return draw(...a);
        };
        const fill = r.page.drawRectangle.bind(r.page);
        r.page.drawRectangle = (o) => {
          if (o?.color) n++;
          fill(o);
        };
        const dot = r.page.drawCircle.bind(r.page); // a mine on the key
        r.page.drawCircle = (o) => {
          n++;
          dot(o);
        };
        drawLogic(r.page, r.ink, p, 0, 700, 20, opts(), solution);
        return n;
      };
      expect(await count(true), kind).toBeGreaterThan(await count(false));
    }
  });

  it('Release M (D-75): the logic-grid key names every placed item; the puzzle prints every clue', async () => {
    for (const level of LEVELS) {
      const p = generateLogic('logicgrid', level, 'key') as Extract<PrintableLogic, { kind: 'logicgrid' }>;
      const texts = async (solution: boolean) => {
        const r = await recorder();
        const seen: string[] = [];
        const draw = r.ink.draw;
        r.ink.draw = (...a) => {
          seen.push(a[1]);
          return draw(...a);
        };
        drawLogic(r.page, r.ink, p, 0, 700, 20, opts(), solution);
        return seen;
      };
      const key = await texts(true);
      p.cats.forEach((cat) =>
        cat.items.forEach((it) => expect(key, `${p.id} ${it}`).toContain(translate('en', `logic.lg.item.${it}`))),
      );
      expect(key.length).toBe(p.m * p.cats.length + p.m + p.cats.length + 1);
      const puzzle = await texts(false);
      for (let j = 1; j <= p.clues.length; j++) expect(puzzle, `${p.id} clue ${j}`).toContain(`${j}.`);
    }
  });

  it('Release M (D-75): the number-search key strikes every number; the puzzle lists them', async () => {
    const p = generateLogic('numsearch', 4, 'key') as Extract<PrintableLogic, { kind: 'numsearch' }>;
    const strokes = async (solution: boolean) => {
      const r = await recorder();
      let n = 0;
      const line = r.page.drawLine.bind(r.page);
      r.page.drawLine = (o) => {
        if ((o.thickness ?? 0) > 5) n++;
        line(o);
      };
      drawLogic(r.page, r.ink, p, 0, 700, 20, opts(), solution);
      return n;
    };
    expect(await strokes(true)).toBe(p.targets.length);
    expect(await strokes(false)).toBe(0);
    expect(logicDims(p, false).h).toBeGreaterThan(logicDims(p, true).h);
  });

  it('Release Y (D-88): the room planned for a section holds every puzzle of its kind and level', () => {
    // the size of one sample decided before, so a larger arithmetic crossword stopped the whole workbook
    for (const kind of ['arithcross', 'cryptogram', 'anagram', 'chess'] as const)
      for (const lang of ['en', 'ar'] as const)
        for (const level of [...LEVELS, 'mixed'] as const) {
          const room = newSectionDims(kind, level, lang);
          for (let s = 0; s < (kind === 'arithcross' ? 150 : 25); s++) {
            const p = make(kind, level === 'mixed' ? LEVELS[s % 5] : level, `room${s}`, lang) as PrintableLogic;
            const d = logicDims(p);
            expect(d.w, p.id).toBeLessThanOrEqual(room.w);
            expect(d.h, p.id).toBeLessThanOrEqual(room.h);
          }
        }
  });
  it('Release Y (D-88): puts fewer puzzles on a page when one of them would not be legible', () => {
    const o = {
      pageSize: 'A4',
      orientation: 'portrait',
      marginMm: 30,
      titleSize: 16,
      gridLine: 0.8,
      pageNumbers: true,
      answerKey: 'appended',
      keyLayout: 'full',
      language: 'en',
    } as WorkbookOptions;
    let fewer = 0;
    for (const level of LEVELS)
      for (const wanted of LOGIC_PER_PAGE) {
        const list = Array.from({ length: 12 }, (_, i) => make('arithcross', level, `page${i}`) as PrintableLogic);
        const n = logicPerPage(list, wanted, o);
        expect(n).toBeLessThanOrEqual(wanted);
        expect(logicLayoutFits(list, n, o) && logicLayoutFits(list, n, o, true), `L${level} ${wanted}`).toBe(true);
        if (n < wanted) fewer++;
      }
    expect(fewer).toBeGreaterThan(0);
  });
  it('Release Y (D-88): a word longer than the line of a cryptogram goes on in the next line', async () => {
    const r = checkCustom({
      kind: 'cryptogram',
      language: 'en',
      level: 1,
      text: 'a pneumonoultramicroscopicsilicovolcanoconiosis case',
    });
    const p = r.puzzle as Extract<PrintableLogic, { kind: 'cryptogram' }>;
    const { page, ink, ext } = await recorder();
    drawLogic(page, ink, p, 0, 700, 20, opts(), true);
    expect(ext.x1).toBeLessThanOrEqual(logicDims(p).w * 20 + 1);
    expect(ext.y0).toBeGreaterThanOrEqual(700 - logicDims(p).h * 20 - 1);
  });
  it('Release Y (D-88): the puzzle never prints the answer; the key prints all of it', async () => {
    const texts = async (p: PrintableLogic, solution: boolean) => {
      const r = await recorder();
      const seen: string[] = [];
      for (const how of ['draw', 'centered'] as const) {
        const f = r.ink[how] as ((...a: unknown[]) => void) | undefined;
        if (f)
          (r.ink as unknown as Record<string, unknown>)[how] = (...a: unknown[]) => {
            seen.push(a[1] as string);
            f(...a);
          };
      }
      drawLogic(r.page, r.ink, p, 0, 700, 20, opts(), solution);
      return seen;
    };
    for (const level of LEVELS)
      for (const lang of ['en', 'ar'] as const) {
        const chess = make('chess', level, `y${lang}`) as Extract<PrintableLogic, { kind: 'chess' }>;
        const line = sanLine(chess.fen, chess.line);
        expect((await texts(chess, true)).join(' ')).toBe(numberedLine(chess.fen, line));
        expect((await texts(chess, false)).filter((x) => line.includes(x))).toEqual([]);
        const ana = make('anagram', level, 'y', lang) as Extract<PrintableLogic, { kind: 'anagram' }>;
        const key = (await texts(ana, true)).join(' ');
        // the key prints the words as they are written (القرآن), the puzzle only letters without marks
        for (const w of ana.words) for (const x of w.accepted) expect(key).toContain(x);
        const open = (await texts(ana, false)).map((x) => normalizeWord(x, lang));
        for (const w of ana.words) expect(open).not.toContain(w.answer);
        const arc = make('arithcross', level, `y${lang}`) as Extract<PrintableLogic, { kind: 'arithcross' }>;
        const numbers = (xs: string[]) =>
          xs
            .filter((x) => /^\d+$/.test(x))
            .map(Number)
            .sort((a, b) => a - b);
        const all = arc.solution.filter(Boolean).sort((a, b) => a - b);
        // the puzzle lists the numbers to place under the board, so both print the same numbers, the key in their cells
        expect(numbers(await texts(arc, true))).toEqual(all);
        expect(numbers(await texts(arc, false))).toEqual(all);
        const cry = make('cryptogram', level, 'y', lang) as Extract<PrintableLogic, { kind: 'cryptogram' }>;
        const cells = cry.words.flat();
        expect((await texts(cry, true)).length).toBe(2 * cells.length);
        expect((await texts(cry, false)).length).toBe(cells.length + cells.filter((id) => cry.givens[id]).length);
      }
  });

  it('design 3 (D-90): a small key has no text below 5 points and still every answer; designs 1 and 2 are unchanged', async () => {
    let left = 0;
    for (const kind of LOGIC_KINDS)
      for (const level of [1, 3, 5] as Difficulty[]) {
        const p = make(kind, level, 'small', 'en') as PrintableLogic;
        const u = Math.max(MIN_KEY_CELL_PT * 0.75, logicKeyMinUnit(p), KEY_CELL.compact);
        const texts = async (readable: boolean, unit = u, solution = true) => {
          const r = await recorder();
          const out: { s: string; size: number }[] = [];
          const { draw, centered } = r.ink;
          r.ink.draw = (...a) => (out.push({ s: a[1], size: a[4] }), draw(...a));
          r.ink.centered = (...a) => (out.push({ s: a[1], size: a[4] }), centered(...a));
          drawLogic(r.page, r.ink, p, 0, 700, unit, { ...opts(), readable }, solution);
          return out;
        };
        const [before, now] = [await texts(false), await texts(true)];
        expect(Math.min(9, ...now.map((x) => x.size)), p.id).toBeGreaterThanOrEqual(MIN_CLUE_PT);
        expect(now, p.id).toEqual(before.filter((x) => x.size >= MIN_CLUE_PT));
        left += before.length - now.length;
        // the puzzle itself keeps everything at every size
        expect(await texts(true, 12, false), p.id).toEqual(await texts(false, 12, false));
      }
    expect(left).toBeGreaterThan(50);
  });

  it('design 3 (D-90): the rules take room from the boards, never their legibility', () => {
    const o = {
      pageSize: 'A4',
      orientation: 'landscape',
      marginMm: 15,
      titleSize: 16,
      gridLine: 0.8,
      pageNumbers: true,
      answerKey: 'none',
      language: 'ar',
      design: 3,
      rules: true,
    } as WorkbookOptions;
    let fewer = 0;
    for (const kind of LOGIC_KINDS)
      for (const wanted of LOGIC_PER_PAGE) {
        const list = [make(kind, 5, 'rules', 'ar') as PrintableLogic];
        const text = translate('ar', `logic.rules.${kind}`);
        const n = logicPerPage(list, wanted, o);
        expect(n === 1 || logicLayoutFits(list, n, o, false, text), `${kind} ${wanted}`).toBe(true);
        if (n < logicPerPage(list, wanted, { ...o, rules: false })) fewer++;
        // designs before 3 have no rules, whatever else is stored
        expect(logicPerPage(list, wanted, { ...o, design: 2 })).toBe(
          logicPerPage(list, wanted, { ...o, rules: false }),
        );
      }
    expect(fewer).toBeGreaterThan(0);
  });

  it('ink saving: Kakuro clue numbers are drawn in an explicit colour on the block fill', async () => {
    const p = generateLogic('kakuro', 2, 'ink') as PrintableLogic;
    for (const inkSaving of [false, true]) {
      const r = await recorder();
      drawLogic(r.page, r.ink, p, 0, 700, 20, opts(inkSaving), false);
      expect(r.colours()).toBeGreaterThan(0);
    }
  });

  it('logicArrangement picks the arrangement with the largest legible cell', () => {
    const box = contentBox({
      pageSize: 'A4',
      orientation: 'portrait',
      marginMm: 15,
      titleSize: 16,
      pageNumbers: true,
      gridLine: 0.8,
    });
    for (const kind of LOGIC_KINDS as readonly LogicKind[]) {
      const d = logicDims(make(kind, 5, 'arr') as PrintableLogic);
      for (const n of LOGIC_PER_PAGE) {
        const a = logicArrangement(n, box, d.w, d.h, GAP_PT, LABEL_PT);
        expect(a.cols * a.rows).toBeGreaterThanOrEqual(n);
        // no other column count gives a larger unit
        for (let cols = 1; cols <= n; cols++) {
          const rows = Math.ceil(n / cols);
          const unit = Math.min(
            (box.x1 - box.x0 - (cols - 1) * GAP_PT) / cols / d.w,
            ((box.y1 - box.y0 - (rows - 1) * GAP_PT) / rows - LABEL_PT) / d.h,
          );
          expect(unit).toBeLessThanOrEqual(a.unit + 1e-9);
        }
      }
      // one and two hardest boards per A4 page are always legible
      expect(logicArrangement(2, box, d.w, d.h, GAP_PT, LABEL_PT).unit, kind).toBeGreaterThanOrEqual(MIN_CELL_PT);
    }
  });

  it('wider spacing never enlarges the boards', () => {
    const box = { x0: 40, y0: 40, x1: 555, y1: 780 };
    for (const n of LOGIC_PER_PAGE) {
      const tight = logicArrangement(n, box, 8, 8, 8, LABEL_PT).unit;
      const wide = logicArrangement(n, box, 8, 8, 24, LABEL_PT).unit;
      expect(wide).toBeLessThanOrEqual(tight);
    }
  });
});
