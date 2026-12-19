"""CS27 helpers: the pseudo-language rendered as code (mirrors fundamentals.ts) and a second, independent route — the
code as shown is tokenised, parsed by precedence climbing and run by a line interpreter; the type rules as a table."""
import re

PREC = {"or": 1, "and": 2, "not": 3, "<": 4, "<=": 4, ">": 4, ">=": 4, "==": 4, "!=": 4, "+": 5, "-": 5, "*": 6,
        "/": 6, "div": 6, "mod": 6}
IND = "    "


def prec(e):
    return PREC.get(e[0], 9) if isinstance(e, list) else 9


def rx(e):
    if not isinstance(e, list):
        return str(e)
    op, xs = e[0], e[1:]
    if op == "call":
        return f"{xs[0]}({', '.join(rx(a) for a in xs[1:])})"
    if op == "idx":
        return f"{xs[0]}[{rx(xs[1])}]"
    if op == "arr":
        return f"[{', '.join(str(x) for x in xs)}]"
    if op == "lit":
        return str(xs[1])
    if op == "not":
        return f"not ({rx(xs[0])})" if prec(xs[0]) < 3 else f"not {rx(xs[0])}"
    p = PREC[op]
    lp = prec(xs[0]) < p or (p == 4 and prec(xs[0]) == 4)
    rp = prec(xs[1]) <= p
    a = f"({rx(xs[0])})" if lp else rx(xs[0])
    b = f"({rx(xs[1])})" if rp else rx(xs[1])
    return f"{a} {op} {b}"


def lines(prog, ind=""):
    out = []
    for s in prog:
        k = s[0]
        if k == "var":
            out.append(f"{ind}var {s[1]} = {rx(s[2])}")
        elif k == "set":
            out.append(f"{ind}{s[1]} = {rx(s[2])}")
        elif k == "seti":
            out.append(f"{ind}{s[1]}[{rx(s[2])}] = {rx(s[3])}")
        elif k == "print":
            out.append(f"{ind}print({rx(s[1])})")
        elif k == "ret":
            out.append(f"{ind}return {rx(s[1])}")
        elif k == "do":
            out.append(ind + rx(["call"] + s[1:]))
        elif k == "block":
            out += [f"{ind}block:"] + lines(s[1], ind + IND)
        elif k == "fn":
            ps = ", ".join(f"ref {n}" if r else n for n, r in s[2])
            out += [f"{ind}function {s[1]}({ps}):"] + lines(s[3], ind + IND)
        elif k == "if":
            out += [f"{ind}if {rx(s[1])}:"] + lines(s[2], ind + IND)
            if s[3]:
                out += [f"{ind}else:"] + lines(s[3], ind + IND)
        else:
            raise ValueError(k)
    return out


def head(st):
    return lines([st])[0].strip()


def ref_signature(line):
    m = re.fullmatch(r"function (\w+)\((.*)\):", line)
    return f"function {m.group(1)}({', '.join('ref ' + p for p in m.group(2).split(', '))}):"


# ------------------------------------------------------------------ the line interpreter
BIN = {"or": 1, "and": 2, "==": 4, "!=": 4, "<": 4, "<=": 4, ">": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "div": 6,
       "mod": 6}
TOK = re.compile(r"\d+|[A-Za-z_]\w*|<=|>=|==|!=|[-+*<>()\[\],]")


def parse_expr(src):
    toks = TOK.findall(src)
    if "".join(toks) != re.sub(r"\s+", "", src):
        raise ValueError("cannot read " + src)
    pos = [0]

    def peek():
        return toks[pos[0]] if pos[0] < len(toks) else None

    def eat(t=None):
        x = toks[pos[0]]
        pos[0] += 1
        if t is not None and x != t:
            raise ValueError(f"expected {t}")
        return x

    def args(close):
        xs = []
        while peek() != close:
            xs.append(climb(1))
            if peek() == ",":
                eat()
        eat(close)
        return xs

    def primary():
        t = eat()
        if t == "(":
            e = climb(1)
            eat(")")
            return e
        if t == "[":
            return ("arr", [int(x[1]) for x in args("]")])
        if t.isdigit():
            return ("num", int(t))
        if t in BIN or t == "not":
            raise ValueError("operator where a value belongs")
        if peek() == "(":
            eat("(")
            return ("call", t, args(")"))
        if peek() == "[":
            eat("[")
            i = climb(1)
            eat("]")
            return ("index", t, i)
        return ("name", t)

    def climb(lo):
        if peek() == "not":
            if lo > 3:
                raise ValueError("not inside an operand")
            eat()
            lhs = ("not", climb(3))
        else:
            lhs = primary()
        while peek() in BIN and BIN[peek()] >= lo:
            op = eat()
            rhs = climb(BIN[op] + 1)
            if BIN[op] == 4 and peek() in BIN and BIN[peek()] == 4:
                raise ValueError("chained comparison")
            lhs = ("bin", op, lhs, rhs)
        return lhs

    e = climb(1)
    if pos[0] != len(toks):
        raise ValueError("trailing tokens")
    return e


