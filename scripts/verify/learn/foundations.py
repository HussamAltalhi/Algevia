"""Checks of the lessons on the foundations of artificial intelligence: every answer is derived by another method than in the text."""
from fractions import Fraction
from itertools import product

INF = float("inf")


# ------------------------------------------------------------------ les-ai-foundations
def thermostat(given, answer):
    """The state after a reading is set by the last reading outside the band; before the first such reading it is off."""
    out = []
    for i in range(len(given.readings)):
        outside = [x for x in given.readings[: i + 1] if x < given.low or x > given.high]
        out.append("on" if outside and outside[-1] < given.low else "off")
    return answer == out


def watering(given, answer):
    """Counted over all cases; the repaired order of the rules waters in exactly one of them."""
    both = none = watered = 0
    cases = list(product((False, True), repeat=3))
    for dry, rain, frost in cases:
        yes, no = dry and not rain, not dry or frost
        both += yes and no
        none += not (yes or no)
        watered += False if frost else dry and not rain
    return len(cases) == given.cases and watered == 1 and answer == [both, none]


def rides(given, answer):
    """Every example lies on the line through the first and the last one; the answers are read from that line."""
    (x0, y0), *_, (x1, y1) = given.rides
    line = lambda x: y0 + (x - x0) * (y1 - y0) / (x1 - x0)  # noqa: E731
    return all(line(x) == y for x, y in given.rides) and answer == [line(x) for x in given["ask"]]


def new_examples(given, answer):
    """All best thresholds (in steps of a half) agree on the message."""
    grid = [Fraction(k, 2) for k in range(0, 21)]
    wrong = {t: len([x for x in given.wanted if x >= t]) + len([x for x in given.unwanted if x < t]) for t in grid}
    passes = {bool(given.links < t) for t in grid if wrong[t] == min(wrong.values())}
    if len(passes) != 1:
        return "the best thresholds do not agree"
    p, q = bool(given.links < given.fixed), passes.pop()
    return answer == [(True, False), (False, True), (True, True), (False, False)].index((p, q))


# ------------------------------------------------------------------ les-state-space-search
def levels(start, actions):
    """The sets of states that are reached for the first time after 0, 1, 2, ... actions."""
    seen, now = {start}, {start}
    while now:
        yield now
        now = {y for x in now for y in actions(x)} - seen
        seen |= now


def pourings(big, small):
    """All states one action away; pouring moves as much as the source holds and the target can take."""
    def actions(state):
        x, y = state
        a, b = min(x, small - y), min(y, big - x)
        return {(big, y), (x, small), (0, y), (x, 0), (x - a, y + a), (x + b, y - b)}
    return actions


def jug_steps(given):
    big, small = int(given.big), int(given.small)
    return next(k for k, states in enumerate(levels((0, 0), pourings(big, small))) if any(given.goal in s for s in states))


def jugs(given, answer):
    actions = pourings(int(given.big), int(given.small))
    shown = [(0, 0), (7, 0), (3, 4), (3, 0), (0, 3), (7, 3), (6, 4)]
    all_levels = list(levels((0, 0), actions))
    reached = set().union(*all_levels)
    return (
        all(b in actions(a) for a, b in zip(shown, shown[1:]))
        and all_levels[1:3] == [{(7, 0), (0, 4)}, {(7, 4), (3, 4), (4, 0)}]
        and len(reached) == 22
        and all(x in (0, given.big) or y in (0, given.small) for x, y in reached)
        and answer == jug_steps(given) == len(shown) - 1
    )


def diamond(given, answer):
    """All sequences of steps are written out; every one is a node, its end is a square."""
    ends = [
        (sum(x for x, _ in steps), sum(y for _, y in steps))
        for k in range(int(given.d) + 1)
        for steps in product(((0, 1), (0, -1), (1, 0), (-1, 0)), repeat=k)
    ]
    return answer == [len(ends), len(set(ends))]


