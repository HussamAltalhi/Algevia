// Algevia 4.0 Release Y (D-88): printing chess puzzles, cryptograms, anagrams and arithmetic crosswords. The same
// contract as logic.ts: every board is measured in units, drawn at any size, and the answer key uses the same drawing or a
// shorter one. The chess pieces are the vector shapes of the screen. Mental arithmetic is never printed: exercises in
// mathematics are not exported as PDF (D-62).
import { rgb, type PDFPage } from 'pdf-lib';
import type { Difficulty } from '../core/types.ts';
import { ANAGRAM_ROUND, CLUE_LEVEL, type AnagramPuzzle } from '../engines/logic/anagram.ts';
import { ARITH_MAX_SIDE, arithCrossLevel, numberCells, type ArithCrossPuzzle } from '../engines/logic/arithcross.ts';
import { numberedLine, parseFen, sanLine } from '../engines/logic/chess-board.ts';
import { PIECE_BOX, PIECE_PATHS } from '../engines/logic/chess-pieces.ts';
import type { ChessPuzzle } from '../engines/logic/chess.ts';
import { SENTENCES } from '../engines/logic/cryptogram-texts.ts';
import { ALPHABET, wordsOf, type CryptogramPuzzle } from '../engines/logic/cryptogram.ts';
import '../i18n/puzzles.strings.ts';
import type { LogicDrawOptions, TextInk } from './logic.ts';

export type NewPrintable = ChessPuzzle | CryptogramPuzzle | AnagramPuzzle | ArithCrossPuzzle;
const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.35, 0.35, 0.35);

// ---- sizes in units
const CHESS_EDGE = 0.7; // coordinates left of and below the board
const CHESS_HEAD = 0.9;
const CHESS_KEY_W = 13;
const CR_W = 20; // cryptogram: tiles per line
const CR_ROW = 2.5;
const CR_GAP = 0.8; // between words
const ANA_W = 16;
const ANA_ROW = 2.5;
const ANA_KEY_W = 11;
const ANA_KEY_ROW = 1;
const ARC_LINE = 1.05; // one line of the bank
const ARC_SLOT = 1.35;

const ceil2 = (v: number) => Math.ceil(v * 100) / 100;
/** The words of a cryptogram in lines of at most CR_W tiles; a longer word (own puzzles) goes on in the next line. */
function cryptLines(all: readonly number[][]): number[][][] {
  const lines: number[][][] = [];
  let used = 0;
  for (const w of all.flatMap((x) =>
    Array.from({ length: Math.ceil(x.length / CR_W) }, (_, i) => x.slice(i * CR_W, (i + 1) * CR_W)),
  )) {
    if (!lines.length || used + CR_GAP + w.length > CR_W) {
      lines.push([w]);
      used = w.length;
    } else {
      lines.at(-1)!.push(w);
      used += CR_GAP + w.length;
    }
  }
  return lines;
}
const ARC_MIN_W = 7;
const arcWidth = (p: ArithCrossPuzzle) => Math.max(p.cols, ARC_MIN_W);
const arcBankLines = (p: ArithCrossPuzzle) => Math.ceil(p.bank.length / Math.floor(arcWidth(p) / ARC_SLOT));

export function newDims(p: NewPrintable, key: boolean): { w: number; h: number } {
  switch (p.kind) {
    case 'chess':
      return key ? { w: CHESS_KEY_W, h: 1.4 } : { w: 8 + CHESS_EDGE, h: 8 + CHESS_EDGE + CHESS_HEAD };
    case 'cryptogram':
      return { w: CR_W, h: ceil2(cryptLines(p.words).length * CR_ROW) };
    case 'anagram':
      return key ? { w: ANA_KEY_W, h: p.words.length * ANA_KEY_ROW } : { w: ANA_W, h: ceil2(p.words.length * ANA_ROW) };
    case 'arithcross':
      return { w: arcWidth(p), h: key ? p.rows : ceil2(p.rows + 0.5 + arcBankLines(p) * ARC_LINE) };
  }
}
/** Room for any puzzle of a kind, level and language, for the choice of puzzles per page. */
export function newSectionDims(
  kind: NewPrintable['kind'],
  level: Difficulty | 'mixed',
  lang: 'ar' | 'en',
): { w: number; h: number } {
  if (kind === 'chess') return { w: 8 + CHESS_EDGE, h: 8 + CHESS_EDGE + CHESS_HEAD };
  if (kind === 'anagram') return { w: ANA_W, h: ANAGRAM_ROUND * ANA_ROW };
  if (kind === 'arithcross') {
    // n connected equations have at most 2n + 1 numbers and are at most 2n + 1 or 2n + 3 cells long (every other one of a
    // chain lies in the same direction); the narrowest board breaks the list of numbers into most lines
    const { eqs, open } = arithCrossLevel(level === 'mixed' ? 5 : level);
    const side = Math.min(ARITH_MAX_SIDE, 4 * Math.floor((eqs + 1) / 2) + 1);
    const lines = Math.ceil(Math.round((2 * eqs + 1) * open) / Math.floor(ARC_MIN_W / ARC_SLOT));
    return { w: side, h: ceil2(side + 0.5 + lines * ARC_LINE) };
  }
  const texts = level === 'mixed' ? SENTENCES[lang].flat() : SENTENCES[lang][level - 1];
  const rows = Math.max(...texts.map((x) => cryptLines(wordsOf(x, lang).map((w) => [...w].map(() => 0))).length));
  return { w: CR_W, h: ceil2(rows * CR_ROW) };
}
/** The smallest unit (points) at which a key stays legible. */
export const newKeyMinUnit = (p: NewPrintable) =>
  p.kind === 'chess' ? 12 : p.kind === 'anagram' ? 13 : p.kind === 'cryptogram' ? 9 : 15;

