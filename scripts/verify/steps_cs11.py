"""Step and answer checkers for the Computer Science dataset 1.1.0 (Algevia 3.1 Release K, D-73): CS10–CS16.

As for dataset 1.0.0 (steps_cs.py), everything a record shows is re-derived from its structured `data` with the
Python standard library only, never from the TypeScript engines:
- CS10: the SQL shown is run in an isolated in-memory sqlite3 database, never D1;
- CS11: the loops are run as Python loops, and the Big-O class is measured from the growth of the count;
- CS12: closures, keys and normal forms come from brute force over every attribute subset;
- CS13: page-replacement traces are simulated, and OPT is proved minimal by dynamic programming over memory contents;
- CS14: arithmetic uses Python's pow and its own extended Euclid;
- CS15: codes and remainders come from integer arithmetic;
- CS16: cyclomatic complexity is counted from the code text, and the buggy functions are written out in Python
  (nothing is eval'd or exec'd).

Multiple-choice answers are forms `{"form": {"t": "choice", "options": [{tex, text}], "k": k}}`. Distractors are
drawn by the generator, so the checker validates the stored options (shape, order, exactly one correct option)
instead of re-drawing them.
"""
import sqlite3

from steps_cs import CsFail, code_tex, csv, mtt, need, norm, result, step, tt

LETTERS = "ABCDEF"


def options_tex(opts):
    return r"\begin{array}{l}" + r" \\ ".join(rf"\mathrm{{({LETTERS[i]})}}\; {o['tex']}" for i, o in enumerate(opts)) + r"\end{array}"


def stored_choice(ex):
    v = ex["answer"]["value"]
    need(set(v) == {"form"}, "answer is a form")
    f = v["form"]
    need(set(f) == {"t", "options", "k"} and f["t"] == "choice", "choice form")
    opts = f["options"]
    need(2 <= len(opts) <= 6 and all(set(o) == {"tex", "text"} and o["tex"] and o["text"] for o in opts), "options")
    need(len({o["text"] for o in opts}) == len(opts), "distinct options")
    need(isinstance(f["k"], int) and 0 <= f["k"] < len(opts), "k in range")
    o = opts[f["k"]]
    need(ex["answer"]["latex"] == rf"\mathrm{{({LETTERS[f['k']]})}}\; {o['tex']}", "answer latex")
    need(ex["answer"]["plainText"] == f"({LETTERS[f['k']]}) {o['text']}", "answer text")
    return f


def answer_of(v):
    return {"form": v} if isinstance(v, dict) else v


# ------------------------------------------------------------------ CS10 advanced SQL
def tables_tex(dept, emp):
    def t(head, rows):
        body = r"\\".join(" & ".join(tt(v) if isinstance(v, str) else str(v) for v in r) for r in rows)
        return rf"\begin{{array}}{{|{'c|' * len(head)}}}\hline {' & '.join(tt(h) for h in head)}\\\hline {body}\\\hline\end{{array}}"

    return (rf"{tt('dept')}\; {t(['id', 'name'], [[d['id'], d['name']] for d in dept])} \quad "
            rf"{tt('emp')}\; {t(['id', 'dept_id', 'salary'], [[e['id'], e['dept_id'], e['salary']] for e in emp])}")


def sql_db(dept, emp):
    db = sqlite3.connect(":memory:")  # isolated and discarded after the record; never the production database
    db.execute("CREATE TABLE dept (id INTEGER PRIMARY KEY, name TEXT)")
    db.execute("CREATE TABLE emp (id INTEGER PRIMARY KEY, dept_id INTEGER, salary INTEGER)")
    db.executemany("INSERT INTO dept VALUES (?, ?)", [(d["id"], d["name"]) for d in dept])
    db.executemany("INSERT INTO emp VALUES (?, ?, ?)", [(e["id"], e["dept_id"], e["salary"]) for e in emp])
    return db


def set_tex(xs):
    return r"\{" + ", ".join(map(str, xs)) + r"\}"