def parse_lines(src):
    pos = [0]

    def indent(x):
        return len(x) - len(x.lstrip(" "))

    def block(ind):
        out = []
        while pos[0] < len(src) and indent(src[pos[0]]) == ind:
            ln = src[pos[0]].strip()
            pos[0] += 1
            m = re.fullmatch(r"function (\w+)\((.*)\):", ln)
            if m:
                ps = []
                for p in (m.group(2).split(",") if m.group(2) else []):
                    w = p.split()
                    ps.append((w[-1], len(w) == 2 and w[0] == "ref"))
                out.append(("fn", m.group(1), ps, block(ind + 4)))
                continue
            if ln == "block:":
                out.append(("block", block(ind + 4)))
                continue
            m = re.fullmatch(r"if (.+):", ln)
            if m:
                c = parse_expr(m.group(1))
                a = block(ind + 4)
                b = []
                if pos[0] < len(src) and indent(src[pos[0]]) == ind and src[pos[0]].strip() == "else:":
                    pos[0] += 1
                    b = block(ind + 4)
                out.append(("if", c, a, b))
                continue
            for pat, kind in ((r"var (\w+) = (.+)", "var"), (r"return (.+)", "ret"), (r"print\((.+)\)", "print"),
                              (r"(\w+)\[([^\]]+)\] = (.+)", "seti"), (r"(\w+) = (.+)", "set")):
                m = re.fullmatch(pat, ln)
                if m:
                    g = m.groups()
                    if kind in ("ret", "print"):
                        out.append((kind, parse_expr(g[0])))
                    elif kind == "seti":
                        out.append((kind, g[0], parse_expr(g[1]), parse_expr(g[2])))
                    else:
                        out.append((kind, g[0], parse_expr(g[1])))
                    break
            else:
                if re.fullmatch(r"\w+\(.*\)", ln):
                    out.append(("do", parse_expr(ln)))
                else:
                    raise ValueError("cannot read " + ln)
        return out

    prog = block(0)
    if pos[0] != len(src):
        raise ValueError("indentation")
    return prog


class Box:
    __slots__ = ("v",)

    def __init__(self, v):
        self.v = v


