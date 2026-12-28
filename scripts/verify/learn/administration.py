"""Checks of the lessons on database administration and advanced SQL patterns. Plans, queries and schedules are run or
enumerated here instead of repeating the rules the lessons state."""
import sqlite3
from bisect import bisect_right
from itertools import combinations, permutations


def rows(setup, sql, params=(), limit=None):
    """The rows of a query in an in-memory database. limit: give up after so many thousand steps (an endless recursion)."""
    con = sqlite3.connect(":memory:")
    try:
        con.executescript(setup)
        if limit:
            left = [limit]

            def tick():
                left[0] -= 1
                return left[0] < 0
            con.set_progress_handler(tick, 1000)
        return [tuple(r) for r in con.execute(sql, params).fetchall()]
    finally:
        con.close()


def num(v):
    return {"t": "num", "d": 1, "c": [v, 0, 0, 0]}


def tup(*vs):
    return {"t": "tuple", "items": [num(v) for v in vs]}


# ------------------------------------------------------------------ indexes
def leaf_of(root, key):
    return bisect_right(root, key)


def walk(given, answer):
    """Counts the pages: the root and every leaf that must be opened to know all keys of the range."""
    lo, hi = given["range"]
    first, last = leaf_of(given["root"], lo), leaf_of(given["root"], hi)
    keys = [k for leaf in given["leaves"][first:last + 1] for k in leaf if lo <= k <= hi]
    assert keys == [k for leaf in given["leaves"] for k in leaf if lo <= k <= hi]
    assert not any(given["key"] in leaf for leaf in given["leaves"])
    # the last key read in the last leaf is beyond the range, so no further leaf is opened
    assert max(given["leaves"][last]) > hi
    return answer == [1 + 1, 1 + (last - first + 1)]


def split(given, answer):
    """The new pages must again form a valid tree: all keys once, sorted, no page too full, separators = first keys."""
    left, right, root = answer
    old = leaf_of(given["root"], given["key"])
    leaves = [*given["leaves"][:old], left, right, *given["leaves"][old + 1:]]
    flat = [k for leaf in leaves for k in leaf]
    return (flat == sorted([k for leaf in given["leaves"] for k in leaf] + [given["key"]])
            and all(len(p) <= given["max"] for p in [*leaves, root]) and len(right) - len(left) == 1
            and root == [leaf[0] for leaf in leaves[1:]])


def seeks(setup, table, condition):
    """True when SQLite starts at one place of an index (its plan says SEARCH), False for a scan."""
    plan = rows(setup, f"EXPLAIN QUERY PLAN SELECT * FROM {table} WHERE {condition}")
    return any("SEARCH" in r[-1] for r in plan)


def prefix(given, answer):
    return [i for i, c in enumerate(given["options"]) if not seeks(given["setup"], "loan", c)] == [answer]


# ------------------------------------------------------------------ transactions
def parse(schedule):
    return [(int(o[1]), o[0], o[3:-1]) for o in schedule]


def effect(ops):
    """What a schedule does, whatever the transactions calculate: a written value is a term made of the writer, the item
    and everything the writer has read so far."""
    state, seen, count = {}, {}, {}
    for t, kind, item in ops:
        if kind == "r":
            seen.setdefault(t, []).append(state.get(item, item))
        else:
            count[t] = count.get(t, 0) + 1
            state[item] = (t, count[t], tuple(seen.get(t, ())))
    return state, {t: tuple(v) for t, v in seen.items()}


def serial_orders(schedule):
    """All serial orders with the same effect, found by trying every order."""
    ops = parse(schedule)
    names = sorted({t for t, _, _ in ops})
    return [list(p) for p in permutations(names) if effect([o for t in p for o in ops if o[0] == t]) == effect(ops)]


def order(given, answer):
    return serial_orders(given["schedule"]) == [answer]


def cycle(given, answer):
    """No serial order has the same effect, and each arrow of the cycle is forced by two conflicting operations."""
    ops = parse(given["schedule"])
    arrows = {(a[0], b[0]) for i, a in enumerate(ops) for b in ops[i + 1:] if a[0] != b[0] and a[2] == b[2] and "w" in a[1] + b[1]}
    return (not serial_orders(given["schedule"]) and answer[0] == answer[-1] == 1 and len(set(answer[:-1])) == len(answer) - 1 == 3
            and all(e in arrows for e in zip(answer, answer[1:])))