def expect_cs10(ex):
    d = ex["data"]
    dept, emp, sql, kind = d["dept"], d["emp"], d["sql"], d["kind"]
    need([g["id"] for g in dept] == list(range(1, len(dept) + 1)) and [e["id"] for e in emp] == list(range(1, len(emp) + 1)), "ids 1…n")
    text = "\n".join(sql)
    need(";" not in text and sql[0].split()[0] in ("SELECT", "WITH"), "one read-only statement")
    need(not any(w in text.upper() for w in ("INSERT", "UPDATE", "DELETE", "DROP", "ATTACH", "PRAGMA", "CREATE")), "read-only")
    q = rf"\begin{{array}}{{c}}{tables_tex(dept, emp)}\\[6pt]{code_tex(sql)}\end{{array}}"
    db = sql_db(dept, emp)
    try:
        rows = db.execute(text).fetchall()
        need(all(len(r) == 1 for r in rows), "one column")
        col = [r[0] for r in rows]
        by = {}
        for e in emp:
            by.setdefault(e["dept_id"], []).append(e)
        if kind in ("joinCount", "joinSum"):
            name, bound = d["name"], d["bound"]
            agg = "COUNT(*)" if kind == "joinCount" else "SUM(e.salary)"
            need(sql == [f"SELECT {agg}", "FROM emp e JOIN dept d ON e.dept_id = d.id", f"WHERE d.name = '{name}' AND e.salary > {bound}"], "query")
            ids = [i for (i,) in db.execute(f"SELECT e.id FROM emp e JOIN dept d ON e.dept_id = d.id WHERE d.name = ? AND e.salary > ? ORDER BY e.id", (name, bound))]
            sal = [e["salary"] for e in emp if e["id"] in ids]
            v = col[0]
            need(v == (len(ids) if kind == "joinCount" else sum(sal)), "aggregate")
            steps = [step("sql.joinRows", rf"\mathtt{{e.id}} \in {set_tex(ids)}", {"ids": csv(ids)}),
                     step("sql.count", rf"\mathrm{{COUNT}} = {v}") if kind == "joinCount" else step("sql.sum", f"{' + '.join(map(str, sal))} = {v}")]
            return q, v, steps
        if kind in ("havingCount", "havingSum"):
            stat = "COUNT(*)" if kind == "havingCount" else "SUM(salary)"
            need(sql == ["SELECT dept_id FROM emp", "GROUP BY dept_id", f"HAVING {stat} >= {d['bound']}", "ORDER BY dept_id"], "query")
            groups = db.execute(f"SELECT dept_id, {stat} FROM emp GROUP BY dept_id ORDER BY dept_id").fetchall()
            ordered = [g["id"] for g in dept if g["id"] in by]
            need([g for g, _ in groups] == ordered, "group order")
            need(col == [g for g, s in groups if s >= d["bound"]] and 0 < len(col) < len(groups), "groups kept")
            return q, col, [step("sql.groupCounts" if kind == "havingCount" else "sql.groupSums", r",\; ".join(f"{g}: {s}" for g, s in groups)),
                            result(r",\; ".join(map(str, col)))]
        if kind == "orderLimit":
            lim, off = d["limit"], d["offset"]
            need(sql == ["SELECT id FROM emp", "ORDER BY salary DESC, id", f"LIMIT {lim}" + (f" OFFSET {off}" if off else "")], "query")
            order = sorted(emp, key=lambda e: (-e["salary"], e["id"]))
            need(col == [e["id"] for e in order][off:off + lim] and len(col) == lim, "ordered slice")
            return q, col, [step("sql.order", r",\; ".join(str(e["id"]) for e in order)), result(r",\; ".join(map(str, col)))]
        if kind in ("leftCount", "leftSum"):
            agg = "COUNT(e.id)" if kind == "leftCount" else "COALESCE(SUM(e.salary), 0)"
            need(sql == [f"SELECT {agg}", "FROM dept d LEFT JOIN emp e ON e.dept_id = d.id", "GROUP BY d.id", "ORDER BY d.id"], "query")
            want = [len(by.get(g["id"], [])) if kind == "leftCount" else sum(e["salary"] for e in by.get(g["id"], [])) for g in dept]
            need(col == want and 0 in col, "every department, the empty one as 0")
            return q, col, [step("sql.leftJoin", r",\; ".join(f"{g['id']}: {set_tex([e['id'] for e in by.get(g['id'], [])])}" for g in dept)),
                            result(r",\; ".join(map(str, col)))]
        if kind == "cteMax":
            need(sql == ["WITH t AS (SELECT dept_id, MAX(salary) AS m", "           FROM emp GROUP BY dept_id)", "SELECT e.id FROM emp e",
                         "JOIN t ON e.dept_id = t.dept_id AND e.salary = t.m", "ORDER BY e.id"], "query")
            top = {g["id"]: max(e["salary"] for e in by[g["id"]]) for g in dept if g["id"] in by}
            need(col == [e["id"] for e in emp if e["salary"] == top[e["dept_id"]]], "top earners")
            return q, col, [step("sql.cte", r",\; ".join(rf"{g} \mapsto {m}" for g, m in top.items())), result(r",\; ".join(map(str, col)))]
        if kind == "rank":
            need(sql == ["SELECT id FROM (", "  SELECT id, RANK() OVER (PARTITION BY dept_id", "                          ORDER BY salary DESC) AS r",
                         "  FROM emp) AS x", f"WHERE r <= {d['bound']} ORDER BY id"], "query")
            rank = dict(db.execute("SELECT id, RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) FROM emp").fetchall())
            need(all(rank[e["id"]] == 1 + sum(o["salary"] > e["salary"] for o in by[e["dept_id"]]) for e in emp), "rank definition")
            need(col == [e["id"] for e in emp if rank[e["id"]] <= d["bound"]] and len(col) < len(emp), "ranked rows")
            return q, col, [step("sql.rank", r",\; ".join(f"{e['id']}: {rank[e['id']]}" for e in emp)), result(r",\; ".join(map(str, col)))]
        need(kind == "running" and sql == ["SELECT SUM(salary) OVER (ORDER BY id)", "FROM emp", "ORDER BY id"], "query")
        sums = [sum(e["salary"] for e in emp[:i + 1]) for i in range(len(emp))]
        need(col == sums, "running totals")
        parts = [str(emp[0]["salary"])] + [f"{sums[i - 1]} + {emp[i]['salary']} = {sums[i]}" for i in range(1, len(emp))]
        return q, col, [step("sql.running", r",\; ".join(parts)), result(r",\; ".join(map(str, col)))]
    finally:
        db.close()


# ------------------------------------------------------------------ CS11 complexity
CLASSES = [("O(1)", "O(1)"), (r"O(\log n)", "O(log n)"), ("O(n)", "O(n)"), (r"O(n \log n)", "O(n log n)"),
           ("O(n^{2})", "O(n^2)"), ("O(n^{3})", "O(n^3)")]
INNER = ["range(i, n)", "range(i)", "range(i + 1, n)", "range(i + 1)"]


def code_of(d):
    k = d["kind"]
    if k == "seq":
        need(len(d["parts"]) == 2 and all(p["kind"] in COST and p["kind"] != "seq" for p in d["parts"]), "two plain blocks")
        return [line for p in d["parts"] for line in code_of(p)]
    return {
        "linearStep": lambda: [f"for i in range({d.get('a')}, n, {d.get('s')}):", "    count += 1"],
        "triangular": lambda: ["for i in range(n):", f"    for j in {INNER[d.get('v', 0)]}:", "        count += 1"],
        "doubling": lambda: ["i = 1", "while i < n:", f"    i = i * {d.get('k')}", "    count += 1"],
        "halving": lambda: ["i = n", "while i > 1:", f"    i = i // {d.get('k')}", "    count += 1"],
        "constant": lambda: [f"for i in range({d.get('c')}):", "    count += 1"],
        "twoLoops": lambda: ["for i in range(n):", "    count += 1", "for j in range(n):", "    count += 1"],
        "linearLog": lambda: ["for i in range(n):", "    j = 1", "    while j < n:", "        j = j * 2", "        count += 1"],
        "nestedConst": lambda: ["for i in range(n):", f"    for j in range({d.get('c')}):", "        count += 1"],
        "triple": lambda: ["for i in range(n):", "    for j in range(n):", "        for k in range(j):", "            count += 1"],
        "geometric": lambda: ["i = 1", "while i < n:", "    for j in range(i):", "        count += 1", "    i = i * 2"],
        "harmonic": lambda: ["for i in range(1, n + 1):", "    for j in range(0, n, i):", "        count += 1"],
    }[k]()


