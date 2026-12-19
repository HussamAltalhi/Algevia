"""Step checkers for the Computer Science dataset 1.0.0 (Algevia 3.0 Release D, D-66): CS01–CS09.

Every number, state and address a step shows is re-derived here from the record's structured `data` with the
Python standard library only — never from the TypeScript engines: int/format for bit patterns, its own truth-table
evaluator, `sqlite3` in an isolated in-memory database running the SQL text shown in the question (never D1),
`heapq`, `collections.deque`, its own unit-time scheduler, `ipaddress`, brute-force enumeration of strings and its
own interpreter of the code-tracing syntax trees (no eval or exec). The question's TeX, the answer and every step's
`p` and TeX must equal that derivation exactly (whitespace normalised); validity is asserted separately (inversion
counts, partition and heap properties, closed forms for loop counts, gcd, digit sums …).
"""
import collections
import heapq
import ipaddress
import itertools
import math
import sqlite3


class CsFail(Exception):
    pass


def need(cond, msg):
    if not cond:
        raise CsFail(msg)


def norm(t):
    return " ".join((t or "").split())


def step(k, tex, p=None):
    return {"k": k, "tex": tex, "p": p}


def result(tex):
    return step("result", tex)


def binw(v, w=8):
    need(0 <= v < 2 ** w, f"{v} does not fit in {w} bits")
    return format(v, "b").zfill(w)


def mtt(s):
    return rf"\mathtt{{{s}}}"


def tt_escape(s):
    out = []
    for ch in s:
        if ch == " ":
            out.append("\\ ")
        elif ch == "\\":
            out.append(r"\textbackslash{}")
        elif ch in "{}_%#&$^~":
            out.append("\\" + ch)
        else:
            out.append(ch)
    return "".join(out)


def tt(s):
    return rf"\texttt{{{tt_escape(s)}}}"


def code_tex(lines):
    return r"\begin{array}{l}" + r"\\".join(tt(x) for x in lines) + r"\end{array}"


def arr(a):
    return "[" + ", ".join(map(str, a)) + "]"


def csv(xs):
    return ",".join(map(str, xs))


# ------------------------------------------------------------------ CS01 binary arithmetic
def to_dec(v, w=8):
    return step("bits.toDecimal", rf"{mtt(binw(v, w))}_2 = {v}", {"bits": binw(v, w)})


def expect_cs01(ex):
    d = ex["data"]
    k, a = d["kind"], d["a"]
    if k == "add":
        b = d["b"]
        return f"{mtt(binw(a))}_2 + {mtt(binw(b))}_2", a + b, [to_dec(a), to_dec(b), result(f"{a} + {b} = {a + b}")]
    if k in ("and", "or", "xor"):
        b = d["b"]
        name = k.upper()
        r = a & b if k == "and" else a | b if k == "or" else a ^ b
        op = rf"\mathbin{{\mathrm{{{name}}}}}"
        return f"{mtt(binw(a))}_2 {op} {mtt(binw(b))}_2", r, [
            step("bits.op", f"{mtt(binw(a))} {op} {mtt(binw(b))} = {mtt(binw(r))}", {"op": name}),
            to_dec(r),
        ]
    if k in ("shl", "shr"):
        s = d["k"]
        r = (a << s) & 255 if k == "shl" else a >> s
        sym = r"\ll" if k == "shl" else r"\gg"
        return f"{mtt(binw(a))}_2 {sym} {s}", r, [
            step("bits.shift", f"{mtt(binw(a))} {sym} {s} = {mtt(binw(r))}", {"k": s}),
            to_dec(r),
        ]
    if k == "signed":
        w = d.get("width", 8)
        top = 2 ** (w - 1)
        need(top < a < 2 * top, "pattern must have its sign bit set")
        v = a - 2 ** w
        low = a - top
        return f"{mtt(binw(a, w))}_2", v, [
            step("bits.weights", rf"-2^{{{w - 1}}} + {mtt(binw(low, w - 1))}_2", {"width": w}),
            to_dec(low, w - 1),
            result(f"-{top} + {low} = {v}"),
        ]
    need(k == "sub", f"unknown kind {k}")
    b = d["b"]
    nb = (~b + 1) & 255
    s = (a + nb) & 255
    v = a - b
    need((s ^ 0x80) - 0x80 == v, "two's-complement sum does not equal a − b")
    return f"{mtt(binw(a))}_2 - {mtt(binw(b))}_2", v, [
        step("bits.negate", rf"\overline{{{mtt(binw(b))}}} + 1 = {mtt(binw(nb))}", {"bits": binw(b)}),
        step("bits.add", f"{mtt(binw(a))} + {mtt(binw(nb))} = {mtt(binw(s))}"),
        step("bits.signedValue", f"{mtt(binw(s))}_2 = {v}"),
    ]