def corridor(given, answer):
    lo, hi = min(given.squares), max(given.squares)

    def moves(state):
        at, key = state
        for to in (at - 1, at + 1):
            if lo <= to <= hi and (key or {at, to} != set(given.door)):
                yield to, key or to == given["key"]

    right = list(levels((given.start, False), moves))
    # the poor search: a square is entered once only, with whatever the robot carries then
    seen, waiting = {given.start}, [(given.start, False)]
    while waiting:
        for to, key in moves(waiting.pop(0)):
            if to not in seen:
                seen.add(to)
                waiting.append((to, key))
    goal = given.door[1]
    return (
        goal not in seen
        and sum(map(len, right)) == 6
        and answer == next(k for k, states in enumerate(right) if any(at == goal for at, _ in states))
    )


def routes(edges, at="S", goal="G"):
    """Every path of a graph without cycles, with its cost."""
    if at == goal:
        yield goal, 0
    for u, v, w in edges:
        if u == at:
            for path, cost in routes(edges, v, goal):
                yield at + path, w + cost


def courier(given, answer):
    """BFS with alphabetical neighbours finds the alphabetically first among the paths with the fewest edges."""
    r = list(routes(given.edges))
    return answer == [min(r, key=lambda x: (len(x[0]), x[0]))[1], min(c for _, c in r)]


# ------------------------------------------------------------------ les-heuristic-search
def cheapest(edges, goal="G"):
    """Lowest cost from every node to the goal, by repeated improvement (no order of nodes, no estimate)."""
    nodes = {x for u, v, _ in edges for x in (u, v)}
    d = {x: 0 if x == goal else INF for x in nodes}
    for _ in nodes:
        for u, v, w in edges:
            d[u] = min(d[u], w + d[v])
    return d


def from_start(edges, start="S"):
    return cheapest([(v, u, w) for u, v, w in edges], start)


def consistent(edges, h):
    return h["G"] == 0 and all(h[u] <= w + h[v] for u, v, w in edges)


def admissible(edges, h):
    true = cheapest(edges)
    return all(0 <= h[n] <= true[n] for n in h)


def a_star(edges, h, reopen):
    """Cost of the first goal taken out; ties: smaller h, then the alphabet."""
    g, open_, closed = {"S": 0}, {"S"}, set()
    while open_:
        n = min(open_, key=lambda x: (g[x] + h[x], h[x], x))
        if n == "G":
            return g[n]
        open_.remove(n)
        closed.add(n)
        for u, v, w in edges:
            if u == n and g[n] + w < g.get(v, INF) and (reopen or v not in closed):
                g[v] = g[n] + w
                open_.add(v)
    return None


def star_trace(given, answer):
    """With a consistent estimate and no ties at the best cost, the nodes taken out are those with g + h up to it."""
    g, best = from_start(given.edges), cheapest(given.edges)["S"]
    star = [n for n in g if g[n] + given.h[n] <= best]
    plain = [n for n in g if g[n] <= best]
    return (
        consistent(given.edges, given.h)
        and sorted(star) == ["B", "C", "G", "S"]
        and a_star(given.edges, given.h, False) == best
        and answer == [best, len(star), len(plain)]
    )


def grid_way(given, answer):
    """A flood from S over the free squares of the shown board; the marked way of the step has the same length."""
    rows = given.board["rows"]
    where = {c: (i, j) for i, r in enumerate(rows) for j, c in enumerate(r) if c in "SG"}
    free = {(i, j) for i, r in enumerate(rows) for j, c in enumerate(r) if c != "#"}
    s, g = where["S"], where["G"]
    near = lambda p: {(p[0] + a, p[1] + b) for a, b in ((0, 1), (0, -1), (1, 0), (-1, 0))} & free  # noqa: E731
    way = next(k for k, now in enumerate(levels(s, near)) if g in now)
    shown = [(1, 0), (2, 0), (3, 0), (3, 1), (3, 2), (3, 3), (3, 4), (2, 4), (1, 4)]
    return (
        given.stepBoards[0]["rows"] == rows
        and given.stepBoards[0]["mark"] == "r2c1-r4c1 r4c1-r4c5 r4c5-r2c5"
        and all(b in near(a) for a, b in zip(shown, shown[1:]))
        and answer == [abs(s[0] - g[0]) + abs(s[1] - g[1]), way] == [4, len(shown) - 1]
    )