def run_loops(d, n):
    k, c = d["kind"], 0
    if k == "seq":
        c = sum(run_loops(p, n) for p in d["parts"])
    elif k == "linearStep":
        c = len(range(d["a"], n, d["s"]))
    elif k == "triangular":
        for i in range(n):
            c += len([range(i, n), range(i), range(i + 1, n), range(i + 1)][d["v"]])
    elif k in ("doubling", "halving"):
        i = 1 if k == "doubling" else n
        while (i < n) if k == "doubling" else (i > 1):
            i = i * d["k"] if k == "doubling" else i // d["k"]
            c += 1
    elif k == "constant":
        c = d["c"]
    elif k == "twoLoops":
        c = 2 * n
    elif k == "linearLog":
        for _ in range(n):
            j = 1
            while j < n:
                j *= 2
                c += 1
    elif k == "nestedConst":
        c = n * d["c"]
    elif k == "triple":
        c = sum(j for j in range(n)) * n
    elif k == "geometric":
        i = 1
        while i < n:
            c += i
            i *= 2
    elif k == "harmonic":
        c = sum(len(range(0, n, i)) for i in range(1, n + 1))
    return c


def measured_class(d):
    small = run_loops(d, 128) / run_loops(d, 64)
    if small >= 6:
        return 5
    if small >= 3:
        return 4
    r = run_loops(d, 65536) / run_loops(d, 1024)
    if r == 1:
        return 0
    if r < 8:
        return 1
    if 40 < r < 80:
        return 2
    if 80 <= r < 200:
        return 3
    raise CsFail(f"growth ratio {r} fits no class")


COST = {
    "constant": lambda d: f"T(n) = {d['c']}",
    "doubling": lambda d: rf"T(n) = \lceil \log_{{{d['k']}}} n \rceil",
    "halving": lambda d: rf"T(n) \approx \log_{{{d['k']}}} n",
    "linearStep": lambda d: rf"T(n) \approx \frac{{n}}{{{d['s']}}}",
    "twoLoops": lambda d: "T(n) = n + n = 2n",
    "nestedConst": lambda d: f"T(n) = {d['c']}n",
    "linearLog": lambda d: r"T(n) = n \lceil \log_{2} n \rceil",
    "triangular": lambda d: r"T(n) \approx \frac{n^{2}}{2}",
    "triple": lambda d: r"T(n) = n \cdot \frac{n(n - 1)}{2}",
}
# the class each plain block has by analysis (the table route); a sequence takes the larger one
TABLE = {"constant": 0, "doubling": 1, "halving": 1, "linearStep": 2, "twoLoops": 2, "nestedConst": 2, "linearLog": 3,
         "triangular": 4, "triple": 5}


def table_class(d):
    return max(table_class(p) for p in d["parts"]) if d["kind"] == "seq" else TABLE[d["kind"]]


COST["seq"] = lambda d: " + ".join(CLASSES[table_class(p)][0] for p in d["parts"]) + " = " + CLASSES[table_class(d)][0]


