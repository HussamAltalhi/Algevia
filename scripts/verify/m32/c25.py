"""C25 exponents and logarithms: rational powers, exact logarithms, exponential equations, log laws, log equations."""
from fractions import Fraction

import sympy as sp

from .common import R, need, num, one_value, rat_tex, result, step

CID = "C25"
KINDS = ["expo.rootRule", "expo.root", "expo.raise", "expo.powersOf", "expo.logDef", "expo.compare",
         "expo.rewrite", "expo.equate", "expo.expand", "expo.collect", "expo.powerLaw", "expo.combine",
         "expo.simplify", "expo.domain", "expo.productLaw", "expo.toExponential", "expo.quadratic", "expo.factor",
         "expo.reject", "result"]
LEVEL_KIND = {1: "ratPower", 2: "exactLog", 3: "expEquation", 4: "logLaws", 5: "logEquation"}
KEYS = {"ratPower": {"bn", "bd", "en", "ed"}, "exactLog": {"c", "cd", "m", "n"},
        "expEquation": {"c", "m1", "a1", "b1", "m2", "a2", "b2"}, "logLaws": {"base", "e", "x", "y", "z", "k"},
        "logEquation": {"base", "k", "s", "t"}}


def lin(a, b, v="x"):
    head = "" if a == 0 else v if a == 1 else f"-{v}" if a == -1 else f"{a}{v}"
    if head == "":
        return f"{b}"
    return head if b == 0 else f"{head} {'-' if b < 0 else '+'} {abs(b)}"


def coef(m):
    return "" if m == 1 else "-" if m == -1 else f"{m}"


def pb(r):
    r = Fraction(r)
    return rat_tex(r) if r.denominator == 1 and r >= 0 else rf"\left({rat_tex(r)}\right)"


def root_tex(q, inner):
    return rf"\sqrt{{{inner}}}" if q == 2 else rf"\sqrt[{q}]{{{inner}}}"


def mul_lin(m, L):
    return L if m == 1 else f"-({L})" if m == -1 else f"{m}({L})"


def fac(s):
    return "x" if s == 0 else f"({lin(1, s)})"


def prod(u, v):
    return fac(v) + fac(u) if v == 0 and u != 0 else fac(u) + fac(v)


def quad_tex(B, C):
    out = "x^{2}"
    if B != 0:
        out += f" {'-' if B < 0 else '+'} {'' if abs(B) == 1 else abs(B)}x"
    if C != 0:
        out += f" {'-' if C < 0 else '+'} {abs(C)}"
    return out


def log_b(b):
    return rf"\log_{{{b}}}"


def iroot(n, q):
    r = round(n ** (1 / q))
    for c in (r - 1, r, r + 1):
        if c >= 0 and c ** q == n:
            return c
    raise AssertionError(f"{n} is not a perfect {q}-th power")


