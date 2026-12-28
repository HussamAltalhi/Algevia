"""Checks of the database lessons: queries are run in an in-memory SQLite database; dependencies are decided by their
meaning (all two-row tables), not by the closure algorithm the lessons teach."""
import re
import sqlite3
from functools import lru_cache
from itertools import combinations


def rows(setup, sql, params=()):
    con = sqlite3.connect(":memory:")
    try:
        con.executescript(setup)
        return con.execute(sql, params).fetchall()
    finally:
        con.close()


def table(name, columns, data):
    """CREATE and INSERT statements for whole numbers, texts and None."""
    def lit(v):
        return "NULL" if v is None else "'" + v + "'" if isinstance(v, str) else str(v)
    body = ", ".join("(" + ", ".join(map(lit, r)) + ")" for r in data)
    return f"CREATE TABLE {name}({columns}); INSERT INTO {name} VALUES {body};"


def num(v):
    return {"t": "num", "d": 1, "c": [v, 0, 0, 0]}


def right_options(given, expected):
    """The positions of the option queries that return the expected rows (in any order); an error is a wrong option."""
    out = []
    for i, sql in enumerate(given["options"]):
        try:
            if sorted(rows(given["setup"], sql)) == sorted(expected):
                out.append(i)
        except sqlite3.Error:
            pass
    return out


# ------------------------------------------------------------------ writing queries
def not_in(given, answer):
    setup = table("t", "x", [[v] for v in given["x"]]) + table("u", "y", [[v] for v in given["y"]])
    return len(rows(setup, "SELECT x FROM t WHERE x NOT IN (SELECT y FROM u)")) == answer


def union_rows(given, answer):
    setup = table("a", "v", [[v] for v in given["a"]]) + table("b", "v", [[v] for v in given["b"]])
    n = [len(rows(setup, f"SELECT v FROM a {op} SELECT v FROM b")) for op in ("UNION", "UNION ALL")]
    return answer == {"t": "tuple", "items": [num(v) for v in n]}


def left_count(given, answer):
    teams = rows(given["setup"], "SELECT id, name FROM team")
    games = rows(given["setup"], "SELECT team, goals FROM game")
    want = [(name, sum(1 for t, g in games if t == i and g > 2)) for i, name in teams]
    return right_options(given, want) == [answer]


def cheapest(given, answer):
    fees = {}
    for c, f in rows(given["setup"], "SELECT course, fee FROM booking"):
        fees.setdefault(c, []).append(f)
    return right_options(given, [(c,) for c, fs in fees.items() if all(f > 30 for f in fs)]) == [answer]


# ------------------------------------------------------------------ window functions
def running(given, answer):
    setup = table("till", "day, amount", given["rows"])
    got = dict(rows(setup, "SELECT amount, SUM(amount) OVER (ORDER BY day) FROM till"))
    day = next(d for d, a in given["rows"] if a == given["at"])
    return got[given["at"]] == answer == sum(a for d, a in given["rows"] if d <= day)


def places(given, answer):
    setup = table("run", "points", [[p] for p in given["points"]])
    sql = "SELECT points, RANK() OVER (ORDER BY points DESC), DENSE_RANK() OVER (ORDER BY points DESC) FROM run"
    _, rank, dense = min(rows(setup, sql))
    return answer == {"t": "tuple", "items": [num(rank), num(dense)]}


def best_days(given, answer):
    data = rows(given["setup"], "SELECT shop, day, amount FROM sales")
    want = [(s, d) for s, d, a in data if all(a >= b for t, _, b in data if t == s)]
    return right_options(given, want) == [answer]


def row_count(given, answer):
    data = [[f"shop{i % given['shops']}", i, 10 + i] for i in range(given["rows"])]
    setup = table("sales", "shop, day, amount", data)
    n = [len(rows(setup, q)) for q in (
        "SELECT shop, SUM(amount) FROM sales GROUP BY shop",
        "SELECT shop, SUM(amount) OVER (PARTITION BY shop) FROM sales")]
    return answer == {"t": "tuple", "items": [num(v) for v in n]}