def expect_cs11(ex):
    d = ex["data"]
    code = code_of(d)
    need(d["code"] == code, "code from data")
    if "n" not in d:
        f = stored_choice(ex)
        right = measured_class(d)
        need(right == table_class(d), "measured growth agrees with the analysis")
        texts = [o["text"] for o in f["options"]]
        idx = [next(i for i, c in enumerate(CLASSES) if c[1] == t) for t in texts]
        need(idx == sorted(idx) and len(idx) == 4, "four classes in order")
        need(all(o["tex"] == CLASSES[i][0] for o, i in zip(f["options"], idx)), "class TeX")
        need(idx[f["k"]] == right, "measured class is the answer")
        q = rf"\begin{{array}}{{c}}{code_tex(code)}\\[6pt]{options_tex(f['options'])}\end{{array}}"
        return q, answer_of(f), [step(f"cplx.why.{d['kind']}", COST[d["kind"]](d)), result(CLASSES[right][0])]
    n = d["n"]
    v = run_loops(d, n)
    k = d["kind"]
    if k == "linearStep":
        last = d["a"] + (v - 1) * d["s"]
        need(v == -(-(n - d["a"]) // d["s"]) and v >= 3, "ceiling formula")
        steps = [step("cplx.values", rf"i \in \{{{d['a']}, {d['a'] + d['s']}, \ldots, {last}\}}"),
                 result(rf"\left\lceil \frac{{{n} - {d['a']}}}{{{d['s']}}} \right\rceil = {v}")]
    elif k == "triangular":
        inner = lambda i: [n - i, i, n - i - 1, i + 1][d["v"]]  # noqa: E731
        plus = d["v"] in (0, 3)
        need(v == n * (n + 1 if plus else n - 1) // 2, "triangular number")
        steps = [step("cplx.inner", rf"{inner(0)} + {inner(1)} + \cdots + {inner(n - 1)}"),
                 result(rf"\frac{{{n} \cdot {n + 1 if plus else n - 1}}}{{2}} = {v}")]
    elif k in ("doubling", "halving"):
        seen, i = [], 1 if k == "doubling" else n
        while (i < n) if k == "doubling" else (i > 1):
            seen.append(i)
            i = i * d["k"] if k == "doubling" else i // d["k"]
        need(len(seen) == v >= 3, "iterations")
        steps = [step("cplx.values", rf"i \in \{{{', '.join(map(str, seen))}\}}"), result(str(v))]
    else:
        terms = [2 ** t for t in range(64) if 2 ** t < n] if k == "geometric" else [-(-n // i) for i in range(1, n + 1)]
        need(sum(terms) == v, "sum of terms")
        steps = [step("cplx.values" if k == "geometric" else "cplx.inner", " + ".join(map(str, terms))), result(str(v))]
    q = rf"\begin{{array}}{{c}}{code_tex(code)}\\[6pt] n = {n}\end{{array}}"
    return q, v, steps


# ------------------------------------------------------------------ CS12 normalisation
NAMES = "ABCDEF"
NF = [(r"\mathrm{1NF}", "1NF"), (r"\mathrm{2NF}", "2NF"), (r"\mathrm{3NF}", "3NF"), (r"\mathrm{BCNF}", "BCNF")]


def names(m):
    return "".join(ch for i, ch in enumerate(NAMES) if m >> i & 1)


def mask(s):
    return sum(1 << NAMES.index(ch) for ch in s)


def mset_tex(m):
    return r"\{" + ", ".join(names(m)) + r"\}"


def mset_text(m):
    return "{" + ", ".join(names(m)) + "}"


def expect_cs12(ex):
    d = ex["data"]
    n, kind = d["n"], d["kind"]
    fds = [(mask(l), mask(r)) for l, r in d["fds"]]
    need(all(len(r) == 1 and 1 <= len(l) <= 2 and not (lm & rm) for (l, r), (lm, rm) in zip(d["fds"], fds)), "dependency shape")
    need(fds == sorted(fds) and len(set(fds)) == len(fds), "dependencies sorted, distinct")
    full = (1 << n) - 1

    def clo(x):
        c = x
        while True:
            more = [r for l, r in fds if l & c == l and not c & r]
            if not more:
                return c
            c |= more[0]

    subsets = sorted(range(1, full + 1), key=lambda m: (bin(m).count("1"), m))
    keys = []
    for s in subsets:
        if clo(s) == full and not any(k & s == k for k in keys):
            keys.append(s)
    # brute force: a key is a superkey none of whose one-smaller subsets is a superkey
    need(keys == [s for s in subsets if clo(s) == full and all(clo(s & ~(1 << i)) != full for i in range(n) if s >> i & 1)], "keys")
    prime = 0
    for k in keys:
        prime |= k
    fd_tex = lambda l, r: rf"{names(l)} \to {names(r)}"  # noqa: E731
    head = [f"R({', '.join(NAMES[:n])})", r"F = \{" + r",\; ".join(fd_tex(l, r) for l, r in fds) + r"\}"]
    closure_step = lambda m: step("db.closure", rf"{mset_tex(m)}^{{+}} = {mset_tex(clo(m))}")  # noqa: E731
    if kind == "closure":
        x = mask(d["x"])
        c = clo(x)
        f = stored_choice(ex)
        opts = [mask(o["text"].strip("{}").replace(", ", "")) for o in f["options"]]
        need([o["tex"] for o in f["options"]] == [mset_tex(m) for m in opts] and [o["text"] for o in f["options"]] == [mset_text(m) for m in opts], "set options")
        need(opts == sorted(opts, key=lambda m: (bin(m).count("1"), m)) and opts[f["k"]] == c and opts.count(c) == 1, "closure is the one answer")
        grow, cur = [], x
        more = True
        while more:
            more = False
            for l, r in fds:
                if l & cur == l and not cur & r:
                    cur |= r
                    grow.append(step("db.apply", rf"{fd_tex(l, r)}:\; {mset_tex(cur)}"))
                    more = True
        need(cur == c and bin(c).count("1") >= bin(x).count("1") + 2, "closure grows")
        head += [rf"{mset_tex(x)}^{{+}}", options_tex(f["options"])]
        q = r"\begin{array}{c}" + r" \\[4pt] ".join(head) + r"\end{array}"
        return q, answer_of(f), grow + [result(rf"{mset_tex(x)}^{{+}} = {mset_tex(c)}")]
    if kind == "keyCount":
        q = r"\begin{array}{c}" + r" \\[4pt] ".join(head) + r"\end{array}"
        return q, len(keys), [closure_step(k) for k in keys] + [result(str(len(keys)))]
    if kind == "whichKey":
        f = stored_choice(ex)
        opts = [mask(o["text"].strip("{}").replace(", ", "")) for o in f["options"]]
        need([o["tex"] for o in f["options"]] == [mset_tex(m) for m in opts], "set options")
        need(opts == sorted(opts, key=lambda m: (bin(m).count("1"), m)), "options in order")
        need([m in keys for m in opts].count(True) == 1 and opts[f["k"]] in keys, "exactly one candidate key")
        key = opts[f["k"]]
        smaller = [1 << i for i in range(n) if key >> i & 1 and key != 1 << i]
        head.append(options_tex(f["options"]))
        q = r"\begin{array}{c}" + r" \\[4pt] ".join(head) + r"\end{array}"
        return q, answer_of(f), [closure_step(key)] + [step("db.minimal", rf"{mset_tex(key & ~b)}^{{+}} = {mset_tex(clo(key & ~b))}") for b in smaller] + [result(mset_tex(key))]
    if kind == "normalForm":
        f = stored_choice(ex)
        need([(o["tex"], o["text"]) for o in f["options"]] == NF, "normal-form options")
        # every single-attribute consequence X → A (A ∉ X) of F, tested against the definitions
        cons = [(x, a) for x in range(1, full + 1) for a in range(n) if clo(x) >> a & 1 and not x >> a & 1]
        sup = lambda x: clo(x) == full  # noqa: E731
        bcnf = all(sup(x) for x, _ in cons)
        third = all(sup(x) or prime >> a & 1 for x, a in cons)
        second = all(prime >> a & 1 or not any(x & k == x and x != k for k in keys) for x, a in cons)
        nf = 3 if bcnf else 2 if third else 1 if second else 0
        need(f["k"] == nf, f"normal form {NF[nf][1]}")
        why = None
        if nf == 0:
            for k in keys:
                s = (k - 1) & k
                while s and why is None:
                    extra = clo(s) & ~s & ~prime & full
                    if extra:
                        why = rf"{names(s)} \to {names(extra & -extra)}"
                    s = (s - 1) & k
                if why:
                    break
        elif nf == 1:
            why = next(fd_tex(l, r) for l, r in fds if clo(l) != full and not r & prime)
        elif nf == 2:
            why = next(fd_tex(l, r) for l, r in fds if clo(l) != full)
        head.append(options_tex(f["options"]))
        q = r"\begin{array}{c}" + r" \\[4pt] ".join(head) + r"\end{array}"
        mid = (step(f"db.violates{'23B'[nf]}", why) if why else
               step("db.allSuperkeys", r",\; ".join(rf"{mset_tex(l)}^{{+}} = {mset_tex(full)}" for l, _ in fds)))
        return q, answer_of(f), [step("db.keys", r",\; ".join(mset_tex(k) for k in keys)), step("db.prime", mset_tex(prime)), mid, result(NF[nf][0])]
    need(kind == "primeCount" and prime != full, "prime attributes")
    q = r"\begin{array}{c}" + r" \\[4pt] ".join(head) + r"\end{array}"
    v = bin(prime).count("1")
    return q, v, [step("db.keys", r",\; ".join(mset_tex(k) for k in keys)), step("db.prime", mset_tex(prime)), result(str(v))]


# ------------------------------------------------------------------ CS13 memory management
def simulate(policy, refs, frames):
    slots, loaded, used, states, faults = [-1] * frames, [-1] * frames, [-1] * frames, [], []
    for t, pg in enumerate(refs):
        if pg in slots:
            used[slots.index(pg)] = t
            faults.append(False)
        else:
            if -1 in slots:
                v = slots.index(-1)
            elif policy == "fifo":
                v = loaded.index(min(loaded))
            elif policy == "lru":
                v = used.index(min(used))
            else:
                nxt = [refs.index(s, t + 1) if s in refs[t + 1:] else float("inf") for s in slots]
                v = nxt.index(max(nxt))
            slots[v], loaded[v], used[v] = pg, t, t
            faults.append(True)
        states.append(list(slots))
    return states, faults


def min_faults(refs, frames):
    best = {frozenset(): 0}
    for r in refs:
        nxt = {}
        for s, c in best.items():
            if r in s:
                cands = [(s, c)]
            elif len(s) < frames:
                cands = [(s | {r}, c + 1)]
            else:
                cands = [((s - {x}) | {r}, c + 1) for x in s]
            for s2, c2 in cands:
                nxt[s2] = min(nxt.get(s2, c2), c2)
        best = nxt
    return min(best.values())


def expect_cs13(ex):
    d = ex["data"]
    kind = d["kind"]
    if kind in ("split", "translate"):
        size, addr = d["size"], d["addr"]
        need(size & (size - 1) == 0 and size >= 256, "page size a power of two")
        page, off = divmod(addr, size)
        need(off > 0 and page >= 1, "address shape")
        split = step("mem.split", rf"{addr} = {page} \cdot {size} + {off}")
        if kind == "split":
            return rf"P = {size},\; A = {addr}", [page, off], [split, result(f"({page}, {off})")]
        table = d["table"]
        need(len(set(table)) == len(table) and page < len(table), "page table")
        frame = table[page]
        phys = frame * size + off
        rows = r" \\ ".join(f"{p} & {f}" for p, f in enumerate(table))
        ttex = rf"\begin{{array}}{{|c|c|}}\hline {tt('page')} & {tt('frame')} \\ \hline {rows} \\ \hline \end{{array}}"
        q = rf"\begin{{array}}{{c}}{ttex}\\[6pt] P = {size},\; A = {addr}\end{{array}}"
        return q, phys, [split, step("mem.lookup", rf"{tt('frame')}({page}) = {frame}"), result(rf"{frame} \cdot {size} + {off} = {phys}")]
    refs, frames = d["refs"], d["frames"]
    need(all(refs[i] != refs[i - 1] for i in range(1, len(refs))), "no immediate repeats")
    states, faults = simulate(kind, refs, frames)
    v = sum(faults)
    if kind == "opt":
        need(v == min_faults(refs, frames), "OPT is minimal")
    counts = {p: sum(simulate(p, refs, frames)[1]) for p in ("fifo", "lru", "opt")}
    need(len(set(counts.values())) > 1 and frames + 1 < v < len(refs), "policy matters")
    need(counts["opt"] == min_faults(refs, frames) and counts["opt"] <= min(counts.values()), "OPT optimal")
    rows = r" \\ ".join(" & ".join([f"f_{{{s + 1}}}"] + ["" if st[s] < 0 else str(st[s]) for st in states]) for s in range(frames))
    marks = " & ".join([""] + [r"\ast" if f else "" for f in faults])
    tex = rf"\begin{{array}}{{c|{'c' * len(refs)}}} & {' & '.join(map(str, refs))} \\ \hline {rows} \\ \hline {marks} \end{{array}}"
    q = rf"R = {r',\, '.join(map(str, refs))};\; k = {frames}"
    return q, v, [step("mem.trace", tex, {"policy": kind.upper()}), result(f"F = {v}")]


# ------------------------------------------------------------------ CS14 cryptographic mathematics
def egcd_lines(a, m):
    lines, r0, r1, s0, s1, t0, t1 = [], m, a, 0, 1, 1, 0
    while r1:
        q = r0 // r1
        lines.append((r0, q, r1, r0 - q * r1))
        r0, r1, s0, s1, t0, t1 = r1, r0 - q * r1, s1, s0 - q * s1, t1, t0 - q * t1
    need(r0 == 1 and s0 * a + t0 * m == 1, "Bézout identity")
    return lines, s0, t0


def is_prime(n):
    return n > 1 and all(n % k for k in range(2, int(n ** 0.5) + 1))


def pmod(m):
    return rf"\pmod{{{m}}}"


def euclid_steps(a, m):
    lines, s, t = egcd_lines(a, m)
    sg = lambda v: f"({v})" if v < 0 else str(v)  # noqa: E731
    return [step("cry.euclid", rf"{x} = {q} \cdot {y} + {r}") for x, q, y, r in lines] + [
        step("cry.bezout", rf"1 = {sg(s)} \cdot {a} + {sg(t)} \cdot {m}")]


def pow_steps(base, e, m):
    bits = format(e, "b")
    squares = [pow(base, 2 ** j, m) for j in range(len(bits))]
    used = [s for j, s in enumerate(squares) if bits[len(bits) - 1 - j] == "1"]
    prod = 1
    for s in used:
        prod = prod * s % m
    need(prod == pow(base, e, m), "product of the selected squares")
    return [step("cry.binary", f"{e} = {bits}_2", {"bits": bits}),
            step("cry.squares", r",\; ".join(rf"{base}^{{{2 ** j}}} \equiv {s}" for j, s in enumerate(squares)) + f" {pmod(m)}"),
            step("cry.combine", rf"{base}^{{{e}}} \equiv {r' \cdot '.join(map(str, used))} \equiv {pow(base, e, m)} {pmod(m)}")]


def expect_cs14(ex):
    d = ex["data"]
    k = d["kind"]
    if k == "modPow":
        a, b, m = d["a"], d["b"], d["m"]
        v = pow(a, b, m)
        need(bin(b).count("1") >= 2 and v > 1, "shape")
        return rf"{a}^{{{b}}} \bmod {m}", v, pow_steps(a, b, m)
    if k == "inverse":
        a, m = d["a"], d["m"]
        v = pow(a, -1, m)
        need(v != a, "shape")
        return rf"{a}^{{-1}} \bmod {m}", v, euclid_steps(a, m) + [result(rf"{a}^{{-1}} \equiv {v} {pmod(m)}")]
    if k == "rsaKey":
        p, q, e = d["p"], d["q"], d["e"]
        need(is_prime(p) and is_prime(q) and p != q, "two distinct primes")
        phi = (p - 1) * (q - 1)
        dd = pow(e, -1, phi)
        need(all(pow(pow(x, e, p * q), dd, p * q) == x for x in (2, 3, 5, 7)), "decryption inverts encryption")
        return (rf"p = {p},\; q = {q},\; e = {e}", dd,
                [step("cry.modulus", rf"n = {p} \cdot {q} = {p * q}"), step("cry.phi", rf"\varphi(n) = ({p} - 1)({q} - 1) = {phi}")]
                + euclid_steps(e, phi) + [step("cry.check", rf"{e} \cdot {dd} = {e * dd} = {(e * dd - 1) // phi} \cdot {phi} + 1"), result(f"d = {dd}")])
    if k == "rsaEncrypt":
        n, e, x = d["n"], d["e"], d["x"]
        v = pow(x, e, n)
        need(v != x, "shape")
        return rf"n = {n},\; e = {e},\; m = {x}", v, [step("cry.encrypt", rf"c = {x}^{{{e}}} \bmod {n}")] + pow_steps(x, e, n)
    if k == "rsaDecrypt":
        n, dd, c = d["n"], d["d"], d["x"]
        v = pow(c, dd, n)
        return rf"n = {n},\; d = {dd},\; c = {c}", v, [step("cry.decrypt", rf"m = {c}^{{{dd}}} \bmod {n}")] + pow_steps(c, dd, n)
    if k == "dh":
        p, g, a, b = d["p"], d["g"], d["ka"], d["kb"]
        need(is_prime(p) and len({pow(g, i, p) for i in range(1, p)}) == p - 1, "g generates the group")
        A, B = pow(g, a, p), pow(g, b, p)
        s = pow(B, a, p)
        need(s == pow(A, b, p) and s > 1, "shared secret")
        return (rf"p = {p},\; g = {g},\; a = {a},\; b = {b}", s,
                [step("cry.public", rf"A = {g}^{{{a}}} \bmod {p} = {A}", {"who": "A"}),
                 step("cry.public", rf"B = {g}^{{{b}}} \bmod {p} = {B}", {"who": "B"}),
                 step("cry.shared", rf"s = {B}^{{{a}}} \bmod {p} = {A}^{{{b}}} \bmod {p} = {s}")])
    need(k == "crt", "kind")
    (r1, r2), (m1, m2) = d["r"], d["mods"]
    M = m1 * m2
    x = next(v for v in range(M) if v % m1 == r1 and v % m2 == r2)
    terms = [(mi, M // mi, pow(M // mi, -1, mi)) for mi in (m1, m2)]
    need((r1 * terms[0][1] * terms[0][2] + r2 * terms[1][1] * terms[1][2]) % M == x, "CRT construction")
    q = rf"\begin{{cases}} x \equiv {r1} {pmod(m1)} \\ x \equiv {r2} {pmod(m2)} \end{{cases}}"
    return q, x, ([step("cry.crtModulus", rf"M = {m1} \cdot {m2} = {M}")]
                  + [step("cry.crtTerm", rf"M_{{{i + 1}}} = {Mi},\; y_{{{i + 1}}} = {Mi}^{{-1}} \bmod {mi} = {yi}", {"i": i + 1}) for i, (mi, Mi, yi) in enumerate(terms)]
                  + [result(rf"x = ({r1} \cdot {terms[0][1]} \cdot {terms[0][2]} + {r2} \cdot {terms[1][1]} \cdot {terms[1][2]}) \bmod {M} = {x}")])


# ------------------------------------------------------------------ CS15 networking and error detection
def bits_tex(xs):
    return mtt("".join(map(str, xs)))




def expect_cs15(ex):
    d = ex["data"]
    k = d["kind"]
    if k == "distance":
        a, b = d["a"], d["b"]
        x = a ^ b
        v = bin(x).count("1")
        need(a < b and v >= 2, "shape")
        f8 = lambda z: format(z, "08b")  # noqa: E731
        return (rf"{mtt(f8(a))},\; {mtt(f8(b))}", v,
                [step("net.xor", rf"{mtt(f8(a))} \oplus {mtt(f8(b))} = {mtt(f8(x))}"), step("net.countOnes", f"d = {v}")])
    if k in ("encode", "syndrome"):
        w = d["bits"]
        if k == "encode":
            m = len(w)
            need(m in (4, 8), "4 or 8 data bits")
            r = 3 if m == 4 else 4
            n = m + r
            code, it = [], iter(w)
            for p in range(1, n + 1):
                code.append(None if p & (p - 1) == 0 else next(it))
            for j in range(r):  # parity bit at position 2^j makes check j even
                code[2 ** j - 1] = sum(code[p - 1] for p in range(1, n + 1) if p >> j & 1 and p != 2 ** j) % 2
            need(all(sum(code[p - 1] for p in range(1, n + 1) if p >> j & 1) % 2 == 0 for j in range(r)), "even checks")
            steps = [step("net.parity", rf"p_{{{2 ** j}}} = {r' \oplus '.join(str(code[p - 1]) for p in range(1, n + 1) if p >> j & 1 and p != 2 ** j)} = {code[2 ** j - 1]}",
                          {"i": 2 ** j}) for j in range(r)]
            return f"d = {bits_tex(w)}", code, steps + [result(bits_tex(code))]
        n = len(w)
        need(n in (7, 12), "Hamming(7,4) or (12,8) word")
        r = 3 if n == 7 else 4
        s_ = [sum(w[p - 1] for p in range(1, n + 1) if p >> j & 1) % 2 for j in range(r)]
        e = sum(b << j for j, b in enumerate(s_))
        need(1 <= e <= n, "one error inside the word")
        fixed = list(w)
        fixed[e - 1] ^= 1
        need(all(sum(fixed[p - 1] for p in range(1, n + 1) if p >> j & 1) % 2 == 0 for j in range(r)), "corrected word is a codeword")
        steps = [step("net.check", rf"s_{{{j + 1}}} = {r' \oplus '.join(str(w[p - 1]) for p in range(1, n + 1) if p >> j & 1)} = {s_[j]}", {"i": j + 1}) for j in range(r)]
        sub = "".join(f"s_{{{r - j}}}" for j in range(r))
        return f"r = {bits_tex(w)}", e, steps + [step("net.syndrome", rf"{sub} = {mtt(''.join(map(str, reversed(s_))))}_2 = {e}")]
    if k == "crc":
        msg, gen = d["msg"], d["gen"]
        need(gen[0] == 1 and gen[-1] == 1 and msg[0] == 1, "shape")
        r = len(gen) - 1
        work = msg + [0] * r
        rows = []
        for i in range(len(msg)):
            if work[i]:
                for j, g in enumerate(gen):
                    work[i + j] ^= g
                rows.append(list(work))
        rem = work[-r:]
        # polynomial check: (message·x^r − remainder) is a multiple of the generator over GF(2)
        num = int("".join(map(str, msg + [0] * r)), 2) ^ int("".join(map(str, rem)), 2)
        g = int("".join(map(str, gen)), 2)
        while num and num.bit_length() >= g.bit_length():
            num ^= g << (num.bit_length() - g.bit_length())
        need(num == 0 and any(rem), "remainder")
        return (rf"M = {bits_tex(msg)},\; G = {bits_tex(gen)}", rem,
                [step("net.append", bits_tex(msg + [0] * r), {"r": r})] + [step("net.divide", bits_tex(row)) for row in rows] + [result(bits_tex(rem))])
    need(k == "gbn", "kind")
    n, w, lost = d["frames"], d["window"], d["lost"]
    need(1 <= lost < n and w < n, "shape")
    first = min(lost + w - 1, n)
    total = first + (n - lost + 1)
    # simulation: send while the window has room; frame `lost` vanishes once and is resent with all after it
    sent, base, nxt, done = 0, 1, 1, False
    while base <= n:
        while nxt < base + w and nxt <= n:
            sent, nxt = sent + 1, nxt + 1
        if not done and base <= lost < nxt:
            if base < lost:
                base = lost
            else:
                done, nxt = True, lost
            continue
        base = nxt
    need(sent == total, "simulated transmissions")
    return (rf"N = {n},\; W = {w},\; k = {lost}", total,
            [step("net.firstPass", rf"\min({lost} + {w} - 1,\; {n}) = {first}"), step("net.resend", f"{n} - {lost} + 1 = {n - lost + 1}"),
             result(f"{first} + {n - lost + 1} = {total}")])


# ------------------------------------------------------------------ CS16 software engineering and debugging
def block_lines(b):
    c = b.get("c")
    cond = lambda s: f"{s} {b['and']} y < 10" if b.get("and") else s  # noqa: E731
    return {
        "if": lambda: [f"if {cond(f'x > {c}')}:", f"    y = y + {b.get('k')}"],
        "ifElse": lambda: [f"if {cond(f'x < {c}')}:", "    y = y - 1", "else:", "    y = y + 1"],
        "ifElif": lambda: [f"if x == {c}:", "    y = 0", f"elif x > {b.get('c2')}:", "    y = 1", "else:", "    y = 2"],
        "for": lambda: [f"for i in range({c}):", "    y = y + i"],
        "while": lambda: [f"while x > {c}:", f"    x = x - {b.get('k')}"],
        "forIf": lambda: [f"for i in range({c}):", f"    if i % {b.get('k')} == 0:", "        y = y + i"],
    }[b["b"]]()


def task_lines(task, bug):
    if task == "sum":
        return ["def f(a):", "    total = a[0]" if bug == "initFirst" else "    total = 0",
                "    for i in range(1, len(a)):" if bug == "skipFirst" else "    for i in range(len(a) - 1):" if bug == "skipLast" else "    for i in range(len(a)):",
                "        total = total + a[i]", "    return total"]
    if task == "max":
        return ["def f(a):", "    m = 0" if bug == "initZero" else "    m = a[0]", "    for x in a[:-1]:" if bug == "skipLast" else "    for x in a:",
                "        if x < m:" if bug == "flipped" else "        if x > m:", "            m = x", "    return m"]
    return ["def f(a):", "    c = 0", "    for x in a:",
            "        if x >= 0:" if bug == "geZero" else "        if x > 1:" if bug == "gtOne" else "        if x > 0:",
            "            c = c + 1", "    return c"]


def buggy_trace(task, bug, a):
    if task == "sum":
        acc = a[0] if bug == "initFirst" else 0
        out = [acc]
        for x in a[1:] if bug == "skipFirst" else a[:-1] if bug == "skipLast" else a:
            acc += x
            out.append(acc)
        return out
    if task == "max":
        m = 0 if bug == "initZero" else a[0]
        out = [m]
        for x in a[:-1] if bug == "skipLast" else a:
            if (x < m) if bug == "flipped" else (x > m):
                m = x
            out.append(m)
        return out
    c, out = 0, [0]
    for x in a:
        if (x >= 0) if bug == "geZero" else (x > 1) if bug == "gtOne" else (x > 0):
            c += 1
        out.append(c)
    return out


def spec(task, a):
    return sum(a) if task == "sum" else max(a) if task == "max" else sum(1 for x in a if x > 0)


def list_tex(a):
    return "[" + ", ".join(map(str, a)) + "]"


VARS = {"sum": "total", "max": "m", "countPositive": "c"}
BUGS = {"sum": {"skipFirst", "skipLast", "initFirst"}, "max": {"initZero", "flipped", "skipLast"}, "countPositive": {"geZero", "gtOne"}}


def expect_cs16(ex):
    d = ex["data"]
    k = d["kind"]
    if k in ("cyclomatic", "conditions", "paths"):
        code = ["def f(x):", "    y = 0"] + ["    " + l for b in d["blocks"] for l in block_lines(b)] + ["    return y"]
        need(d["code"] == code, "code from data")
        q = code_tex(code)
        if k == "paths":
            need(all(b["b"] in ("if", "ifElse", "ifElif") for b in d["blocks"]), "branches only")
            factors = [3 if b["b"] == "ifElif" else 2 for b in d["blocks"]]
            v = 1
            for f in factors:
                v *= f
            return q, v, [step("se.branches", r" \cdot ".join(map(str, factors))), result(str(v))]
        # counted from the text: decision keywords and boolean operators
        words = [l.split()[0] for l in code if l.split()[0] in ("if", "elif", "for", "while")]
        ops = [w for l in code for w in l.replace(":", " ").split() if w in ("and", "or")]
        dn, on = len(words), len(ops)
        need((on > 0) == (k == "conditions"), "operators only at level 2")
        v = dn + on + 1
        steps = [step("se.decisions", r",\; ".join(mtt(w) for w in words), {"d": dn})]
        if k == "conditions":
            steps.append(step("se.operators", r",\; ".join(mtt(w) for w in ops), {"o": on}))
        steps.append(result(f"M = {dn} + {on} + 1 = {v}" if k == "conditions" else f"M = {dn} + 1 = {v}"))
        return q, v, steps
    task, bug = d["task"], d["bug"]
    need(bug in BUGS[task], "bug of the task")
    code = task_lines(task, bug)
    need(d["code"] == code, "code from data")
    if k == "buggyOutput":
        a = d["input"]
        tr = buggy_trace(task, bug, a)
        got, want = tr[-1], spec(task, a)
        need(got != want, "the bug shows")
        q = rf"\begin{{array}}{{c}}{code_tex(code)}\\[6pt] a = {list_tex(a)}\end{{array}}"
        return q, got, [step("dbg.trace", rf"{mtt(VARS[task])}: {r' \to '.join(map(str, tr))}", {"v": VARS[task]}),
                        step("dbg.expected", rf"{got} \neq {want}"), result(str(got))]
    need(k == "failingTest", "kind")
    f = stored_choice(ex)
    inputs = d["inputs"]
    need([o["text"] for o in f["options"]] == [list_tex(a) for a in inputs] and [o["tex"] for o in f["options"]] == [list_tex(a) for a in inputs], "input options")
    fails = [buggy_trace(task, bug, a)[-1] != spec(task, a) for a in inputs]
    need(fails.count(True) == 1 and fails[f["k"]], "exactly one input exposes the bug")
    q = rf"\begin{{array}}{{c}}{code_tex(code)}\\[6pt]{options_tex(f['options'])}\end{{array}}"
    steps = []
    for i, a in enumerate(inputs):
        got, want = buggy_trace(task, bug, a)[-1], spec(task, a)
        steps.append(step("dbg.test", rf"f({list_tex(a)}) = {got} {'=' if got == want else r'\neq'} {want}", {"i": i + 1}))
    return q, answer_of(f), steps + [result(f["options"][f["k"]]["tex"])]


EXPECT = {"CS10": expect_cs10, "CS11": expect_cs11, "CS12": expect_cs12, "CS13": expect_cs13, "CS14": expect_cs14,
          "CS15": expect_cs15, "CS16": expect_cs16}
KINDS = {
    "CS10": ["sql.joinRows", "sql.count", "sql.sum", "sql.groupCounts", "sql.groupSums", "sql.order", "sql.leftJoin", "sql.cte",
             "sql.rank", "sql.running", "result"],
    "CS11": ["cplx.values", "cplx.inner", "result"] + [f"cplx.why.{k}" for k in COST],
    "CS12": ["db.apply", "db.closure", "db.minimal", "db.keys", "db.prime", "db.violates2", "db.violates3", "db.violatesB", "db.allSuperkeys", "result"],
    "CS13": ["mem.split", "mem.lookup", "mem.trace", "result"],
    "CS14": ["cry.binary", "cry.squares", "cry.combine", "cry.euclid", "cry.bezout", "cry.modulus", "cry.phi", "cry.check", "cry.encrypt",
             "cry.decrypt", "cry.public", "cry.shared", "cry.crtModulus", "cry.crtTerm", "result"],
    "CS15": ["net.xor", "net.countOnes", "net.parity", "net.check", "net.syndrome", "net.append", "net.divide", "net.firstPass", "net.resend", "result"],
    "CS16": ["se.decisions", "se.operators", "se.branches", "dbg.trace", "dbg.expected", "dbg.test", "result"],
}


def cs_setup(c):
    q, v, steps = EXPECT[c.ex["category"]](c.ex)
    need(norm(c.ex["question"]["latex"]) == norm(q), f"question shows {c.ex['question']['latex']!r}, data gives {q!r}")
    if isinstance(v, dict):
        need(c.ans == v, f"answer {c.ans} ≠ re-derived {v}")
    else:
        ans = c.ans.get("sequence") if isinstance(v, list) else c.ans.get("value")
        need(ans == v and type(ans) is type(v), f"answer {ans} ≠ re-derived {v}")
    need(len(c.ex["solutionSteps"]) == len(steps), f"{len(c.ex['solutionSteps'])} steps, expected {len(steps)}")
    c.state["expected"] = steps
    c.state["i"] = 0


def cs_step(c, s):
    i = c.state["i"]
    c.state["i"] = i + 1
    e = c.state["expected"][i]
    need(s["k"] == e["k"], f"kind {s['k']}, expected {e['k']}")
    need((s.get("p") or None) == e["p"], f"p {s.get('p')} ≠ {e['p']}")
    need(norm(s.get("tex")) == norm(e["tex"]), f"tex {s.get('tex')!r} ≠ {e['tex']!r}")


def families():
    return {cat: (cs_setup, {k: cs_step for k in kinds}, None) for cat, kinds in KINDS.items()}


__all__ = ["CsFail", "EXPECT", "KINDS", "families"]