function centered(
  page: PDFPage,
  ink: TextInk,
  s: string,
  cx: number,
  cy: number,
  size: number,
  max: number,
  bold = false,
) {
  const w = ink.width(s, size, bold);
  const sz = w > max ? (size * max) / w : size;
  ink.draw(page, s, cx - ink.width(s, sz, bold) / 2, cy - sz * 0.36, sz, bold);
}
/** Words one after another in the direction of their language, ending inside maxW; returns the used width. */
function sentence(
  page: PDFPage,
  ink: TextInk,
  s: string,
  x: number,
  y: number,
  size: number,
  maxW: number,
  rtl: boolean,
) {
  const words = s.split(/\s+/).filter(Boolean);
  const space = (sz: number) => ink.width(' ', sz) || sz * 0.3;
  const total = (sz: number) => words.reduce((a, w) => a + ink.width(w, sz), 0) + space(sz) * (words.length - 1);
  const sz = total(size) > maxW ? (size * maxW) / total(size) : size;
  let px = rtl ? x + maxW : x;
  for (const w of words) {
    const ww = ink.width(w, sz);
    const isArabic = /[\u0600-\u06FF]/.test(w);
    if (rtl) {
      px -= ww;
      ink.draw(page, w, px, y, sz, false, isArabic);
      px -= space(sz);
    } else {
      ink.draw(page, w, px, y, sz, false, isArabic);
      px += ww + space(sz);
    }
  }
}
const frame = (
  page: PDFPage,
  x: number,
  yTop: number,
  w: number,
  h: number,
  t: number,
  fill?: ReturnType<typeof rgb>,
) => page.drawRectangle({ x, y: yTop - h, width: w, height: h, borderColor: BLACK, borderWidth: t, color: fill });

