"""CS19 SQL lab, writing queries: a relational-algebra expression over two synthetic tables, answered by one SELECT
whose result set must equal the expression's relation (answer form `rows`).

expect() rebuilds the question (tables and expression) from `data`, compiles the expression to SQL again and requires
it to be `data.ref`, runs `data.ref` in an in-memory sqlite3 database to obtain the expected rows (sorted canonically
unless the expression orders with τ), and rebuilds the steps (each operator with its row count, from the evaluator in
_datra.py, and the reference query). chk() evaluates the expression tree with _datra.py and compares the stored rows."""
import sqlite3

from ._datra import evaluate, sort_key
from .common import code_tex, need, result, rows, step, tt

CID = "CS19"
KINDS = ["sqlw.from", "sqlw.where", "sqlw.having", "sqlw.select", "sqlw.distinct", "sqlw.order", "sqlw.group",
         "sqlw.join", "sqlw.leftJoin", "sqlw.cross", "sqlw.setop", "result"]
LEVEL = {"projectSelect": 1, "orderBy": 2, "distinct": 2, "groupBy": 3, "having": 3, "innerJoin": 4, "leftJoin": 4,
         "nulls": 5, "setOps": 5, "aggSubquery": 5}
LOJ = r"\mathbin{\rule[0.01em]{0.42em}{0.045em}\mkern-7.56mu\rule[0.48em]{0.42em}{0.045em}\mkern-6mu\bowtie}"
OPTEX = {"=": "=", "<>": r"\neq", "<": "<", "<=": r"\leq", ">": ">", ">=": r"\geq", "null": r"\mathrm{IS\ NULL}",
         "notnull": r"\mathrm{IS\ NOT\ NULL}"}
SETTEX = {"u": r"\cup", "i": r"\cap", "m": "-"}
IDENT = set("abcdefghijklmnopqrstuvwxyz_0123456789.")


def val_tex(v):
    return tt(f"'{v}'") if isinstance(v, str) else str(v)


def atom_tex(a):
    if a["op"] in ("null", "notnull"):
        return rf"{tt(a['c'])}\ {OPTEX[a['op']]}"
    rhs = tt(a["w"]) if "w" in a else val_tex(a["v"])
    return f"{tt(a['c'])} {OPTEX[a['op']]} {rhs}"


def cond_tex(c):
    return (r" \land " if c["b"] == "and" else r" \lor ").join(atom_tex(a) for a in c["a"])


def agg_tex(f):
    fn, c, alias = f
    return rf"\mathrm{{{fn}}}({r'\ast' if c == '*' else tt(c)}) \to {tt(alias)}"


def head_tex(n):
    o = n["o"]
    if o == "t":
        return tt(n["t"])
    if o == "s":
        return rf"\sigma_{{{cond_tex(n['c'])}}}"
    if o == "p":
        return rf"\pi_{{{r',\, '.join(tt(a) for a in n['a'])}}}"
    if o == "d":
        return r"\delta"
    if o == "o":
        keys = r",\, ".join(tt(c) + (r"\uparrow" if d > 0 else r"\downarrow") for c, d in n["k"])
        return rf"\tau_{{{keys}}}"
    if o == "g":
        return rf"\gamma_{{{r',\, '.join([tt(g) for g in n['g']] + [agg_tex(f) for f in n['f']])}}}"
    if o in ("j", "x"):
        return ra_tex(n)
    return SETTEX[o]


def ra_tex(n):
    o = n["o"]
    if o == "t":
        return tt(n["t"])
    if o == "j":
        op = LOJ if n["left"] else r"\bowtie"
        return f"{ra_tex(n['l'])} {op}_{{{tt(n['on'][0])} = {tt(n['on'][1])}}} {ra_tex(n['r'])}"
    if o == "x":
        return rf"{ra_tex(n['l'])} \times {ra_tex(n['r'])}"
    if o in SETTEX:
        return f"{ra_tex(n['l'])} {SETTEX[o]} {ra_tex(n['r'])}"
    return rf"{head_tex(n)}\left({ra_tex(n['x'])}\right)"


def table_tex(t):
    def cell(v):
        return r"\mathrm{NULL}" if v is None else tt(v) if isinstance(v, str) else str(v)
    head = " & ".join(tt(c) for c in t["columns"])
    body = r" \\ ".join(" & ".join(cell(v) for v in r) for r in t["rows"])
    return rf"{tt(t['name'])}\; \begin{{array}}{{|{'c|' * len(t['columns'])}}}\hline {head} \\\hline {body} \\\hline\end{{array}}"


def step_kind(n):
    o = n["o"]
    if o == "s":
        return "sqlw.having" if n["x"]["o"] == "g" else "sqlw.where"
    if o == "j":
        return "sqlw.leftJoin" if n["left"] else "sqlw.join"
    return {"t": "sqlw.from", "p": "sqlw.select", "d": "sqlw.distinct", "o": "sqlw.order", "g": "sqlw.group",
            "x": "sqlw.cross"}.get(o, "sqlw.setop")


# ---------------------------------------------------------------- SQL
OPSQL = {"=": "=", "<>": "<>", "<": "<", "<=": "<=", ">": ">", ">=": ">=", "null": "IS NULL", "notnull": "IS NOT NULL"}


