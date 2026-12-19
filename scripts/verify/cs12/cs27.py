"""CS27 programming fundamentals: expressions (precedence, short-circuit), scope and shadowing, parameter passing
(by value / by reference, array aliasing), recursion (calls, value, order of calls and returns) and types.

expect() re-renders the program from its syntax tree (`data.prog`), runs the tree with its own interpreter and
rebuilds the question, the answer and every step. chk() checks the stored answer by another route: the code as shown
is tokenised, parsed (precedence climbing) and run by a line interpreter (`_seprog.py`); the by-reference column is
the same code with `ref` written into the signature; types come from an explicit rule table."""
from . import _seprog as L
from .common import (code_tex, list_tex, match, match_tex, multi, multi_tex, need, num, opt, order, order_tex,
                     result, sequence, step, table, table_tex, tt, value)

CID = "CS27"
KINDS = ["prog.parenthesize", "prog.substitute", "prog.apply", "prog.atom", "prog.callAtom", "prog.skip",
         "prog.condition", "prog.shadow", "prog.output", "prog.return", "prog.copies", "prog.valueAfter",
         "prog.aliases", "prog.refAfter", "prog.alias", "prog.copy", "prog.state", "prog.count", "prog.value",
         "prog.split", "prog.type", "result"]
LEVEL = {"precedence": 1, "shortCircuit": 1, "blockScope": 2, "functionScope": 2, "valueVsReference": 3,
         "arrayAliasing": 3, "callCount": 4, "returnValue": 4, "callOrder": 4, "returnOrder": 4, "typeErrors": 5,
         "expressionTypes": 5}
OPT = {"+": "+", "-": "-", "*": r"\times", "/": "/", "div": r"\mathbin{\mathtt{div}}",
       "mod": r"\mathbin{\mathtt{mod}}", "<": "<", ">": ">", "and": r"\mathbin{\mathtt{and}}",
       "or": r"\mathbin{\mathtt{or}}"}
CMP = {"<", "<=", ">", ">=", "==", "!="}


def B(b):
    return r"\mathrm{true}" if b else r"\mathrm{false}"


def mtt(s):
    return rf"\mathtt{{{s}}}"


def seq_tex(xs):
    return r",\; ".join(str(x) for x in xs)


def par(x):
    return f"({x})" if x < 0 else str(x)


# ------------------------------------------------------------------ the syntax-tree interpreter
class Halt(Exception):
    pass


class Scope:
    def __init__(self, up):
        self.m = {}
        self.up = up


class Cell:
    def __init__(self, v):
        self.v = v