export function drawNew(
  page: PDFPage,
  ink: TextInk,
  p: NewPrintable,
  x: number,
  yTop: number,
  u: number,
  o: LogicDrawOptions,
  solution: boolean,
) {
  const t = o.gridLine;
  switch (p.kind) {
    case 'chess': {
      if (solution) {
        // the key is the line itself; pieces are named by the usual English letters K Q R B N, as on the screen
        const line = numberedLine(p.fen, sanLine(p.fen, p.line));
        const size = Math.min(u * 0.62, (u * 0.62 * CHESS_KEY_W * u) / ink.width(line, u * 0.62));
        sentence(
          page,
          ink,
          line,
          x + (CHESS_KEY_W * u - ink.width(line, size)) / 2,
          yTop - u * 0.95,
          size,
          CHESS_KEY_W * u,
          false,
        );
        return;
      }
      const pos = parseFen(p.fen);
      const white = pos.turn === 1;
      const task = `${o.t(white ? 'chess.toWhite' : 'chess.toBlack')} ${o.t(p.goal === 'win' ? 'chess.taskWin' : `chess.task${p.moves}`)}`;
      sentence(
        page,
        ink,
        task,
        x + CHESS_EDGE * u,
        yTop - u * 0.55,
        Math.min(u * 0.42, 14),
        8 * u,
        o.language === 'ar',
      );
      const bx = x + CHESS_EDGE * u;
      const by = yTop - CHESS_HEAD * u;
      const dark = o.inkSaving ? rgb(0.88, 0.88, 0.88) : rgb(0.72, 0.72, 0.72);
      for (let k = 0; k < 64; k++) {
        const s = white ? k : 63 - k;
        const X = bx + (k % 8) * u;
        const Y = by - (k >> 3) * u;
        if (((s >> 3) + (s & 7)) % 2 === 1) page.drawRectangle({ x: X, y: Y - u, width: u, height: u, color: dark });
        const v = pos.board[s];
        if (v)
          page.drawSvgPath(PIECE_PATHS[Math.abs(v)], {
            x: X + u * 0.05,
            y: Y - u * 0.05,
            scale: (u * 0.9) / PIECE_BOX,
            color: v > 0 ? rgb(1, 1, 1) : BLACK,
            borderColor: v > 0 ? BLACK : rgb(1, 1, 1),
            borderWidth: v > 0 ? 1.6 : 0.8,
          });
      }
      frame(page, bx, by, 8 * u, 8 * u, t * 2);
      for (let k = 0; k < 8; k++) {
        const rank = String(white ? 8 - k : k + 1);
        const file = 'abcdefgh'[white ? k : 7 - k];
        centered(page, ink, rank, x + (CHESS_EDGE * u) / 2, by - (k + 0.5) * u, u * 0.34, u);
        centered(page, ink, file, bx + (k + 0.5) * u, by - (8 + CHESS_EDGE / 2) * u, u * 0.34, u);
      }
      return;
    }
    case 'cryptogram': {
      const letters = ALPHABET[p.language];
      const rtl = p.language === 'ar';
      cryptLines(p.words).forEach((words, row) => {
        let at = 0;
        for (const w of words) {
          for (const id of w) {
            const X = rtl ? x + (CR_W - at - 1) * u : x + at * u;
            const Y = yTop - row * CR_ROW * u;
            frame(page, X + 0.05 * u, Y, 0.9 * u, 1.15 * u, t);
            const v = p.givens[id] || (solution ? p.solution[id] : 0);
            if (v) centered(page, ink, letters[v - 1], X + u / 2, Y - 0.58 * u, u * 0.62, u * 0.8, !!p.givens[id]);
            centered(page, ink, letters[p.cipher[id]], X + u / 2, Y - 1.5 * u, u * 0.5, u * 0.8);
            at++;
          }
          at += CR_GAP;
        }
      });
      return;
    }
    case 'anagram': {
      const rtl = p.language === 'ar';
      p.words.forEach((w, i) => {
        const Y = yTop - i * (solution ? ANA_KEY_ROW : ANA_ROW) * u;
        const W = solution ? ANA_KEY_W : ANA_W;
        const num = `${i + 1}.`;
        const nx = rtl ? x + (W - 0.9) * u : x;
        ink.draw(page, num, nx, Y - 0.72 * u, u * 0.5, true, false);
        if (solution) {
          sentence(
            page,
            ink,
            w.accepted.join(rtl ? '، ' : ', '),
            x + (rtl ? 0 : 1.1) * u,
            Y - 0.72 * u,
            u * 0.55,
            (W - 1.1) * u,
            rtl,
          );
          return;
        }
        const n = [...w.letters].length;
        [...w.letters].forEach((c, k) => {
          const X = rtl ? x + (W - 2.1 - k) * u : x + (1.1 + k) * u;
          centered(page, ink, c, X + u / 2, Y - 0.55 * u, u * 0.7, u * 0.9, true);
        });
        // the line for the answer: from the letters to the edge of the row
        const from = rtl ? x : x + (1.6 + n) * u;
        const to = rtl ? x + (W - 1.6 - n) * u : x + W * u;
        page.drawLine({
          start: { x: from, y: Y - 0.95 * u },
          end: { x: to, y: Y - 0.95 * u },
          thickness: Math.max(t, 0.5),
          color: GREY,
        });
        const clue = [w.theme, p.level <= CLUE_LEVEL ? w.clue : ''].filter(Boolean).join(' · ');
        sentence(page, ink, clue, x + (rtl ? 0 : 1.1) * u, Y - 1.65 * u, u * 0.42, (W - 1.1) * u, rtl);
      });
      return;
    }
    case 'arithcross': {
      const cells = new Set(p.eqs.flatMap((e) => numberCells(e, p.cols)));
      const off = ((arcWidth(p) - p.cols) / 2) * u;
      const place = (i: number) => ({ X: x + off + (i % p.cols) * u, Y: yTop - Math.floor(i / p.cols) * u });
      for (const i of cells) {
        const { X, Y } = place(i);
        frame(page, X, Y, u, u, t, p.givens[i] ? rgb(0.92, 0.92, 0.92) : undefined);
        const v = p.givens[i] || (solution ? p.solution[i] : 0);
        if (v) centered(page, ink, String(v), X + u / 2, Y - u / 2, u * 0.5, u * 0.86, !!p.givens[i]);
      }
      const SIGN = { '+': '+', '-': '−', '*': '×', '/': '÷' };
      for (const e of p.eqs) {
        const s = e.dir === 'A' ? 1 : p.cols;
        const i = e.r * p.cols + e.c;
        for (const [k, c] of [
          [i + s, SIGN[e.op]],
          [i + 3 * s, '='],
        ] as const) {
          const { X, Y } = place(k);
          centered(page, ink, c, X + u / 2, Y - u / 2, u * 0.55, u);
        }
      }
      if (solution) return;
      const per = Math.floor(arcWidth(p) / ARC_SLOT);
      p.bank.forEach((v, k) => {
        const line = Math.floor(k / per);
        const inLine = Math.min(per, p.bank.length - line * per);
        const start = (arcWidth(p) - inLine * ARC_SLOT) / 2;
        const cx = x + (start + ((k % per) + 0.5) * ARC_SLOT) * u;
        centered(page, ink, String(v), cx, yTop - (p.rows + 0.5 + (line + 0.5) * ARC_LINE) * u, u * 0.5, ARC_SLOT * u);
      });
    }
  }
}