def schedules(given, answer):
    return [i for i, s in enumerate(given["options"]) if serial_orders(s)] == [answer]


def book(seats, changes, steps):
    """Runs programs that read a number, change it and write it back; steps: (transaction, "r" or "w")."""
    own = {}
    for t, kind in steps:
        if kind == "r":
            own[t] = seats
        else:
            seats = own[t] + changes[t]
    return seats


def lost(given, answer):
    c = [-b for b in given["book"]]
    serial = {book(given["seats"], c, [(a, "r"), (a, "w"), (b, "r"), (b, "w")]) for a, b in ((0, 1), (1, 0))}
    return serial == {answer[1]} and book(given["seats"], c, [(0, "r"), (1, "r"), (0, "w"), (1, "w")]) == answer[0]


def stock(given, answer):
    return book(given["stock"], [given["plus"], -given["minus"]], [(0, "r"), (1, "r"), (1, "w"), (0, "w")]) == answer


def three_sums(given, answer):
    """The committed states are kept in a real table; a snapshot is the first of them."""
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE p(a)")
    con.executemany("INSERT INTO p VALUES (?)", [(int(x),) for x in given["pay"]])

    def total():
        return con.execute("SELECT SUM(a) FROM p").fetchone()[0]
    sums = [total()]
    old, new = map(int, given["change"])
    assert con.execute("UPDATE p SET a = ? WHERE a = ?", (new, old)).rowcount == 1
    sums.append(total())
    con.execute("INSERT INTO p VALUES (?)", (int(given["add"]),))
    sums.append(total())
    con.close()
    return answer == sums + [sums[0]] * 3


def skew(given, answer):
    def leave(seen, state, who):
        return {**state, who: 0} if sum(seen.values()) >= 2 else state
    start = {"Rana": 1, "Sami": 1}
    assert sum(start.values()) == given["duty"]
    together = leave(start, leave(start, start, "Rana"), "Sami")
    first = leave(start, start, "Rana")
    after = leave(first, first, "Sami")
    return answer == [sum(together.values()), sum(after.values())]


def crash(given, answer):
    """Worst case: every change has already reached the pages; the changes without a commit are taken back, last one first."""
    state = dict(given["start"])
    for _, item, old, new in given["log"]:
        assert state[item] == old
        state[item] = new
    for who, item, old, _ in reversed(given["log"]):
        if who not in given["committed"]:
            state[item] = old
    return answer == tup(state["x"], state["y"])


def anomaly(given, answer):
    """0 dirty read: a value is read that another one wrote and later took back."""
    log = given["log"]
    dirty = any(a[1] == "write" and b[1] == "read" and a[0] != b[0] and a[2] == b[2] and [a[0], "rollback"] in log[j:]
                for i, a in enumerate(log) for j, b in enumerate(log) if j > i)
    writes = sum(x[1] == "write" for x in log)
    # one row only and a single write: neither a new row, nor two writers of one row, nor two of different rows
    return answer == 0 and dirty and writes == 1


# ------------------------------------------------------------------ permissions
def rights(given, role):
    out, todo = set(), [role]
    while todo:
        r = todo.pop()
        out |= set(given["own"][r])
        todo += given["member"].get(r, [])
    return out


def roles(given, answer):
    need = set(given["need"])
    extra = {r: len(rights(given, r) - need) for r in given["own"] if need <= rights(given, r)}
    best = min(extra, key=extra.get)
    return len(extra) == 2 and answer == [best, extra[best], extra["manager"]]


def granted(sql):
    """The rights of a list of GRANT statements; ALL stands for every action."""
    out = set()
    for s in filter(None, (x.strip() for x in sql.split(";"))):
        actions, rest = s.removeprefix("GRANT ").split(" ON ")
        tables = rest.split(" TO ")[0].split(", ")
        acts = ["SELECT", "INSERT", "UPDATE", "DELETE"] if actions == "ALL" else actions.split(", ")
        out |= {f"{a} {t}" for a in acts for t in tables}
    return out


