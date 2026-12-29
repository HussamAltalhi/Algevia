"""Independent verification of the chess puzzles (Algevia 4.0 Release Y, F02).

A second implementation of the rules of chess, written for this check with another board (a 10 x 12 mailbox) and another
move generator than the app's. It reads src/engines/logic/chess-bank.ts and proves for every position:
  levels 1, 2, 4, 5: mate in n is forced by the key against every reply, not sooner, and by no other first move;
                     the key has the character its level names (2: check, 4: neither check nor capture);
  level 3:           the key is legal, no capture, and wins at least three pawn units by a search of its own, as deep as the
                     app's (four half-moves, then captures); that no other move wins as much is proved by the app's tests.
Before that the generator itself is compared with published perft counts.
Usage: runtime/python312/python.exe -I scripts/verify/chess_puzzles.py [--level N] [--jobs N]
"""

from __future__ import annotations

import multiprocessing
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BANK = ROOT / "app/frontend/src/engines/logic/chess-bank.ts"

N, E, S, W = -10, 1, 10, -1
STEPS = {
    "N": (N + N + E, N + N + W, S + S + E, S + S + W, E + E + N, E + E + S, W + W + N, W + W + S),
    "B": (N + E, N + W, S + E, S + W),
    "R": (N, E, S, W),
    "Q": (N, E, S, W, N + E, N + W, S + E, S + W),
    "K": (N, E, S, W, N + E, N + W, S + E, S + W),
}
VALUE = {"P": 1, "N": 3, "B": 3, "R": 5, "Q": 9, "K": 0}


def sq(name: str) -> int:
    return 21 + "abcdefgh".index(name[0]) + 10 * (8 - int(name[1]))