# ------------------------------------------------------------------ CS02 logic circuits
BIN_TEX = {"and": r"\cdot", "or": "+", "xor": r"\oplus", "nand": r"\cdot", "nor": "+"}


def is_bin(e):
    return e["op"] not in ("var", "not")


def tex_l(e):
    if e["op"] == "var":
        return e["v"]
    if e["op"] == "not":
        return rf"\overline{{{tex_l(e['x'])}}}"

    def p(c):
        return f"({tex_l(c)})" if is_bin(c) and c["op"] not in ("nand", "nor") else tex_l(c)

    inner = f"{p(e['l'])} {BIN_TEX[e['op']]} {p(e['r'])}"
    return rf"\overline{{{inner}}}" if e["op"] in ("nand", "nor") else inner


def ev_l(e, env):
    op = e["op"]
    if op == "var":
        return env[e["v"]]
    if op == "not":
        return 1 - ev_l(e["x"], env)
    l, r = bool(ev_l(e["l"], env)), bool(ev_l(e["r"], env))
    return int({"and": l and r, "or": l or r, "xor": l != r, "nand": not (l and r), "nor": not (l or r)}[op])


def node_tex(e, env):
    if e["op"] == "not":
        return rf"\overline{{{ev_l(e['x'], env)}}}"
    inner = f"{ev_l(e['l'], env)} {BIN_TEX[e['op']]} {ev_l(e['r'], env)}"
    return rf"\overline{{{inner}}}" if e["op"] in ("nand", "nor") else inner


def post_order(e, out, seen):
    if e["op"] == "var":
        return out
    if e["op"] == "not":
        post_order(e["x"], out, seen)
    else:
        post_order(e["l"], out, seen)
        post_order(e["r"], out, seen)
    key = tex_l(e)
    if key not in seen:
        seen.add(key)
        out.append(e)
    return out


def vars_in(e, acc):
    if e["op"] == "var":
        acc.add(e["v"])
    elif e["op"] == "not":
        vars_in(e["x"], acc)
    else:
        vars_in(e["l"], acc)
        vars_in(e["r"], acc)
    return acc


def expect_cs02(ex):
    d = ex["data"]
    vs, e = d["vars"], d["expr"]
    need(vars_in(e, set()) == set(vs), "every variable must appear")
    rows = list(itertools.product((0, 1), repeat=len(vs)))
    col = [ev_l(e, dict(zip(vs, r))) for r in rows]
    need(len(set(col)) == 2, "constant function")
    F = f"F = {tex_l(e)}"
    if d["kind"] == "eval":
        env = dict(zip(vs, d["inputs"]))
        given = r",\ ".join(f"{v} = {x}" for v, x in zip(vs, d["inputs"]))
        steps = [step("logic.eval", f"{tex_l(s)} = {node_tex(s, env)} = {ev_l(s, env)}") for s in post_order(e, [], set())]
        return rf"{F}\quad ({given})", ev_l(e, env), steps
    if d["kind"] == "table":
        steps = [
            step("logic.row", r",\ ".join(f"{v}={b}" for v, b in zip(vs, r)) + rf":\ F = {col[i]}", {"row": "".join(map(str, r))})
            for i, r in enumerate(rows)
        ]
        return F, col, steps
    ones = [i for i, x in enumerate(col) if x]
    return F, len(ones), [step("logic.minterms", f"m({', '.join(map(str, ones))})", {"m": csv(ones)}), result(str(len(ones)))]


# ------------------------------------------------------------------ CS03 SQL (isolated in-memory sqlite3)
def table_tex(rows):
    head = " & ".join(tt(h) for h in ("id", "dept", "age", "salary"))
    body = r"\\".join(f"{r['id']} & {tt(r['dept'])} & {r['age']} & {r['salary']}" for r in rows)
    return rf"\begin{{array}}{{|c|c|c|c|}}\hline {head}\\\hline {body}\\\hline\end{{array}}"