def grant(given, answer):
    return [i for i, s in enumerate(given["options"]) if granted(s) == set(given["need"])] == [answer]


def placeholder(given, answer):
    """Runs the four calls on a real table with the input of the question."""
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE reader(id INTEGER, name TEXT)")
    db.executemany("INSERT INTO reader VALUES (?, ?)", [(1, "Lina"), (2, "O'Neill")])
    good = []
    for i, call in enumerate(given["options"]):
        try:
            if eval(call, {"db": db, "name": "O'Neill", "__builtins__": {}}).fetchall() == [(2,)]:  # noqa: S307 - our own text
                good.append(i)
        except sqlite3.Error:
            pass
    db.close()
    return good == [answer]


# ------------------------------------------------------------------ backups
def rpo(given, answer):
    """Every minute of a day as the moment of failure; the backups are repeated daily."""
    def lost(minute, at):
        return min((minute - b) % 1440 or 1440 for b in at)
    at = [60 * h for h in given["at"]]
    hour, minute = given["fail"]
    worst = max(lost(m, at) for m in range(1440))
    n = next(k for k in range(1, 100) if 1440 % k == 0 and max(lost(m, range(0, 1440, 1440 // k)) for m in range(1440)) <= 60 * given["rpo"])
    return worst > 60 * given["rpo"] and answer == [lost(60 * hour + minute, at), worst, n]


def chain(given, answer):
    """Follows the blocks: every evening saves the blocks of its day, or all blocks changed since the full backup."""
    days = [{(d, k) for k in range(given["change"])} for d in range(given["evenings"])]
    inc = days
    dif = [set().union(*days[:d + 1]) for d in range(given["evenings"])]
    want = set().union(*days[:given["before"]])

    def files(backups):
        """The fewest backups before the failure that together hold every change."""
        usable = backups[:given["before"]]
        return 1 + next(n for n in range(len(usable) + 1) for c in combinations(usable, n) if set().union(*c) == want)
    return answer == [files(inc), given["full"] + sum(map(len, inc)), files(dif), given["full"] + sum(map(len, dif))]


def rto(given, answer):
    def minutes(size):
        return (given["notice"] + given["decide"] + given["test"]) + size / given["rate"] + given["log"] * 60 / given["speed"]
    limit = 60 * given["rto"]
    return minutes(given["size"]) == answer[0] <= limit and minutes(answer[1]) == limit


def files_needed(given, answer):
    """Full backup of Sunday, one differential backup, and a log copy for every whole hour between it and the failure."""
    hour, minute = given["fail"]
    copies = [h for h in range(24) if given["base"] < h and 60 * h <= 60 * hour + minute]
    return 1 + 1 + len(copies) == answer


def wrong_delete(given, answer):
    """One order a minute since midnight; the four ways are carried out and the orders counted."""
    b, d, n = (60 * h + m for h, m in (given["backup"], given["delete"], given["noticed"]))

    def state(until):
        orders = set()
        for t in range(until + 1):
            if t == d:
                orders.clear()
            else:
                orders.add(t)
        return len(orders)
    ways = [state(n), state(b), state(d - 1), state(n)]
    return [i for i, w in enumerate(ways) if w == max(ways)] == [answer]


# ------------------------------------------------------------------ query plans
def estimate(given, answer):
    """Builds the described table and counts."""
    s, c, p = given["states"], given["cities"], given["postcodes"]
    data = [(i % s, i // s % c, i // s % c * (p // c) + i // (s * c) % (p // c)) for i in range(int(given["N"]))]
    assert len({x[2] for x in data}) == p and all(x[2] // (p // c) == x[1] for x in data)
    return answer == [sum(x[0] == 1 and x[1] == 7 for x in data), sum(x[2] == 71 and x[1] == 7 for x in data)]


def joins(given, answer):
    """Carries out the hash join and the index join on real rows and counts them; the nested loop only as pairs."""
    a, b, each = int(given["a"]), int(given["b"]), int(given["each"])
    assert int(given["all"]) * each == b
    orders = [i % int(given["all"]) for i in range(b)]
    index = {}
    for i, c in enumerate(orders):
        index.setdefault(c, []).append(i)
    table, touched = {}, 0
    for c in range(a):
        table[c] = True
        touched += 1
    found = 0
    for c in orders:
        touched += 1
        found += c in table
    fetched = sum(len(index[c]) for c in range(a))
    return fetched == found and answer == [sum(len(orders) for _ in range(a)), touched, fetched]


def join_order(given, answer):
    n, h, o, k = (int(given[x]) for x in ("customers", "harbour", "orders", "lines"))
    orders = [(i, i % n) for i in range(n * o)]
    lines = [(i, i % len(orders)) for i in range(len(orders) * k)]
    of = {i: c for i, c in orders}
    mine = {i for i, c in orders if c < h}
    a = h + len(mine) + sum(x[1] in mine for x in lines)
    b = len(lines) + sum(of[x[1]] < h for x in lines)
    return answer == [a, b]


def covering(given, answer):
    """The entries of the customer may begin at any place of a leaf."""
    m, h, f = (int(given[x]) for x in ("m", "h", "f"))
    leaves = max(len({(start + i) // f for i in range(m)}) for start in range(f))
    return answer == [h + m, h - 1 + leaves]


def condition(given, answer):
    return [i for i, c in enumerate(given["options"]) if seeks(given["setup"], "reader", c)] == [answer]


def wrong_estimate(given, answer):
    planned, real = (sum(given["pages"] for _ in range(int(n))) for n in (given["estimate"], given["real"]))
    return planned < given["hash"] < real and answer == tup(planned, real)


def hashable(given, answer):
    """A hash table needs a comparison with = between two columns; reads the conditions for one."""
    def equal_columns(text):
        parts = [x.strip() for x in text.replace("BETWEEN", "~").split(" AND ")]
        return [p for p in parts if " = " in p and all("." in s for s in p.split(" = "))]
    return [i for i, c in enumerate(given["options"]) if not equal_columns(c)] == [answer]


# ------------------------------------------------------------------ recursive queries
def steps_down(given, answer):
    """The level of each node, counted from the node up to the root; the last step must find nothing."""
    parent = {int(c): int(p) for p, c in given["edges"]}

    def level(n):
        return 1 + level(parent[n]) if n in parent else 0
    levels = [level(n) for n in {*parent, *parent.values()}]
    return answer == [levels.count(k) for k in range(max(levels) + 2)]


LINKS = "CREATE TABLE link(source, target); INSERT INTO link VALUES "


def diamond(given, answer):
    setup = LINKS + ", ".join(f"('{a}', '{b}')" for a, b in given["edges"]) + ";"
    sql = "WITH RECURSIVE r(node) AS (SELECT 'a' {} SELECT target FROM r JOIN link ON source = node) SELECT node FROM r"
    return answer == tup(*(len(rows(setup, sql.format(op), limit=200)) for op in ("UNION ALL", "UNION")))


def direction(given, answer):
    """A small company: 1 leads 2 and 3, 3 leads 7, 7 leads 8 and 9; the superiors of 7 are 3 and 1."""
    setup = "CREATE TABLE staff(id, name, boss); INSERT INTO staff VALUES (1,'a',NULL),(2,'b',1),(3,'c',1),(7,'d',3),(8,'e',7),(9,'f',7),(4,'g',3);"
    sql = ("WITH RECURSIVE up(id, boss) AS (SELECT id, boss FROM staff WHERE id = 7 UNION ALL "
           "SELECT s.id, s.boss FROM up JOIN staff AS s ON {}) SELECT id FROM up WHERE id <> 7")
    good = []
    for i, c in enumerate(given["options"]):
        try:
            if sorted(rows(setup, sql.format(c), limit=200)) == [(1,), (3,)]:
                good.append(i)
        except sqlite3.OperationalError:  # interrupted: it does not end
            pass
    return good == [answer]


def ends(given, answer):
    good = []
    for i, part in enumerate(given["options"]):
        counted = "n + 1" in part
        sql = f"WITH RECURSIVE r({'page, n' if counted else 'page'}) AS (SELECT {chr(39)}x{chr(39)}{', 0' if counted else ''} {part}) SELECT * FROM r"
        try:
            rows(LINKS + "('x', 'y'), ('y', 'x');", sql, limit=200)
            good.append(i)
        except sqlite3.OperationalError as e:
            assert "interrupted" in str(e), e
    return good == answer


def quantity(given, answer):
    """Unpacks the carton piece by piece."""
    count, todo = 0, ["carton"]
    inside = {"carton": ["box"] * int(given["boxes"]) + ["bag"] * int(given["loose"]), "box": ["packet"] * int(given["packets"]),
              "packet": ["bag"] * int(given["bags"])}
    while todo:
        x = todo.pop()
        count += x == "bag"
        todo += inside.get(x, [])
    return count == answer


# ------------------------------------------------------------------ analytical patterns
def runs(days):
    """Unbroken runs, found by walking from day to day."""
    s = set(days)
    out = []
    for d in sorted(s):
        if d - 1 not in s:
            n = 1
            while d + n in s:
                n += 1
            out.append(n)
    return out


def streaks(given, answer):
    r = runs(given["days"])
    return answer == tup(len(r), max(r))


def repeated_day(given, answer):
    setup = "CREATE TABLE t(day INTEGER); INSERT INTO t VALUES " + ", ".join(f"({d})" for d in given["days"]) + ";"
    sql = "SELECT COUNT(DISTINCT x) FROM (SELECT day - ROW_NUMBER() OVER (ORDER BY day) AS x FROM t)"
    return len(runs(given["days"])) == 1 and rows(setup, sql) == [(answer,)]


def average(given, answer):
    setup = "CREATE TABLE t(day INTEGER, x INTEGER); INSERT INTO t VALUES " + ", ".join(f"({i + 1}, {x})" for i, x in enumerate(given["x"])) + ";"
    sql = "SELECT AVG(x) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) FROM t ORDER BY day DESC LIMIT 1"
    return rows(setup, sql) == [(float(answer),)]


def pivot(given, answer):
    """The right query must give the sums on several tables, also with missing and further quarters."""
    tables = [[("a", 1, 5), ("a", 1, 2), ("a", 2, 9), ("b", 2, 4)], [("a", 1, 1), ("a", 3, 8)], [("b", 2, 3), ("a", 2, 2), ("b", 1, 6)]]
    good = []
    for i, sql in enumerate(given["options"]):
        ok = True
        for t in tables:
            setup = "CREATE TABLE sales(shop TEXT, quarter INTEGER, amount INTEGER); INSERT INTO sales VALUES " + ", ".join(map(str, t)) + ";"
            want = [(s, *(sum(x for n, k, x in t if (n, k) == (s, j)) for j in (1, 2))) for s in sorted({r[0] for r in t})]
            ok = ok and sorted(rows(setup, sql)) == want
        if ok:
            good.append(i)
    return good == [answer]


CHECKS = {
    "ex-tx-two-answers": three_sums,
    "ex-tx-lost-update": lost,
    "ex-tx-graph": order,
    "ex-tx-cycle": cycle,
    "ex-tx-write-skew": skew,
    "chk-tx-crash": crash,
    "chk-tx-anomaly": anomaly,
    "chk-tx-stock": stock,
    "chk-tx-schedules": schedules,
    "ex-idx-walk": walk,
    "ex-idx-split": split,
    "chk-idx-prefix": prefix,
    "ex-dbs-roles": roles,
    "ex-dbs-rpo": rpo,
    "ex-dbs-chain": chain,
    "ex-dbs-rto": rto,
    "chk-dbs-grant": grant,
    "chk-dbs-placeholder": placeholder,
    "chk-dbs-files": files_needed,
    "chk-dbs-wrong-delete": wrong_delete,
    "ex-plan-estimate": estimate,
    "ex-plan-joins": joins,
    "ex-plan-order": join_order,
    "ex-plan-covering": covering,
    "chk-plan-condition": condition,
    "chk-plan-wrong-estimate": wrong_estimate,
    "chk-plan-hash": hashable,
    "ex-rec-steps": steps_down,
    "chk-rec-diamond": diamond,
    "chk-rec-direction": direction,
    "chk-rec-ends": ends,
    "chk-rec-quantity": quantity,
    "chk-pat-streaks": streaks,
    "chk-pat-repeated-day": repeated_day,
    "chk-pat-average": average,
    "chk-pat-pivot": pivot,
}
