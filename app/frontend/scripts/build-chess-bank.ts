// Algevia 4.0 Release Y (F02, D-88): where the chess positions come from. The app's own engine plays games against
// itself (a shallow search with a random preference, from a seed), and this script keeps positions of those games whose
// solution is proved: mate in one, two or three with exactly one key move, or one move that wins a piece by a named
// tactic. So the positions are original; no game database, book or puzzle collection is used.
// A quiet first move that forces mate in two is rare in such games, so for level 4 the script also composes positions:
// it places a few pieces at random and keeps the positions with exactly one key move that is neither check nor capture.
// Usage: node scripts/build-chess-bank.ts <first seed> <games> [max plies]   → candidate lines on standard output
//        node scripts/build-chess-bank.ts compose <first seed> <tries>
//        node scripts/build-chess-bank.ts pick <candidate files>   → writes src/engines/logic/chess-bank.ts
//        node scripts/build-chess-bank.ts deeper [<part> <parts>]   → level 3 again, with searches of five and six
//            half-moves: the key must still win a piece and every other move must still win none; lists what fails
//        node scripts/build-chess-bank.ts replace <row,row,…> <candidate files>   → puts candidates with the same tactic
//            that also hold in the deeper searches in place of these rows of level 3 (only before the bank is released)
// The chosen lines are src/engines/logic/chess-bank.ts; every one is proved again by tests/unit/chess.test.ts and,
// with a second implementation, by scripts/verify/chess_puzzles.py.
import { readFileSync, writeFileSync } from 'node:fs';
import { Rng } from '../src/core/rng.ts';
import {
  inCheck,
  legalMoves,
  moveOf,
  parseFen,
  play,
  san,
  toFen,
  uci,
  type Position,
} from '../src/engines/logic/chess-board.ts';
import { CHESS_BANK } from '../src/engines/logic/chess-bank.ts';
import { proveChess } from '../src/engines/logic/chess-judge.ts';
import {
  bestDefence,
  bestReply,
  gainOf,
  material,
  mateDistance,
  matesWith,
  matingMoves,
  search,
  tacticOf,
  WIN_DEPTH,
  winsAtLeast,
} from '../src/engines/logic/chess-solve.ts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
const PER_LEVEL = 60;
interface Candidate {
  fen: string;
  key: string;
  gain: number;
  motif: string;
}
/** The different positions of the candidate files, by level. */
function candidates(files: string[]): Record<string, Candidate[]> {
  const levels: Record<string, Candidate[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  const seen = new Set<string>();
  for (const f of files.sort())
    for (const text of readFileSync(f, 'utf8').split(/\r?\n/)) {
      const x = text.split('|');
      const [level, key] = x;
      const fen = level === '3' ? x[4] : x[2];
      if (!fen || seen.has(fen.split(' ')[0])) continue;
      seen.add(fen.split(' ')[0]);
      levels[level].push({ fen, key, gain: level === '3' ? Number(x[2]) : 0, motif: level === '3' ? x[3] : '' });
    }
  return levels;
}
/** A line of the bank: the position with its main line, proved as the app proves it. */
function row(level: string, { fen, key, gain }: Candidate): string {
  const n = { 1: 1, 2: 2, 3: 0, 4: 2, 5: 3 }[level]!;
  const start = parseFen(fen);
  const line = [key];
  let p = play(start, moveOf(start, key)!);
  for (let left = n - 1; left > 0; left--) {
    const d = bestDefence(p, left)!;
    p = play(p, d);
    const m = matingMoves(p, mateDistance(p, left))[0];
    p = play(p, m);
    line.push(uci(d), uci(m));
  }
  if (gain) {
    const reply = bestReply(p)!;
    const after = play(p, reply);
    line.push(uci(reply), uci(bestReply(after)!));
  }
  const puzzle = { fen, goal: gain ? ('win' as const) : ('mate' as const), moves: n || 1, gain, line };
  if (!proveChess(puzzle)) throw new Error(`level ${level}: ${fen} is not proved`);
  return `${fen}|${line.join(' ')}${gain ? `|${gain}` : ''}`;
}
/** Level 3 is judged by a search of WIN_DEPTH half-moves. A longer search may see more: the reasons against a position
 *  (empty = the key still wins a piece, and no other move does, at five and at six half-moves). */
function deeper(fen: string, key: string): string[] {
  const p = parseFen(fen);
  return [WIN_DEPTH + 1, WIN_DEPTH + 2].flatMap((depth) =>
    legalMoves(p)
      .filter((m) => winsAtLeast(p, m, 3, depth) !== (uci(m) === key))
      .map((m) => `${san(p, m)} ${uci(m) === key ? 'no longer wins' : 'also wins'} at ${depth} half-moves`),
  );
}
/** Chooses the positions of the bank from the candidate lines and adds the main line of each. */
function pick(files: string[]) {
  const levels = candidates(files);
  const out: string[] = [];
  for (const level of ['1', '2', '3', '4', '5']) {
    let list = new Rng(`chess-pick|${level}`).shuffle(levels[level]);
    if (level === '3') {
      // the four tactics in turn, as far as there are positions of each
      const by = ['fork', 'discovered', 'skewer', 'pin'].map((m) => list.filter((x) => x.motif === m));
      list = Array.from({ length: 400 }, (_, i) => by[i % 4][i >> 2]).filter(Boolean);
    }
    const chosen = list.slice(0, PER_LEVEL).map((x) => `    '${row(level, x)}',`);
    console.log(`level ${level}: ${chosen.length} of ${levels[level].length} candidates`);
    if (chosen.length < PER_LEVEL) throw new Error(`level ${level}: too few candidates`);
    out.push(`  ${level}: [`, ...chosen, '  ],');
  }
  writeFileSync(
    new URL('../src/engines/logic/chess-bank.ts', import.meta.url),
    `// Generated by scripts/build-chess-bank.ts from games that Algevia's own engine played against itself and from positions
// it composed; no game or puzzle collection was used. ${PER_LEVEL} positions per level: "position|main line|gain in pawns".
// Proved again by tests/unit/chess.test.ts and, with a second implementation, by scripts/verify/chess_puzzles.py.
// Never change or reorder a line: a stored puzzle is chosen by its place (a change needs a new CHESS_VERSION).
export const CHESS_BANK: Record<1 | 2 | 3 | 4 | 5, readonly string[]> = {
${out.join('\n')}
};
`,
  );
}
if (process.argv[2] === 'pick') {
  pick(process.argv.slice(3));
  process.exit(0);
}
if (process.argv[2] === 'deeper') {
  const [part, parts] = [Number(process.argv[3] ?? 0), Number(process.argv[4] ?? 1)];
  let bad = 0;
  CHESS_BANK[3].forEach((x, i) => {
    if (i % parts !== part) return;
    const [fen, line] = x.split('|');
    const why = deeper(fen, line.split(' ')[0]);
    if (why.length) bad++;
    if (why.length) console.log(`${i}|${fen}|${why.join('; ')}`);
  });
  process.exit(bad ? 1 : 0);
}
if (process.argv[2] === 'replace') {
  const file = new URL('../src/engines/logic/chess-bank.ts', import.meta.url);
  let text = readFileSync(file, 'utf8');
  const used = new Set(Object.values(CHESS_BANK).flatMap((l) => l.map((x) => x.split(' ')[0])));
  const free = new Rng('chess-replace').shuffle(candidates(process.argv.slice(4))[3]);
  for (const i of process.argv[3].split(',').map(Number)) {
    const old = CHESS_BANK[3][i];
    const [fen, line] = old.split('|');
    const p = parseFen(fen);
    const motif = tacticOf(p, moveOf(p, line.split(' ')[0])!)!.motif;
    const x = free.find((c) => c.motif === motif && !used.has(c.fen.split(' ')[0]) && !deeper(c.fen, c.key).length);
    if (!x) throw new Error(`row ${i}: no candidate left for ${motif}`);
    used.add(x.fen.split(' ')[0]);
    text = text.replace(old, () => row('3', x));
    console.log(`row ${i} (${motif}): ${row('3', x)}`);
  }
  writeFileSync(file, text);
  process.exit(0);
}
const composing = process.argv[2] === 'compose';
const first = Number(process.argv[composing ? 3 : 2] ?? 1);
const games = Number(process.argv[composing ? 4 : 3] ?? 10);
const maxPlies = Number(process.argv[composing ? 5 : 4] ?? 90);

/** A random small position with White to move, or null when it breaks a rule (kings side by side, Black in check). */
function randomPosition(rng: Rng): Position | null {
  const board = new Int8Array(64);
  const put = (v: number) => {
    for (;;) {
      const s = rng.int(0, 63);
      if (board[s] || (Math.abs(v) === 1 && (s < 8 || s > 55))) continue;
      board[s] = v;
      return;
    }
  };
  put(-6);
  put(6);
  const white = rng.shuffle([5, 4, 4, 3, 3, 2, 2]).slice(0, rng.int(2, 4));
  white.forEach(put);
  for (let i = rng.int(1, 3); i > 0; i--) put(1);
  for (const v of rng.shuffle([-4, -3, -3, -2, -2, -5]).slice(0, rng.int(1, 3))) put(v);
  for (let i = rng.int(1, 4); i > 0; i--) put(-1);
  const p: Position = { board, turn: 1, castle: 0, ep: -1 };
  return inCheck(p, -1) || inCheck(p, 1) ? null : p;
}
if (composing) {
  for (let g = first; g < first + games; g++) {
    const p = randomPosition(new Rng(`chess-compose|${g}`));
    if (!p) continue;
    if (legalMoves(p).some((m) => matesWith(p, m, 1))) continue;
    const keys = matingMoves(p, 2);
    if (keys.length !== 1) continue;
    const m = keys[0];
    // Black must have a real choice: at least three replies to the key
    const q = play(p, m);
    if (inCheck(q) || p.board[m.to] || m.promo || legalMoves(q).length < 3) continue;
    console.log(`4|${uci(m)}|${toFen(p)}|composed ${g}`);
  }
  process.exit(0);
}

/** A move of the self-play: material by a short search, a liking for the centre and for the enemy king, and chance;
 *  one move in ten is random, because positions with something to find come from mistakes. */
function choose(p: Position, rng: Rng) {
  if (rng.int(1, 10) === 1) {
    const all = legalMoves(p);
    return all.length ? rng.pick(all) : null;
  }
  const king = p.board.indexOf(p.turn === 1 ? -6 : 6);
  let best = null;
  let value = -Infinity;
  for (const m of legalMoves(p)) {
    const near = 7 - Math.max(Math.abs((m.to & 7) - (king & 7)), Math.abs((m.to >> 3) - (king >> 3)));
    const centre = 3.5 - Math.max(Math.abs((m.to & 7) - 3.5), Math.abs((m.to >> 3) - 3.5));
    const heavy = Math.abs(p.board[m.from]) > 1 && Math.abs(p.board[m.from]) < 6 ? 1 : 0.4;
    const v = -search(play(p, m), 1) + heavy * (near * 0.12 + centre * 0.08) + rng.next() * 1.3;
    if (v > value) {
      value = v;
      best = m;
    }
  }
  return best;
}
/** A forced mate in three that starts with checks only: a quick look before the full proof. */
function checksMate(p: Position, n: number): boolean {
  return legalMoves(p).some((m) => {
    const q = play(p, m);
    if (!inCheck(q)) return false;
    const replies = legalMoves(q);
    if (!replies.length) return true;
    return n > 1 && replies.every((r) => checksMate(play(q, r), n - 1));
  });
}
function classify(p: Position): string | null {
  const men = p.board.reduce((n, v) => n + (v ? 1 : 0), 0);
  if (men < 6) return null;
  const list = legalMoves(p);
  const lead = material(p);
  if (lead > 7) return null; // already won: no puzzle
  const one = list.filter((m) => matesWith(p, m, 1));
  if (one.length) return one.length === 1 ? `1|${uci(one[0])}` : null;
  const two = matingMoves(p, 2);
  if (two.length) {
    if (two.length > 1) return null;
    const m = two[0];
    const check = inCheck(play(p, m));
    if (check) return `2|${uci(m)}`;
    return p.board[m.to] || m.promo ? null : `4|${uci(m)}`;
  }
  if (men <= 26 && checksMate(p, 3)) {
    const three = matingMoves(p, 3);
    return three.length === 1 ? `5|${uci(three[0])}` : null;
  }
  // one move wins at least a piece by a named tactic, and no other move wins more than a pawn
  if (inCheck(p)) return null;
  const key = list.find((m) => !p.board[m.to] && !m.promo && tacticOf(p, m) !== null && winsAtLeast(p, m, 3));
  if (!key || list.some((m) => m !== key && winsAtLeast(p, m, 2))) return null;
  const gain = gainOf(p, key);
  return gain > 100 ? null : `3|${uci(key)}|${gain}|${tacticOf(p, key)!.motif}`;
}
for (let g = first; g < first + games; g++) {
  const rng = new Rng(`chess-bank|${g}`);
  let p = parseFen(START);
  let kept = 0;
  let last = -10;
  for (let ply = 0; ply < maxPlies && kept < 2; ply++) {
    if (ply > 16 && ply - last > 5) {
      const c = classify(p);
      if (c) {
        console.log(`${c}|${toFen(p)}|game ${g} ply ${ply}`);
        kept++;
        last = ply;
      }
    }
    const m = choose(p, rng);
    if (!m) break;
    p = play(p, m);
  }
}