# ------------------------------------------------------------------ entity-relationship model
def ratio(left, right):
    """Reads the ratio from the largest relationship on two entities a side that respects the maxima (N counts as 2)."""
    cap = [1 if m[1] == 1 else 2 for m in (left, right)]
    best = max((r for n in range(16) for r in [[(i // 2, i % 2) for i in range(4) if n >> i & 1]]
                if all(sum(p[0] == a for p in r) <= cap[0] and sum(p[1] == a for p in r) <= cap[1] for a in (0, 1))),
               key=len)
    many_right = any(sum(p[0] == a for p in best) > 1 for a in (0, 1))
    many_left = any(sum(p[1] == a for p in best) > 1 for a in (0, 1))
    return {(False, False): "1:1", (False, True): "1:N", (True, False): "N:1", (True, True): "M:N"}[many_left, many_right]


def holder(r):
    """The table that records a relationship: one whose key determines the partner, else a table of its own."""
    sides = [(r["l"], r["lm"]), (r["r"], r["rm"])]
    one = [(name, m[0]) for name, m in sides if m[1] == 1]
    if len(one) == 2:
        one = [x for x in one if x[1] == 1]
        assert len(one) == 1, "both or neither side takes part totally: the text must say more"
    return one[0][0] if one else r["name"]


def tables(g):
    """name -> (primary key, foreign keys, other attributes)"""
    out = {}
    for n, e in g["ents"].items():
        out[n] = ({e["key"]}, [], list(e["attrs"]))
        for m in e["multi"]:
            out[f"{n}_{m}"] = ({e["key"], m}, [e["key"]], [])
    for n, w in g["weak"].items():
        k = g["ents"][w["owner"]]["key"]
        out[n] = ({k, w["key"]}, [k], list(w["attrs"]))
    for r in g["rels"]:
        kl, kr = g["ents"][r["l"]]["key"], g["ents"][r["r"]]["key"]
        h = holder(r)
        if h == r["name"]:
            out[h] = ({kl, kr}, [kl, kr], list(r["attrs"]))
        else:
            out[h][1].append(kr if h == r["l"] else kl)
            out[h][2].extend(r["attrs"])
    return out


def er_sentence(given, answer):
    return ratio(given["left"], given["right"]) == answer


def er_participation(given, answer):
    rels = given["rels"]
    total = [n for r in rels for n, m in ((r[0], r[1]), (r[2], r[3])) if m[0] == 1]
    return answer == [ratio(r[1], r[3]) for r in rels] + total


def er_instance(given, answer):
    bad = []
    for i, (names, (low, high)) in enumerate(((given["keepers"], given["keeper"]), (given["animals"], given["animal"]))):
        for n in names:
            c = sum(p[i] == n for p in given["pairs"])
            if c < low or (high != "N" and c > high):
                bad.append(n)
    return bad == [answer]


def er_one_to_one(given, answer):
    head = {h: h for h in range(given["habitats"])}  # habitat h is headed by keeper h
    back = {k: h for h, k in head.items()}
    empty = [sum(head.get(h) is None for h in range(given["habitats"])), sum(back.get(k) is None for k in range(given["keepers"]))]
    return empty == answer


# ------------------------------------------------------------------ dependencies, decided by their meaning
# Two rows of a table are described by the set of attributes in which they agree. They satisfy X -> Y unless this set
# contains X but not Y. A dependency follows from F exactly if no two-row table satisfies F and breaks it.
def fd(text):
    m = re.fullmatch(r"([A-Z]+) ?(?:->|\\to) ?([A-Z]+)", text)
    if not m:
        raise ValueError(f"not a dependency: {text}")
    return frozenset(m[1]), frozenset(m[2])


def attribute_set(tex):
    """The letters of a displayed set such as \\{A, C\\}."""
    m = re.fullmatch(r"\\\{([A-Z](?:, [A-Z])*)\\\}", tex)
    if not m:
        raise ValueError(f"not a set: {tex}")
    return frozenset(m[1].split(", "))


def subsets(attrs):
    a = sorted(attrs)
    return [frozenset(c) for n in range(len(a) + 1) for c in combinations(a, n)]


def agreements(attrs, fds):
    """All agreement sets of two-row tables that satisfy the dependencies."""
    return [s for s in subsets(attrs) if all(not x <= s or y <= s for x, y in fds)]


def implies(attrs, fds, x, y):
    return all(y <= s for s in agreements(attrs, fds) if x <= s)


def determined(attrs, fds, x):
    return frozenset(a for a in attrs if implies(attrs, fds, x, frozenset(a)))


def lossless(attrs, fds, r1, r2):
    """Two rows that agree in the common attributes: the recombined row must be one of the two."""
    assert r1 | r2 == frozenset(attrs)
    return all(r1 <= s or r2 <= s for s in agreements(attrs, fds) if r1 & r2 <= s)


def projected(attrs, fds, part):
    """Every dependency that holds inside one part."""
    return [(x, determined(attrs, fds, x) & part) for x in subsets(part) if x]


def preserved(attrs, fds, parts, dep):
    inside = [d for p in parts for d in projected(attrs, fds, frozenset(p))]
    return implies(attrs, inside, *dep)


def minimal_covers(attrs, fds):
    """Every minimal cover, by trying all sets of dependencies with one attribute on the right."""
    single = [(x, frozenset(a)) for x in subsets(attrs) if x for a in attrs
              if a not in x and implies(attrs, fds, x, frozenset(a))]
    single = [(x, a) for x, a in single if not any(implies(attrs, fds, x - {b}, a) for b in x)]
    same = lambda c: all(implies(attrs, c, *d) for d in fds)  # noqa: E731
    found = []
    for n in range(1, len(single) + 1):
        for c in combinations(single, n):
            if same(c) and not any(same([d for d in c if d != e]) for e in c):
                found.append(set(c))
    return found


def contradicted(columns, data, x, y):
    pick = lambda r, cs: [r[columns.index(c)] for c in cs]  # noqa: E731
    return any(pick(r, x) == pick(s, x) and pick(r, y) != pick(s, y) for r in data for s in data)


def of(given):
    return given["attrs"], [fd(t) for t in given["fds"]]


def fd_data(given, answer):
    return answer == [i + 1 for i, (x, y) in enumerate(given["candidates"]) if contradicted(given["columns"], given["rows"], x, y)]


def fd_closure(given, answer):
    return attribute_set(answer) == determined(*of(given), frozenset(given["x"]))


def fd_letters(given, answer):
    return answer == "".join(sorted(determined(*of(given), frozenset(given["x"]))))


def fd_implied(given, answer):
    return [fd(answer)] == [fd(c) for c in given["candidates"] if implies(*of(given), *fd(c))]


def fd_cover(given, answer):
    covers = minimal_covers(*of(given))
    return len(covers) == 1 and len(answer) == len(covers[0]) and {fd(a) for a in answer} == covers[0]


def fd_lossless_list(given, answer):
    return answer == [i + 1 for i, (a, b) in enumerate(given["splits"]) if lossless(*of(given), frozenset(a), frozenset(b))]


def fd_lost(given, answer):
    attrs, fds = of(given)
    parts = [frozenset(p) for p in given["parts"]]
    return lossless(attrs, fds, *parts) and [fd(answer)] == [d for d in fds if not preserved(attrs, fds, parts, d)]


def fd_grown(given, answer):
    """The final Z: everything the left side determines through the rules inside the parts."""
    attrs, fds = of(given)
    inside = [d for p in given["parts"] for d in projected(attrs, fds, frozenset(p))]
    return attribute_set(answer) == determined(attrs, inside, frozenset(given["start"])) and all(
        preserved(attrs, fds, given["parts"], d) for d in fds)


def fd_contradicted_options(given, answer):
    deps = [fd(o) for o in given["options"]]
    return answer == [i for i, (x, y) in enumerate(deps) if contradicted("ABC", given["rows"], x, y)]


def fd_lossless_option(given, answer):
    ok = [i for i, (a, b) in enumerate(given["options"]) if lossless(*of(given), frozenset(a), frozenset(b))]
    return ok == [answer]


def fd_lost_option(given, answer):
    attrs, fds = of(given)
    lost = [i for i, o in enumerate(given["options"]) if o and not preserved(attrs, fds, given["parts"], fd(o))]
    return lossless(attrs, fds, *map(frozenset, given["parts"])) and lost == [answer]


def fd_common(given, answer):
    a, b = map(frozenset, given["parts"])
    return lossless(*of(given), a, b) and attribute_set(answer) == determined(*of(given), a & b)


def fd_derived(given, answer):
    return fd(answer) == fd("AC->D") and implies("ABCD", [fd(t) for t in given["fds"]], *fd(answer))


# ------------------------------------------------------------------ keys and normal forms
def candidate_keys(attrs, fds):
    """Minimal sets that no two different rows of a permitted table can share."""
    everything = frozenset(attrs)
    supers = [s for s in subsets(attrs) if s and implies(attrs, fds, s, everything)]
    return [s for s in supers if not any(t < s for t in supers)]


def consequences(attrs, fds, part=None):
    """Every dependency X -> A that holds inside the part (default: the whole table), A not in X."""
    part = frozenset(part or attrs)
    return [(x, a) for x in subsets(part) if x for a in determined(attrs, fds, x) & part - x]


def in_bcnf(attrs, fds, part=None):
    part = frozenset(part or attrs)
    return all(part <= determined(attrs, fds, x) for x, _ in consequences(attrs, fds, part))


def normal_form(attrs, fds):
    """The definitions, applied to every dependency that holds, not only to the given ones."""
    keys = candidate_keys(attrs, fds)
    prime = frozenset().union(*keys)
    cons = consequences(attrs, fds)
    if in_bcnf(attrs, fds):
        return "BCNF"
    if all(any(k <= x for k in keys) or a in prime for x, a in cons):
        return "3NF"
    if not any(a not in prime and any(x < k for k in keys) for x, a in cons):
        return "2NF"
    return "1NF"


def chase(attrs, fds, parts):
    """Losslessness for any number of parts: one row per part, equated along the dependencies."""
    data = [{a: "" if a in p else str(i) for a in attrs} for i, p in enumerate(parts)]
    changed = True
    while changed:
        changed = False
        for x, y in fds:
            for r in data:
                for s in data:
                    if all(r[a] == s[a] for a in x):
                        for a in y:
                            if r[a] != s[a]:
                                low, high = sorted((r[a], s[a]))
                                for t in data:
                                    if t[a] == high:
                                        t[a] = low
                                changed = True
    return any(all(v == "" for v in r.values()) for r in data)


def bcnf_procedure(attrs, fds):
    parts = [frozenset(attrs)]
    while True:
        for i, s in enumerate(parts):
            bad = next((x for x, _ in fds if x <= s and x < determined(attrs, fds, x) & s < s), None)
            if bad:
                c = determined(attrs, fds, bad)
                parts[i:i + 1] = [c & s, bad | s - c]
                break
        else:
            return parts


def nf_keys(given, answer):
    keys = candidate_keys(*of(given))
    return len(answer) == len(keys) and {attribute_set(a) for a in answer} == set(keys)


def nf_levels(given, answer):
    return answer == [normal_form(given["attrs"], [fd(t) for t in s]) for s in given["sets"]]


def nf_decompose(given, answer):
    attrs, fds = of(given)
    parts = [attribute_set(a) for a in answer]
    return (parts == bcnf_procedure(attrs, fds) and all(in_bcnf(attrs, fds, p) for p in parts) and chase(attrs, fds, parts)
            and all(preserved(attrs, fds, parts, d) for d in fds) and candidate_keys(attrs, fds) == [frozenset("MI")])


def nf_key_count(given, answer):
    keys = candidate_keys(*of(given))
    return answer == {"t": "tuple", "items": [num(len(keys)), num(len(frozenset().union(*keys)))]}


@lru_cache
def true_statements(attrs):
    """Tries every set of dependencies over the attributes; a statement is refuted by one of them."""
    single = [(x, frozenset(a)) for x in subsets(attrs) if x for a in attrs if a not in x]
    true = [True] * 4
    for bits in range(1 << len(single)):
        fds = [d for i, d in enumerate(single) if bits >> i & 1]
        keys, nf = candidate_keys(attrs, fds), normal_form(attrs, fds)
        third = nf in ("3NF", "BCNF")
        true[0] &= not frozenset().union(*keys) == frozenset(attrs) or third
        true[1] &= not all(len(k) == 1 for k in keys) or third
        true[2] &= not (len(keys) == 1 and third) or nf == "BCNF"
        true[3] &= not third or nf == "BCNF"
    return [i for i, t in enumerate(true) if t]


def nf_split(given, answer):
    attrs, fds = of(given)
    ok = [i for i, parts in enumerate(given["options"])
          if lossless(attrs, fds, *map(frozenset, parts)) and all(preserved(attrs, fds, parts, d) for d in fds)
          and all(in_bcnf(attrs, fds, p) for p in parts)]
    return ok == [answer]


CHECKS = {
    "chk-sqlw-not-in": not_in,
    "chk-sqlw-union": union_rows,
    "chk-sqlw-left-count": left_count,
    "chk-sqlw-cheapest": cheapest,
    "chk-sqla-running": running,
    "chk-sqla-places": places,
    "chk-sqla-best-days": best_days,
    "chk-sqla-row-count": row_count,
    "ex-nf-single-key": nf_keys,
    "ex-nf-several-keys": nf_keys,
    "ex-nf-levels": nf_levels,
    "ex-nf-third-not-bcnf": lambda g, a: a == normal_form(*of(g)),
    "ex-nf-decompose": nf_decompose,
    "chk-nf-keys": nf_key_count,
    "chk-nf-highest": lambda g, a: g["options"][int(a)] == normal_form(*of(g)),
    "chk-nf-true-statements": lambda g, a: a == true_statements(g["attrs"]),
    "chk-nf-split": nf_split,
    "ex-fd-data": fd_data,
    "ex-fd-closure": fd_closure,
    "ex-fd-implied": fd_implied,
    "ex-fd-minimal-cover": fd_cover,
    "ex-fd-lossless-test": fd_lossless_list,
    "ex-fd-lost": fd_lost,
    "ex-fd-hidden-preserved": fd_grown,
    "chk-fd-closure": fd_letters,
    "chk-fd-contradicted": fd_contradicted_options,
    "chk-fd-lossless": fd_lossless_option,
    "chk-fd-lost": fd_lost_option,
    "ex-fml-armstrong": fd_derived,
    "ex-fml-lossless-join": fd_common,
    "ex-er-sentence": er_sentence,
    "ex-er-participation": er_participation,
    "ex-er-instance": er_instance,
    "ex-er-one-to-one": er_one_to_one,
    "ex-er-whole-model": lambda g, a: a == [len(tables(g)), sum(len(t[1]) for t in tables(g).values())],
    "chk-er-ratio": lambda g, a: g["options"][int(a)] == ratio(g["left"], g["right"]),
    "chk-er-place": lambda g, a: g["options"][int(a)] == holder(g["rel"]),
    "chk-er-tables": lambda g, a: a == len(tables(g)),
    "chk-er-weak-key": lambda g, a: a == [i for i, o in enumerate(g["options"]) if o in tables(g)["Stop"][0]],
}
