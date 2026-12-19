"""C34 set operations: A ∪ B / A ∩ B, A ∖ B / A △ B, complements in U, set-builder sets, three-set expressions.

Expressions are ASTs in `data` ({"s": "A"} / {"op": "comp", "a": …} / {"op": "union"|"inter"|"diff"|"sym", "a", "b"});
a binary operand is written in parentheses, as in setops.ts.
"""
import sympy as sp
from sympy import Complement, FiniteSet, Intersection, SymmetricDifference, Union

from .common import answer_form, form_values, need, result, set_form, step

CID = "C34"
KINDS = ["setop.notInA", "setop.membership", "setop.eval", "setop.complement", "setop.condition", "result"]
LEVEL_KIND = {1: "unionIntersection", 2: "differenceSymmetric", 3: "complement", 4: "setBuilder", 5: "threeSets"}
OP_TEX = {"union": r"\cup", "inter": r"\cap", "diff": r"\setminus", "sym": r"\triangle"}


def is_leaf(e):
    return "s" in e


def is_bin(e):
    return not is_leaf(e) and e["op"] != "comp"


def side(e):
    return f"({tex(e)})" if is_bin(e) else tex(e)


def tex(e):
    if is_leaf(e):
        return e["s"]
    if e["op"] == "comp":
        return f"{e['a']['s']}'" if is_leaf(e["a"]) else f"({tex(e['a'])})'"
    return f"{side(e['a'])} {OP_TEX[e['op']]} {side(e['b'])}"


def set_tex(xs):
    return r"\{" + ", ".join(map(str, xs)) + r"\}" if xs else r"\varnothing"


def u_tex(u):
    return rf"U = \{{1, 2, \dots, {u}\}}"


def ev(e, S, u):
    if is_leaf(e):
        return list(S[e["s"]])
    if e["op"] == "comp":
        x = set(ev(e["a"], S, u))
        return [y for y in range(1, u + 1) if y not in x]
    a, b = ev(e["a"], S, u), ev(e["b"], S, u)
    A, B = set(a), set(b)
    return sorted({"union": A | B, "inter": A & B, "diff": A - B, "sym": A ^ B}[e["op"]])


def is_prime(x):
    return x >= 2 and all(x % d for d in range(2, int(x ** 0.5) + 1))


def atom_tex(a):
    t = a["t"]
    if t == "div":
        return rf"{a['k']} \mid x"
    if t == "ndiv":
        return rf"{a['k']} \nmid x"
    if t == "gt":
        return f"x > {a['k']}"
    if t == "lt":
        return f"x < {a['k']}"
    if t == "prime":
        return r"x \in \mathbb{P}"
    need(t == "mod" and 0 < a["r"] < a["k"], "a residue")
    return rf"x \equiv {a['r']} \pmod{{{a['k']}}}"


def holds(a, x):
    t, k = a["t"], a.get("k", 1)
    return {"div": x % k == 0, "ndiv": x % k != 0, "gt": x > k, "lt": x < k, "prime": is_prime(x),
            "mod": x % k == a.get("r")}[t]


def atom_set(a, u):
    return [x for x in range(1, u + 1) if holds(a, x)]


def letters_in(e, acc=None):
    acc = set() if acc is None else acc
    if is_leaf(e):
        acc.add(e["s"])
    else:
        letters_in(e["a"], acc)
        if is_bin(e):
            letters_in(e["b"], acc)
    return acc