def sqlite_db(rows):
    db = sqlite3.connect(":memory:")  # isolated, discarded after the record; never the production database
    db.execute("CREATE TABLE emp (id INTEGER PRIMARY KEY, dept TEXT, age INTEGER, salary INTEGER)")
    db.executemany("INSERT INTO emp VALUES (?, ?, ?, ?)", [(r["id"], r["dept"], r["age"], r["salary"]) for r in rows])
    return db


def expect_cs03(ex):
    d = ex["data"]
    rows, sql, kind = d["rows"], d["sql"], d["kind"]
    need([r["id"] for r in rows] == list(range(1, len(rows) + 1)), "ids 1…n")
    need(all(isinstance(x, str) for x in sql) and not any(";" in x for x in sql), "one statement")
    need(sql[0].upper().startswith("SELECT") and all(w not in " ".join(sql).upper() for w in ("INSERT", "UPDATE", "DELETE", "DROP", "ATTACH", "PRAGMA")), "read-only query")
    db = sqlite_db(rows)
    try:
        ans = db.execute("\n".join(sql)).fetchone()[0]
        q = rf"\begin{{array}}{{c}}{table_tex(rows)}\\[6pt]{code_tex(sql)}\end{{array}}"
        if kind == "groupMax":
            groups = [g for g in "ABC" if any(r["dept"] == g for r in rows)]
            totals = dict(db.execute("SELECT dept, SUM(salary) FROM emp GROUP BY dept").fetchall())
            steps = [
                step("sql.group", f"{tt(g)}: {' + '.join(str(r['salary']) for r in rows if r['dept'] == g)} = {totals[g]}", {"dept": g})
                for g in groups
            ]
            steps.append(step("sql.max", rf"\max({', '.join(str(totals[g]) for g in groups)}) = {ans}"))
            need(ans == max(totals.values()), "maximum of the group totals")
            return q, ans, steps
        if kind == "aboveAverage":
            total = sum(r["salary"] for r in rows)
            ids = [i for (i,) in db.execute("SELECT id FROM emp WHERE salary > (SELECT AVG(salary) FROM emp) ORDER BY id")]
            need(ids == [r["id"] for r in rows if r["salary"] * len(rows) > total], "rows above the exact average")
            return q, ans, [
                step("sql.avg", rf"\mathrm{{AVG}} = \frac{{{total}}}{{{len(rows)}}}"),
                step("sql.where", rf"\mathtt{{id}} \in \{{{', '.join(map(str, ids))}\}}", {"ids": csv(ids)}),
                step("sql.count", rf"\mathrm{{COUNT}} = {ans}"),
            ]
        where = sql[2]
        need(where.startswith("WHERE "), "WHERE clause")
        ids = [i for (i,) in db.execute(f"SELECT id FROM emp {where} ORDER BY id")]
        steps = [step("sql.where", rf"\mathtt{{id}} \in \{{{', '.join(map(str, ids))}\}}", {"ids": csv(ids)})]
        if kind == "count":
            need(ans == len(ids), "count of the rows kept")
            steps.append(step("sql.count", rf"\mathrm{{COUNT}} = {ans}"))
        else:
            col = d["col"]
            vals = [r[col] for r in rows if r["id"] in ids]
            if kind == "sum":
                need(ans == sum(vals), "sum")
                steps.append(step("sql.sum", f"{' + '.join(map(str, vals))} = {ans}"))
            else:
                need(ans == (max(vals) if kind == "max" else min(vals)), kind)
                steps.append(step(f"sql.{kind}", rf"\{kind}({', '.join(map(str, vals))}) = {ans}"))
        return q, ans, steps
    finally:
        db.close()