def question(d):
    k = d["kind"]
    if k == "ratPower":
        return f"{pb(Fraction(d['bn'], d['bd']))}^{{{rat_tex(Fraction(d['en'], d['ed']))}}}"
    if k == "exactLog":
        cr = Fraction(d["c"], d["cd"])
        return f"{log_b(rat_tex(cr ** d['m']))} {rat_tex(cr ** d['n'])}"
    if k == "expEquation":
        c = d["c"]
        return (f"{pb(Fraction(c) ** d['m1'])}^{{{lin(d['a1'], d['b1'])}}} = "
                f"{pb(Fraction(c) ** d['m2'])}^{{{lin(d['a2'], d['b2'])}}}")
    if k == "logLaws":
        L = log_b(d["base"])
        return f"{d['e'] if d['e'] > 1 else ''}{L} {d['x']} + {L} {d['y']} - {L} {d['z']}"
    L = log_b(d["base"])
    return f"{L} {fac(d['s'])} + {L} {fac(d['t'])} = {d['k']}"


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    need(set(d) == KEYS[kind] | {"kind"}, "data fields")
    q = question(d)
    if kind == "ratPower":
        base = Fraction(d["bn"], d["bd"])
        p, qq = d["en"], d["ed"]
        need(qq >= 2 and p != 0 and Fraction(p, qq).denominator == qq, "exponent p/q in lowest terms")
        r = Fraction(iroot(base.numerator, qq), iroot(base.denominator, qq))
        v = r ** p
        root = root_tex(qq, rat_tex(base))
        raise_ = (f"{pb(r)}^{{{p}}} = {rat_tex(v)}" if p > 0 else
                  rf"{pb(r)}^{{{p}}} = \frac{{1}}{{{pb(r)}^{{{-p}}}}} = {rat_tex(v)}")
        return q, num(v), [step("expo.rootRule", rf"{q} = \left({root}\right)^{{{p}}}"),
                           step("expo.root", f"{root} = {rat_tex(r)}"),
                           step("expo.raise", raise_),
                           result(f"{q} = {rat_tex(v)}")]
    if kind == "exactLog":
        m, n = d["m"], d["n"]
        cr = Fraction(d["c"], d["cd"])
        need(cr > 0 and cr != 1 and m != 0 and n != 0 and m != n, "a proper exact logarithm")
        c = pb(cr)
        b, x = cr ** m, cr ** n
        v = Fraction(n, m)
        return q, num(v), [
            step("expo.powersOf", rf"{rat_tex(b)} = {c}^{{{m}}},\quad {rat_tex(x)} = {c}^{{{n}}}"),
            step("expo.logDef", rf"{q} = y \iff {pb(b)}^{{y}} = {rat_tex(x)} \iff {c}^{{{coef(m)}y}} = {c}^{{{n}}}"),
            step("expo.compare", f"{coef(m)}y = {n}"),
            result(f"{q} = {rat_tex(v)}")]
    if kind == "expEquation":
        c, m1, a1, b1, m2, a2, b2 = (d[key] for key in ("c", "m1", "a1", "b1", "m2", "a2", "b2"))
        L1, L2 = mul_lin(m1, lin(a1, b1)), mul_lin(m2, lin(a2, b2))
        A, B = m1 * a1 - m2 * a2, m2 * b2 - m1 * b1
        need(A != 0 and m1 != m2, "one solution")
        v = Fraction(B, A)
        return q, num(v), [
            step("expo.powersOf",
                 rf"{rat_tex(Fraction(c) ** m1)} = {c}^{{{m1}}},\quad {rat_tex(Fraction(c) ** m2)} = {c}^{{{m2}}}"),
            step("expo.rewrite", f"{c}^{{{L1}}} = {c}^{{{L2}}}"),
            step("expo.equate", f"{L1} = {L2}"),
            step("expo.expand", f"{lin(m1 * a1, m1 * b1)} = {lin(m2 * a2, m2 * b2)}"),
            step("expo.collect", f"{lin(A, 0)} = {B}"),
            result(f"x = {rat_tex(v)}")]
    if kind == "logLaws":
        base, e, x, y, z, k = (d[key] for key in ("base", "e", "x", "y", "z", "k"))
        X = x ** e
        T = Fraction(X * y, z)
        need(T == Fraction(base) ** k, "the argument is a power of the base")
        L = log_b(base)
        steps = []
        if e > 1:
            steps.append(step("expo.powerLaw", f"{e}{L} {x} = {L} {x}^{{{e}}} = {L} {X}"))
        steps += [step("expo.combine", rf"{L} {X} + {L} {y} - {L} {z} = {L} \frac{{{X} \cdot {y}}}{{{z}}}"),
                  step("expo.simplify", rf"\frac{{{X} \cdot {y}}}{{{z}}} = {rat_tex(T)} = {base}^{{{k}}}"),
                  result(f"{L} {base}^{{{k}}} = {k}")]
        return q, num(k), steps
    need(kind == "logEquation", f"kind {kind}")
    base, k, s, t = d["base"], d["k"], d["s"], d["t"]
    N = base ** k
    need(s < t, "arguments in order")
    # (x + s)(x + t) = N: x² + (s + t)x + st − N = 0, roots by the discriminant
    B, C = s + t, s * t - N
    disc = B * B - 4 * C
    w = iroot(disc, 2)
    r, r2 = Fraction(-B + w, 2), Fraction(-B - w, 2)
    need(r.denominator == 1 and r2.denominator == 1, "integer roots")
    r, r2 = int(r), int(r2)
    need(r + s > 0 and r + t > 0 and (r2 + s <= 0 or r2 + t <= 0), "exactly one root in the domain")
    L = log_b(base)
    return q, num(r), [
        step("expo.domain", rf"{lin(1, s)} > 0,\; {lin(1, t)} > 0 \;\Rightarrow\; x > {-s}"),
        step("expo.productLaw", rf"{L}\left({prod(s, t)}\right) = {k}"),
        step("expo.toExponential", f"{prod(s, t)} = {base}^{{{k}}} = {N}"),
        step("expo.quadratic", f"{quad_tex(B, C)} = 0"),
        step("expo.factor", rf"{prod(-r2, -r)} = 0 \;\Rightarrow\; x = {r2},\; x = {r}"),
        step("expo.reject", f"{r2} < 0" if s == 0 else f"{r2} {'-' if s < 0 else '+'} {abs(s)} = {r2 + s} < 0",
             {"x": r2}),
        result(f"x = {r}")]