def run(prog, mode=None):
    """Runs the tree; returns (printed, calls, events, globals). Arrays are Python lists held by reference."""
    out, calls, evs, fns = [], [], [], {}
    G = Scope(None)
    st = {"cur": -1, "depth": 0}

    def look(s, n):
        while s is not None:
            if n in s.m:
                return s.m[n]
            s = s.up
        return None

    def cell(s, n):
        c = look(s, n)
        if c is None:
            raise Halt("undefined " + n)
        return c

    def isnum(v):
        return isinstance(v, int) and not isinstance(v, bool)

    def numv(v):
        if not isnum(v):
            raise Halt("number")
        return v

    def boolv(v):
        if not isinstance(v, bool):
            raise Halt("boolean")
        return v

    def ev(e, s):
        if isinstance(e, bool):
            raise Halt("literal")
        if isinstance(e, int):
            return e
        if isinstance(e, str):
            return cell(s, e).v
        op, xs = e[0], e[1:]
        if op in ("and", "or"):
            a = boolv(ev(xs[0], s))
            if (op == "and") != a:
                evs.append(("skip", xs[1]))
                return a
            return boolv(ev(xs[1], s))
        if op == "not":
            return not boolv(ev(xs[0], s))
        if op == "call":
            return call(xs[0], xs[1:], s)
        if op == "arr":
            return [numv(x) for x in xs]
        if op == "idx":
            c = cell(s, xs[0])
            i = numv(ev(xs[1], s))
            if not isinstance(c.v, list) or not 0 <= i < len(c.v):
                raise Halt("index")
            return c.v[i]
        x = numv(ev(xs[0], s))
        y = numv(ev(xs[1], s))
        if op in CMP:
            r = {"<": x < y, "<=": x <= y, ">": x > y, ">=": x >= y, "==": x == y, "!=": x != y}[op]
            evs.append(("atom", e, r, None))
            return r
        if op == "+":
            r = x + y
        elif op == "-":
            r = x - y
        elif op == "*":
            r = x * y
        elif op in ("div", "mod"):
            if y <= 0 or x < 0:
                raise Halt("div")
            r = x // y if op == "div" else x % y
        else:
            raise Halt("op")
        evs.append(("op", op, x, y, r))
        if abs(r) > 100000:
            raise Halt("range")
        return r

    def call(name, args, s):
        if name in ("yes", "no"):
            n = numv(ev(args[0], s))
            c = cell(G, "count")
            c.v = numv(c.v) + n
            evs.append(("atom", ["call", name] + list(args), name == "yes", c.v))
            return name == "yes"
        d = fns.get(name)
        if d is None:
            raise Halt("function")
        params = d[2]
        need(len(params) == len(args), "arity")
        st["depth"] += 1
        if st["depth"] > 40 or len(calls) >= 400:
            raise Halt("deep")
        fs = Scope(G)
        argv = []
        for (pn, is_ref), a in zip(params, args):
            ref = (mode == "ref") if mode else is_ref == 1
            if ref:
                if not isinstance(a, str):
                    raise Halt("ref")
                c = cell(s, a)
            else:
                c = Cell(ev(a, s))
            fs.m[pn] = c
            argv.append(c.v if isnum(c.v) else -1)
        idx = len(calls)
        calls.append({"f": name, "args": argv, "kids": [], "ret": 0})
        if st["cur"] >= 0:
            calls[st["cur"]]["kids"].append(idx)
        saved = st["cur"]
        st["cur"] = idx
        r = execb(d[3], fs)
        st["cur"] = saved
        st["depth"] -= 1
        rv = r[0] if r else 0
        calls[idx]["ret"] = rv if isnum(rv) else -1
        evs.append(("ret", idx))
        return rv

    def execb(body, s):
        for t in body:
            k = t[0]
            if k == "var":
                v = ev(t[2], s)
                if t[1] in s.m:
                    raise Halt("twice")
                if look(s, t[1]) is not None:
                    evs.append(("shadow", t))
                s.m[t[1]] = Cell(v)
            elif k == "set":
                cell(s, t[1]).v = ev(t[2], s)
            elif k == "seti":
                c = cell(s, t[1])
                i = numv(ev(t[2], s))
                v = numv(ev(t[3], s))
                if not isinstance(c.v, list) or not 0 <= i < len(c.v):
                    raise Halt("index")
                c.v[i] = v
            elif k == "print":
                v = numv(ev(t[1], s))
                out.append(v)
                evs.append(("out", t, v))
            elif k == "block":
                r = execb(t[1], Scope(s))
                if r:
                    return r
            elif k == "fn":
                fns[t[1]] = t
            elif k == "ret":
                return (ev(t[1], s),)
            elif k == "if":
                r = execb(t[2] if boolv(ev(t[1], s)) else t[3], Scope(s))
                if r:
                    return r
            elif k == "do":
                call(t[1], t[2:], s)
            else:
                raise Halt("statement")
        return None

    execb(prog, G)
    return out, calls, evs, G


def full(e, vals=None):
    if isinstance(e, int):
        return str(e)
    if isinstance(e, str):
        return str(vals[e]) if vals is not None else e
    return f"({full(e[1], vals)} {e[0]} {full(e[2], vals)})"


def label(c):
    return f"{c['f']}({', '.join(str(a) for a in c['args'])})"


def plain_q(prog):
    return code_tex(L.lines(prog))


# ------------------------------------------------------------------ types (the generator's rules, as a function)
def numt(t):
    return t in ("int", "real")


