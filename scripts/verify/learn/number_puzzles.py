"""Checks of the tutorials for magic squares, letter sums, number paths, number search and number patterns: every shown
puzzle is solved here by complete search, independently of the text and of the app's own solvers."""
import functools
import itertools
import re
from fractions import Fraction


def same(found, answer):
    """compares (nested) lists of whole numbers with the answer"""
    def plain(x):
        return [plain(v) for v in x] if isinstance(x, (list, tuple)) else int(x)
    return plain(found) == plain(answer) or f"computed: {plain(found)}"


def numbers_of(rows):
    return {(r, c): int(v) for r, row in enumerate(rows) for c, v in enumerate(row) if re.fullmatch(r"-?\d+", v)}


def marked(board):
    """the highlighted cells, as {(row, column)} from 0"""
    out = set()
    for part in str(board.get("mark", "")).split():
        ends = [tuple(int(x) - 1 for x in re.fullmatch(r"r(\d+)c(\d+)", p).groups()) for p in part.split("-")]
        (r, c), (r2, c2) = ends[0], ends[-1]
        n = max(abs(r2 - r), abs(c2 - c))
        out |= {(r + (r2 - r) * i // max(n, 1), c + (c2 - c) * i // max(n, 1)) for i in range(n + 1)}
    return out


def shown_steps(given, solutions):
    """The step boards keep every number, add only numbers that all solutions share, and highlight every new one."""
    before = numbers_of(given.board.rows)
    for i, b in enumerate(given.stepBoards):
        now = numbers_of(b.rows)
        for cell, v in before.items():
            if now.get(cell) != v:
                return f"step board {i + 1}: {cell} lost its number"
        for cell, v in now.items():
            if {s[cell] for s in solutions} != {v}:
                return f"step board {i + 1}: {cell} shows {v}, possible: {sorted({s[cell] for s in solutions})}"
        if "mark" in b and not set(now) - set(before) <= marked(b):
            return f"step board {i + 1}: a new number is not highlighted"
        before = now
    return None


def cells_are(given, answer, solutions):
    """`cells` hold the same numbers in every solution: the answer"""
    if not solutions:
        return "the board has no solution"
    values = [sorted({s[int(r) - 1, int(c) - 1] for s in solutions}) for r, c in given.cells]
    if any(len(v) > 1 for v in values):
        return f"other numbers are possible: {values}"
    return shown_steps(given, solutions) or same([v[0] for v in values], answer)


def complete(given, answer, solutions):
    """exactly one solution; the last board shows it; the answer is its rows"""
    if len(solutions) != 1:
        return f"{len(solutions)} solutions"
    s, n = solutions[0], len(given.board.rows)
    if numbers_of(given.stepBoards[-1].rows) != s:
        return "the last board is not the complete solution"
    return shown_steps(given, solutions) or same([[s[r, c] for c in range(n)] for r in range(n)], answer)


# ------------------------------------------------------------------ magic squares
def magic_lines(n):
    rows = [[(r, c) for c in range(n)] for r in range(n)]
    return rows + [list(x) for x in zip(*rows)] + [[(i, i) for i in range(n)], [(i, n - 1 - i) for i in range(n)]]


def listed(given):
    """the numbers to place: from, to, step (1 when the text names none)"""
    return list(range(int(given["from"]), int(given.to) + 1, int(given.get("step", 1))))


def magic(rows, values):
    """All magic squares with these numbers that keep the given ones: cell by cell, a full line must have the sum."""
    n, fixed = len(rows), numbers_of(rows)
    if len(values) != n * n or sum(values) % n or not set(fixed.values()) <= set(values):
        return []
    total, lines = sum(values) // n, magic_lines(n)
    # given cells first, then the cells that finish lines early
    order, rest = list(fixed), [(r, c) for r in range(n) for c in range(n) if (r, c) not in fixed]
    while rest:
        best = min(rest, key=lambda x: min(sum(y not in order for y in ln) for ln in lines if x in ln))
        order.append(best)
        rest.remove(best)
    place = {x: i for i, x in enumerate(order)}
    ends = [[ln for ln in lines if max(place[y] for y in ln) == i] for i in range(n * n)]
    out, grid = [], {}

    def go(i):
        if i == n * n:
            out.append(dict(grid))
            return
        x = order[i]
        if x in fixed:
            options = [fixed[x]]
        elif ends[i]:
            options = [total - sum(grid[y] for y in ends[i][0] if y != x)]
        else:
            options = values
        for v in options:
            if v in values and v not in grid.values() and (x in fixed or v not in fixed.values()):
                grid[x] = v
                if all(sum(grid[y] for y in ln) == total for ln in ends[i]):
                    go(i + 1)
                del grid[x]

    go(0)
    return out


def magic_cells(given, answer):
    return cells_are(given, answer, magic(given.board.rows, listed(given)))


def magic_cell(given, answer):
    return magic_cells(given, [answer])


def magic_complete(given, answer):
    return complete(given, answer, magic(given.board.rows, listed(given)))


def magic_lines_wrong(given, answer):
    """[length of a line that fails, its sum]: every other line of the full square has the constant"""
    g = numbers_of(given.board.rows)
    n = len(given.board.rows)
    want = sum(g.values()) // n
    if sorted(g.values()) != listed(given):
        return "the square does not hold the listed numbers"
    wrong = [(i, sum(g[x] for x in ln)) for i, ln in enumerate(magic_lines(n)) if sum(g[x] for x in ln) != want]
    return same([want, *[s for _, s in wrong]], answer)


def magic_pairs(given, answer):
    """which options fill the two gaps of the asked row in some complete solution of the square"""
    r, row = int(given.row) - 1, given.board.rows[int(given.row) - 1]
    gaps = [(r, c) for c, v in enumerate(row) if v == "."]
    if len(gaps) != 2:
        return "the row does not have two gaps"
    pairs = {tuple(sorted(s[x] for x in gaps)) for s in magic(given.board.rows, listed(given))}
    fits = [i for i, o in enumerate(given.options) if tuple(sorted(map(int, o))) in pairs]
    return same(fits, answer if isinstance(answer, list) else [answer])


# ------------------------------------------------------------------ letter sums
def letters_of(rows):
    return sorted({x for row in rows for x in row if re.fullmatch(r"[A-Z]", x)})


def difference(board):
    return "\u2212" in "".join(board.left)


@functools.cache
def _letter_sum(rows, minus):
    """All assignments of different digits to the letters (every one is tried) that make the written sum or difference
    true without a leading 0."""
    letters = letters_of(rows)
    weight = dict.fromkeys(letters, 0)  # the sum is true when the weighted digits add up to 0
    for i, row in enumerate(rows):
        sign = 1 if i == 0 or (i < len(rows) - 1 and not minus) else -1
        for k, x in enumerate(reversed(row)):
            weight[x] += sign * 10**k
    first = {row[0] for row in rows if len(row) > 1}
    w = [weight[x] for x in letters]
    return [
        dict(zip(letters, p))
        for p in itertools.permutations(range(10), len(letters))
        if sum(a * b for a, b in zip(w, p)) == 0 and all(p[i] or x not in first for i, x in enumerate(letters))
    ]


def letter_sum(board):
    """all solutions of the shown puzzle; the sign stands beside the second row"""
    return _letter_sum(tuple(tuple(x for x in row if x != ".") for row in board.rows), difference(board))


def carries(board, solution):
    """the carry into each column, from the left, of the sum (a difference a - b = r is the sum b + r = a)"""
    rows = [[solution.get(x, 0) for x in row] for row in board.rows]
    if difference(board):
        rows = [rows[1], rows[2], rows[0]]
    out, carry = [], 0
    for c in reversed(range(len(rows[0]))):
        out.append(carry)
        carry = (sum(r[c] for r in rows[:-1]) + carry) // 10
    return out[::-1] if carry == 0 else None


def sum_steps(given, solution):
    """step boards: letters stay or become their digits (everywhere at once); the small numbers above are the carries"""
    start = given.board
    done = set()
    for i, b in enumerate(given.stepBoards):
        order = [0, 1, 2]
        if difference(start) and not difference(b):
            order = [1, 2, 0]  # rewritten as a sum
        base = [start.rows[k] for k in order] if len(b.rows) == 3 else start.rows
        digits = set()
        for row, old in zip(b.rows, base):
            for v, x in zip(row, old):
                if v != x:
                    if x not in solution or v != str(solution[x]):
                        return f"step board {i + 1}: {v} stands for {x}"
                    digits.add(x)
        if any(v in digits for row in b.rows for v in row):
            return f"step board {i + 1}: a known letter is still shown"
        if not done <= digits:
            return f"step board {i + 1}: a digit disappeared"
        done = digits
        for c, (v, k) in enumerate(zip(b.get("top", []), carries(start, solution))):
            if v != "" and int(v) != k:
                return f"step board {i + 1}: the carry above column {c + 1} is {k}"
    return None


def one_letter_sum(given):
    found = letter_sum(given.board)
    return found[0] if len(found) == 1 else None


def sum_digits(given, answer):
    """the digits of the asked letters, in the asked order; the puzzle has exactly one solution"""
    s = one_letter_sum(given)
    if s is None:
        return "not exactly one solution"
    return sum_steps(given, s) or same([s[x] for x in given.letters], answer if isinstance(answer, list) else [answer])


def sum_rows(given, answer):
    """the numbers of all rows; exactly one solution"""
    s = one_letter_sum(given)
    if s is None:
        return "not exactly one solution"
    rows = [int("".join(str(s[x]) for x in row if x != ".")) for row in given.board.rows]
    return sum_steps(given, s) or same(rows, answer)


def sum_three(given, answer):
    """[the number added three times, the result]"""
    return sum_rows(given, [answer[0]] * 3 + [answer[1]])


def sum_result(given, answer):
    s = one_letter_sum(given)
    return same(int("".join(str(s[x]) for x in given.board.rows[-1])), answer) if s else "not exactly one solution"


# ------------------------------------------------------------------ number paths
def paths(rows, diagonal):
    return _paths(tuple(map(tuple, rows)), diagonal)


@functools.cache
def _paths(rows, diagonal):
    """All ways to fill the grid with 1, 2, 3, … so that consecutive numbers touch."""
    n, fixed = len(rows), numbers_of(rows)
    last = n * n
    at = {v: x for x, v in fixed.items()}
    near = {
        (r, c): [
            (r + a, c + b)
            for a in (-1, 0, 1)
            for b in (-1, 0, 1)
            if (a or b) and (diagonal or not (a and b)) and 0 <= r + a < n and 0 <= c + b < n
        ]
        for r in range(n)
        for c in range(n)
    }
    dist = (lambda a, b: max(abs(a[0] - b[0]), abs(a[1] - b[1]))) if diagonal else (lambda a, b: abs(a[0] - b[0]) + abs(a[1] - b[1]))
    out, grid = [], {}

    def go(x, v):
        grid[x] = v
        ahead = next((k for k in range(v + 1, last + 1) if k in at), None)
        if v == last:
            out.append(dict(grid))
        elif ahead is None or dist(x, at[ahead]) <= ahead - v:
            for y in near[x]:
                if y not in grid and fixed.get(y, v + 1) == v + 1 and (v + 1 not in at or at[v + 1] == y):
                    go(y, v + 1)
        del grid[x]

    for x in [at[1]] if 1 in at else near:
        if x not in fixed or fixed[x] == 1:
            go(x, 1)
    return out


def path_cells(diagonal):
    def check(given, answer):
        return cells_are(given, answer if isinstance(answer, list) else [answer], paths(given.board.rows, diagonal))
    return check


def path_complete(diagonal):
    return lambda given, answer: complete(given, answer, paths(given.board.rows, diagonal))


def places(found, number):
    """the cells (from 1) that hold the number in some solution"""
    return sorted({(r + 1, c + 1) for s in found for (r, c), v in s.items() if v == int(number)})


def path_place(diagonal):
    """the only cell in which the asked number can stand, over all solutions: [row, column]"""
    def check(given, answer):
        found = paths(given.board.rows, diagonal)
        cells = places(found, given.number)
        return shown_steps(given, found) or (same(cells[0], answer) if len(cells) == 1 else f"it can stand in {cells}")
    return check


def path_numbers(given, answer):
    """(diagonals) [number, row, column] of each asked number, which has one place only"""
    found = paths(given.board.rows, True)
    cells = [places(found, k) for k in given.numbers]
    if any(len(x) != 1 for x in cells):
        return f"not decided: {cells}"
    return shown_steps(given, found) or same([[k, *x[0]] for k, x in zip(given.numbers, cells)], answer)


def path_all_places(given, answer):
    """(diagonals) every cell in which the asked number can stand"""
    found = paths(given.board.rows, True)
    return shown_steps(given, found) or same(places(found, given.number), answer)


def path_options(given, answer):
    """(diagonals) the positions of the options that name a possible cell"""
    cells = places(paths(given.board.rows, True), given.number)
    if not set(cells) <= {tuple(map(int, o)) for o in given.options}:
        return f"a possible cell is no option: {cells}"
    return same([i for i, o in enumerate(given.options) if tuple(map(int, o)) in cells], answer)


def path_parity(given, answer):
    """(sides) the parity of the asked cell, the same in all solutions"""
    r, c = given.cell
    found = {("even", "odd")[s[int(r) - 1, int(c) - 1] % 2] for s in paths(given.board.rows, False)}
    return found == {answer} or f"possible: {found}"


def path_impossible(given, answer):
    """(sides) [how many odd numbers there are, how many cells have the colour of the 1]; and no path exists"""
    n = len(given.board.rows)
    if paths(given.board.rows, False):
        return "the path can be completed"
    start = next(x for x, v in numbers_of(given.board.rows).items() if v == 1)
    colour = {(r, c) for r in range(n) for c in range(n) if (r + c - sum(start)) % 2 == 0}
    if marked(given.board) != colour:
        return "the highlighted cells are not those of one colour"
    return same([len(range(1, n * n + 1, 2)), len(colour)], answer)


def path_starts(given, answer):
    """(sides) the options from which a complete path can start"""
    n = int(given.size)
    def works(cell):
        rows = [["."] * n for _ in range(n)]
        rows[int(cell[0]) - 1][int(cell[1]) - 1] = "1"
        return bool(paths(rows, False))
    return same([i for i, o in enumerate(given.options) if works(o)], answer)


# ------------------------------------------------------------------ number search
def finds(rows, digits):
    """every place in all eight directions where the digits are read, each as the list of its cells (from 0)"""
    h, w, out = len(rows), len(rows[0]), []
    for r, c in itertools.product(range(h), range(w)):
        for a, b in itertools.product((-1, 0, 1), repeat=2):
            line = [(r + a * k, c + b * k) for k in range(len(digits))]
            if (a or b) and all(0 <= y < h and 0 <= x < w and rows[y][x] == d for (y, x), d in zip(line, digits)):
                out.append(line)
    return out


def same_grid(given):
    return all(b.rows == given.board.rows for b in given.stepBoards)


def search_one(given, answer):
    """[row, column] of the first and the last digit. The first step board highlights every place of `first` (the digit
    or part to scan for; no digit of the number is rarer than a single one), the last one the number itself."""
    rows = given.board.rows
    number = str(given.number if "number" in given else given.factors[0] * given.factors[1])
    first = str(given.first)
    found = finds(rows, number)
    if len(found) != 1 or not same_grid(given):
        return f"{number} is found {len(found)} times"
    if len(first) == 1:
        count = {d: sum(row.count(d) for row in rows) for d in number}
        if count[first] > min(count.values()):
            return f"another digit is rarer than {first}: {count}"
    if marked(given.stepBoards[0]) != {x for line in finds(rows, first) for x in line} or (len(first) > 1 and not finds(rows, first)):
        return f"the first step does not highlight every {first}"
    if marked(given.stepBoards[-1]) != set(found[0]):
        return "the last step does not highlight the number"
    ends = [found[0][0], found[0][-1]]
    return same([x + 1 for cell in ends for x in cell], answer)


def search_all(given, answer):
    """every number of the list once: [number, row, column of its first digit], in the order of the step boards"""
    base, exponent, plus = given.power
    todo = {str(x) for x in [*given.numbers, given.factors[0] * given.factors[1], base**exponent + plus]}
    if {str(a[0]) for a in answer} != todo or not same_grid(given) or len(given.stepBoards) != len(todo):
        return "the numbers found are not those of the list"
    out = []
    for a, b in zip(answer, given.stepBoards):
        found = finds(given.board.rows, str(a[0]))
        if len(found) != 1 or marked(b) != set(found[0]):
            return f"{a[0]}: found {len(found)} times, or not the highlighted cells"
        out.append([int(a[0]), found[0][0][0] + 1, found[0][0][1] + 1])
    return same(out, answer)


def search_direction(given, answer):
    """the option that names the direction of the only place of the number"""
    found = finds(given.board.rows, str(given.number))
    if len(found) != 1:
        return f"found {len(found)} times"
    (r, c), (r2, c2) = found[0][:2]
    name = "diagonal" if r != r2 and c != c2 else {(0, 1): "right", (0, -1): "left", (1, 0): "down", (-1, 0): "up"}[r2 - r, c2 - c]
    return same(given.options.index(name), answer)


# ------------------------------------------------------------------ number patterns
# A rule as equations that every stretch of the sequence obeys: the sum of coefficient * term is 0.
EQUATIONS = {"add": (1, -2, 1), "change": (1, -3, 3, -1), "sum": (1, 1, -1), "turns": (1, 0, -2, 0, 1)}


def by_rule(rule, terms):
    """What the rule gives for the missing term (None in `terms`): a number, "any", or None when the rule does not fit."""
    gap = terms.index(None)
    if rule == "multiply":
        ratios = {Fraction(b) / a for a, b in itertools.pairwise(terms) if a and b is not None}
        if len(ratios) != 1 or 0 in ratios:
            return None
        ratio = ratios.pop()
        found = {terms[gap - 1] * ratio} if gap else set()
        if gap + 1 < len(terms):
            found.add(terms[gap + 1] / ratio)
        return found.pop() if len(found) == 1 else None
    values = set()
    c = EQUATIONS[rule]
    for i in range(len(terms) - len(c) + 1):
        part = terms[i:i + len(c)]
        rest = sum(Fraction(k * t) for k, t in zip(c, part) if t is not None)
        factor = sum(k for k, t in zip(c, part) if t is None)
        if factor:
            values.add(-rest / factor)
        elif rest:
            return None
    return "any" if not values else values.pop() if len(values) == 1 else None


RULES = ("add", "multiply", "change", "sum", "turns")


def terms_of(row):
    return [None if v == "." else int(v) for v in row]


def missing(row):
    """the only value that any of the five rules gives, or None"""
    terms = terms_of(row)
    values = {by_rule(r, terms) for r in RULES} - {None}
    return values.pop() if len(values) == 1 and "any" not in values else None


def table_steps(given, full):
    """step boards of one sequence: the terms (the missing one may be filled in), below them the differences"""
    for i, b in enumerate(given.stepBoards):
        want = full
        for level, row in enumerate(b.rows):
            shown = terms_of(row)
            if level == 0 and any(v is None and given.board.rows[0][c] != "." for c, v in enumerate(shown)):
                return f"step board {i + 1}: a term disappeared"
            if any(v is not None and v != want[c] for c, v in enumerate(shown)):
                return f"step board {i + 1}: row {level + 1} should be {want}"
            want = [None] + [None if a is None else b - a for a, b in itertools.pairwise(want)]
    return None


def pattern_term(given, answer):
    """the only value that any of the five rules gives; the rule named in the text gives it"""
    row = given.board.rows[0]
    value = missing(row)
    if value is None or by_rule(given.rule, terms_of(row)) != value:
        return f"the five rules give {[by_rule(r, terms_of(row)) for r in RULES]}"
    return table_steps(given, [value if t is None else t for t in terms_of(row)]) or same(value, answer)


def pattern_rows(given, answer):
    values = [missing(row) for row in given.board.rows]
    if None in values:
        return f"not decided: {values}"
    full = {(r, c): v if t is None else t for r, (row, v) in enumerate(zip(given.board.rows, values)) for c, t in enumerate(terms_of(row))}
    if numbers_of(given.stepBoards[-1].rows) != full:
        return "the last board is not complete"
    return shown_steps(given, [full]) or same(values, answer)


def pattern_short(given, answer):
    """three terms: the values by rule 2 and rule 3; rule 5 allows every number, rules 1 and 4 do not fit"""
    terms = terms_of(given.board.rows[0])
    if [by_rule(r, terms) for r in ("add", "sum", "turns")] != [None, None, "any"]:
        return "the other rules behave differently"
    return same([by_rule("multiply", terms), by_rule("change", terms)], answer)


def pattern_rule(given, answer):
    """the only rule of the options that fits the row, and it decides the missing term"""
    row = given.board.rows[0]
    fits = [i for i, r in enumerate(given.options) if by_rule(r, terms_of(row)) is not None]
    return same(fits, [answer]) if missing(row) is not None else "the row is not decided"


CHECKS = {
    "ex-pattern-same-difference": pattern_term,
    "ex-pattern-same-factor": pattern_term,
    "ex-pattern-second-differences": pattern_term,
    "ex-pattern-sum-of-two": pattern_term,
    "ex-pattern-two-sequences": pattern_term,
    "ex-pattern-too-short": pattern_short,
    "ex-pattern-complete": pattern_rows,
    "chk-pattern-negative-factor": pattern_term,
    "chk-pattern-rule": pattern_rule,
    "chk-pattern-turns": pattern_term,
    "ex-numsearch-rare-digit": search_one,
    "ex-numsearch-backwards": search_one,
    "ex-numsearch-double": search_one,
    "ex-numsearch-false-start": search_one,
    "ex-numsearch-calculation": search_one,
    "ex-numsearch-complete": search_all,
    "chk-numsearch-direction": search_direction,
    "ex-numberpath-one-missing": path_place(True),
    "ex-numberpath-diagonal": path_numbers,
    "ex-numberpath-corner": path_cells(True),
    "ex-numberpath-tight-end": path_numbers,
    "ex-numberpath-not-yet": path_all_places,
    "ex-numberpath-complete": path_complete(True),
    "chk-numberpath-places": path_options,
    "chk-numberpath-corner": path_cells(True),
    "ex-consecutive-parity": path_parity,
    "ex-consecutive-straight": path_cells(False),
    "ex-consecutive-corner": path_cells(False),
    "ex-consecutive-cut-off": path_place(False),
    "ex-consecutive-impossible": path_impossible,
    "ex-consecutive-complete": path_complete(False),
    "chk-consecutive-start": path_starts,
    "chk-consecutive-corner": path_cells(False),
    "ex-cryptarithm-extra-digit": sum_rows,
    "ex-cryptarithm-zero": sum_rows,
    "ex-cryptarithm-nine": sum_rows,
    "ex-cryptarithm-same-column": sum_rows,
    "ex-cryptarithm-difference": sum_rows,
    "ex-cryptarithm-three": sum_three,
    "ex-cryptarithm-complete": sum_rows,
    "chk-cryptarithm-result": sum_result,
    "chk-cryptarithm-difference": sum_digits,
    "ex-magic-gap": magic_cell,
    "ex-magic-centre": magic_cell,
    "ex-magic-pair": magic_cells,
    "ex-magic-corners": magic_cells,
    "ex-magic-diagonals": magic_lines_wrong,
    "ex-magic-complete": magic_complete,
    "chk-magic-pair": magic_pairs,
    "chk-magic-corner": magic_cell,
}
