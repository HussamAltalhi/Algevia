"""Checks of the lessons on data engineering: pipelines as graphs, repeated statements, versions of a dimension, lineage."""
import sqlite3
from itertools import permutations


def tasks_of(edges):
    return sorted({t for e in edges for t in e})


def pipeline_order(given, answer):
    """Among all orders that respect every arrow, the alphabetically smallest one is the greedy order of the text."""
    valid = (p for p in permutations(tasks_of(given.edges)) if all(p.index(a) < p.index(b) for a, b in given.edges))
    return list(min(valid)) == list(answer)


def longest_chain(minutes, edges):
    """Total minutes of the longest chain, by listing every path of the graph."""
    def extend(path):
        yield path
        for a, b in edges:
            if a == path[-1]:
                yield from extend([*path, b])
    return max(sum(minutes[t] for t in p) for start in minutes for p in extend([start]))


def durations(given, answer):
    return list(answer) == [sum(given.minutes.values()), longest_chain(given.minutes, given.edges)]


def earliest_end(given, answer):
    """The question asks for F: it is the only task without a successor, so the longest chain ends there."""
    return {t for t in given.minutes if all(a != t for a, _ in given.edges)} == {"F"} and answer == longest_chain(given.minutes, given.edges)


def closure(edges):
    """All pairs (a, b) with a path from a to b, by joining the relation with itself until nothing is added."""
    pairs = {tuple(e) for e in edges}
    while True:
        more = pairs | {(a, d) for a, b in pairs for c, d in pairs if b == c}
        if more == pairs:
            return pairs
        pairs = more


def rerun(given, answer):
    pairs = closure(given.edges)
    return list(answer) == [t for t in tasks_of(given.edges) if t == given.changed or (given.changed, t) in pairs]


def run_twice(given, answer):
    """Really runs every statement once and twice on small tables and compares what is left."""
    def state(sql, times):
        con = sqlite3.connect(":memory:")
        con.executescript(
            "CREATE TABLE log(day INTEGER, n INTEGER); INSERT INTO log VALUES (4, 90);"
            "CREATE TABLE stock(id INTEGER PRIMARY KEY, qty INTEGER); INSERT INTO stock VALUES (7, 50), (8, 20), (9, 10);"
        )
        for _ in range(times):
            con.execute(sql)
        return [sorted(con.execute(f"SELECT * FROM {t}")) for t in ("log", "stock")]
    return [i for i, s in enumerate(given.options) if state(s, 1) == state(s, 2)] == [answer]


def crash(given, answer):
    """Simulates the crash after the first of the two steps, then a complete second run."""
    source, target, mark = [1, 2, 3, 4], [1, 2], 2
    for steps in (given.order[:1], given.order):
        batch = [r for r in source if r > mark]
        for s in steps:
            if s == "mark":
                mark = max([mark, *batch])
            else:
                target += batch
    copies = {target.count(r) for r in (3, 4)}
    return given.options[int(answer)] == {(0,): "lost", (1,): "once", (2,): "twice"}[tuple(copies)]


def count_customers(given, answer):
    """Three customers with six versions in two regions: only the right expression finds three."""
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE dim(customer_key INTEGER PRIMARY KEY, customer_id INTEGER, region TEXT)")
    con.executemany("INSERT INTO dim VALUES (?, ?, ?)", [
        (1, 501, "north"), (2, 501, "south"), (3, 501, "north"), (4, 502, "south"), (5, 502, "north"), (6, 503, "south")])
    return [i for i, e in enumerate(given.options) if con.execute(f"SELECT {e} FROM dim").fetchone()[0] == 3] == [answer]


def impact(given, answer):
    pairs = closure(given.edges)
    return list(answer) == sorted(b for a, b in pairs if a == given.changed)


def affected(given, answer):
    pairs = closure(given.edges)
    want = {given.changed} | {b for a, b in pairs if a == given.changed}
    return [i for i, o in enumerate(given.options) if set(o) == want] == [answer]


def column_effects(given, answer):
    """Runs load and reports on real rows, changes one source column at a time and sees which report differs."""
    rows = [{"amount": 10, "region": "n", "status": "paid"}, {"amount": 25, "region": "s", "status": "open"}]
    other = {"amount": 11, "region": "w", "status": "open"}
    def reports(orders):
        sales = [{new: r[old] for old, new in given.copied.items()} for r in orders if all(r[f] == "paid" for f in given.filter)]
        out = {}
        for name, cols in given.reports.items():
            values = [r[c] for r in sales for c in cols]
            out[name] = sum(values) if name == "revenue" else {v: values.count(v) for v in values}
        return out
    before = reports(rows)
    got = []
    for c in given.columns:
        after = reports([{**rows[0], c: other[c]}, rows[1]])
        got.append(sorted(n for n in before if before[n] != after[n]))
    return got == [list(a) for a in answer]


def certain(given, answer):
    """Every calculation of a small family: a report may use x only if a path leads there. Which changes can occur?"""
    calculations = [lambda x, y: x + y, lambda x, y: y, lambda x, y: x if x > 5 else y]
    without_x = [lambda x, y: y, lambda x, y: 2 * y]
    seen = {r: sorted({f(1, 3) != f(2, 3) for f in (calculations if path else without_x)}) for r, path in given.path.items()}
    return [i for i, o in enumerate(given.options) if {r: sorted(v) for r, v in o.items()} == seen] == [answer]


CHECKS = {
    "ex-pipe-order": pipeline_order,
    "ex-pipe-critical-path": durations,
    "ex-pipe-rerun": rerun,
    "chk-pipe-earliest": earliest_end,
    "chk-pipe-run-twice": run_twice,
    "chk-pipe-crash": crash,
    "chk-dw-count-customers": count_customers,
    "ex-lin-impact": impact,
    "ex-lin-columns": column_effects,
    "chk-lin-affected": affected,
    "chk-lin-no-path": certain,
}