def tiles(given, answer):
    """The true cost by a search backwards from the goal; both estimates change by at most 1 per push there."""
    start = tuple(0 if c == "." else int(c) for r in given.board["rows"] for c in r)
    goal = (1, 2, 3, 4, 5, 6, 7, 8, 0)
    apart = lambda i, j: abs(i // 3 - j // 3) + abs(i % 3 - j % 3)  # noqa: E731

    def pushes(p):
        e = p.index(0)
        for i in range(9):
            if apart(i, e) == 1:
                q = list(p)
                q[e], q[i] = q[i], 0
                yield tuple(q)

    h1 = lambda p: sum(t not in (0, goal[i]) for i, t in enumerate(p))  # noqa: E731
    h2 = lambda p: sum(apart(i, t - 1) for i, t in enumerate(p) if t)  # noqa: E731
    for cost, now in enumerate(levels(goal, pushes)):
        if not all(h1(p) <= h2(p) <= cost for p in now):
            return "an estimate is not admissible"
        if start in now:
            return answer == [h1(start), h2(start), cost]
    return False


def exaggerated(given, answer):
    e, h, true = given.edges, given.h, cheapest(given.edges)
    repaired = [a_star(e, {**h, "B": x}, True) for x in (0, 1, 2)]
    return (
        [n for n in h if h[n] > true[n]] == ["B"]
        and repaired == [true["S"]] * 3
        and answer == [a_star(e, h, True), true["S"]]
    )


def closed_list(given, answer):
    e, h = given.edges, given.h
    broken = [(u, v) for u, v, w in e if h[u] > w + h[v]]
    return (
        admissible(e, h)
        and broken == [("A", "C")]
        and answer == [a_star(e, h, False), a_star(e, h, True)]
        and answer[1] == cheapest(e)["S"]
    )


def king_steps(given, answer):
    near = lambda p: {(p[0] + a, p[1] + b) for a in (-1, 0, 1) for b in (-1, 0, 1)}  # noqa: E731
    true = next(k for k, now in enumerate(levels((0, 0), near)) if (given.right, given.up) in now)
    r, u = given.right, given.up
    squares = [(r + u) ** 2, r * r + u * u, r * r, u * u]  # the options, squared
    allowed = [x for x in squares if x <= true**2]
    return answer == squares.index(max(allowed))


def seen_results(rows):
    """How many results are looked at: a row is left as soon as it cannot beat the best row before it."""
    best, count = -INF, 0
    for r in rows:
        stop = next((i for i, x in enumerate(r) if x <= best), len(r) - 1)
        count += stop + 1
        best = max(best, min(r[: stop + 1]))
    return count


def pruning(given, answer):
    """The results that are skipped may be anything: the value does not change."""
    a, b, c = (list(r) for r in given.rows)
    value = max(min(a), min(b), min(c))
    for x, y, z in product((-100, 0, 5, 6, 100), repeat=3):
        if max(min(a), min(b[0], x, y), min(c[0], c[1], z)) != value:
            return "a skipped result matters"
    return seen_results([b, a, c]) == 8 and answer == [value, seen_results([a, b, c])]


CHECKS = {
    "ex-aif-thermostat": thermostat,
    "ex-aif-rules": watering,
    "ex-aif-outside": rides,
    "chk-aif-new-examples": new_examples,
    "ex-sss-jugs": jugs,
    "ex-sss-repeated": diamond,
    "ex-sss-key": corridor,
    "ex-sss-costs": courier,
    "chk-sss-jugs": lambda given, answer: answer == jug_steps(given),
    "ex-heur-trace": star_trace,
    "ex-heur-grid": grid_way,
    "ex-heur-tiles": tiles,
    "ex-heur-exaggerated": exaggerated,
    "ex-heur-closed": closed_list,
    "chk-heur-diagonal": king_steps,
    "ex-mini-pruning": pruning,
}
