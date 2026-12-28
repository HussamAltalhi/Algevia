"""Checks of the tutorials for crosswords, word search, picture logic, logic grids, mine detection, sliding tiles and
memory pairs. Every shown board is solved here by complete search, independently of the text and of the app's own code."""
import itertools
import re
import unicodedata
from collections import deque
from fractions import Fraction
from functools import lru_cache


def shown_steps(given, possible, before=None):
    """The step boards agree with `possible` ({cell: values it has in the solutions}): a shown value is the only one,
    pencil marks miss none, and nothing shown disappears later."""
    before = before or given.board.rows
    for i, b in enumerate(given.stepBoards):
        for r, row in enumerate(b.rows):
            for c, v in enumerate(row):
                if v in ".#" and before[r][c] != v and before[r][c] in ".#":
                    return f"step board {i + 1}: another shape at r{r + 1}c{c + 1}"
                values = possible.get((r, c), set())
                if v.startswith(":"):
                    if not values <= set(v[1:]):
                        return f"step board {i + 1}: the marks of r{r + 1}c{c + 1} miss one of {sorted(values)}"
                elif v not in ".#" and values != {v}:
                    return f"step board {i + 1}: r{r + 1}c{c + 1} shows {v}, possible: {sorted(values)}"
                old = before[r][c]
                if old not in ".#" and not old.startswith(":") and old != v:
                    return f"step board {i + 1}: r{r + 1}c{c + 1} lost {old}"
        before = b.rows
    return None


# ------------------------------------------------------------------ letters of the word puzzles
ALIF = dict.fromkeys("أإآٱ", "ا")


def letters(word):
    """The grid form: no diacritics, lengthening strokes, spaces or hyphens; every alif bare; English in capitals."""
    out = []
    for ch in unicodedata.normalize("NFC", word):
        if ch in ALIF:
            out.append(ALIF[ch])
        elif unicodedata.category(ch) == "Mn" or ch in " -ـ":
            continue
        else:
            out.append(ch.upper())
    return "".join(out)


# ------------------------------------------------------------------ crosswords
def slots(board):
    """{'1A': cells, '2D': cells, …} from the shape of the grid, numbered row by row from the start of each row"""
    rows = board.rows
    white = {(r, c) for r, row in enumerate(rows) for c, v in enumerate(row) if v != "#"}
    out, number, corner = {}, 0, {}
    for r, c in sorted(white):
        runs = []
        for d, (dr, dc) in (("A", (0, 1)), ("D", (1, 0))):
            if (r - dr, c - dc) in white or (r + dr, c + dc) not in white:
                continue
            cells = [(r, c)]
            while (cells[-1][0] + dr, cells[-1][1] + dc) in white:
                cells.append((cells[-1][0] + dr, cells[-1][1] + dc))
            runs.append((d, cells))
        if runs:
            number += 1
            corner[f"r{r + 1}c{c + 1}"] = str(number)
            out.update({f"{number}{d}": cells for d, cells in runs})
    if board.get("corner") != corner:
        raise ValueError(f"the numbers in the grid must be {corner}")
    return out


def fillings(board, words, rows=None):
    """Every way to put one of its candidate words into each slot: equal letters at the crossings, no word twice."""
    rows, where, out = rows or board.rows, slots(board), []
    if set(where) != set(words):
        raise ValueError(f"candidates are needed for {sorted(where)}")
    start = {(r, c): v for r, row in enumerate(rows) for c, v in enumerate(row) if v not in ".#"}
    names = list(where)

    def place(i, grid, used):
        if i == len(names):
            out.append((dict(used), grid))
            return
        for w in words[names[i]]:
            s, cells = letters(w), where[names[i]]
            if len(s) != len(cells):
                raise ValueError(f"{w} does not have {len(cells)} letters")
            if w not in used.values() and all(grid.get(p, ch) == ch for p, ch in zip(cells, s)):
                place(i + 1, {**grid, **dict(zip(cells, s))}, {**used, names[i]: w})

    place(0, start, {})
    return out


def crossword(given, answer):
    """one filling only; the answer holds the words of the asked slots"""
    found = fillings(given.board, given.words)
    if len(found) != 1:
        return f"{len(found)} fillings"
    if any(b.get("corner") != given.board.corner for b in given.stepBoards):
        return "a step board has other numbers"
    used, grid = found[0]
    want = [used[k] for k in given.ask]
    return shown_steps(given, {p: {v} for p, v in grid.items()}) or want == [str(a) for a in answer] or f"the words are {want}"


def crossword_wrong(given, answer):
    """a word already in the grid disagrees with the others; [number of disagreements, the right word]"""
    where, rows = slots(given.board), given.board.rows
    wrong = where[given.wrong]
    bad = 0
    for k, words in given.words.items():
        if k != given.wrong:
            if len(words) != 1:
                return f"{k} is not certain"
            bad += sum(rows[r][c] != ch for (r, c), ch in zip(where[k], letters(words[0])) if (r, c) in wrong)
    empty = [["." if (r, c) in wrong else v for c, v in enumerate(row)] for r, row in enumerate(rows)]
    found = fillings(given.board, given.words, empty)
    if len(found) != 1:
        return f"{len(found)} fillings"
    used, grid = found[0]
    return (
        shown_steps(given, {p: {v} for p, v in grid.items()}, empty)
        or [bad, used[given.wrong]] == [answer[0], str(answer[1])]
        or f"{bad} letters disagree, the word is {used[given.wrong]}"
    )