# ------------------------------------------------------------------ CS04 sorting and searching
def expect_cs04(ex):
    d = ex["data"]
    a, kind = list(d["a"]), d["kind"]
    need(len(set(a)) == len(a), "distinct keys")
    q = f"a = {arr(a)}"
    if kind == "binarySearch":
        t = d["t"]
        need(a == sorted(a), "sorted input")
        steps, lo, hi, found = [], 0, len(a) - 1, False
        while lo <= hi:
            mid = (lo + hi) // 2
            rel = "=" if a[mid] == t else "<" if a[mid] < t else ">"
            steps.append(step("algo.probe", rf"lo={lo},\ hi={hi},\ mid={mid}:\ a[{mid}] = {a[mid]} {rel} {t}", {"lo": lo, "hi": hi, "mid": mid}))
            if rel == "=":
                found = True
                break
            lo, hi = (mid + 1, hi) if rel == "<" else (lo, mid - 1)
        need(found == (t in a), "search outcome")
        need(len(steps) <= math.floor(math.log2(len(a))) + 1, "at most ⌊log2 n⌋ + 1 probes")
        n = len(steps)
        return rf"{q},\quad t = {t}", n, steps + [result(str(n))]
    w, steps = list(a), []
    if kind == "bubblePass":
        for j in range(len(w) - 1):
            if w[j] > w[j + 1]:
                w[j], w[j + 1] = w[j + 1], w[j]
                steps.append(step("algo.swap", arr(w), {"i": j}))
        need(w[-1] == max(a), "the largest key reaches the end")
        return q, w, steps
    if kind == "selectionPasses":
        k = d["k"]
        for i in range(k):
            m = min(range(i, len(w)), key=w.__getitem__)
            w[i], w[m] = w[m], w[i]
            steps.append(step("algo.select", arr(w), {"pass": i + 1, "min": w[i]}))
        need(w[:k] == sorted(a)[:k], "sorted prefix")
        return rf"{q},\quad k = {k}", w, steps
    if kind == "insertionShifts":
        counts = []
        for i in range(1, len(w)):
            key, j = w[i], i - 1
            while j >= 0 and w[j] > key:
                w[j + 1] = w[j]
                j -= 1
            w[j + 1] = key
            counts.append(i - 1 - j)
            steps.append(step("algo.insert", arr(w), {"i": i, "shifts": i - 1 - j}))
        total = sum(counts)
        inv = sum(1 for x, y in itertools.combinations(a, 2) if x > y)
        need(total == inv and w == sorted(a), "shifts = inversions")
        return q, total, steps + [result(f"{' + '.join(map(str, counts))} = {total}")]
    need(kind == "lomuto", f"unknown kind {kind}")
    pivot, i = w[-1], -1
    for j in range(len(w) - 1):
        if w[j] < pivot:
            i += 1
            if i != j:
                w[i], w[j] = w[j], w[i]
                steps.append(step("algo.partitionSwap", arr(w), {"i": i, "j": j}))
    w[i + 1], w[-1] = w[-1], w[i + 1]
    steps.append(step("algo.pivot", arr(w), {"pos": i + 1}))
    p = w.index(pivot)
    need(all(x < pivot for x in w[:p]) and all(x > pivot for x in w[p + 1:]), "partition property")
    return q, w, steps


# ------------------------------------------------------------------ CS05 data structures
def ops_tex(ops, push, pop):
    words = [rf"\mathrm{{{pop}}}" if o is None else rf"\mathrm{{{push}}}({o})" for o in ops]
    lines = [r",\ ".join(words[i:i + 5]) for i in range(0, len(words), 5)]
    return r"\begin{array}{l}" + r"\\".join(lines) + r"\end{array}"


def bst_orders(keys):
    root, steps = None, []
    for v in keys:
        if root is None:
            root = [v, None, None]
            continue
        node, path = root, []
        while True:
            path.append(node[0])
            side = 1 if v < node[0] else 2
            if node[side] is None:
                node[side] = [v, None, None]
                break
            node = node[side]
        steps.append(step("ds.bstInsert", r" \to ".join(map(str, path + [v])), {"v": v}))

    def pre(n):
        return [n[0]] + pre(n[1]) + pre(n[2]) if n else []

    def post(n):
        return post(n[1]) + post(n[2]) + [n[0]] if n else []

    return pre(root), post(root), steps