def type_of(e, env):
    if isinstance(e, int):
        return "int"
    if isinstance(e, str):
        return env.get(e, "error")
    op, xs = e[0], e[1:]
    if op == "lit":
        return xs[0]
    ts = [type_of(x, env) for x in (xs[1:] if op == "call" else xs)]
    if "error" in ts:
        return "error"
    a = ts[0]
    b = ts[1] if len(ts) > 1 else None
    if op == "call":
        return ("int" if xs[0] == "int" else "string") if numt(a) else "error"
    if op == "not":
        return "bool" if a == "bool" else "error"
    if op in ("and", "or"):
        return "bool" if a == "bool" and b == "bool" else "error"
    if op in ("<", ">"):
        return "bool" if (numt(a) and numt(b)) or (a == "string" and b == "string") else "error"
    if op == "mod":
        return "int" if a == "int" and b == "int" else "error"
    if op == "/":
        return "real" if numt(a) and numt(b) else "error"
    if op == "+" and a == "string" and b == "string":
        return "string"
    if numt(a) and numt(b):
        return "int" if a == "int" and b == "int" else "real"
    return "error"


def derivation(e, env):
    out = []

    def T(t):
        return rf"\mathtt{{{t}}}"

    def walk(x):
        if not isinstance(x, list) or x[0] == "lit":
            return type_of(x, env)
        op, xs = x[0], x[1:]
        ts = []
        for a in (xs[1:] if op == "call" else xs):
            t = walk(a)
            if t == "error":
                return "error"
            ts.append(t)
        r = type_of(x, env)
        if op == "call":
            out.append(rf"\mathtt{{{xs[0]}}}({T(ts[0])}) \to {T(r)}")
        elif op == "not":
            out.append(rf"\mathtt{{not}}\ {T(ts[0])} \to {T(r)}")
        else:
            out.append(rf"{T(ts[0])} {OPT[op]} {T(ts[1])} \to {T(r)}")
        return r

    walk(e)
    return out


RIGHT = ["int", "real", "bool", "string", "error"]


def numbered(opts):
    return r"\begin{array}{l}" + r" \\ ".join(rf"{i + 1}.\; {o['tex']}" for i, o in enumerate(opts)) + r"\end{array}"