def _close(expr, target):
    assert abs(sp.N(expr - target, 50)) < sp.Float("1e-40", 50), f"{sp.N(expr, 30)} != {target}"


def chk(ex):
    """SymPy: exact rational powers, solveset, polynomial roots filtered by the domain, 50-digit logarithms."""
    d = ex["data"]
    k = d["kind"]
    got = one_value(ex)
    assert got.is_Rational
    x = sp.Symbol("x", real=True)
    if k == "ratPower":
        assert sp.Rational(d["bn"], d["bd"]) ** sp.Rational(d["en"], d["ed"]) == got
    elif k == "exactLog":
        cr = sp.Rational(d["c"], d["cd"])
        b, X = cr ** d["m"], cr ** d["n"]
        assert b ** got == X, "b^answer = x"
        _close(sp.log(X) / sp.log(b), got)
    elif k == "expEquation":
        # take natural logarithms of both (positive) sides: (a1 x + b1) ln B1 = (a2 x + b2) ln B2
        c = sp.Integer(d["c"])
        B1, B2 = c ** d["m1"], c ** d["m2"]
        eq = (d["a1"] * x + d["b1"]) * sp.log(B1) - (d["a2"] * x + d["b2"]) * sp.log(B2)
        sols = sp.solve(eq, x)
        assert len(sols) == 1, f"solve {sols}"
        # SymPy may leave a quotient of logarithms of powers of c: expand and simplify it exactly
        assert sp.simplify(sp.expand_log(sols[0], force=True) - got) == 0, f"solve {sols}"
        assert B1 ** (d["a1"] * got + d["b1"]) == B2 ** (d["a2"] * got + d["b2"]), "substitution"
    elif k == "logLaws":
        b = sp.Integer(d["base"])
        assert b ** got == sp.Integer(d["x"]) ** d["e"] * sp.Rational(d["y"], d["z"])
        _close((d["e"] * sp.log(d["x"]) + sp.log(d["y"]) - sp.log(d["z"])) / sp.log(b), got)
    else:
        b, s, t = sp.Integer(d["base"]), d["s"], d["t"]
        cands = sp.solveset((x + s) * (x + t) - b ** d["k"], x, sp.S.Reals)
        ok = [r for r in cands if r + s > 0 and r + t > 0]
        assert ok == [got], f"{cands} → {ok}"
        _close((sp.log(got + s) + sp.log(got + t)) / sp.log(b), d["k"])
    assert R(Fraction(int(got.p), int(got.q))) == got