def cond_sql(c, alias):
    def ref(x):
        return alias.get(x, x)
    out = []
    for a in c["a"]:
        if a["op"] in ("null", "notnull"):
            out.append(f"{ref(a['c'])} {OPSQL[a['op']]}")
        else:
            rhs = ref(a["w"]) if "w" in a else (f"'{a['v']}'" if isinstance(a["v"], str) else str(a["v"]))
            out.append(f"{ref(a['c'])} {OPSQL[a['op']]} {rhs}")
    return (" AND " if c["b"] == "and" else " OR ").join(out)


def to_sql(n):
    if n["o"] in ("u", "i", "m"):
        return to_sql(n["l"]) + [{"u": "UNION", "i": "INTERSECT", "m": "EXCEPT"}[n["o"]]] + to_sql(n["r"])
    x = n
    order = x["k"] if x["o"] == "o" else None
    x = x["x"] if order else x
    distinct = x["o"] == "d"
    x = x["x"] if distinct else x
    proj = x["a"] if x["o"] == "p" else None
    x = x["x"] if proj else x
    having = x["c"] if x["o"] == "s" and x["x"]["o"] == "g" else None
    x = x["x"] if having else x
    group = x if x["o"] == "g" else None
    x = x["x"] if group else x
    where = x["c"] if x["o"] == "s" else None
    x = x["x"] if where else x
    alias = {f[2]: f"{f[0]}({f[1]})" for f in (group["f"] if group else [])}
    if x["o"] == "t":
        frm = x["t"]
    elif x["o"] == "j":
        need(x["l"]["o"] == "t" and x["r"]["o"] == "t", "a join of two tables")
        frm = f"{x['l']['t']} {'LEFT JOIN' if x['left'] else 'JOIN'} {x['r']['t']} ON {x['on'][0]} = {x['on'][1]}"
    else:
        need(x["o"] == "x" and x["l"]["o"] == "t" and x["r"]["o"] == "g" and not x["r"]["g"], "T × γ(T)")
        frm = x["l"]["t"]
        f = x["r"]["f"][0]
        alias[f[2]] = f"(SELECT {f[0]}({f[1]}) FROM {x['r']['x']['t']})"
    if proj:
        items = [f"{alias[a]} AS {a}" if group and a in alias else a for a in proj]
    elif group:
        items = group["g"] + [f"{f[0]}({f[1]}) AS {f[2]}" for f in group["f"]]
    else:
        items = ["*"]
    out = [f"SELECT {'DISTINCT ' if distinct else ''}{', '.join(items)}", f"FROM {frm}"]
    if where:
        out.append(f"WHERE {cond_sql(where, alias)}")
    if group and group["g"]:
        out.append(f"GROUP BY {', '.join(group['g'])}")
    if having:
        out.append(f"HAVING {cond_sql(having, alias)}")
    if order:
        out.append("ORDER BY " + ", ".join(c if d > 0 else f"{c} DESC" for c, d in order))
    return out


def run_sqlite(tables, sql):
    con = sqlite3.connect(":memory:")
    try:
        for t in tables:
            need(set(t["name"]) <= IDENT and all(set(c) <= IDENT for c in t["columns"]), "identifiers")
            con.execute(f"CREATE TABLE {t['name']} ({', '.join(t['columns'])})")
            con.executemany(f"INSERT INTO {t['name']} VALUES ({', '.join('?' * len(t['columns']))})", t["rows"])
        cur = con.execute(sql)
        return [d[0] for d in cur.description], [list(r) for r in cur.fetchall()]
    finally:
        con.close()


def check_tables(tables):
    need(1 <= len(tables) <= 4, "tables")
    for t in tables:
        need(1 <= len(t["rows"]) <= 12 and 1 <= len(t["columns"]) <= 8, "small tables")
        for r in t["rows"]:
            need(len(r) == len(t["columns"]), "row width")
            for v in r:
                need(v is None or isinstance(v, int) or (isinstance(v, str) and v.isascii() and "'" not in v),
                     "integer, ASCII text without quotes, or NULL")


def expect(ex):
    d = ex["data"]
    need(LEVEL[d["kind"]] == ex["difficulty"], "level and kind agree")
    tables, ra = d["tables"], d["ra"]
    check_tables(tables)
    lines = to_sql(ra)
    need("\n".join(lines) == d["ref"], "data.ref is the compiled expression")
    q = r"\begin{array}{c}" + r" \quad ".join(table_tex(t) for t in tables) + rf" \\[8pt] {ra_tex(ra)}\end{{array}}"
    steps = []
    cols, _ = evaluate(ra, tables, lambda n, rs: steps.append(step(step_kind(n), head_tex(n), {"n": len(rs)})))
    _, got = run_sqlite(tables, d["ref"])
    ordered = ra["o"] == "o"
    if not ordered:
        got.sort(key=sort_key)
    need(1 <= len(got) <= 30 and len(cols) <= 8, "result size")
    steps.append(result(code_tex(lines)))
    return q, rows(tables, [c.split(".")[-1] for c in cols], got, ordered), steps


def chk(ex):
    d = ex["data"]
    f = ex["answer"]["value"]["form"]
    cols, rs = evaluate(d["ra"], d["tables"])
    ordered = d["ra"]["o"] == "o"
    need(f["ordered"] == ordered and f["cols"] == len(cols) and f["tables"] == d["tables"], "form shape")
    if not ordered:
        rs = sorted(rs, key=sort_key)
    need(len(rs) == len(f["rows"]), "row count")
    for a, b in zip(rs, f["rows"]):
        for x, y in zip(a, b):
            if isinstance(x, (int, float)) and isinstance(y, (int, float)):
                need(abs(x - y) <= 1e-9 * max(1, abs(x)), "number")
            else:
                need(x == y and type(x) is type(y), "value")
