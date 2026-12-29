// Algevia 4.0 Release U (F01, D-84): the boards shown in puzzle lessons (block or step `board`), read strictly: the
// validator refuses a board this module cannot read. Format: docs/EDUCATIONAL_CONTENT_SPEC.md §4. The verifier reads the
// same source (scripts/verify/verify_lessons.py, read_board), so a check works on the board the learner sees.

/** The authored form. Cells are named rNcM: row N from the top, column M from the start of the row, counted from 1. */
export interface BoardSource {
  rows: string[];
  /** a chess position: eight rows from rank 8 down, white pieces KQRBNP, black kqrbnp; `mark` names squares (e4, d1-d8) */
  chess?: boolean;
  boxes?: string;
  regions?: string[];
  mark?: string;
  corner?: Record<string, string>;
  signs?: string;
  top?: string[];
  left?: string[];
  axes?: boolean;
  dir?: 'rtl';
}
export type Cell = [row: number, col: number];
export type Sign = '<' | '>' | '^' | 'v';
export interface Board {
  /** '' = empty, '#' = blocked, ':125' = pencil marks, '16\\9' = clue cell (down\across) */
  cells: string[][];
  /** thick lines: between boxes or between regions; an entry says that the cell has one at its end or below it */
  thickEnd: boolean[][];
  thickBelow: boolean[][];
  mark: Set<string>;
  corner: Map<string, string>;
  /** the sign between a cell and the next one in its row ('end') or column ('below') */
  signEnd: Map<string, Sign>;
  signBelow: Map<string, Sign>;
  top: string[] | null;
  left: string[] | null;
  axes: boolean;
  dir: 'ltr' | 'rtl';
  chess: boolean;
}

export const key = (r: number, c: number) => `r${r + 1}c${c + 1}`;
const MAX = 20;

/** A row without spaces has one character per cell; a row with spaces has one word per cell. `.` is an empty cell. */
export function cellsOf(rows: string[]): string[][] {
  const words = rows.some((r) => /\s/.test(r.trim()));
  return rows.map((r) => (words ? r.trim().split(/\s+/) : [...r.trim()]).map((x) => (x === '.' ? '' : x)));
}

export function readBoard(src: unknown): Board | null {
  if (!src || typeof src !== 'object') return null;
  const s = src as BoardSource;
  if (!Array.isArray(s.rows) || !s.rows.length || !s.rows.every((r) => typeof r === 'string')) return null;
  const cells = cellsOf(s.rows);
  const h = cells.length;
  const w = cells[0].length;
  if (h > MAX || w > MAX || w < 1 || cells.some((r) => r.length !== w || r.some((x) => x.length > 10))) return null;
  const chess = s.chess === true;
  if (chess) {
    if (h !== 8 || w !== 8 || cells.some((r) => r.some((x) => !/^[KQRBNPkqrbnp]?$/.test(x)))) return null;
    // the names of ranks and files are always shown, and nothing else belongs on a chess board
    if (Object.keys(s).some((k) => !['rows', 'chess', 'mark'].includes(k))) return null;
  } else if (s.chess !== undefined) return null;
  const cell = (ref: string): Cell | null => {
    if (chess) return /^[a-h][1-8]$/.test(ref) ? [8 - Number(ref[1]), 'abcdefgh'.indexOf(ref[0])] : null;
    const m = /^r(\d+)c(\d+)$/.exec(ref);
    if (!m) return null;
    const [r, c] = [Number(m[1]) - 1, Number(m[2]) - 1];
    return r >= 0 && r < h && c >= 0 && c < w ? [r, c] : null;
  };

  const thickEnd = cells.map((r) => r.map(() => false));
  const thickBelow = cells.map((r) => r.map(() => false));
  if (s.boxes !== undefined) {
    const m = /^(\d+)x(\d+)$/.exec(s.boxes); // rows x columns of one box
    if (!m || h % Number(m[1]) || w % Number(m[2])) return null;
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        thickEnd[r][c] = c + 1 < w && (c + 1) % Number(m[2]) === 0;
        thickBelow[r][c] = r + 1 < h && (r + 1) % Number(m[1]) === 0;
      }
  }
  if (s.regions !== undefined) {
    const g = cellsOf(s.regions);
    if (g.length !== h || g.some((r) => r.length !== w)) return null;
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        if (c + 1 < w && g[r][c] !== g[r][c + 1]) thickEnd[r][c] = true;
        if (r + 1 < h && g[r][c] !== g[r + 1][c]) thickBelow[r][c] = true;
      }
  }

  const mark = new Set<string>();
  for (const part of (s.mark ?? '').split(/[\s,]+/).filter(Boolean)) {
    const [from, to, more] = part.split('-').map(cell);
    if (!from || to === null || more !== undefined) return null;
    const [r2, c2] = to ?? from;
    const [dr, dc] = [r2 - from[0], c2 - from[1]];
    const n = Math.max(Math.abs(dr), Math.abs(dc));
    // a range is a straight line: along a row, a column or a diagonal
    if (dr && dc && Math.abs(dr) !== Math.abs(dc)) return null;
    for (let i = 0; i <= n; i++) mark.add(key(from[0] + Math.sign(dr) * i, from[1] + Math.sign(dc) * i));
  }
  const corner = new Map<string, string>();
  for (const [k, v] of Object.entries(s.corner ?? {})) {
    if (!cell(k) || typeof v !== 'string' || !v || v.length > 6) return null;
    corner.set(k, v);
  }
  const signEnd = new Map<string, Sign>();
  const signBelow = new Map<string, Sign>();
  for (const part of (s.signs ?? '').split(/[\s,]+/).filter(Boolean)) {
    const m = /^(r\d+c\d+)([<>])(r\d+c\d+)$/.exec(part);
    const a = m && cell(m[1]);
    const b = m && cell(m[3]);
    if (!a || !b) return null;
    if (a[0] === b[0] && b[1] === a[1] + 1) signEnd.set(m[1], m[2] as Sign);
    else if (a[1] === b[1] && b[0] === a[0] + 1) signBelow.set(m[1], m[2] === '<' ? '^' : 'v');
    else return null; // the first cell stands before or above the second
  }
  const clues = (x: string[] | undefined, n: number) =>
    x === undefined ? null : Array.isArray(x) && x.length === n && x.every((v) => typeof v === 'string') ? x : false;
  const top = clues(s.top, w);
  const left = clues(s.left, h);
  if (top === false || left === false || (s.dir !== undefined && s.dir !== 'rtl')) return null;
  return {
    cells,
    thickEnd,
    thickBelow,
    mark,
    corner,
    signEnd,
    signBelow,
    top,
    left,
    axes: !!s.axes,
    dir: s.dir ?? 'ltr',
    chess,
  };
}