def interpret(src):
    """Runs the shown code: printed values, the calls in start order (labels), the order in which they return, and
    the final globals."""
    prog = parse_lines(src)
    funcs = {}
    glob = {"vars": {}, "up": None}
    printed, started, returned = [], [], []
    cur = [-1]

    def find(fr, n):
        while fr is not None:
            if n in fr["vars"]:
                return fr["vars"][n]
            fr = fr["up"]
        raise KeyError(n)

    def as_int(v):
        if type(v) is not int:
            raise TypeError("number expected")
        return v

    def as_bool(v):
        if type(v) is not bool:
            raise TypeError("boolean expected")
        return v

    def val(e, fr):
        t = e[0]
        if t == "num":
            return e[1]
        if t == "name":
            return find(fr, e[1]).v
        if t == "arr":
            return list(e[1])
        if t == "index":
            a = find(fr, e[1]).v
            k = as_int(val(e[2], fr))
            if not isinstance(a, list) or not 0 <= k < len(a):
                raise IndexError("index")
            return a[k]
        if t == "not":
            return not as_bool(val(e[1], fr))
        if t == "call":
            return invoke(e, fr)
        op = e[1]
        if op == "and":
            return as_bool(val(e[3], fr)) if as_bool(val(e[2], fr)) else False
        if op == "or":
            return True if as_bool(val(e[2], fr)) else as_bool(val(e[3], fr))
        a, b = as_int(val(e[2], fr)), as_int(val(e[3], fr))
        if op in ("div", "mod"):
            if b <= 0 or a < 0:
                raise ValueError("div/mod")
            q = 0
            while (q + 1) * b <= a:  # repeated subtraction, not // or %
                q += 1
            return q if op == "div" else a - q * b
        return {"+": a + b, "-": a - b, "*": a * b, "<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b,
                "==": a == b, "!=": a != b}[op]

    def invoke(e, fr):
        name, args = e[1], e[2]
        if name in ("yes", "no"):
            box = find(glob, "count")
            box.v = as_int(box.v) + as_int(val(args[0], fr))
            return name == "yes"
        fn = funcs[name]
        if len(fn[2]) != len(args):
            raise ValueError("arity")
        frame = {"vars": {}, "up": glob}
        shown = []
        for (pn, ref), a in zip(fn[2], args):
            if ref:
                if a[0] != "name":
                    raise ValueError("ref needs a variable")
                frame["vars"][pn] = find(fr, a[1])
            else:
                frame["vars"][pn] = Box(val(a, fr))
            v = frame["vars"][pn].v
            shown.append(str(v) if type(v) is int else "-1")
        started.append(f"{name}({', '.join(shown)})")
        if len(started) > 400:
            raise RuntimeError("too many calls")
        me, before = len(started) - 1, cur[0]
        cur[0] = me
        r = run_block(fn[3], frame)
        cur[0] = before
        returned.append(me)
        return 0 if r is None else r[0]

    def run_block(body, fr):
        for s in body:
            k = s[0]
            if k == "fn":
                funcs[s[1]] = s
            elif k == "var":
                if s[1] in fr["vars"]:
                    raise ValueError("redeclared")
                fr["vars"][s[1]] = Box(val(s[2], fr))
            elif k == "set":
                find(fr, s[1]).v = val(s[2], fr)
            elif k == "seti":
                a = find(fr, s[1]).v
                i = as_int(val(s[2], fr))
                v = as_int(val(s[3], fr))
                if not isinstance(a, list) or not 0 <= i < len(a):
                    raise IndexError("index")
                a[i] = v
            elif k == "print":
                printed.append(as_int(val(s[1], fr)))
            elif k == "ret":
                return (val(s[1], fr),)
            elif k == "do":
                val(s[1], fr)
            elif k == "block":
                r = run_block(s[1], {"vars": {}, "up": fr})
                if r is not None:
                    return r
            elif k == "if":
                r = run_block(s[2] if as_bool(val(s[1], fr)) else s[3], {"vars": {}, "up": fr})
                if r is not None:
                    return r
        return None

    run_block(prog, glob)
    return {"printed": printed, "started": started, "returned": returned,
            "glob": {n: b.v for n, b in glob["vars"].items()}}


# ------------------------------------------------------------------ the type rules as a table
RULES = {}
for _a in ("int", "real"):
    for _b in ("int", "real"):
        _r = "real" if "real" in (_a, _b) else "int"
        for _op in "+-*":
            RULES[(_op, _a, _b)] = _r
        RULES[("/", _a, _b)] = "real"
        RULES[("<", _a, _b)] = RULES[(">", _a, _b)] = "bool"
RULES.update({("+", "string", "string"): "string", ("<", "string", "string"): "bool",
              (">", "string", "string"): "bool", ("mod", "int", "int"): "int", ("and", "bool", "bool"): "bool",
              ("or", "bool", "bool"): "bool", ("not", "bool", None): "bool", ("int()", "int", None): "int",
              ("int()", "real", None): "int", ("str()", "int", None): "string", ("str()", "real", None): "string"})


def table_type(e, decl):
    names = {n: t for t, n, _ in decl}
    if isinstance(e, int):
        return "int"
    if isinstance(e, str):
        return names.get(e, "error")
    if e[0] == "lit":
        lit = e[2]
        if lit.startswith('"'):
            return "string"
        if lit in ("true", "false"):
            return "bool"
        return "real" if "." in lit else "error"
    if e[0] == "call":
        key, kids = e[1] + "()", e[2:]
    else:
        key, kids = e[0], e[1:]
    ts = [table_type(k, decl) for k in kids]
    if "error" in ts:
        return "error"
    return RULES.get((key, ts[0], ts[1] if len(ts) > 1 else None), "error")