def name(s: int) -> str:
    return "abcdefgh"[s % 10 - 1] + str(10 - s // 10)


class Pos:
    """board: list of 120 cells: ' ' outside, '.' empty, upper case White, lower case Black."""

    __slots__ = ("b", "white", "castle", "ep")

    def __init__(self, b, white, castle, ep):
        self.b, self.white, self.castle, self.ep = b, white, castle, ep

    @staticmethod
    def fen(text: str) -> "Pos":
        rows, turn, castle, ep = text.split(" ")[:4]
        b = [" "] * 120
        for r, row in enumerate(rows.split("/")):
            c = 21 + 10 * r
            for ch in row:
                if ch.isdigit():
                    for _ in range(int(ch)):
                        b[c] = "."
                        c += 1
                else:
                    b[c] = ch
                    c += 1
        return Pos(b, turn == "w", castle, 0 if ep == "-" else sq(ep))

    def attacked(self, s: int, by_white: bool) -> bool:
        b = self.b
        pawn, d = ("P", S) if by_white else ("p", N)
        if b[s + d + E] == pawn or b[s + d + W] == pawn:
            return True
        case = str.upper if by_white else str.lower
        n, k = case("N"), case("K")
        for d in STEPS["N"]:
            if b[s + d] == n:
                return True
        for d in STEPS["K"]:
            if b[s + d] == k:
                return True
        q, r, bi = case("Q"), case("R"), case("B")
        for dirs, line in ((STEPS["R"], r), (STEPS["B"], bi)):
            for d in dirs:
                t = s + d
                while b[t] == ".":
                    t += d
                if b[t] == line or b[t] == q:
                    return True
        return False

    def king(self, white: bool) -> int:
        return self.b.index("K" if white else "k")

    def check(self) -> bool:
        return self.attacked(self.king(self.white), not self.white)

    def play(self, m) -> "Pos":
        f, t, promo = m
        b = self.b[:]
        v = b[f]
        b[f] = "."
        b[t] = (promo if self.white else promo.lower()) if promo else v
        ep = 0
        if v in "Pp":
            if t == self.ep and t:
                b[t + (S if self.white else N)] = "."
            if abs(t - f) == 20:
                ep = (t + f) // 2
        castle = self.castle
        if v in "Kk" and abs(t - f) == 2:
            rook = f + 3 if t > f else f - 4
            b[(f + t) // 2] = b[rook]
            b[rook] = "."
        for corner, right in ((98, "K"), (91, "Q"), (28, "k"), (21, "q")):
            if corner in (f, t):
                castle = castle.replace(right, "")
        if v == "K":
            castle = castle.replace("K", "").replace("Q", "")
        if v == "k":
            castle = castle.replace("k", "").replace("q", "")
        return Pos(b, not self.white, castle, ep)

    def moves(self):
        """Legal moves as (from, to, promotion)."""
        b, w = self.b, self.white
        out = []
        for f in range(21, 99):
            v = b[f]
            if v in " ." or v.isupper() != w:
                continue
            p = v.upper()
            if p == "P":
                d = N if w else S
                t = f + d
                last = t < 30 if w else t > 90
                if b[t] == ".":
                    self._pawn(out, f, t, last)
                    if (f > 80 if w else f < 40) and b[t + d] == ".":
                        out.append((f, t + d, ""))
                for t2 in (t + E, t + W):
                    x = b[t2]
                    if (x not in " ." and x.isupper() != w) or (t2 == self.ep and self.ep and x == "."):
                        self._pawn(out, f, t2, last)
                continue
            for d in STEPS[p]:
                t = f + d
                while True:
                    x = b[t]
                    if x == " " or (x != "." and x.isupper() == w):
                        break
                    out.append((f, t, ""))
                    if x != "." or p in "NK":
                        break
                    t += d
            if p == "K" and f == (95 if w else 25):
                rook = "R" if w else "r"
                short, long = ("K", "Q") if w else ("k", "q")
                if short in self.castle and b[f + 3] == rook and b[f + 1] == b[f + 2] == ".":
                    if not any(self.attacked(f + i, not w) for i in (0, 1, 2)):
                        out.append((f, f + 2, ""))
                if long in self.castle and b[f - 4] == rook and b[f - 1] == b[f - 2] == b[f - 3] == ".":
                    if not any(self.attacked(f - i, not w) for i in (0, 1, 2)):
                        out.append((f, f - 2, ""))
        legal = []
        for m in out:
            q = self.play(m)
            if not q.attacked(q.king(w), not w):
                legal.append(m)
        return legal

    @staticmethod
    def _pawn(out, f, t, last):
        if last:
            out.extend((f, t, x) for x in "QRBN")
        else:
            out.append((f, t, ""))


def text(m) -> str:
    return name(m[0]) + name(m[1]) + m[2].lower()


def perft(p: Pos, depth: int) -> int:
    ms = p.moves()
    return len(ms) if depth == 1 else sum(perft(p.play(m), depth - 1) for m in ms)


def forces(p: Pos, m, n: int) -> bool:
    """Does m force mate within n moves against every reply?"""
    q = p.play(m)
    check = q.check()
    if n == 1 and not check:
        return False
    replies = q.moves()
    if not replies:
        return check
    return n > 1 and all(can_mate(q.play(r), n - 1) for r in replies)


def can_mate(p: Pos, n: int) -> bool:
    return any(forces(p, m, n) for m in p.moves())


def material(p: Pos) -> int:
    s = sum(VALUE[x] if x.isupper() else -VALUE[x.upper()] for x in p.b if x not in " .")
    return s if p.white else -s


def quiet(p: Pos, a: int, z: int) -> int:
    ms = p.moves()
    check = p.check()
    if not ms:
        return -1000 if check else 0
    best = -1000 if check else material(p)
    if best >= z:
        return best
    if not check:
        ms = [m for m in ms if p.b[m[1]] != "." or m[2] or (m[1] == p.ep and p.b[m[0]] in "Pp")]
    ms.sort(key=lambda m: -VALUE.get(p.b[m[1]].upper(), 0))
    for m in ms:
        a = max(a, best)
        best = max(best, -quiet(p.play(m), -z, -a))
        if best >= z:
            break
    return best


def search(p: Pos, depth: int, a: int, z: int) -> int:
    if depth == 0:
        return quiet(p, a, z)
    ms = p.moves()
    if not ms:
        return -1000 if p.check() else 0
    ms.sort(key=lambda m: -VALUE.get(p.b[m[1]].upper(), 0))
    best = -2000
    for m in ms:
        best = max(best, -search(p.play(m), depth - 1, -z, -max(a, best)))
        if best >= z:
            break
    return best


def judge(job) -> tuple[int, str, str]:
    level, entry = job
    fen, line, *gain = entry.split("|")
    p = Pos.fen(fen)
    key = line.split(" ")[0]
    ms = {text(m): m for m in p.moves()}
    if key not in ms:
        return level, fen, f"the key {key} is not legal"
    if Pos(p.b, not p.white, p.castle, 0).check():
        return level, fen, "the side not to move stands in check"
    q = p.play(ms[key])
    # the stored main line must be playable
    r = p
    for x in line.split(" "):
        legal = {text(m): m for m in r.moves()}
        if x not in legal:
            return level, fen, f"{x} is not legal in the main line"
        r = r.play(legal[x])
    if level == 3:
        v = material(p) + 3
        if p.b[ms[key][1]] != ".":
            return level, fen, "the key captures"
        if -search(q, 3, -v, -v + 1) < v:
            return level, fen, "the key does not win three pawn units"
        return level, fen, ""
    n = {1: 1, 2: 2, 4: 2, 5: 3}[level]
    if r.moves() or not r.check():
        return level, fen, "the main line does not end in mate"
    if n > 1 and can_mate(p, n - 1):
        return level, fen, "there is a shorter mate"
    keys = [x for x, m in ms.items() if forces(p, m, n)]
    if keys != [key]:
        return level, fen, f"keys {keys}, stored {key}"
    if level == 2 and not q.check():
        return level, fen, "level 2 must begin with a check"
    if level == 4 and (q.check() or p.b[ms[key][1]] != "."):
        return level, fen, "level 4 must begin with a quiet move"
    return level, fen, ""


PERFT = [
    ("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -", 3, 8902),
    ("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -", 3, 97862),
    ("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -", 4, 43238),
    ("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -", 3, 9467),
    ("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -", 3, 62379),
]


def perft_job(job):
    fen, depth, want = job
    return fen, want, perft(Pos.fen(fen), depth)


def main() -> int:
    t0 = time.time()
    only, processes = (int(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else 0 for k in ("--level", "--jobs"))
    source = BANK.read_text(encoding="utf-8")
    jobs = []
    for level, body in re.findall(r"^  (\d): \[\n(.*?)^  \],", source, re.S | re.M):
        entries = re.findall(r"^    '([^']+)',$", body, re.M)
        jobs += [(int(level), e) for e in entries]
    if len(jobs) != 300 or len({e.split("|")[0] for _, e in jobs}) != 300:
        print(f"FAILED: {len(jobs)} entries, 300 different positions expected")
        return 1
    jobs = [j for j in jobs if not only or j[0] == only]
    bad = []
    # the expensive levels first, so that the processes finish together
    order = {5: 0, 3: 1, 4: 2, 2: 3, 1: 4}
    jobs.sort(key=lambda j: order[j[0]])
    with multiprocessing.Pool(processes or max(2, (multiprocessing.cpu_count() or 4) - 4)) as pool:
        for fen, want, got in pool.imap_unordered(perft_job, PERFT):
            if want != got:
                bad.append(f"perft {fen}: {got}, expected {want}")
        for level, fen, why in pool.imap_unordered(judge, jobs):
            if why:
                bad.append(f"level {level} {fen}: {why}")
    for b in bad:
        print("FAIL", b)
    print(f"{'FAILED' if bad else 'PASSED'}: {len(jobs)} chess puzzles, {len(PERFT)} perft counts, {time.time() - t0:.0f} s")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
