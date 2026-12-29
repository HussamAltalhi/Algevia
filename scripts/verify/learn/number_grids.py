"""Checks of the tutorials for Sudoku, sum grids, arithmetic cages and inequality grids: every board is solved here by
complete search, independently of the text and of the app's own solvers."""
import functools
import itertools
import math
import re
import types


def signs(board):
    """[(cell, cell)]: the first cell holds the smaller number"""
    out = []
    for a, b, s, c, d in re.findall(r"r(\d+)c(\d+)([<>])r(\d+)c(\d+)", board.get("signs", "")):
        x, y = (int(a) - 1, int(b) - 1), (int(c) - 1, int(d) - 1)
        out.append((x, y) if s == "<" else (y, x))
    return out


def given_cells(rows):
    return {(r, c): int(v) for r, row in enumerate(rows) for c, v in enumerate(row) if re.fullmatch(r"\d+", v)}


def latin(board):
    """All Latin squares that agree with the given numbers and the signs."""
    n, fixed, less = len(board.rows), given_cells(board.rows), signs(board)
    out, grid = [], {}

    def place(i):
        if i == n * n:
            out.append(dict(grid))
            return
        r, c = divmod(i, n)
        for v in [fixed[r, c]] if (r, c) in fixed else range(1, n + 1):
            if any(grid[r, k] == v for k in range(c)) or any(grid[k, c] == v for k in range(r)):
                continue
            grid[r, c] = v
            if all(grid[a] < grid[b] for a, b in less if a in grid and b in grid):
                place(i + 1)
            del grid[r, c]

    place(0)
    return out


def shown_steps(given, solutions):
    """Every number and every pencil mark shown in the steps agrees with the solutions, and nothing shown disappears;
    lines, signs, targets, clues and black cells stay those of the problem."""
    before = given.board.rows
    for i, b in enumerate(given.stepBoards):
        if any(b.get(k) != given.board.get(k) for k in ("boxes", "regions", "corner", "signs", "axes")):
            return f"step board {i + 1}: another grid than in the problem"
        for r, row in enumerate(b.rows):
            for c, v in enumerate(row):
                if "#" in before[r][c] + v or "\\" in before[r][c] + v:
                    if before[r][c] != v:
                        return f"step board {i + 1}: r{r + 1}c{c + 1} was {before[r][c]}"
                    continue
                values = {s[r, c] for s in solutions if (r, c) in s}
                if re.fullmatch(r"\d+", v) and values != {int(v)}:
                    return f"step board {i + 1}: r{r + 1}c{c + 1} shows {v}, possible: {sorted(values)}"
                if v.startswith(":") and not values <= {int(x) for x in v[1:]}:
                    return f"step board {i + 1}: the marks of r{r + 1}c{c + 1} miss one of {sorted(values)}"
                old = before[r][c]
                if re.fullmatch(r"\d+", old) and old != v:
                    return f"step board {i + 1}: r{r + 1}c{c + 1} lost its number"
        before = b.rows
    return None


def values_of(cells, solutions):
    return [sorted({s[r - 1, c - 1] for s in solutions}) for r, c in cells]


def latin_cells(given, answer):
    """`cells` have exactly one possible number each: the answer, in the same order"""
    found = latin(given.board)
    if not found:
        return "the board has no solution"
    return shown_steps(given, found) or values_of(given.cells, found) == [[int(a)] for a in answer] or "other numbers are possible"


def cell_values(given, answer):
    """every number the asked cell can hold in some solution"""
    found = latin(given.board)
    return shown_steps(given, found) or values_of([given.cell], found)[0] == [int(a) for a in answer] or "other numbers are possible"


def place_of(given, answer):
    """the only cell of the asked row that can hold the number"""
    found = latin(given.board)
    r = int(given.row) - 1
    cells = {(r + 1, c + 1) for f in found for c in range(len(given.board.rows)) if f[r, c] == int(given.number)}
    return shown_steps(given, found) or cells == {tuple(int(a) for a in answer)} or f"it can stand in {sorted(cells)}"


def options_row(given, answer):
    """as row_values, for the options 1, 2, 3, …: the positions of the possible numbers"""
    return row_values(given, [int(a) + 1 for a in answer])


def column_of(given, answer):
    return place_of(given, [given.row, answer])


def latin_unique(given, answer):
    """the board has one solution, and its rows are the answer"""
    found = latin(given.board)
    if len(found) != 1:
        return f"{len(found)} solutions"
    n = len(given.board.rows)
    rows = [int("".join(str(found[0][r, c]) for c in range(n))) for r in range(n)]
    return shown_steps(given, found) or rows == [int(a) for a in answer] or f"the solution is {rows}"


def row_values(given, answer):
    """the numbers a cell of a single row can hold, from its signs and given numbers alone"""
    row, less = given.board.rows[0], signs(given.board)
    n = len(row)
    fits = [
        p
        for p in itertools.permutations(range(1, n + 1))
        if all(p[a[1]] < p[b[1]] for a, b in less) and all(v == "." or int(v) == p[i] for i, v in enumerate(row))
    ]
    return sorted({p[int(given.column) - 1] for p in fits}) == [int(a) for a in answer] or "other numbers are possible"