CLOSED = {
    "season": "SPRING SUMMER AUTUMN WINTER",
    "number": "ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE",
    "day": "MONDAY TUESDAY WEDNESDAY THURSDAY FRIDAY SATURDAY SUNDAY",
    "planet": "MERCURY VENUS EARTH MARS JUPITER SATURN URANUS NEPTUNE",
}


def first_clue(given, answer):
    """the option with a single candidate word"""
    n = [sum(len(w) == int(size) for w in CLOSED[kind].split()) for kind, size in given.options]
    return [i for i, k in enumerate(n) if k == 1] == [int(answer)] or f"numbers of candidates: {n}"


def deciding_cells(given, answer):
    """the cells in which all candidate words differ"""
    n = len(given.words)
    cells = [i for i in range(int(given.cells)) if len({w[i] for w in given.words}) == n]
    return cells == [int(a) for a in answer] or f"they differ in {cells}"


def letter_count(given, answer):
    return len(letters(given.word)) == answer or f"{len(letters(given.word))} cells"


def fits_row(given, answer):
    row = given.board.rows[0]
    ok = [
        i
        for i, w in enumerate(given.options)
        if len(letters(w)) == len(row) and all(v in (".", ch) for v, ch in zip(row, letters(w)))
    ]
    return ok == [int(answer)] or f"options {ok} fit"


# ------------------------------------------------------------------ word search
WAYS = {
    "forwards": (0, 1), "backwards": (0, -1), "down": (1, 0), "up": (-1, 0),
    "down-forwards": (1, 1), "up-forwards": (-1, 1), "down-backwards": (1, -1), "up-backwards": (-1, -1),
}


def places(rows, word):
    """every straight line of cells, in the eight directions, that reads the word"""
    s, out = letters(word), []
    for r, c in itertools.product(range(len(rows)), range(len(rows[0]))):
        for dr, dc in WAYS.values():
            cells = [(r + dr * i, c + dc * i) for i in range(len(s))]
            if all(0 <= x < len(rows) and 0 <= y < len(rows[0]) and rows[x][y] == ch for (x, y), ch in zip(cells, s)):
                out.append(cells)
    return out