# ------------------------------------------------------------------ expect
def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL[kind] == ex["difficulty"] and ex["subcategory"] == kind, "level and kind")
    need(ex["question"]["instructionKey"] == f"q.prog.{kind}", "instruction key")
    if kind in ("typeErrors", "expressionTypes"):
        return expect_types(d, kind)
    prog = d["prog"]
    src = L.lines(prog)
    q = code_tex(src)
    if kind == "valueVsReference":
        return expect_vvr(prog, q)
    out, calls, evs, G = run(prog)
    steps = []
    if kind == "precedence":
        vals = {s[1]: s[2] for s in prog if s[0] == "var"}
        e = prog[-1][1]
        steps.append(step("prog.parenthesize", tt(full(e)[1:-1])))
        steps.append(step("prog.substitute", tt(full(e, vals)[1:-1])))
        steps += [step("prog.apply", f"{par(x[2])} {OPT[x[1]]} {par(x[3])} = {x[4]}") for x in evs if x[0] == "op"]
        steps.append(result(str(out[0])))
        return q, value(out[0]), steps
    if kind == "shortCircuit":
        for x in evs:
            if x[0] == "atom":
                if x[3] is None:
                    steps.append(step("prog.atom", rf"{tt(L.rx(x[1]))} \Rightarrow {B(x[2])}"))
                else:
                    steps.append(step("prog.callAtom",
                                      rf"{tt(L.rx(x[1]))}:\ \mathtt{{count}} = {x[3]} \Rightarrow {B(x[2])}"))
            elif x[0] == "skip":
                steps.append(step("prog.skip", tt(L.rx(x[1]))))
        v = out[0]
        steps.append(step("prog.condition", rf"\mathrm{{true}}:\ \mathtt{{count}} = {v - 100} + 100 = {v}"
                          if v >= 100 else r"\mathrm{false}"))
        steps.append(result(str(v)))
        return q, value(v), steps
    if kind in ("blockScope", "functionScope"):
        for x in evs:
            if x[0] == "shadow":
                steps.append(step("prog.shadow", tt(L.head(x[1]))))
            elif x[0] == "out":
                steps.append(step("prog.output", rf"{tt(L.head(x[1]))} \to {x[2]}"))
            elif x[0] == "ret":
                c = calls[x[1]]
                steps.append(step("prog.return", f"{tt(label(c))} = {c['ret']}"))
        steps.append(result(seq_tex(out)))
        return q, sequence(out), steps
    if kind == "arrayAliasing":
        a, b, n = prog[0][1], prog[1][1], prog[2][1]
        share = isinstance(prog[1][2], str)
        need(share == (prog[1][2] == a) if share else True, "alias of the first array")
        steps.append(step("prog.alias", rf"{mtt(a)} \equiv {mtt(b)}") if share
                     else step("prog.copy", rf"{mtt(a)} \not\equiv {mtt(b)}"))
        arr = lambda v: f"[{', '.join(str(x) for x in v)}]"  # noqa: E731
        steps.append(step("prog.state", rf"{mtt(a)} = {arr(G.m[a].v)},\; {mtt(b)} = {arr(G.m[b].v)},\; "
                                        rf"{mtt(n)} = {G.m[n].v}"))
        steps += [step("prog.output", rf"{tt(L.head(x[1]))} \to {x[2]}") for x in evs if x[0] == "out"]
        steps.append(result(seq_tex(out)))
        return q, sequence(out), steps
    if kind in ("callCount", "returnValue"):
        seen, order_ = set(), []
        for x in evs:
            if x[0] == "ret" and label(calls[x[1]]) not in seen:
                seen.add(label(calls[x[1]]))
                order_.append(x[1])

        def size(c):
            return 1 + sum(size(k) for k in calls[c]["kids"])

        for c in order_:
            rec = calls[c]
            lab = tt(label(rec))
            kids = rec["kids"]
            if kind == "callCount":
                if kids:
                    steps.append(step("prog.count", f"N({lab}) = 1 + " + " + ".join(
                        f"N({tt(label(calls[k]))})" for k in kids) + " = 1 + " + " + ".join(
                        str(size(k)) for k in kids) + f" = {size(c)}"))
                else:
                    steps.append(step("prog.count", f"N({lab}) = 1"))
            else:
                if kids:
                    steps.append(step("prog.value", rf"{lab}:\ " + r",\; ".join(
                        f"{tt(label(calls[k]))} = {calls[k]['ret']}" for k in kids) + rf" \Rightarrow {rec['ret']}"))
                else:
                    steps.append(step("prog.value", f"{lab} = {rec['ret']}"))
        v = len(calls) if kind == "callCount" else out[0]
        steps.append(result(str(v)))
        return q, value(v), steps
    # callOrder / returnOrder
    labels = [label(c) for c in calls]
    need(len(set(labels)) == len(labels), "distinct calls")
    want = list(range(len(calls))) if kind == "callOrder" else [x[1] for x in evs if x[0] == "ret"]
    shown = d["shown"]
    need(sorted(shown) == list(range(len(calls))), "shown is a permutation of the calls")
    o = [shown.index(c) for c in want]
    items = [opt(tt(labels[c]), labels[c]) for c in shown]
    q = rf"\begin{{array}}{{c}}{q}\\[6pt]{list_tex(items)}\end{{array}}"
    steps = [step("prog.split", rf"{tt(label(c))} \to " + r",\; ".join(tt(labels[k]) for k in c["kids"]))
             for c in calls if c["kids"]]
    steps.append(result(order_tex(items, o)))
    return q, order(items, o), steps


def expect_vvr(prog, q):
    g = [s[1] for s in prog[:3]]
    init = [s[2] for s in prog[:3]]
    fn, call_ = prog[3], prog[4]
    f, (p, _), (qq, _) = fn[1], fn[2][0], fn[2][1]
    args = call_[2:]
    vv = [run(prog, "val")[3].m[n].v for n in g]
    rv = [run(prog, "ref")[3].m[n].v for n in g]
    cols = [tt(f"{f}({p}, {qq})"), tt(f"{f}(ref {p}, ref {qq})")]
    rows = [mtt(n) for n in g]
    cells = [[{"a": num(vv[i])}, {"a": num(rv[i])}] for i in range(3)]
    text = [str(x) for i in range(3) for x in (vv[i], rv[i])]
    tab = table_tex(cols, rows, cells, text)

    def st(vals):
        return r",\; ".join(f"{mtt(n)} = {vals[i]}" for i, n in enumerate(g))

    steps = [step("prog.copies", r",\; ".join(f"{mtt(n)} = {init[g.index(args[i])]}" for i, n in enumerate([p, qq]))),
             step("prog.valueAfter", st(vv)),
             step("prog.aliases", r",\; ".join(rf"{mtt(n)} \equiv {mtt(args[i])}" for i, n in enumerate([p, qq]))),
             step("prog.refAfter", st(rv)),
             result(tab)]
    return q, table(cols, rows, cells), steps