CHECKS = {
    "ex-futoshiki-chain": row_values,
    "ex-futoshiki-chain-given": row_values,
    "ex-futoshiki-place": place_of,
    "ex-futoshiki-not-largest": cell_values,
    "ex-futoshiki-pair": latin_cells,
    "ex-futoshiki-complete": latin_unique,
    "chk-futoshiki-chain-start": options_row,
    "chk-futoshiki-one": column_of,
}


# ------------------------------------------------------------------ Sudoku
def straight(first, last):
    (a, b), (c, d) = first, last
    n = max(abs(c - a), abs(d - b))
    return {(a + (c - a) * i // max(n, 1), b + (d - b) * i // max(n, 1)) for i in range(n + 1)}


def highlighted(board):
    """the cells of `mark`"""
    out = set()
    for part in board.get("mark", "").split():
        ends = [tuple(int(x) - 1 for x in re.fullmatch(r"r(\d+)c(\d+)", e).groups()) for e in part.split("-")]
        out |= straight(ends[0], ends[-1])
    return out


def marks(board):
    """{cell: the pencil marks shown in it}"""
    return {(r, c): {int(x) for x in v[1:]} for r, row in enumerate(board.rows) for c, v in enumerate(row) if v.startswith(":")}


def units(board):
    """rows, columns and boxes, each a tuple of cells"""
    n = len(board.rows)
    h, w = map(int, board.boxes.split("x"))
    rows = [tuple((r, c) for c in range(n)) for r in range(n)]
    columns = [tuple((r, c) for r in range(n)) for c in range(n)]
    boxes = [tuple((r + i, c + k) for i in range(h) for k in range(w)) for r in range(0, n, h) for c in range(0, n, w)]
    return rows, columns, boxes


def pencil(digits, groups):
    """{empty cell: digits that its row, column and box do not hold}, from the shown digits alone"""
    cells = {x for g in groups for u in g for x in u}
    n = len(groups[0])
    seen = {x: {digits.get(y) for g in groups for u in g if x in u for y in u} for x in cells}
    return {x: set(range(1, n + 1)) - seen[x] for x in cells if x not in digits}


@functools.lru_cache(maxsize=None)
def sudoku_solutions(rows, boxes):
    """Complete search on the digits, always in the cell with the fewest possibilities; stops at the second solution."""
    board = types.SimpleNamespace(rows=rows, boxes=boxes)
    grid, groups, out = given_cells(rows), units(board), []
    n = len(rows)
    all_units = [u for g in groups for u in g]
    if any(len({grid[x] for x in u if x in grid}) != sum(x in grid for x in u) for u in all_units):
        return ()
    peers = {x: {y for u in all_units if x in u for y in u} - {x} for u in groups[0] for x in u}

    def search():
        best = None
        for x in peers:
            if x not in grid:
                free = set(range(1, n + 1)) - {grid.get(y) for y in peers[x]}
                if best is None or len(free) < len(best[1]):
                    best = x, free
        if best is None:
            out.append(dict(grid))
            return
        for v in sorted(best[1]):
            grid[best[0]] = v
            search()
            del grid[best[0]]
            if len(out) > 1:
                return

    search()
    return tuple(out)


def naked_singles(p, groups):
    return {(x, v) for x, m in p.items() if len(m) == 1 for v in m}


def places(p, unit, v):
    return tuple(x for x in unit if v in p.get(x, ()))


def hidden_singles(p, groups):
    n = len(groups[0])
    return {(w[0], v) for g in groups for u in g for v in range(1, n + 1) if len(w := places(p, u, v)) == 1}


# Each strategy: [(cells of the pattern, its digits, {(cell, digit) that it removes})], only where it removes something.
def pointing_pairs(p, groups):
    """a digit whose only places in a box lie in one row or column"""
    return confined(p, groups[2], groups[0] + groups[1])


def box_line_reductions(p, groups):
    """a digit whose only places in a row or column lie in one box"""
    return confined(p, groups[0] + groups[1], groups[2])


def confined(p, inside, others):
    out = []
    for u in inside:
        for v in range(1, 10):
            w = places(p, u, v)
            for o in others:
                gone = {(x, v) for x in places(p, o, v) if x not in w}
                if len(w) > 1 and set(w) <= set(o) and gone:
                    out.append((set(w), (v,), gone))
    return out


def naked_pairs(p, groups):
    out = []
    for u in [u for g in groups for u in g]:
        for a, b in itertools.combinations([x for x in u if len(p.get(x, ())) == 2], 2):
            gone = {(x, v) for v in p[a] for x in places(p, u, v) if x not in (a, b)}
            if p[a] == p[b] and gone:
                out.append(({a, b}, tuple(sorted(p[a])), gone))
    return out


def hidden_pairs(p, groups):
    out = []
    for u in [u for g in groups for u in g]:
        for v, w in itertools.combinations(range(1, 10), 2):
            cells = places(p, u, v)
            if len(cells) == 2 and cells == places(p, u, w):
                gone = {(x, k) for x in cells for k in p[x] - {v, w}}
                if gone:
                    out.append((set(cells), (v, w), gone))
    return out


def x_wings(p, groups):
    """a digit with exactly two places in each of two rows, in the same two columns (or with rows and columns exchanged)"""
    out = []
    for lines, axis in ((groups[0], 1), (groups[1], 0)):
        for v in range(1, 10):
            for a, b in itertools.combinations(lines, 2):
                w, k = places(p, a, v), places(p, b, v)
                across = {x[axis] for x in w}
                if len(w) == len(k) == 2 and across == {x[axis] for x in k}:
                    gone = {(x, v) for x in p if v in p[x] and x[axis] in across and x not in w + k}
                    if gone:
                        out.append((set(w + k), (v,), gone))
    return out


STRATEGIES = [pointing_pairs, box_line_reductions, naked_pairs, hidden_pairs, x_wings]


# ---- the strategies of the second Sudoku tutorial
def naked_triples(p, groups):
    """three cells of a unit that together hold three digits"""
    out = []
    for u in [u for g in groups for u in g]:
        for cells in itertools.combinations([x for x in u if 2 <= len(p.get(x, ())) <= 3], 3):
            digits = set().union(*(p[x] for x in cells))
            gone = {(x, v) for v in digits for x in places(p, u, v) if x not in cells}
            if len(digits) == 3 and gone:
                out.append((set(cells), tuple(sorted(digits)), gone))
    return out


def hidden_triples(p, groups):
    """three digits of a unit that fit into three cells only"""
    out = []
    for u in [u for g in groups for u in g]:
        for digits in itertools.combinations([v for v in range(1, 10) if len(places(p, u, v)) in (2, 3)], 3):
            cells = set().union(*(places(p, u, v) for v in digits))
            gone = {(x, k) for x in cells for k in p[x] - set(digits)}
            if len(cells) == 3 and gone:
                out.append((cells, digits, gone))
    return out


def swordfish(p, groups):
    """a digit whose places in three rows lie in the same three columns (or with rows and columns exchanged)"""
    out = []
    for lines, axis in ((groups[0], 1), (groups[1], 0)):
        for v in range(1, 10):
            for three in itertools.combinations([w for u in lines if len(w := places(p, u, v)) in (2, 3)], 3):
                cells = set().union(*three)
                across = {x[axis] for x in cells}
                gone = {(x, v) for x in p if v in p[x] and x[axis] in across and x not in cells}
                if len(across) == 3 and gone:
                    out.append((cells, (v,), gone))
    return out


def sees(a, b, groups):
    return a != b and any(a in u and b in u for g in groups for u in g)


def wings(p, groups, size):
    out = []
    for pivot in [x for x in p if len(p[x]) == size]:
        near = [x for x in p if len(p[x]) == 2 and sees(x, pivot, groups)]
        for a, b in itertools.combinations(near, 2):
            z = p[a] & p[b]
            if len(z) != 1 or p[pivot] - z != p[a] ^ p[b] or (size == 3) != (z <= p[pivot]):
                continue
            seen = [a, b] + [pivot] * (size == 3)
            gone = {(x, v) for v in z for x in p if v in p[x] and x != pivot and all(sees(x, y, groups) for y in seen)}
            if gone:
                out.append(({pivot, a, b}, (*sorted(p[pivot] - z), *z), gone))
    return out


def xy_wings(p, groups):
    return wings(p, groups, 2)


def xyz_wings(p, groups):
    return wings(p, groups, 3)


def colour_chains(p, groups):
    """[(digit, one colour, other colour)]: units with exactly two places for the digit link these places"""
    out = []
    for v in range(1, 10):
        links = {frozenset(w) for g in groups for u in g if len(w := places(p, u, v)) == 2}
        while links:
            sides = tuple({x} for x in links.pop())
            while True:
                more = [k for k in links if k & (sides[0] | sides[1])]
                if not more:
                    break
                for k in more:
                    links.discard(k)
                    for x in k:
                        for i in (0, 1):
                            if x in sides[i]:
                                sides[1 - i].update(k - {x})
            out.append((v, *sides))
    return out


def colouring(p, groups):
    """a cell that sees both colours loses the digit; so does a colour with two cells that see each other"""
    out = []
    for v, one, two in colour_chains(p, groups):
        if len(one | two) < 4:
            continue
        for a in (one, two):
            if any(sees(x, y, groups) for x in a for y in a):
                out.append((one | two, (v,), {(x, v) for x in a}))
        both = {(x, v) for x in p if v in p[x] and x not in one | two and all(any(sees(x, y, groups) for y in a) for a in (one, two))}
        if both:
            out.append((one | two, (v,), both))
    return out


ALL_STRATEGIES = [*STRATEGIES[:-1], naked_triples, hidden_triples, x_wings, swordfish, xy_wings, xyz_wings, colouring]


def one_solution(given):
    """(solution, digits, units, pencil marks) of the shown grid, or what is wrong with it"""
    board = given.board
    found = sudoku_solutions(tuple(map(tuple, board.rows)), board.boxes)
    if len(found) != 1:
        return "the grid has no solution" if not found else "the grid has several solutions"
    digits, groups = given_cells(board.rows), units(board)
    p = pencil(digits, groups)
    if any(m != p[x] for x, m in marks(board).items()):
        return "the marks shown in the problem are not those of the grid"
    return shown_steps(given, found) or (found[0], digits, groups, p)


def sudoku_candidates(given, answer):
    """all digits that the row, the column and the box leave for the cell"""
    r = one_solution(given)
    if isinstance(r, str):
        return r
    x = (int(given.cell[0]) - 1, int(given.cell[1]) - 1)
    shown = [m for b in given.stepBoards for y, m in marks(b).items() if y == x]
    return all(m == r[3][x] for m in shown) and sorted(r[3][x]) == [int(a) for a in answer] or f"the candidates are {sorted(r[3][x])}"


def sudoku_naked_single(given, answer):
    return sudoku_candidates(given, [answer])


def sudoku_hidden_single(given, answer):
    """the only place of the digit in the asked box or row; no cell of the grid has a single candidate"""
    r = one_solution(given)
    if isinstance(r, str):
        return r
    solution, _, groups, p = r
    if naked_singles(p, groups):
        return "a naked single already solves a cell of this grid"
    unit = groups[2][int(given.box) - 1] if "box" in given else groups[0][int(given.row) - 1]
    where = places(p, unit, int(given.number))
    x = (int(answer[0]) - 1, int(answer[1]) - 1)
    return where == (x,) and solution[x] == given.number and len(p[x]) > 1 or f"possible places: {where}"


def sudoku_hidden_column(given, answer):
    return sudoku_hidden_single(given, [given.row, answer])


def by_strategy(strategy, order=STRATEGIES):
    """The step boards show: the pattern (highlighted), the marks after the removal, the digit that follows.
    No strategy that comes earlier in the order removes anything from the grid.
    answer: the digits of the pattern, then row, column and digit of the cell that is solved."""

    def check(given, answer):
        r = one_solution(given)
        if isinstance(r, str):
            return r
        solution, digits, groups, p = r
        if naked_singles(p, groups) or hidden_singles(p, groups):
            return "a single already solves a cell of this grid"
        for simpler in order[: order.index(strategy)]:
            if simpler(p, groups):
                return f"{simpler.__name__}: a simpler strategy already removes a candidate"
        pattern, after, solved = given.stepBoards
        hit = [h for h in strategy(p, groups) if h[0] == highlighted(pattern)]
        if len(hit) != 1:
            return "the highlighted cells do not form the pattern"
        _, values, gone = hit[0]
        if any(solution[x] == v for x, v in gone):
            return "the strategy removes a digit of the solution"
        if any(p[x] != m for x, m in marks(pattern).items()) or not hit[0][0] <= set(marks(pattern)):
            return "the marks shown before the removal are not those of the grid"
        q = {x: {v for v in m if (x, v) not in gone} for x, m in p.items()}
        if any(q[x] != m for x, m in marks(after).items()) or not {x for x, _ in gone} <= set(marks(after)):
            return "the marks shown after the removal are not those of the strategy"
        x, v = (int(answer[-3]) - 1, int(answer[-2]) - 1), int(answer[-1])
        if (x, v) not in naked_singles(q, groups) | hidden_singles(q, groups):
            return "the removal does not solve this cell"
        if given_cells(solved.rows) != {**digits, x: v}:
            return "the last board does not show exactly the solved cell"
        return tuple(int(a) for a in answer[:-3]) == values or f"the digits of the pattern are {values}"

    return check


def coloured(given, answer):
    """as by_strategy, with a second board that highlights one of the two colours of the chain"""
    first, colour, *rest = given.stepBoards
    r = one_solution(given)
    if isinstance(r, str):
        return r
    chains = colour_chains(r[3], r[2])
    if not any(a | b == highlighted(first) and highlighted(colour) in (a, b) for _, a, b in chains):
        return "the second board does not highlight one colour of the chain"
    if colour.rows != first.rows:
        return "the first two boards differ"
    return by_strategy(colouring, ALL_STRATEGIES)(types.SimpleNamespace(board=given.board, stepBoards=[first, *rest]), answer)


def sudoku_refuted(given, answer):
    """An assumed digit, the digits it forces, a row without a place for a digit. The step boards show: the marks of the
    grid, the assumed digits, the marks with them, the cell with the digit that is left. No other strategy helps.
    answer: assumed digit, row, column, digit that is left"""
    start, forced, clash, solved = given.stepBoards
    r = one_solution(types.SimpleNamespace(board=given.board, stepBoards=[start, solved]))
    if isinstance(r, str):
        return r
    solution, digits, groups, p = r
    if naked_singles(p, groups) or hidden_singles(p, groups) or any(f(p, groups) for f in ALL_STRATEGIES):
        return "an easier strategy makes progress"
    row, column, v = (int(k) for k in given.assume)
    x = (row - 1, column - 1)
    if v not in p[x] or solution[x] == v:
        return "the assumption is no wrong candidate of this cell"
    now = {**digits, x: v}
    for a, b, d in given.chain:
        q = pencil(now, groups)
        if ((int(a) - 1, int(b) - 1), int(d)) not in naked_singles(q, groups) | hidden_singles(q, groups):
            return f"{d} in row {a}, column {b} is not forced"
        now[int(a) - 1, int(b) - 1] = int(d)
    q, unit, d = pencil(now, groups), groups[0][int(given.clash.row) - 1], int(given.clash.digit)
    if places(q, unit, d) or d in (now.get(y) for y in unit):
        return "the row still has a place for the digit"
    if given_cells(forced.rows) != now or given_cells(clash.rows) != now:
        return "the boards in between do not show exactly the assumed digits"
    if any(p[y] != m for b in (start, forced) for y, m in marks(b).items()) or any(q[y] != m for y, m in marks(clash).items()):
        return "marks that are not those of the grid"
    if given_cells(solved.rows) != {**digits, x: solution[x]} or len(p[x]) != 2:
        return "the last board does not show exactly the solved cell"
    return [v, row, column, solution[x]] == [int(a) for a in answer] or "another cell or digit"


def sudoku_triple_sets(given, answer):
    """options: the marks of three cells of one row; a naked triple uses the same three digits in every arrangement"""

    def used_up(cells):
        cells = [str(c) for c in cells]
        ways = {frozenset(w) for w in itertools.product(*cells) if len(set(w)) == 3}
        return len(ways) == 1 and set("".join(cells)) == set(*ways)

    return [i for i, o in enumerate(given.options) if used_up(o)] == [int(a) for a in answer] or "other options are triples"


def sudoku_wing_digit(given, answer):
    """the digit that one of the wings holds in every arrangement of the three cells"""
    ways = [(a, b) for v in given.pivot for a in given.wings[0] for b in given.wings[1] if v not in (a, b)]
    sure = {int(z) for w in given.wings for z in w if all(z in k for k in ways)}
    return sure == {int(answer)} or f"always present: {sorted(sure)}"


def sudoku_wing_cells(given, answer):
    """options: cells; correct are those that see the digit in every arrangement of the highlighted cells"""
    groups, m = units(given.board), marks(given.board)
    pattern = sorted(highlighted(given.board))
    ways = [
        dict(zip(pattern, w))
        for w in itertools.product(*(m[x] for x in pattern))
        if all(a != b or not sees(x, y, groups) for (x, a), (y, b) in itertools.combinations(zip(pattern, w), 2))
    ]
    v = int(given.digit)
    gone = [all(any(k[x] == v and sees(x, (int(a) - 1, int(b) - 1), groups) for x in pattern) for k in ways) for a, b in given.options]
    return [i for i, g in enumerate(gone) if g] == [int(a) for a in answer] or f"the digit goes: {gone}"


def sudoku_colour_cells(given, answer):
    """options: the only places of the digit in the given rows and columns; correct are those of the only arrangement"""
    groups = units(given.board)
    cells = [(int(a) - 1, int(b) - 1) for a, b in given.options]
    if set(cells) != highlighted(given.board):
        return "the options are not the highlighted cells"
    full = [groups[0][int(k) - 1] for k in given.rows] + [groups[1][int(k) - 1] for k in given.columns]
    if any(sum(x in u for x in cells) != 2 for u in full):
        return "a row or column without exactly two places"
    ways = []
    for k in itertools.product((False, True), repeat=len(cells)):
        on = [x for x, t in zip(cells, k) if t]
        if all(sum(x in u for x in on) == 1 for u in full) and not any(sees(a, b, groups) for a in on for b in on):
            ways.append([i for i, t in enumerate(k) if t])
    return ways == [[int(a) for a in answer]] or f"possible: {ways}"


def sudoku_removed(given, answer):
    """options: cells that hold the digit as a candidate; correct are those which the highlighted pattern removes"""
    r = one_solution(given)
    if isinstance(r, str):
        return r
    _, _, groups, p = r
    v = int(given.number)
    cells = [(int(a) - 1, int(b) - 1) for a, b in given.options]
    hit = [h for h in pointing_pairs(p, groups) if h[0] == highlighted(given.board) and h[1] == (v,)]
    if len(hit) != 1 or any(v not in p[x] for x in cells):
        return "no pointing pair, or an option that does not hold the digit"
    return [i for i, x in enumerate(cells) if (x, v) in hit[0][2]] == [int(a) for a in answer] or "other cells lose the digit"


def sudoku_false_x_wing(given, answer):
    """0: the two rows form an X-Wing; 1: one of them has a third place for the digit"""
    r = one_solution(given)
    if isinstance(r, str):
        return r
    solution, _, groups, p = r
    v, (a, b) = int(given.number), [groups[0][int(k) - 1] for k in given.rows]
    x = (int(given.cell[0]) - 1, int(given.cell[1]) - 1)
    w, k = {c for _, c in places(p, a, v)}, {c for _, c in places(p, b, v)}
    if x[1] not in w & k or solution[x] != v or p[x] != {v, int(given.left)}:
        return "removing the digit from the cell would not be the described mistake"
    return (0 if w == k and len(w) == 2 else 1 if sorted((len(w), len(k))) == [2, 3] and len(w & k) == 2 else None) == answer


def row_marks(given, answer):
    """options are digits: those the asked cell holds in some arrangement of the row that agrees with all its marks"""
    row = given.board.rows[0]
    allowed = [{int(x) for x in v.strip(":")} for v in row]
    fits = [q for q in itertools.permutations(range(1, len(row) + 1)) if all(d in m for d, m in zip(q, allowed))]
    found = {q[int(given.column) - 1] for q in fits}
    return [i for i, d in enumerate(given.options) if int(d) in found] == [int(a) for a in answer] or f"possible: {sorted(found)}"


@functools.lru_cache(maxsize=None)
def singles_solve_every_4x4():
    """Every 4×4 grid with exactly one solution is solved by naked singles alone: all clue sets of one full grid of each
    kind are tried (kinds: up to new names of the digits and exchanges of rows, columns, bands and the two axes)."""
    full = [tuple(s[r, c] for r in range(4) for c in range(4)) for s in latin(types.SimpleNamespace(rows=["...."] * 4, get=lambda *_: ""))]
    full = [g for g in full if all(len({g[4 * (a + i) + b + k] for i in (0, 1) for k in (0, 1)}) == 4 for a in (0, 2) for b in (0, 2))]
    orders = [(0, 1, 2, 3), (1, 0, 2, 3), (2, 3, 0, 1)]

    def normal(g):
        names = {}
        return tuple(names.setdefault(v, len(names)) for v in g)

    kinds, seen = [], set()
    for g in full:
        if normal(g) in seen:
            continue
        kinds.append(g)
        todo = [normal(g)]
        while todo:
            h = todo.pop()
            if h not in seen:
                seen.add(h)
                todo += [normal(tuple(h[4 * o[r] + c] for r in range(4) for c in range(4))) for o in orders]
                todo.append(normal(tuple(h[4 * c + r] for r in range(4) for c in range(4))))
    peers = [
        [k for k in range(16) if k != i and (k // 4 == i // 4 or k % 4 == i % 4 or (k // 8, k % 4 // 2) == (i // 8, i % 4 // 2))]
        for i in range(16)
    ]
    for g in kinds:
        # needed[i]: for each other digit the cells that show it to cell i
        needed = [[sum(1 << k for k in peers[i] if g[k] == v) for v in set(g) - {g[i]}] for i in range(16)]
        several = bytearray(1 << 16)
        for h in full:
            if h != g:
                several[sum(1 << i for i in range(16) if g[i] == h[i])] = 1
        solved = bytearray(1 << 16)
        solved[-1] = 1
        for clues in range((1 << 16) - 2, -1, -1):
            free = [i for i in range(16) if not clues >> i & 1]
            several[clues] |= any(several[clues | 1 << i] for i in free)
            step = next((i for i in free if all(clues & m for m in needed[i])), None)
            solved[clues] = step is not None and solved[clues | 1 << step]
            if not several[clues] and not solved[clues]:
                return False
    return len(full) == 288


def sudoku_complete(given, answer):
    """One solution; every digit of a step is a naked single of the grid before it or follows from digits of the same step."""
    r = one_solution(given)
    if isinstance(r, str):
        return r
    solution, digits, groups, _ = r
    known = dict(digits)
    for i, b in enumerate(given.stepBoards):
        new = {x: v for x, v in given_cells(b.rows).items() if x not in known}
        while new:
            now = {x: v for x, v in new.items() if (x, v) in naked_singles(pencil(known, groups), groups)}
            if not now:
                return f"step {i + 1} is not explained by naked singles"
            known.update(now)
            new = {x: v for x, v in new.items() if x not in now}
    if len(known) != len(solution) or not singles_solve_every_4x4():
        return "the grid is not finished, or the statement about 4×4 grids is false"
    n = len(given.board.rows)
    return [int("".join(str(solution[r, c]) for c in range(n))) for r in range(n)] == [int(a) for a in answer]


# ------------------------------------------------------------------ sum grids
def runs(board):
    """[(sum, cells)] of every clue"""
    rows, out = board.rows, []
    white = lambda r, c: r < len(rows) and c < len(rows[0]) and rows[r][c] != "#" and "\\" not in rows[r][c]  # noqa: E731
    for r, row in enumerate(rows):
        for c, v in enumerate(row):
            if "\\" in v:
                for total, dr, dc in zip(v.split("\\"), (1, 0), (0, 1)):
                    if total:
                        cells = list(itertools.takewhile(lambda x: white(*x), ((r + dr * k, c + dc * k) for k in itertools.count(1))))
                        out.append((int(total), cells))
    return out


@functools.lru_cache(maxsize=None)
def sum_grid_solutions(rows):
    """All fillings of the white cells: digits 1 to 9, each run without repetition and with its sum."""
    board = types.SimpleNamespace(rows=rows)
    grid, clues = given_cells(rows), runs(board)
    todo = [(r, c) for r, row in enumerate(rows) for c, v in enumerate(row) if v == "." or v.startswith(":")]
    of = {x: [k for k in clues if x in k[1]] for x in [*todo, *grid]}
    out = []

    def fits(x):
        for total, cells in of[x]:
            shown = [grid[y] for y in cells if y in grid]
            rest = [v for v in range(1, 10) if v not in shown]
            free = len(cells) - len(shown)
            low, high = sum(rest[:free]), sum(rest[len(rest) - free :])
            if len(set(shown)) < len(shown) or not low <= total - sum(shown) <= high:
                return False
        return True

    def search(i):
        if i == len(todo):
            out.append(dict(grid))
            return
        for v in range(1, 10):
            grid[todo[i]] = v
            if fits(todo[i]):
                search(i + 1)
            del grid[todo[i]]

    if all(fits(x) for x in grid):
        search(0)
    return tuple(out)


def sum_grid(given):
    return sum_grid_solutions(tuple(map(tuple, given.board.rows)))


def sum_cells(given, answer):
    """`cells` have exactly one possible digit each"""
    found = sum_grid(given)
    return bool(found) and (shown_steps(given, found) or values_of(given.cells, found) == [[int(a)] for a in answer] or "other digits are possible")


def sum_cell(given, answer):
    """the digit of `cell` if the answer is a number, all its possible digits if it is a list"""
    found = sum_grid(given)
    want = [int(a) for a in answer] if isinstance(answer, list) else [int(answer)]
    return bool(found) and (shown_steps(given, found) or values_of([given.cell], found) == [want] or "other digits are possible")


def sum_set(given, answer):
    """the digits of the first run are the same in every filling"""
    found = sum_grid(given)
    sets = {tuple(sorted(s[x] for x in runs(given.board)[0][1])) for s in found}
    return shown_steps(given, found) or sets == {tuple(int(a) for a in answer)} or f"digit sets: {sorted(sets)}"


def sum_largest(given, answer):
    found = sum_grid(given)
    return shown_steps(given, found) or max(max(s.values()) for s in found) == answer or "another largest digit"


def sum_certain(given, answer):
    """options are digits: those that every filling of the first run holds"""
    cells = runs(given.board)[0][1]
    every = set.intersection(*({s[x] for x in cells} for s in sum_grid(given)))
    return [i for i, d in enumerate(given.options) if int(d) in every] == [int(a) for a in answer] or f"certain: {sorted(every)}"


def sum_place(given, answer):
    """the only cell of the asked row that holds the digit, and it holds it in every filling"""
    found = sum_grid(given)
    r = int(given.row) - 1
    sets = {frozenset((x[0] + 1, x[1] + 1) for x, v in s.items() if x[0] == r and v == given.number) for s in found}
    return shown_steps(given, found) or sets == {frozenset([tuple(int(a) for a in answer)])} or f"places: {sets}"


def sum_unique(given, answer):
    """one solution; its rows without the black cells are the answer"""
    found = sum_grid(given)
    if len(found) != 1:
        return f"{len(found)} solutions"
    lines = [[found[0][r, c] for c in range(len(row)) if (r, c) in found[0]] for r, row in enumerate(given.board.rows)]
    if given.stepBoards and given_cells(given.stepBoards[-1].rows) != found[0]:
        return "the last board is not the whole solution"
    return shown_steps(given, found) or [int("".join(map(str, x))) for x in lines if x] == [int(a) for a in answer]


# ------------------------------------------------------------------ arithmetic cages
def cages(board):
    """[(cells, operation, target)]"""
    out = {}
    for r, row in enumerate(board.regions):
        for c, k in enumerate(row):
            if k != ".":
                out.setdefault(k, []).append((r, c))
    named = {tuple(int(x) - 1 for x in re.findall(r"\d+", k)): re.fullmatch(r"(\d+)([+−×÷]?)", v).groups() for k, v in board.corner.items()}
    result = [(cells, *[(op, int(t)) for x, (t, op) in named.items() if x in cells][0]) for cells in out.values()]
    assert len(result) == len(named)
    for cells, op, _ in result:  # connected; two cells for − and ÷, one without a sign
        near = {cells[0]}
        while more := {x for x in cells if x not in near and any(abs(x[0] - y[0]) + abs(x[1] - y[1]) == 1 for y in near)}:
            near |= more
        assert len(near) == len(cells) and (op not in "−÷" or len(cells) == (2 if op else 1))
    return result


def cage_can(cage, grid, n):
    """Can the numbers known so far be completed to the target of the cage? (rows and columns are tested elsewhere)"""
    cells, op, target = cage
    known = [grid[x] for x in cells if x in grid]
    for more in itertools.combinations_with_replacement(range(1, n + 1), len(cells) - len(known)):
        v = sorted(known + list(more))
        if {"+": sum(v), "×": math.prod(v), "−": v[-1] - v[0], "÷": v[-1] / v[0], "": v[0]}[op] == target:
            return True
    return False


def cage_search(board, limit, start=()):
    """Fillings with the numbers 1 to n, none twice in a row or column, every cage right; a board of one row is one row."""
    h, n = len(board.rows), len(board.rows[0])
    grid, groups, out = {**given_cells(board.rows), **dict(start)}, cages(board), []
    if any((x[0] == y[0] or x[1] == y[1]) and x != y and grid[x] == grid[y] for x in grid for y in grid):
        return []
    if not all(cage_can(g, grid, n) for g in groups):
        return []
    of = {x: g for g in groups for x in g[0]}

    def options(x):
        used = {v for y, v in grid.items() if y[0] == x[0] or y[1] == x[1]}
        return [v for v in range(1, n + 1) if v not in used and (x not in of or cage_can(of[x], {**grid, x: v}, n))]

    def search():
        free = [(options((r, c)), (r, c)) for r in range(h) for c in range(n) if (r, c) not in grid]
        if not free:
            out.append(dict(grid))
            return
        values, x = min(free, key=lambda f: len(f[0]))
        for v in values:
            grid[x] = v
            search()
            del grid[x]
            if len(out) >= limit:
                return

    search()
    return out


@functools.lru_cache(maxsize=None)
def cage_witnesses(rows, regions, corner):
    """One filling for every number that a cell can hold at all: together they show exactly the possible numbers."""
    board = types.SimpleNamespace(rows=rows, regions=regions, corner=dict(corner))
    out, seen = [], set()
    n = len(rows[0])
    for x in itertools.product(range(len(rows)), range(n)):
        for v in range(1, n + 1):
            if (x, v) not in seen and (rows[x[0]][x[1]] in (".", str(v)) or rows[x[0]][x[1]].startswith(":")):
                for s in cage_search(board, 1, ((x, v),)):
                    out.append(s)
                    seen |= set(s.items())
    return tuple(out)


def cage_grid(given):
    b = given.board
    return cage_witnesses(tuple(map(tuple, b.rows)), tuple(map(tuple, b.regions)), tuple(b.corner.items()))


def cage_cells(given, answer):
    found = cage_grid(given)
    return bool(found) and (shown_steps(given, found) or values_of(given.cells, found) == [[int(a)] for a in answer] or "other numbers are possible")


def cage_cell(given, answer):
    return cage_cells(types.SimpleNamespace(board=given.board, stepBoards=given.stepBoards, cells=[given.cell]), [answer])


def cage_options(given, answer):
    """options are numbers: those the asked cell can hold"""
    can = values_of([given.cell], cage_grid(given))[0]
    return [i for i, v in enumerate(given.options) if v in can] == [int(a) for a in answer] or f"possible: {can}"


def cage_row_sets(given, answer):
    """the numbers of the first cage, then those of the other cells of its row: both sets are certain"""
    found = cage_search(given.board, 10**6)
    first = cages(given.board)[0][0]
    sets = {(tuple(sorted(s[x] for x in first)), tuple(sorted(v for x, v in s.items() if x not in first))) for s in found}
    want = tuple(int(a) for a in answer)
    return shown_steps(given, cage_grid(given)) or sets == {(want[: len(first)], want[len(first) :])} or f"sets: {sets}"


def cage_certain(given, answer):
    """the only number that every filling of the first cage holds"""
    first = cages(given.board)[0][0]
    every = set.intersection(*({s[x] for x in first} for s in cage_search(given.board, 10**6)))
    return shown_steps(given, cage_grid(given)) or every == {int(answer)} or f"certain: {sorted(every)}"


def cage_place(given, answer):
    """the cell of the first cage that holds the number: no filling exists without it there"""
    first, v = cages(given.board)[0][0], int(given.number)
    found = cage_grid(given)
    where = [(r + 1, c + 1) for r, c in first if any(s[r, c] == v for s in found)]
    x = tuple(int(a) for a in answer)
    return shown_steps(given, found) or where == [x] and values_of([x], found) == [[v]] or f"possible places: {where}"


def cage_unique(given, answer):
    found = cage_search(given.board, 2)
    if len(found) != 1 or sum(len(g[0]) for g in cages(given.board)) != len(found[0]):
        return f"{len(found)} solutions, or cells without a cage"
    n = len(given.board.rows)
    rows = [int("".join(str(found[0][r, c]) for c in range(n))) for r in range(n)]
    if given_cells(given.stepBoards[-1].rows) != found[0]:
        return "the last board is not the whole solution"
    return shown_steps(given, found) or rows == [int(a) for a in answer] or f"the solution is {rows}"


CHECKS |= {
    "ex-sudoku-elimination": sudoku_candidates,
    "ex-sudoku-naked-single": sudoku_naked_single,
    "ex-sudoku-hidden-single": sudoku_hidden_single,
    "ex-sudoku-complete": sudoku_complete,
    "ex-sudoku-pointing-pair": by_strategy(pointing_pairs),
    "ex-sudoku-box-line": by_strategy(box_line_reductions),
    "ex-sudoku-naked-pair": by_strategy(naked_pairs),
    "ex-sudoku-hidden-pair": by_strategy(hidden_pairs),
    "ex-sudoku-x-wing": by_strategy(x_wings),
    "ex-sudoku-naked-triple": by_strategy(naked_triples, ALL_STRATEGIES),
    "ex-sudoku-hidden-triple": by_strategy(hidden_triples, ALL_STRATEGIES),
    "ex-sudoku-swordfish": by_strategy(swordfish, ALL_STRATEGIES),
    "ex-sudoku-xy-wing": by_strategy(xy_wings, ALL_STRATEGIES),
    "ex-sudoku-xyz-wing": by_strategy(xyz_wings, ALL_STRATEGIES),
    "ex-sudoku-colouring": coloured,
    "ex-sudoku-refute": sudoku_refuted,
    "chk-sudoku-triples": sudoku_triple_sets,
    "chk-sudoku-xy-digit": sudoku_wing_digit,
    "chk-sudoku-xyz-cells": sudoku_wing_cells,
    "chk-sudoku-colours": sudoku_colour_cells,
    "chk-sudoku-row": sudoku_hidden_column,
    "chk-sudoku-pair": row_marks,
    "chk-sudoku-pointing": sudoku_removed,
    "chk-sudoku-x-wing": sudoku_false_x_wing,
    "ex-kakuro-one-set": sum_set,
    "ex-kakuro-crossing": sum_cells,
    "ex-kakuro-repeat": sum_cell,
    "ex-kakuro-largest": sum_largest,
    "ex-kakuro-rest": sum_cells,
    "ex-kakuro-certain": sum_place,
    "ex-kakuro-complete": sum_unique,
    "chk-kakuro-cross": sum_cell,
    "chk-kakuro-certain": sum_certain,
    "ex-cages-pair": cage_row_sets,
    "ex-cages-certain": cage_certain,
    "ex-cages-repeat": cage_cells,
    "ex-cages-factor": cage_place,
    "ex-cages-row-sum": cage_cell,
    "ex-cages-overhang": cage_cell,
    "ex-cages-complete": cage_unique,
    "chk-cages-row": cage_cell,
    "chk-cages-corner": cage_options,
}
