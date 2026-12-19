"""Relational algebra for CS19 (SQL lab: writing queries): an evaluator of the expression trees stored in `data.ra`,
written independently of the TypeScript engine, with SQL's semantics (bag semantics for π, σ, ⋈, ⟕, ×, γ; distinct
rows for δ, ∪, ∩, −; a comparison with NULL is unknown and σ keeps only true rows; NULLs group together and are equal in
δ and the set operations).

Node shapes: {"o":"t","t"} relation · {"o":"s","c","x"} σ · {"o":"p","a","x"} π · {"o":"d","x"} δ · {"o":"o","k","x"} τ ·
{"o":"g","g","f","x"} γ · {"o":"j","on","left","l","r"} ⋈/⟕ · {"o":"x","l","r"} × · {"o":"u"/"i"/"m","l","r"} ∪ ∩ −."""
from .common import need


def ref_index(cols, ref):
    if ref in cols:
        return cols.index(ref)
    hits = [i for i, c in enumerate(cols) if c.split(".")[-1] == ref]
    need(len(hits) == 1, f"column {ref} resolves")
    return hits[0]


def _atom(cols, row, a):
    x = row[ref_index(cols, a["c"])]
    if a["op"] == "null":
        return x is None
    if a["op"] == "notnull":
        return x is not None
    y = row[ref_index(cols, a["w"])] if "w" in a else a["v"]
    if x is None or y is None:
        return None
    need(isinstance(x, str) == isinstance(y, str), "comparable values")
    return {"=": x == y, "<>": x != y, "<": x < y, "<=": x <= y, ">": x > y, ">=": x >= y}[a["op"]]


def holds(cols, row, c):
    vals = [_atom(cols, row, a) for a in c["a"]]
    if c["b"] == "and":
        return all(v is True for v in vals)
    return any(v is True for v in vals)


def _key(row):
    return tuple(("N",) if v is None else (type(v).__name__, v) for v in row)


def _distinct(rows):
    seen, out = set(), []
    for r in rows:
        k = _key(r)
        if k not in seen:
            seen.add(k)
            out.append(r)
    return out


def _agg(fn, vals, star):
    if fn == "COUNT":
        return len(vals) if star else sum(1 for v in vals if v is not None)
    xs = [v for v in vals if v is not None]
    if not xs:
        return None
    if fn == "SUM":
        return sum(xs)
    if fn == "MIN":
        return min(xs)
    if fn == "MAX":
        return max(xs)
    return sum(xs) / len(xs)


def evaluate(n, tables, trace=None):
    """(columns, rows) of node n; trace(node, rows) is called after every node, children first."""
    o = n["o"]
    if o == "t":
        t = next(x for x in tables if x["name"] == n["t"])
        cols, rows = [f"{t['name']}.{c}" for c in t["columns"]], [list(r) for r in t["rows"]]
    elif o == "s":
        cols, rows = evaluate(n["x"], tables, trace)
        rows = [r for r in rows if holds(cols, r, n["c"])]
    elif o == "p":
        cols, rows = evaluate(n["x"], tables, trace)
        ix = [ref_index(cols, a) for a in n["a"]]
        cols, rows = [cols[i] for i in ix], [[r[i] for i in ix] for r in rows]
    elif o == "d":
        cols, rows = evaluate(n["x"], tables, trace)
        rows = _distinct(rows)
    elif o == "o":
        cols, rows = evaluate(n["x"], tables, trace)
        ks = [(ref_index(cols, c), d) for c, d in n["k"]]
        for i, d in reversed(ks):  # stable sorts, last key first
            need(all(r[i] is not None for r in rows), "no NULL sort key")
            rows = sorted(rows, key=lambda r: r[i], reverse=d < 0)
        tup = [tuple(r[i] for i, _ in ks) for r in rows]
        need(len(set(tup)) == len(tup), "the order is unique")
    elif o == "g":
        cols, rows = evaluate(n["x"], tables, trace)
        gi = [ref_index(cols, g) for g in n["g"]]
        groups = {}
        if not gi:
            groups[()] = []
        for r in rows:
            groups.setdefault(_key([r[i] for i in gi]), []).append(r)
        out = []
        for rs in groups.values():
            head = [rs[0][i] for i in gi] if rs else []
            aggs = [_agg(fn, [1 if c == "*" else r[ref_index(cols, c)] for r in rs], c == "*") for fn, c, _ in n["f"]]
            out.append(head + aggs)
        cols, rows = [cols[i] for i in gi] + [f[2] for f in n["f"]], out
    elif o in ("j", "x"):
        lc, lr = evaluate(n["l"], tables, trace)
        rc, rr = evaluate(n["r"], tables, trace)
        cols = lc + rc
        if o == "x":
            rows = [a + b for a in lr for b in rr]
        else:
            ai, bi = ref_index(cols, n["on"][0]), ref_index(cols, n["on"][1])
            rows = []
            for a in lr:
                hit = [a + b for b in rr if (a + b)[ai] is not None and (a + b)[ai] == (a + b)[bi]]
                rows += hit if hit else ([a + [None] * len(rc)] if n["left"] else [])
    else:
        cols, lr = evaluate(n["l"], tables, trace)
        rc, rr = evaluate(n["r"], tables, trace)
        need(len(cols) == len(rc), "union-compatible")
        right = {_key(r) for r in rr}
        if o == "u":
            rows = _distinct(lr + rr)
        elif o == "i":
            rows = _distinct([r for r in lr if _key(r) in right])
        else:
            rows = _distinct([r for r in lr if _key(r) not in right])
    if trace:
        trace(n, rows)
    return cols, rows


def sort_key(row):
    """NULL first, then numbers (by value), then text (by code point) — the stored order of unordered results."""
    return tuple((0, 0) if v is None else (1, v) if not isinstance(v, str) else (2, v) for v in row)
