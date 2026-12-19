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
import type { Difficulty } from '../../src/core/types.ts';
import { translate } from '../../src/i18n/strings.ts';
import { GAP_PT, LABEL_PT, MIN_CELL_PT, contentBox } from '../../src/pdf/layout.ts';
import {
  LOGIC_PER_PAGE,
  drawLogic,
  logicArrangement,
  logicDims,
  type LogicDrawOptions,
  type TextInk,
} from '../../src/pdf/logic.ts';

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
          const p = generateLogic(kind, level, `pdf/${seed}`) as PrintableLogic | null;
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
    // a logic-grid or number-search key leaves out the clues and the list, so these two are checked below
    for (const kind of LOGIC_KINDS.filter((k) => k !== 'logicgrid' && k !== 'numsearch')) {
      const p = generateLogic(kind, 3, 'key') as PrintableLogic;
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
      const d = logicDims(generateLogic(kind, 5, 'arr') as PrintableLogic);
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