def expect_cs05(ex):
    d = ex["data"]
    kind = d["kind"]
    if kind in ("stack", "queue"):
        ops = d["ops"]
        dq, steps = collections.deque(), []
        for o in ops:
            if o is None:
                need(dq, "remove from an empty structure")
                dq.pop() if kind == "stack" else dq.popleft()
                steps.append(step("ds.pop" if kind == "stack" else "ds.dequeue", arr(dq)))
            else:
                dq.append(o)
                steps.append(step("ds.push" if kind == "stack" else "ds.enqueue", arr(dq), {"v": o}))
        words = ("push", "pop") if kind == "stack" else ("enqueue", "dequeue")
        need(len(dq) > 0, "non-empty result")
        return ops_tex(ops, *words), list(dq), steps
    keys = d["keys"]
    need(len(set(keys)) == len(keys), "distinct keys")
    q = r"\mathrm{insert}:\ " + r",\ ".join(map(str, keys))
    if kind == "minHeap":
        h, steps = [], []
        for v in keys:
            heapq.heappush(h, v)
            steps.append(step("ds.heapInsert", arr(h), {"v": v}))
        need(all(h[(i - 1) // 2] <= h[i] for i in range(1, len(h))), "heap property")
        return q, list(h), steps
    pre, post, steps = bst_orders(keys)
    out = pre if kind == "bstPreorder" else post
    need(sorted(out) == sorted(keys), "every key once")
    return q, out, steps + [step("ds.preorder" if kind == "bstPreorder" else "ds.postorder", arr(out))]


# ------------------------------------------------------------------ CS06 CPU scheduling (unit-time simulation)
def simulate(kind, procs, q):
    n = len(procs)
    rem = [p["b"] for p in procs]
    done = [0] * n
    queue, timeline, cur, used, t = [], [], None, 0, 0
    while any(rem):
        queue.extend(i for i in range(n) if procs[i]["a"] == t)
        if cur is not None and rem[cur] == 0:
            cur = None
        if kind == "rr":
            if cur is not None and used == q:
                queue.append(cur)
                cur = None
            if cur is None and queue:
                cur, used = queue.pop(0), 0
        else:
            ready = [i for i in queue if rem[i] > 0]
            if ready:
                key = {"fcfs": lambda i: (procs[i]["a"], i), "sjf": lambda i: (procs[i]["b"], procs[i]["a"], i),
                       "srtf": lambda i: (rem[i], procs[i]["a"], i)}[kind]
                if kind == "srtf" or cur is None:
                    cur = min(ready, key=key)
        timeline.append(cur)
        if cur is not None:
            rem[cur] -= 1
            used += 1
            if rem[cur] == 0:
                done[cur] = t + 1
                if kind != "rr":
                    queue.remove(cur)
        t += 1
        need(t < 1000, "schedule does not finish")
    segs = []
    for t, p in enumerate(timeline):
        if p is None:
            continue
        if segs and segs[-1][0] == p + 1 and segs[-1][2] == t:
            segs[-1][2] = t + 1
        else:
            segs.append([p + 1, t, t + 1])
    return segs, done


def expect_cs06(ex):
    d = ex["data"]
    procs, kind, q = d["procs"], d["kind"], d.get("q")
    need(all(p["b"] >= 1 and p["a"] >= 0 for p in procs), "bursts ≥ 1")
    segs, done = simulate(kind, procs, q)
    waits = [done[i] - p["a"] - p["b"] for i, p in enumerate(procs)]
    need(all(w >= 0 for w in waits), "non-negative waits")
    for i, p in enumerate(procs):
        need(sum(e - s for (j, s, e) in segs if j == i + 1) == p["b"], "each process runs for its burst")
    rows = r"\\".join(rf"P_{{{i + 1}}} & {p['a']} & {p['b']}" for i, p in enumerate(procs))
    table = rf"\begin{{array}}{{c|c|c}}P & a & b\\\hline {rows}\end{{array}}"
    total = sum(waits)
    steps = [step("sched.gantt", r"\;\ ".join(rf"P_{{{p}}}\,[{s}, {e}]" for p, s, e in segs), {"gantt": ",".join(f"{p}:{s}-{e}" for p, s, e in segs)})]
    steps += [step("sched.wait", f"W_{{{i + 1}}} = {done[i]} - {p['a']} - {p['b']} = {waits[i]}", {"p": i + 1}) for i, p in enumerate(procs)]
    steps.append(result(f"{' + '.join(map(str, waits))} = {total}"))
    return (rf"{table}\quad q = {q}" if q else table), total, steps


# ------------------------------------------------------------------ CS07 IP subnetting (ipaddress)
def expect_cs07(ex):
    d = ex["data"]
    ip, prefix, kind = d["ip"], d["prefix"], d["kind"]
    need(len(ip) == 4 and all(0 <= o < 256 for o in ip), "IPv4 address")
    if kind == "split":
        s = int(math.log2(d["parts"]))
        need(2 ** s == d["parts"], "parts is a power of two")
        pre = ".".join(map(str, ip[:3]))
        subnets = list(ipaddress.ip_network(f"{pre}.0/24").subnets(prefixlen_diff=s))
        m = d["index"]
        sub = subnets[m - 1]
        block = sub.num_addresses
        ans = [int(x) for x in str(sub.broadcast_address).split(".")]
        lo = int(str(sub.network_address).split(".")[3])
        return rf"{pre}.0/24 \;\to\; {d['parts']} \times /{24 + s},\quad \#{m}", ans, [
            step("net.split", rf"/24 + {s} = /{24 + s},\ 2^{{{8 - s}}} = {block}", {"s": s}),
            step("net.range", f"{pre}.{lo} - {pre}.{lo + block - 1}", {"index": m}),
            result(".".join(map(str, ans))),
        ]
    addr = ".".join(map(str, ip))
    net = ipaddress.ip_network(f"{addr}/{prefix}", strict=False)
    octs = lambda a: [int(x) for x in str(a).split(".")]  # noqa: E731
    bcast = net.broadcast_address
    target = net.network_address if kind == "network" else bcast if kind == "broadcast" else bcast - 1
    need(kind != "lastHost" or net.num_addresses >= 4, "at least two usable hosts")
    mask = octs(net.netmask)
    steps = [step("net.mask", rf"/{prefix} \Rightarrow {str(net.netmask)}", {"prefix": prefix})]
    if prefix % 8:
        i = prefix // 8
        steps.append(step("net.octet", rf"{ip[i]} = {mtt(binw(ip[i]))}_2", {"octet": i + 1}))
        if kind == "network":
            r = ip[i] & mask[i]
            steps.append(step("net.and", rf"{mtt(binw(ip[i]))} \land {mtt(binw(mask[i]))} = {mtt(binw(r))} = {r}"))
        else:
            r = ip[i] | (255 - mask[i])
            steps.append(step("net.or", rf"{mtt(binw(ip[i]))} \lor {mtt(binw(255 - mask[i]))} = {mtt(binw(r))} = {r}"))
    if kind == "lastHost":
        steps.append(step("net.lastHost", f"{bcast} - 1"))
    ans = octs(target)
    steps.append(result(".".join(map(str, ans))))
    return f"{addr}/{prefix}", ans, steps


# ------------------------------------------------------------------ CS08 finite automata (brute force)
def dfa_table(delta, accept):
    def name(s):
        return f"q_{{{s}}}" + ("^{*}" if s in accept else "")

    rows = r"\\".join((r"\to " if s == 0 else "") + f"{name(s)} & q_{{{r[0]}}} & q_{{{r[1]}}}" for s, r in enumerate(delta))
    return rf"\begin{{array}}{{c|cc}} & {mtt('a')} & {mtt('b')}\\\hline {rows}\end{{array}}"


def run(delta, w):
    st = [0]
    for ch in w:
        st.append(delta[st[-1]]["ab".index(ch)])
    return st


def expect_cs08(ex):
    d = ex["data"]
    delta, accept, kind = d["delta"], d["accept"], d["kind"]
    n = len(delta)
    need(all(len(r) == 2 and all(0 <= t < n for t in r) for r in delta), "total transition function")
    table = dfa_table(delta, accept)
    if kind == "count":
        L = d["len"]
        brute = sum(1 for w in itertools.product("ab", repeat=L) if run(delta, w)[-1] in accept)
        counts, steps = [1] + [0] * (n - 1), []
        for i in range(1, L + 1):
            nxt = [0] * n
            for s, c in enumerate(counts):
                for t in delta[s]:
                    nxt[t] += c
            counts = nxt
            steps.append(step("dfa.layer", rf"i={i}:\ ({', '.join(map(str, counts))})", {"i": i}))
        total = sum(counts[q] for q in accept)
        need(total == brute, "layer counts agree with enumeration")
        steps.append(step("dfa.sum", f"{' + '.join(str(counts[q]) for q in accept)} = {total}"))
        return rf"{table}\quad |w| = {L}", total, steps
    w = d["w"]
    st = run(delta, w)
    tex = " ".join(f"q_{{{s}}}" if i == 0 else rf"\xrightarrow{{{mtt(w[i - 1])}}} q_{{{s}}}" for i, s in enumerate(st))
    steps = [step("dfa.run", tex, {"states": csv(st)})]
    q = rf"{table}\quad w = {mtt(w)}"
    if kind == "run":
        return q, st[-1], steps + [result(f"q_{{{st[-1]}}}")]
    pos = [i for i in range(1, len(w) + 1) if run(delta, w[:i])[-1] in accept]
    steps += [step("dfa.accepted", rf"i \in \{{{', '.join(map(str, pos))}\}}", {"positions": csv(pos)}), result(str(len(pos)))]
    return q, len(pos), steps


# ------------------------------------------------------------------ CS09 code tracing (own interpreter)
OP_TEX = {"+": "+", "-": "-", "*": r"\cdot", "div": r"\operatorname{div}", "mod": r"\bmod"}
REL_TEX = {">": ">", "<": "<", "=": "=", "<>": r"\ne"}


def ev(e, env):
    if isinstance(e, bool):
        raise CsFail("boolean in an expression")
    if isinstance(e, int):
        return e
    if isinstance(e, str):
        return env[e]
    a, b = ev(e["l"], env), ev(e["r"], env)
    op = e["op"]
    need(op in ("+", "-", "*") or b != 0, "division by zero")
    return a + b if op == "+" else a - b if op == "-" else a * b if op == "*" else a // b if op == "div" else a % b


def cond(c, env):
    a, b = ev(c["l"], env), ev(c["r"], env)
    return {">": a > b, "<": a < b, "=": a == b, "<>": a != b}[c["op"]]


def tex_e(e, env=None):
    if isinstance(e, int):
        return f"({e})" if e < 0 else str(e)
    if isinstance(e, str):
        return tex_e(env[e]) if env is not None else e

    def p(c):
        return f"({tex_e(c, env)})" if isinstance(c, dict) else tex_e(c, env)

    return f"{p(e['l'])} {OP_TEX[e['op']]} {p(e['r'])}"


def tex_c(c):
    return f"{tex_e(c['l'])} {REL_TEX[c['op']]} {tex_e(c['r'])}"


def code_lines(prog, depth=0):
    ind = r"\quad " * depth
    kw = lambda w: rf"\textbf{{{w}}}"  # noqa: E731
    out = []
    for s in prog:
        if s["t"] == "set":
            out.append(rf"{ind}{s['v']} \leftarrow {tex_e(s['e'])}")
        elif s["t"] == "for":
            out.append(rf"{ind}{kw('for')}\ {s['v']} \leftarrow {tex_e(s['from'])}\ {kw('to')}\ {tex_e(s['to'])}\ {kw('do')}")
            out += code_lines(s["body"], depth + 1)
        elif s["t"] == "while":
            out.append(rf"{ind}{kw('while')}\ {tex_c(s['c'])}\ {kw('do')}")
            out += code_lines(s["body"], depth + 1)
        else:
            out.append(rf"{ind}{kw('if')}\ {tex_c(s['c'])}\ {kw('then')}")
            out += code_lines(s["then"], depth + 1)
            if s.get("else") is not None:
                out.append(rf"{ind}{kw('else')}")
                out += code_lines(s["else"], depth + 1)
    return out


def assigned(body, out):
    for s in body:
        if s["t"] == "set" and s["v"] not in out:
            out.append(s["v"])
        if s["t"] in ("for", "while"):
            assigned(s["body"], out)
        if s["t"] == "if":
            assigned(s["then"], out)
            assigned(s.get("else") or [], out)
    return out


class Fuel:
    def __init__(self, n):
        self.n = n

    def burn(self):
        self.n -= 1
        need(self.n >= 0, "program does not finish within the budget")


def execute(body, env, fuel):
    for s in body:
        fuel.burn()
        if s["t"] == "set":
            env[s["v"]] = ev(s["e"], env)
        elif s["t"] == "for":
            env[s["v"]] = ev(s["from"], env)
            while env[s["v"]] <= ev(s["to"], env):
                fuel.burn()
                execute(s["body"], env, fuel)
                env[s["v"]] += 1
        elif s["t"] == "while":
            while cond(s["c"], env):
                fuel.burn()
                execute(s["body"], env, fuel)
        else:
            execute(s["then"] if cond(s["c"], env) else (s.get("else") or []), env, fuel)


def expect_cs09(ex):
    d = ex["data"]
    prog, out = d["prog"], d["out"]
    env, steps, fuel = {}, [], Fuel(10000)

    def show(vs):
        return r",\ ".join(f"{x} = {tex_e(env[x])}" for x in vs)

    for s in prog:
        if s["t"] == "set":
            val = ev(s["e"], env)
            tex = f"{s['v']} = {tex_e(val)}" if isinstance(s["e"], int) else f"{s['v']} = {tex_e(s['e'])} = {tex_e(s['e'], env)} = {tex_e(val)}"
            env[s["v"]] = val
            steps.append(step("trace.set", tex, {"v": s["v"]}))
        elif s["t"] == "for":
            vs = assigned(s["body"], [])
            env[s["v"]] = ev(s["from"], env)
            while env[s["v"]] <= ev(s["to"], env):
                fuel.burn()
                execute(s["body"], env, fuel)
                steps.append(step("trace.iter", rf"{s['v']} = {env[s['v']]}:\ {show(vs)}", {"i": env[s["v"]]}))
                env[s["v"]] += 1
        elif s["t"] == "while":
            vs, k = assigned(s["body"], []), 0
            while cond(s["c"], env):
                fuel.burn()
                execute(s["body"], env, fuel)
                k += 1
                steps.append(step("trace.pass", rf"{k}:\ {show(vs)}", {"n": k}))
        else:
            execute([s], env, fuel)
    v = env[out]
    check_trace_closed_form(d, v)
    q = r"\begin{array}{l}" + r"\\".join(code_lines(prog) + [rf"\textbf{{print}}\ {out}"]) + r"\end{array}"
    return q, v, steps + [result(f"{out} = {tex_e(v)}")]


def check_trace_closed_form(d, v):
    prog, kind = d["prog"], d["kind"]
    if kind == "nestedCount":
        outer = prog[1]
        inner = outer["body"][0]
        a, n, k = outer["from"], outer["to"], inner["body"][0]["e"]["r"]
        f = {(1, "i"): lambda i: i, ("i", n): lambda i: n - i + 1, (1, n): lambda i: n,
             (1, None): lambda i: 2 * i}
        key = (inner["from"] if not isinstance(inner["from"], dict) else "i+1",
               inner["to"] if not isinstance(inner["to"], dict) else None)
        if key == ("i+1", n):
            need(v == k * sum(n - i for i in range(a, n + 1)), "nested-loop count")
        else:
            need(key in f and v == k * sum(f[key](i) for i in range(a, n + 1)), "nested-loop count")
    elif kind == "whileLoop":
        init = {s["v"]: s["e"] for s in prog if s["t"] == "set"}
        if "x" in init:
            need(v == init["x"].bit_length() - 1, "halvings = ⌊log2 x⌋")
        elif "n" in init:
            need(v == sum(map(int, str(init["n"]))), "digit sum")
        else:
            need(v == math.gcd(init["a"], init["b"]), "subtraction gcd")


EXPECT = {"CS01": expect_cs01, "CS02": expect_cs02, "CS03": expect_cs03, "CS04": expect_cs04, "CS05": expect_cs05,
          "CS06": expect_cs06, "CS07": expect_cs07, "CS08": expect_cs08, "CS09": expect_cs09}
KINDS = {
    "CS01": ["bits.toDecimal", "bits.op", "bits.shift", "bits.weights", "bits.negate", "bits.add", "bits.signedValue", "result"],
    "CS02": ["logic.eval", "logic.row", "logic.minterms", "result"],
    "CS03": ["sql.where", "sql.count", "sql.sum", "sql.max", "sql.min", "sql.group", "sql.avg"],
    "CS04": ["algo.probe", "algo.swap", "algo.select", "algo.insert", "algo.partitionSwap", "algo.pivot", "result"],
    "CS05": ["ds.push", "ds.pop", "ds.enqueue", "ds.dequeue", "ds.bstInsert", "ds.preorder", "ds.postorder", "ds.heapInsert"],
    "CS06": ["sched.gantt", "sched.wait", "result"],
    "CS07": ["net.mask", "net.octet", "net.and", "net.or", "net.lastHost", "net.split", "net.range", "result"],
    "CS08": ["dfa.run", "dfa.accepted", "dfa.layer", "dfa.sum", "result"],
    "CS09": ["trace.set", "trace.iter", "trace.pass", "result"],
}


def cs_setup(c):
    q, v, steps = EXPECT[c.ex["category"]](c.ex)
    need(norm(c.ex["question"]["latex"]) == norm(q), f"question shows {c.ex['question']['latex']!r}, data gives {q!r}")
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