def marked(board):
    """the highlighted cells of a board"""
    out = set()
    for part in board.get("mark", "").split():
        ends = [(int(a) - 1, int(b) - 1) for a, b in re.findall(r"r(\d+)c(\d+)", part)]
        (r, c), (x, y) = ends[0], ends[-1]
        n = max(abs(x - r), abs(y - c))
        out |= {(r + (x - r) * i // n, c + (y - c) * i // n) for i in range(n + 1)} if n else {(r, c)}
    return out


def ends_of(cells):
    return [[cells[0][0] + 1, cells[0][1] + 1], [cells[-1][0] + 1, cells[-1][1] + 1]]


def same_letters(given):
    return all(b.rows == given.board.rows for b in given.stepBoards)


def rare_letter(given, answer):
    """[how often the rare letter occurs, first cell, last cell]; every other letter of the word is more frequent"""
    rows, found = given.board.rows, places(given.board.rows, given.word)
    count = {ch: sum(row.count(ch) for row in rows) for ch in given.word}
    if len(found) != 1 or min(count, key=count.get) != given.letter or list(count.values()).count(count[given.letter]) > 1:
        return f"{len(found)} places, letters {count}"
    if count[given.word[0]] != given.first:
        return f"the first letter occurs {count[given.word[0]]} times"
    if not same_letters(given) or marked(given.stepBoards[-1]) != set(found[0]):
        return "the last step board must mark the word"
    want = [count[given.letter], *ends_of(found[0])]
    return want == answer or f"it is {want}"


def ring(given, answer):
    """from the only first letter: the neighbours with the second letter, and the last cell of the word"""
    rows, found = given.board.rows, places(given.board.rows, given.word)
    start = [(r, c) for r, row in enumerate(rows) for c, v in enumerate(row) if v == given.word[0]]
    if len(found) != 1 or len(start) != 1:
        return f"{len(found)} places, {len(start)} first letters"
    r, c = start[0]
    second = {(r + a, c + b) for a, b in WAYS.values() if 0 <= r + a < len(rows) and 0 <= c + b < len(rows[0])}
    second = {(x, y) for x, y in second if rows[x][y] == given.word[1]}
    if not same_letters(given) or marked(given.stepBoards[0]) != second | {(r, c)} or marked(given.stepBoards[-1]) != set(found[0]):
        return "a step board marks other cells"
    want = [len(second), ends_of(found[0])[1]]
    return want == answer or f"it is {want}"


def solved_search(rows, words):
    """{word: cells} when every word stands in the grid exactly once and none contains another; else a message"""
    where = {w: places(rows, w) for w in words}
    if any(len(v) != 1 for v in where.values()):
        return str({w: len(v) for w, v in where.items()})
    norm = [letters(w) for w in words]
    if any(a in b or a[::-1] in b for a, b in itertools.permutations(norm, 2)) or any(a == a[::-1] for a in norm):
        return "a word lies inside another one"
    return {w: v[0] for w, v in where.items()}


def left_over(rows, where):
    covered = {p for cells in where.values() for p in cells}
    return [(r, c) for r, row in enumerate(rows) for c, _ in enumerate(row) if (r, c) not in covered]


def shared_cell(given, answer):
    """how many listed words run through the asked cell"""
    where = solved_search(given.board.rows, given.words)
    if isinstance(where, str):
        return where
    cell = (given.cell[0] - 1, given.cell[1] - 1)
    if not same_letters(given):
        return "a step board shows another grid"
    for b, cells in zip(given.stepBoards, [w for w in where.values() if cell in w]):
        if marked(b) != set(cells):
            return "a step board marks another word"
    n = sum(cell in cells for cells in where.values())
    return n == answer or f"{n} words"


def password(given, answer):
    """The complete puzzle: each step board marks the words found so far (given.order says which are new), and the last
    one keeps only the letters no word covers. They spell the answer in reading order."""
    rows = given.board.rows
    where = solved_search(rows, given.words)
    if isinstance(where, str):
        return where
    if sorted(w for step in given.order for w in step) != sorted(given.words):
        return "the steps do not cover the word list"
    seen = set()
    for step, b in zip(given.order, given.stepBoards):
        seen |= {p for w in step for p in where[w]}
        if marked(b) != seen or b.rows != rows:
            return f"the board after {step} marks other cells"
    rest = left_over(rows, where)
    last = given.stepBoards[len(given.order)]
    if last.rows != [[v if (r, c) in rest else "." for c, v in enumerate(row)] for r, row in enumerate(rows)]:
        return "the last board must keep exactly the remaining letters"
    if len({r for r, _ in rest}) != len(rest) or places(rows, answer):
        return "two password letters in one row, or the password stands in a line"
    word = "".join(rows[r][c] for r, c in rest)
    return word == str(answer) or f"the letters spell {word}"


def last_word(given, answer):
    """all words but one are crossed out: [letters left, letters of the missing word among them, first cell, last cell]"""
    rows = given.board.rows
    where = solved_search(rows, given.words)
    if isinstance(where, str):
        return where
    others = {w: cells for w, cells in where.items() if w != given.missing}
    if marked(given.board) != {p for cells in others.values() for p in cells}:
        return "the board must mark all other words"
    rest, final = left_over(rows, others), left_over(rows, where)
    if len(final) != given.length or not same_letters(given) or marked(given.stepBoards[-1]) != set(where[given.missing]):
        return "the length of the password or the last board is wrong"
    want = [len(rest), len(rest) - len(final), *ends_of(where[given.missing])]
    return want == answer or f"it is {want}"


def reads_at(given, answer):
    """the option whose cell and direction read the word"""
    found = places(given.board.rows, given.word)
    ok = []
    for i, o in enumerate(given.options):
        (r, c), (a, b) = o.at, WAYS[o.way]
        if any(cells[:2] == [(r - 1, c - 1), (r - 1 + a, c - 1 + b)] for cells in found):
            ok.append(i)
    return len(found) == 1 and ok == [int(answer)] or f"options {ok}"


def remaining_word(given, answer):
    rows, m = given.board.rows, marked(given.board)
    where = solved_search(rows, given.words)
    if isinstance(where, str):
        return where
    if {p for cells in where.values() for p in cells} != m:
        return "the board must mark exactly the listed words"
    word = "".join(v for r, row in enumerate(rows) for c, v in enumerate(row) if (r, c) not in m)
    return [i for i, o in enumerate(given.options) if o == word] == [int(answer)] or f"the letters spell {word}"


def grid_form(given, answer):
    s = letters(given.word)
    return [i for i, o in enumerate(given.options) if o.replace(" ", "") == s] == [int(answer)] or f"it is {s}"


# ------------------------------------------------------------------ picture logic
FULL, EMPTY = "■", "×"


def fits(blocks, known):
    """every row of cells with exactly these blocks that agrees with the known cells"""
    n, out = len(known), []
    for bits in itertools.product(FULL + EMPTY, repeat=n):
        if [len(list(g)) for k, g in itertools.groupby(bits) if k == FULL] == blocks and all(k in (".", b) for k, b in zip(known, bits)):
            out.append(bits)
    return out


def certain(blocks, known):
    options = fits(blocks, known)
    if not options:
        raise ValueError("no placement fits")
    return [v.pop() if len(v) == 1 else "." for v in map(set, zip(*options))]


def blocks_of(text):
    return [] if str(text).strip() == "0" else [int(x) for x in str(text).split()]


def overlap(given, answer):
    """the steps show the first and the last placement and the certain cells; the answer lists the certain shaded ones"""
    blocks, row = blocks_of(given.board.left[0]), given.board.rows[0]
    options, sure = fits(blocks, row), certain(blocks, row)
    lines = [r for b in given.stepBoards for r in b.rows]
    if tuple(lines[0]) != max(options, key=lambda o: [x == FULL for x in o]) or tuple(lines[1]) != min(options, key=lambda o: [x == FULL for x in o]):
        return "rows 1 and 2 must be the leftmost and the rightmost placement"
    if lines[-1] != sure:
        return f"certain is {''.join(sure)}"
    return [i + 1 for i, v in enumerate(sure) if v == FULL] == answer or f"certain is {''.join(sure)}"


def line_cells(given, answer):
    """[certain new shaded cells, certain empty cells] of a single row"""
    row = given.board.rows[0]
    sure = certain(blocks_of(given.board.left[0]), row)
    bad = shown_steps(given, {(0, i): {v} for i, v in enumerate(sure) if v != "."})
    if bad or given.stepBoards[-1].rows[0] != sure:
        return bad or f"certain is {''.join(sure)}"
    want = [[i + 1 for i, v in enumerate(sure) if v == k and row[i] == "."] for k in (FULL, EMPTY)]
    return want == answer or f"it is {want}"


def picture(given, answer):
    """Each step uses the lines named in given.lines, one after the other, and shows exactly what follows from them.
    All rows of the picture are then compared with a complete search."""
    left, top = [blocks_of(x) for x in given.board.left], [blocks_of(x) for x in given.board.top]
    h, w = len(left), len(top)
    rows = [list(r) for r in given.board.rows]
    for step, b in zip(given.lines, given.stepBoards):
        before = [r[:] for r in rows]
        for name in step:
            k = int(name[1:]) - 1
            if name[0] == "r":
                rows[k] = certain(left[k], rows[k])
            else:
                for r, v in enumerate(certain(top[k], [rows[r][k] for r in range(h)])):
                    rows[r][k] = v
        if rows != b.rows or rows == before:
            return f"after {step}: {[''.join(r) for r in rows]}"
    if len(given.lines) != len(given.stepBoards):
        return "one list of lines per step board"
    found = []

    def place(r, grid):
        if r == h:
            found.append(grid)
            return
        for row in fits(left[r], ["."] * w):
            g = grid + [row]
            cols = [[len(list(x)) for k, x in itertools.groupby(col) if k == FULL] for col in zip(*g)]
            if all(len(c) <= len(t) and c[:-1] == t[: len(c) - 1] and (not c or c[-1] <= t[len(c) - 1]) for c, t in zip(cols, top)):
                if r + 1 < h or cols == top:
                    place(r + 1, g)

    place(0, [])
    if [[list(r) for r in g] for g in found] != [rows]:
        return f"{len(found)} pictures"
    shaded = sum(r.count(FULL) for r in rows)
    return shaded == answer or f"{shaded} shaded cells"


def certain_count(given, answer):
    n = certain([int(given.block)], ["."] * int(given.cells)).count(FULL)
    return n == answer or f"{n} cells"


def helpful_clue(given, answer):
    ok = [i for i, o in enumerate(given.options) if FULL in certain([int(x) for x in o], ["."] * int(given.cells))]
    return ok == [int(answer)] or f"options {ok}"


def placements(given, answer):
    n = len(fits([int(b) for b in given.blocks], ["."] * int(given.cells)))
    return n == answer or f"{n} placements"


def empty_cells(given, answer):
    sure = certain(blocks_of(given.board.left[0]), given.board.rows[0])
    ok = [i for i, c in enumerate(given.options) if sure[c - 1] == EMPTY]
    return ok == [int(a) for a in answer] or f"options {ok}"


# ------------------------------------------------------------------ logic grid
KINDS = {
    "at": lambda a, b: a == b,
    "notAt": lambda a, b: a != b,
    "same": lambda a, b: a == b,
    "not": lambda a, b: a != b,
    "next": lambda a, b: abs(a - b) == 1,
    "right": lambda a, b: b == a + 1,
    "before": lambda a, b: a < b,
}


def seatings(given):
    """Every seating {item: seat}: each category (a word of given.groups, one letter per item) is a permutation."""
    m = len(given.groups[0])
    out = []
    for orders in itertools.product(*(itertools.permutations(range(1, m + 1)) for _ in given.groups)):
        seat = {x: s for items, order in zip(given.groups, orders) for x, s in zip(items, order)}
        if all(KINDS[t](seat[a], seat[b] if isinstance(b, str) else b) for t, a, b in given.clues):
            out.append(seat)
    return out


def seat_board(given, found):
    if "board" not in given:
        return ""
    possible = {}
    for seat in found:
        for r, items in enumerate(given.groups):
            for x in items:
                possible.setdefault((r, seat[x] - 1), set()).add(x)
    return shown_steps(given, possible)


def seats(given, answer):
    """the only possible seat of every asked item"""
    found = seatings(given)
    if not found:
        return "the clues contradict each other"
    got = [sorted({s[x] for s in found}) for x in given.ask]
    return seat_board(given, found) or got == [[a] for a in answer] or f"possible seats: {got}"


def seat_options(given, answer):
    """every possible seat of one item"""
    found = seatings(given)
    got = sorted({s[given.ask] for s in found})
    return seat_board(given, found) or got == answer or f"possible seats: {got}"


def assumption(given, answer):
    """`given.suppose` agrees with every clue but one (given.broken), and is impossible with all of them"""
    if any(s[given.suppose[0]] == given.suppose[1] for s in seatings(given)):
        return "the assumption is possible"
    fewer = type(given)({**given, "clues": [c for i, c in enumerate(given.clues) if i != given.broken - 1]})
    if not any(s[given.suppose[0]] == given.suppose[1] for s in seatings(fewer)):
        return "the assumption already fails without that clue"
    return seats(given, answer)


def all_seated(given, answer):
    found = seatings(given)
    if len(found) != 1:
        return f"{len(found)} solutions"
    for i in range(len(given.clues)):
        fewer = type(given)({**given, "clues": given.clues[:i] + given.clues[i + 1 :]})
        if len(seatings(fewer)) == 1:
            return f"clue {i + 1} is not needed"
    last = given.stepBoards[-1].rows
    if any(v == "." or v.startswith(":") for row in last for v in row):
        return "the last board is not complete"
    return seats(given, answer)


def options_seat(given, answer):
    return seat_options(given, [given.seats[int(a)] for a in answer])


def follows(given, answer):
    """the options (clues themselves) that hold in every seating"""
    found = seatings(given)
    ok = [i for i, (t, a, b) in enumerate(given.options) if all(KINDS[t](s[a], s[b] if isinstance(b, str) else b) for s in found)]
    return bool(found) and ok == [int(answer)] or f"options {ok}"


# ------------------------------------------------------------------ mine detection
MINE, SAFE = "●", "×"


def around(rows, r, c):
    return [
        (x, y)
        for x in range(r - 1, r + 2)
        for y in range(c - 1, c + 2)
        if (x, y) != (r, c) and 0 <= x < len(rows) and 0 <= y < len(rows[0])
    ]


def mine_sets(board, total=None):
    """every set of mines that agrees with the numbers, the marks and the total"""
    rows = board.rows
    clue = {(r, c): int(v) for r, row in enumerate(rows) for c, v in enumerate(row) if v.isdigit()}
    fixed = {(r, c) for r, row in enumerate(rows) for c, v in enumerate(row) if v == MINE}
    free = [(r, c) for r, row in enumerate(rows) for c, v in enumerate(row) if v == "."]
    out, mines = [], set(fixed)

    def fine(done):
        for (r, c), k in clue.items():
            near = around(rows, r, c)
            have = sum(p in mines for p in near)
            if have > k or have + sum(p in done for p in near) < k:
                return False
        return total is None or len(mines) <= total <= len(mines) + len(done)

    def rec(i):
        if not fine(set(free[i:])):
            return
        if i == len(free):
            out.append(frozenset(mines))
            return
        rec(i + 1)
        mines.add(free[i])
        rec(i + 1)
        mines.discard(free[i])

    rec(0)
    return out


def mine_state(given):
    found = mine_sets(given.board, given.get("total"))
    if not found:
        raise ValueError("no arrangement of mines fits")
    rows = given.board.rows
    state = {}
    for r, row in enumerate(rows):
        for c, v in enumerate(row):
            if v.isdigit():
                state[r, c] = {v}
            else:
                state[r, c] = {MINE if (r, c) in f else SAFE for f in found}
    return found, state


def mines(given, answer):
    """[certain mines, certain safe cells] among the cells that are still open"""
    found, state = mine_state(given)
    opened = [(r, c) for r, row in enumerate(given.board.rows) for c, v in enumerate(row) if v == "."]
    want = [[[r + 1, c + 1] for r, c in opened if state[r, c] == {k}] for k in (MINE, SAFE)]
    last = given.stepBoards[-1].rows
    if any((last[r][c] == ".") != (len(state[r, c]) > 1) for r, c in opened):
        return "the last board must show exactly the certain cells"
    return shown_steps(given, state) or want == answer or f"it is {want}"


def mines_total(given, answer):
    """as `mines`, and without the total nothing would be certain"""
    without = mine_sets(given.board)
    if len({(answer[0][0][0] - 1, answer[0][0][1] - 1) in f for f in without}) != 2:
        return "the total is not needed"
    return mines(given, answer)


def mines_complete(given, answer):
    found, state = mine_state(given)
    if len(found) != 1 or len(mine_sets(given.board)) < 2:
        return f"{len(found)} arrangements, or the total is not needed"
    if any(v == "." for row in given.stepBoards[-1].rows for v in row):
        return "the last board is not complete"
    want = [[r + 1, c + 1] for r, c in sorted(found[0])]
    return shown_steps(given, state) or want == answer or f"the mines are {want}"


def mine_statement(given, answer):
    _, state = mine_state(given)
    ok = [i for i, o in enumerate(given.options) if state[o.at[0] - 1, o.at[1] - 1] == {MINE if o["is"] == "mine" else SAFE}]
    want = answer if isinstance(answer, list) else [answer]
    return ok == [int(a) for a in want] or f"options {ok}"


# ------------------------------------------------------------------ sliding tiles
def tiles(board):
    return tuple(0 if v == "." else int(v) for row in board.rows for v in row)


def moves(state, h, w, frozen=()):
    z = state.index(0)
    r, c = divmod(z, w)
    for x, y in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        i = x * w + y
        if 0 <= x < h and 0 <= y < w and i not in frozen:
            s = list(state)
            s[z], s[i] = s[i], 0
            yield state[i], tuple(s)


def replay(state, sequence, h, w):
    out = [state]
    for t in sequence:
        state = dict(moves(state, h, w)).get(int(t))
        if state is None:
            return None
        out.append(state)
    return out


def goal(n):
    return (*range(1, n * n), 0)


def reachable(state, h, w, frozen=()):
    """{position: fewest moves}"""
    dist, queue = {state: 0}, deque([state])
    while queue:
        s = queue.popleft()
        for _, t in moves(s, h, w, frozen):
            if t not in dist:
                dist[t] = dist[s] + 1
                queue.append(t)
    return dist


@lru_cache(None)
def three():
    """The 3×3 board: fewest moves to the goal for every position; the solvable ones are those with an even number."""
    dist = reachable(goal(3), 3, 3)
    even = sum(inversions(p) % 2 == 0 for p in itertools.permutations(range(9)))
    if len(dist) != even or any(inversions(p) % 2 for p in dist):
        raise ValueError("parity does not decide the 3×3 board")
    return dist


def inversions(state):
    s = [t for t in state if t]
    return sum(a > b for a, b in itertools.combinations(s, 2))


def rows_below(state, w):
    return len(state) // w - 1 - state.index(0) // w


@lru_cache(None)
def four():
    """The 4×4 board: the first row and then the first column can be finished from every position, by complete search
    over the places of the named tiles; the last 3×3 cells are the 3×3 board. So parity decides here too."""

    def always(cells, named, h, w, blocked):
        # positions of the space and the named tiles on the free cells; all of them connected
        free = [i for i in range(h * w) if i not in blocked]
        start = tuple(cells) + (next(i for i in free if i not in cells),)
        seen, queue = {start}, deque([start])
        while queue:
            s = queue.popleft()
            r, c = divmod(s[-1], w)
            for x, y in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                i = x * w + y
                if 0 <= x < h and 0 <= y < w and i not in blocked:
                    t = tuple(s[-1] if p == i else p for p in s[:-1]) + (i,)
                    if t not in seen:
                        seen.add(t)
                        queue.append(t)
        n, k = len(free), named + 1
        total = 1
        for j in range(k):
            total *= n - j
        return len(seen) == total

    return (
        always([0, 1], 2, 4, 4, set())
        and always([2, 3], 2, 4, 4, {0, 1})
        and always([4, 8, 12], 3, 4, 4, {0, 1, 2, 3})
        and len(three()) == 181440
    )


def solvable(state, w):
    if w == 3:
        return state in three()
    if not four():
        raise ValueError("the 4×4 argument fails")
    return (inversions(state) + rows_below(state, w)) % 2 == 0


def slide_steps(given, path):
    """the step boards are positions of the replay, in order; the last one is its end"""
    at = 0
    for b in given.stepBoards:
        s = tiles(b)
        if s not in path[at + 1 :]:
            return "a step board is not reached by the moves"
        at = path.index(s, at + 1)
    return None if at == len(path) - 1 else "the last step board is not the end of the moves"


def slide_all(given, answer):
    """the moves of the answer solve the board; none shorter does"""
    start = tiles(given.board)
    path = replay(start, answer, 3, 3)
    if not path or path[-1] != goal(3):
        return "the moves do not solve the board"
    if three()[start] != len(answer):
        return f"{three()[start]} moves are enough"
    return slide_steps(given, path) or True


def slide_row(given, answer):
    """the first row is finished with these moves; none shorter does it; impossible while 1 and 2 stay in place"""
    start = tiles(given.board)
    path = replay(start, answer, 3, 3)
    if not path or path[-1][:3] != (1, 2, 3) or start[:2] != (1, 2) or start[5] != 3:
        return "the moves do not finish the row"
    best = min(d for s, d in reachable(start, 3, 3).items() if s[:3] == (1, 2, 3))
    if best != len(answer) or any(s[2] == 3 for s in reachable(start, 3, 3, (0, 1))):
        return f"fewest moves: {best}"
    return slide_steps(given, path) or True


def count_inversions(given, answer):
    s, w = tiles(given.board), len(given.board.rows)
    if (inversions(s) % 2 == 0) != solvable(s, w):
        return "parity and search disagree"
    return inversions(s) == answer or f"{inversions(s)} inversions"


def four_parity(given, answer):
    """[inversions, rows between the space and the last row, sum]; the shown moves solve the board"""
    s = tiles(given.board)
    want = [inversions(s), rows_below(s, 4), inversions(s) + rows_below(s, 4)]
    path = replay(s, given.moves, 4, 4)
    if not path or path[-1] != goal(4) or not solvable(s, 4):
        return "the shown moves do not solve the board"
    return slide_steps(given, path) or want == answer or f"it is {want}"


def solvable_boards(given, answer):
    ok = [i for i, b in enumerate(given.boards) if solvable(tiles(b), len(b.rows))]
    return ok == [int(a) for a in answer] or f"boards {ok}"


def may_stay(given, answer):
    """the option (tiles that never move) that is possible and leaves the most tiles alone"""
    start = tiles(given.board)
    ok = []
    for i, stay in enumerate(given.options):
        frozen = [start.index(int(t)) for t in stay]
        if any(s[:3] == (1, 2, 3) for s in reachable(start, 3, 3, frozen)):
            ok.append((len(stay), i))
    return max(ok)[1] == int(answer) and [k for k, _ in ok].count(max(ok)[0]) == 1 or f"possible: {ok}"


# ------------------------------------------------------------------ memory pairs
SUP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")


def value(card):
    """the exact value of a card: 7×8, 27+18, 3/8, 0.35, 2³"""
    card = str(card)
    if m := re.fullmatch(r"(\d+)([×+])(\d+)", card):
        a, b = int(m[1]), int(m[3])
        return Fraction(a * b if m[2] == "×" else a + b)
    if m := re.fullmatch(r"(\d+)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)", card):
        return Fraction(int(m[1]) ** int(m[2].translate(SUP)))
    return Fraction(card)


def partner(given, answer):
    """the only remembered card with the value of the turned one"""
    turned = value(given.board.rows[given.turned[0] - 1][given.turned[1] - 1])
    cells = [
        [r + 1, c + 1]
        for r, row in enumerate(given.board.rows)
        for c, v in enumerate(row)
        if v not in "?." and value(v) == turned and [r + 1, c + 1] != given.turned
    ]
    return cells == [answer] or f"partners: {cells}"


@lru_cache(None)
def deals(known, unknown):
    """Every way the unknown cards can lie: the values of the known cards (no two alike), each once more, and pairs of
    new values. Cards are numbered by value, so equal numbers are partners."""
    new = (unknown - known) // 2
    cards = [*range(known), *[known + i // 2 for i in range(2 * new)]]
    return sorted(set(itertools.permutations(cards)))


def turn_chance(known, unknown, first, second):
    """Chance that this turn finds a pair. A turned card whose partner is remembered is always answered with it."""
    hit = 0
    for lay in deals(known, unknown):
        if first == "new":
            hit += lay[0] < known or (second == "new" and lay[0] == lay[1])
        else:
            hit += second == "new" and lay[0] == 0
    return Fraction(hit, len(deals(known, unknown)))


def known_unknown(board):
    cells = [v for row in board.rows for v in row]
    seen = [value(v) for v in cells if v not in "?."]
    if len(set(seen)) != len(seen):
        raise ValueError("two remembered cards already form a pair")
    return len(seen), cells.count("?")


def order_chances(given, answer):
    """[chance when a new card comes first, chance when a remembered card comes first]"""
    k, u = known_unknown(given.board)
    want = [turn_chance(k, u, "new", "new"), turn_chance(k, u, "known", "new")]
    return want == [Fraction(str(a)) for a in answer] or f"it is {want}"


def second_card(given, answer):
    """The first card is new and its partner unknown. A new second card: [chance of its partner, chance of the partner
    of an older remembered card]; a remembered second card never completes the pair."""
    cells = [v for row in given.board.rows for v in row]
    k, u = known_unknown(given.board)
    if given.turned not in cells:
        return "the turned card is not on the board"
    # card number k - 1 is the one just turned; the second card is the first unknown one
    lays = deals(k, u)
    want = [Fraction(sum(x[0] == k - 1 for x in lays), len(lays)), Fraction(sum(x[0] < k - 1 for x in lays), len(lays))]
    return want == [Fraction(str(a)) for a in answer] or f"it is {want}"


def outcomes(known, unknown):
    """Every possible turn as a list of (known, unknown, turns used); a complete remembered pair is taken at once."""
    k, u, out = known, unknown, []
    fresh = u - k
    first = [(k - 1, u - 1, 1)] if k else []
    if fresh:
        two = [(k, u - 2, 1)] + ([(k, u - 2, 2)] if k else []) + ([(k + 2, u - 2, 1)] if fresh > 2 else [])
        out.append(("new, new", first + two))
        if k:
            out.append(("new, known", first + [(k + 1, u - 1, 1)]))
    else:
        out.append(("new, partner", first))
    if k:
        rest = ([(k - 1, u - 1, 2)] if k > 1 else []) + ([(k + 1, u - 1, 1)] if fresh else [])
        out.append(("known, new", [(k - 1, u - 1, 1)] + rest))
    return out


@lru_cache(None)
def worst(known, unknown):
    """fewest turns that are enough with perfect memory, whatever the cards show"""
    if not unknown:
        return 0
    return min(max(t + worst(a, b) for a, b, t in o) for _, o in outcomes(known, unknown))


@lru_cache(None)
def new_new(known, unknown):
    """the same for the method of the lesson: always new cards, unless a partner is known"""
    if not unknown:
        return 0
    return max(t + new_new(a, b) for a, b, t in outcomes(known, unknown)[0][1])


def most_turns(given, answer):
    """[fewest turns, turns that always suffice]; the lesson's method needs no more than any other"""
    n = given.pairs
    if any(worst(0, 2 * i) != 2 * i - 1 or new_new(0, 2 * i) != 2 * i - 1 for i in range(1, 16)):
        return "the rule 2n - 1 fails"
    want = [n, worst(0, 2 * n)]
    return want == answer or f"it is {want}"


def enough_turns(given, answer):
    return worst(0, 2 * given.pairs) == answer or f"{worst(0, 2 * given.pairs)} turns"


def memory_game(given, answer):
    """Plays the lesson's method in reading order on the hidden layout and compares the board after every turn."""
    cards = [str(v) for row in given.layout for v in row]
    w = len(given.layout[0])
    if sorted(map(value, cards)) != sorted(2 * sorted(set(map(value, cards)))):
        return "the cards are not pairs"
    state, turns, boards = ["?"] * len(cards), 0, []

    def remembered(i):
        return next((j for j, v in enumerate(state) if v not in "?." and j != i and value(v) == value(cards[i])), None)

    while any(v != "." for v in state):
        turns += 1
        ready = [i for i, v in enumerate(state) if v not in "?." and remembered(i) is not None]
        if ready:
            pair = ready[:2]
        else:
            i = state.index("?")
            state[i] = cards[i]
            j = remembered(i)
            if j is None:
                j = state.index("?")
                state[j] = cards[j]
            pair = [i, j]
        if value(cards[pair[0]]) == value(cards[pair[1]]):
            for i in pair:
                state[i] = "."
        boards.append([state[r * w : r * w + w] for r in range(len(given.layout))])
    if [b.rows for b in given.stepBoards] != boards:
        return f"the boards are {boards}"
    return turns == answer or f"{turns} turns"


def best_turn(given, answer):
    k, u = known_unknown(given.board)
    chance = [turn_chance(k, u, *o) for o in given.options]
    return chance.index(max(chance)) == int(answer) and chance.count(max(chance)) == 1 or f"chances {chance}"


def which_card(given, answer):
    ok = [i for i, o in enumerate(given.options) if value(o) == value(given.turned)]
    return ok == [int(answer)] or f"options {ok}"


CHECKS = {
    "ex-crossword-letter": crossword,
    "ex-crossword-two-clues": crossword,
    "ex-crossword-phrase": crossword,
    "ex-crossword-wrong": crossword_wrong,
    "ex-crossword-complete": crossword,
    "ex-crossword-arabic": crossword,
    "chk-crossword-start": first_clue,
    "chk-crossword-decide": deciding_cells,
    "chk-crossword-arabic-cells": letter_count,
    "chk-crossword-arabic-end": fits_row,
    "ex-wordsearch-rare": rare_letter,
    "ex-wordsearch-ring": ring,
    "ex-wordsearch-shared": shared_cell,
    "ex-wordsearch-last-word": last_word,
    "ex-wordsearch-password": password,
    "ex-wordsearch-arabic": password,
    "chk-wordsearch-direction": reads_at,
    "chk-wordsearch-arabic-order": remaining_word,
    "chk-wordsearch-arabic-form": grid_form,
    "ex-nonogram-overlap": overlap,
    "ex-nonogram-two-blocks": overlap,
    "ex-nonogram-reach": line_cells,
    "ex-nonogram-gap": line_cells,
    "ex-nonogram-complete": picture,
    "chk-nonogram-certain": certain_count,
    "chk-nonogram-clue": helpful_clue,
    "chk-nonogram-placements": placements,
    "chk-nonogram-empty": empty_cells,
    "ex-logicgrid-same": seats,
    "ex-logicgrid-negative": seats,
    "ex-logicgrid-order": seat_options,
    "ex-logicgrid-contradiction": assumption,
    "ex-logicgrid-complete": all_seated,
    "chk-logicgrid-next": options_seat,
    "chk-logicgrid-chain": lambda given, answer: seats(given, [answer]),
    "chk-logicgrid-follows": follows,
    "ex-mines-all": mines,
    "ex-mines-done": mines,
    "ex-mines-inside": mines,
    "ex-mines-difference": mines,
    "ex-mines-total": mines_total,
    "ex-mines-complete": mines_complete,
    "chk-mines-around": mine_statement,
    "chk-mines-compare": mine_statement,
    "ex-sliding-corner": slide_all,
    "ex-sliding-row": slide_row,
    "ex-sliding-inversions": count_inversions,
    "ex-sliding-swapped": count_inversions,
    "ex-sliding-four": four_parity,
    "ex-sliding-complete": slide_all,
    "chk-sliding-count": count_inversions,
    "chk-sliding-solvable": solvable_boards,
    "chk-sliding-stay": may_stay,
    "ex-memory-value": partner,
    "ex-memory-first": order_chances,
    "ex-memory-second": second_card,
    "ex-memory-most": most_turns,
    "ex-memory-complete": memory_game,
    "chk-memory-partner": which_card,
    "chk-memory-turns": enough_turns,
    "chk-memory-order": best_turn,
}