def check_set(xs, u=None):
    need(xs == sorted(set(xs)) and len(xs) >= 1 and all(isinstance(x, int) and x >= 1 for x in xs), "a listed set")
    need(u is None or xs[-1] <= u, "inside U")


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    if kind == "setBuilder":
        u, c = d["u"], d["cond"]
        sa, sb = atom_set(c["a"], u), atom_set(c["b"], u)
        v = sorted(set(sa) & set(sb)) if c["op"] == "and" else sorted(set(sa) | set(sb))
        need(1 <= len(v) <= 12 and v != sa and v != sb, "both conditions matter")
        conn = r"\land" if c["op"] == "and" else r"\lor"
        q = rf"\begin{{array}}{{l}} {u_tex(u)} \\ S = \{{x \in U : {atom_tex(c['a'])} {conn} {atom_tex(c['b'])}\}} \end{{array}}"
        cap = r"\cap" if c["op"] == "and" else r"\cup"
        return q, set_form(v), [
            step("setop.condition", rf"\{{x \in U : {atom_tex(c['a'])}\}} = {set_tex(sa)}"),
            step("setop.condition", rf"\{{x \in U : {atom_tex(c['b'])}\}} = {set_tex(sb)}"),
            result(f"S = {set_tex(sa)} {cap} {set_tex(sb)} = {set_tex(v)}")]
    u = d.get("u")
    S = {k: d[k] for k in "ABC" if k in d}
    for xs in S.values():
        check_set(xs, u)
    e = d["expr"]
    need(letters_in(e) == set(S), "the expression uses every given set")
    v = ev(e, S, u or 0)
    need(1 <= len(v) <= 12 and (u is None or len(v) < u), "a non-empty answer of at most 12 elements")
    named = r",\; ".join(f"{k} = {set_tex(S[k])}" for k in "ABC" if k in S)
    ask = rf"{tex(e)} = \;?"
    if kind in ("unionIntersection", "differenceSymmetric"):
        need(u is None and set(S) == {"A", "B"} and e["a"] == {"s": "A"} and e["b"] == {"s": "B"}, "A op B")
        need(e["op"] in (("union", "inter") if kind == "unionIntersection" else ("diff", "sym")), "operation")
        q = rf"{named};\quad {ask}"
        A, B = S["A"], S["B"]
        if e["op"] == "union":
            return q, set_form(v), [step("setop.notInA", rf"B \setminus A = {set_tex([x for x in B if x not in A])}"),
                                    result(rf"A \cup B = A \cup (B \setminus A) = {set_tex(v)}")]
        if e["op"] == "sym":
            return q, set_form(v), [
                step("setop.eval", rf"A \setminus B = {set_tex([x for x in A if x not in B])}"),
                step("setop.eval", rf"B \setminus A = {set_tex([x for x in B if x not in A])}"),
                result(rf"A \triangle B = (A \setminus B) \cup (B \setminus A) = {set_tex(v)}")]
        memb = r",\; ".join(rf"{x} {r'\in' if x in B else r'\notin'} B" for x in A)
        return q, set_form(v), [step("setop.membership", memb), result(f"{tex(e)} = {set_tex(v)}")]
    need(u is not None, "a universal set")
    q = rf"\begin{{array}}{{l}} {u_tex(u)} \\ {named} \\ {ask} \end{{array}}"
    steps, seen = [], set()

    def sub(c):
        return c["s"] if is_leaf(c) else set_tex(ev(c, S, u))

    def walk(g, root):
        if is_leaf(g):
            return
        walk(g["a"], False)
        if is_bin(g):
            walk(g["b"], False)
        t = tex(g)
        if not root and t in seen:
            return
        seen.add(t)
        val = set_tex(ev(g, S, u))
        k = "result" if root else "setop.complement" if g["op"] == "comp" else "setop.eval"
        if g["op"] == "comp":
            steps.append(step(k, rf"{t} = U \setminus {side(g['a'])} = {val}"))
        elif is_leaf(g["a"]) and is_leaf(g["b"]):
            steps.append(step(k, f"{t} = {val}"))
        else:
            steps.append(step(k, f"{t} = {sub(g['a'])} {OP_TEX[g['op']]} {sub(g['b'])} = {val}"))
    walk(e, True)
    return q, set_form(v), steps


def to_sympy(e, S, U):
    if is_leaf(e):
        return S[e["s"]]
    if e["op"] == "comp":
        return Complement(U, to_sympy(e["a"], S, U))
    a, b = to_sympy(e["a"], S, U), to_sympy(e["b"], S, U)
    return {"union": Union, "inter": Intersection, "diff": Complement, "sym": SymmetricDifference}[e["op"]](a, b)


def chk(ex):
    """SymPy FiniteSet algebra (and sympy.isprime with brute force for set-builder sets), not the steps' lists."""
    d = ex["data"]
    f = answer_form(ex)
    assert f["t"] == "set"
    got = [int(x) for x in form_values(f)]
    assert got == sorted(set(got)) and 1 <= len(got) <= 12
    if d["kind"] == "setBuilder":
        c = d["cond"]

        def ok(a, x):
            t, k = a["t"], a.get("k", 1)
            if t == "prime":
                return sp.isprime(x)
            if t in ("div", "ndiv"):
                return (sp.Mod(x, k) == 0) == (t == "div")
            if t == "gt":
                return sp.Integer(x) > k
            if t == "lt":
                return sp.Integer(x) < k
            return sp.Mod(x, k) == a["r"]
        pick = all if c["op"] == "and" else any
        exp = FiniteSet(*[x for x in range(1, d["u"] + 1) if pick([ok(c["a"], x), ok(c["b"], x)])])
    else:
        S = {k: FiniteSet(*d[k]) for k in "ABC" if k in d}
        U = FiniteSet(*range(1, d["u"] + 1)) if "u" in d else Union(*S.values())
        exp = to_sympy(d["expr"], S, U)
    assert exp == FiniteSet(*got), f"{got} != {exp}"