def expect_types(d, kind):
    decl, exprs = d["decl"], d["exprs"]
    env = {n: t for t, n, _ in decl}
    q0 = code_tex([f"{t} {n} = {lit}" for t, n, lit in decl])
    options = [opt(tt(L.rx(e)), L.rx(e)) for e in exprs]
    types = [type_of(e, env) for e in exprs]
    steps = [step("prog.type", r",\; ".join(derivation(e, env)),
                  {"e": f"({'ABCDEFGH'[i]})" if kind == "typeErrors" else f"{i + 1}."}) for i, e in enumerate(exprs)]
    if kind == "typeErrors":
        ks = [i for i, t in enumerate(types) if t == "error"]
        q = rf"\begin{{array}}{{c}}{q0}\\[6pt]{list_tex(options)}\end{{array}}"
        steps.append(result(multi_tex(options, ks)))
        return q, multi(options, ks), steps
    right = [opt(rf"\mathtt{{{t}}}", t) for t in RIGHT]
    m = [RIGHT.index(t) for t in types]
    q = rf"\begin{{array}}{{c}}{q0}\\[6pt]{numbered(options)}\qquad {list_tex(right)}\end{{array}}"
    steps.append(result(match_tex(options, right, m)))
    return q, match(options, right, m), steps


# ------------------------------------------------------------------ chk: the shown code, run by the line interpreter
def chk(ex):
    d = ex["data"]
    kind = d["kind"]
    f = ex["answer"]["value"]
    if kind in ("typeErrors", "expressionTypes"):
        decl, exprs = d["decl"], d["exprs"]
        types = [L.table_type(e, decl) for e in exprs]
        if kind == "typeErrors":
            ks = f["form"]["ks"]
            need([i for i, t in enumerate(types) if t == "error"] == ks, "type errors (rule table)")
            need(0 < len(ks) < len(exprs), "some but not all are errors")
            texts = [o["text"] for o in f["form"]["options"]]
        else:
            fm = f["form"]
            need(all(fm["right"][fm["map"][i]]["text"] == t for i, t in enumerate(types)), "types (rule table)")
            texts = [o["text"] for o in fm["left"]]
        need(texts == [L.rx(e) for e in exprs] and len(set(texts)) == len(texts), "options distinct and shown")
        return
    src = L.lines(d["prog"])
    r = L.interpret(src)
    if kind in ("precedence", "shortCircuit", "returnValue"):
        need(f == {"value": r["printed"][0]}, "printed value")
    elif kind == "callCount":
        need(f == {"value": len(r["started"])}, "number of calls")
    elif kind in ("blockScope", "functionScope", "arrayAliasing"):
        need(f == {"sequence": r["printed"]}, "printed values")
    elif kind == "valueVsReference":
        ref_src = [L.ref_signature(x) if x.startswith("function ") else x for x in src]
        r2 = L.interpret(ref_src)
        names = [x.split(" ")[1] for x in src if x.startswith("var ")]
        cells = f["form"]["cells"]
        for i, n in enumerate(names):
            need(cells[i][0]["a"]["c"][0] == str(r["glob"][n]) and cells[i][1]["a"]["c"][0] == str(r2["glob"][n]),
                 f"row {n}")
        need(len(cells) == len(names), "one row per global")
    else:
        fm = f["form"]
        want = list(range(len(r["started"]))) if kind == "callOrder" else r["returned"]
        got = [fm["items"][k]["text"] for k in fm["order"]]
        need(got == [r["started"][k] for k in want], "order of calls / returns")
        need(fm["order"] != list(range(len(got))), "not already in the shown order")
