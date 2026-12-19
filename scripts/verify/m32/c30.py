"""C30 optimisation and linear programming: extreme values of quadratics and cubics, two-variable linear programmes,
optimisation word problems (fenced plots, the open box)."""
from fractions import Fraction
from math import isqrt

import sympy as sp
from sympy.calculus.util import maximum, minimum
from sympy.solvers.simplex import lpmax, lpmin

from ._poly import factored_tex, lin_tex, pb, pderiv, peval, poly_tex, subst_tex, trim
from .common import answer_form, need, num, one_value, rat_tex, result, step

CID = "C30"
KINDS = ["opt.derivative", "opt.critical", "opt.minTest", "opt.maxTest", "opt.valueAt", "opt.criticalPoints",
         "opt.candidates", "opt.intersection", "opt.corners", "opt.objectiveValues", "opt.modelWall",
         "opt.modelField", "opt.modelBox", "result"]
LEVEL_KINDS = {1: ("vertex",), 2: ("interval",), 3: ("lpMax",), 4: ("lpMin",), 5: ("fencing", "box")}


def _pt(p):
    return rf"\left({rat_tex(p[0])}, {rat_tex(p[1])}\right)"


def _lp(d):
    """Vertices from the construction: the crossing of the two lines and the binding intercepts."""
    (a1, b1, c1), (a2, b2, c2) = d["cons"]
    det = a1 * b2 - a2 * b1
    need(det != 0 and all(x >= 1 for x in (a1, b1, a2, b2)), "two crossing constraint lines")
    X = (Fraction(c1 * b2 - c2 * b1, det), Fraction(a1 * c2 - a2 * c1, det))
    need(X[0] > 0 and X[1] > 0, "the lines cross in the first quadrant")
    xs, ys = [Fraction(c1, a1), Fraction(c2, a2)], [Fraction(c1, b1), Fraction(c2, b2)]
    if d["kind"] == "lpMax":
        corners = [(Fraction(0), Fraction(0)), (min(xs), Fraction(0)), X, (Fraction(0), min(ys))]
    else:
        corners = [(Fraction(0), max(ys)), X, (max(xs), Fraction(0))]
    return X, corners


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(kind in LEVEL_KINDS[ex["difficulty"]], "level and kind agree")
    if kind == "vertex":
        f = d["f"]
        need(len(f) == 3 and f[2] != 0, "a quadratic")
        c, b, a = f
        F = trim(f)
        xv = Fraction(-b, 2 * a)
        v = peval(F, xv)
        goal = "min" if a > 0 else "max"
        test = step("opt.minTest", f"f''(x) = {2 * a} > 0") if a > 0 else step("opt.maxTest", f"f''(x) = {2 * a} < 0")
        return rf"f(x) = {poly_tex(F)};\quad \{goal}_{{x \in \mathbb{{R}}}} f(x)", num(v), [
            step("opt.derivative", f"f'(x) = {poly_tex(pderiv(F))}"),
            step("opt.critical", rf"f'(x) = 0 \;\Rightarrow\; x = {rat_tex(xv)}"),
            test,
            step("opt.valueAt", f"f({rat_tex(xv)}) = {subst_tex(F, xv)} = {rat_tex(v)}"),
            result(rf"\{goal}_{{x \in \mathbb{{R}}}} f(x) = {rat_tex(v)}")]
    if kind == "interval":
        f, p, q, goal = d["f"], d["p"], d["q"], d["goal"]
        need(len(f) == 4 and f[3] != 0 and p < q and goal in ("max", "min"), "a cubic on [p, q]")
        F = trim(f)
        df = pderiv(F)
        A, B, C = df[2], df[1], df[0]
        disc = B * B - 4 * A * C
        need(disc > 0 and isqrt(int(disc)) ** 2 == disc, "two rational critical points")
        crit = sorted([(-B - isqrt(int(disc))) / (2 * A), (-B + isqrt(int(disc))) / (2 * A)])
        need(all(r.denominator == 1 for r in crit), "integer critical points")
        crit = [int(r) for r in crit]
        inside = [r for r in crit if p < r < q]
        need(inside, "a critical point inside the interval")
        cand = [p] + inside + [q]
        vals = [peval(F, x) for x in cand]
        v = max(vals) if goal == "max" else min(vals)
        dom = rf"\{goal}_{{x \in \left[{p}, {q}\right]}} f(x)"
        return rf"f(x) = {poly_tex(F)};\quad {dom}", num(v), [
            step("opt.derivative", f"f'(x) = {poly_tex(df)} = {factored_tex(A, crit)}"),
            step("opt.criticalPoints", rf"f'(x) = 0 \;\Rightarrow\; " + r",\; ".join(f"x = {r}" for r in crit)),
            step("opt.candidates", r",\quad ".join(f"f({x}) = {rat_tex(y)}" for x, y in zip(cand, vals)),
                 {"a": p, "b": q}),
            result(f"{dom} = {rat_tex(v)}")]
    if kind in ("lpMax", "lpMin"):
        P, Q = d["obj"]
        need(P >= 1 and Q >= 1, "positive objective coefficients")
        X, corners = _lp(d)
        zs = [P * x + Q * y for x, y in corners]
        v = max(zs) if kind == "lpMax" else min(zs)
        rel, g = (r"\le", "max") if kind == "lpMax" else (r"\ge", "min")
        cons = r",\; ".join(f"{lin_tex(a, b)} {rel} {c}" for a, b, c in d["cons"])
        q = rf"\{g}\; z = {lin_tex(P, Q)};\quad {cons},\; x \ge 0,\; y \ge 0"
        rows = r" \\ ".join(f"{lin_tex(a, b)} = {c}" for a, b, c in d["cons"])
        return q, num(v), [
            step("opt.intersection", rf"\begin{{cases}} {rows} \end{{cases}} \;\Rightarrow\; \left(x, y\right) = {_pt(X)}"),
            step("opt.corners", r",\; ".join(_pt(c) for c in corners)),
            step("opt.objectiveValues", r",\quad ".join(f"z{_pt(c)} = {rat_tex(z)}" for c, z in zip(corners, zs))),
            result(rf"z_{{\{g}}} = {rat_tex(v)}")]
    if kind == "fencing":
        L, n, wall = d["L"], d["n"], d["wall"]
        need(isinstance(wall, bool) and 1 <= n <= 4 and L >= 1, "fencing data")
        m = n + 1
        A = trim([0, L, -m]) if wall else trim([0, Fraction(L, 2), Fraction(-m, 2)])
        dA = pderiv(A)
        xs = Fraction(L, 2 * m)
        v = peval(A, xs)
        if wall:
            model = step("opt.modelWall", rf"{m}x + y = {L} \;\Rightarrow\; A(x) = x\left({L} - {m}x\right) = {poly_tex(A)}")
        else:
            model = step("opt.modelField",
                         rf"{m}x + 2y = {L} \;\Rightarrow\; A(x) = \frac{{1}}{{2}}x\left({L} - {m}x\right) = {poly_tex(A)}")
        return rf"L = {L},\quad n = {n}", num(v), [
            model,
            step("opt.derivative", f"A'(x) = {poly_tex(dA)}"),
            step("opt.critical", rf"A'(x) = 0 \;\Rightarrow\; x = {rat_tex(xs)}"),
            step("opt.maxTest", f"A''(x) = {rat_tex(pderiv(dA)[0])} < 0"),
            step("opt.valueAt", f"A({rat_tex(xs)}) = {subst_tex(A, xs)} = {rat_tex(v)}"),
            result(rf"A_{{\max}} = {rat_tex(v)}")]
    need(kind == "box", f"kind {kind}")
    a, b = d["a"], d["b"]
    need(2 <= b <= a, "sides a >= b >= 2")
    D = a * a - a * b + b * b
    r = isqrt(D)
    need(r * r == D, "a rational best cut")
    x1, x2 = Fraction(a + b - r, 6), Fraction(a + b + r, 6)
    V = [Fraction(0), Fraction(a * b), Fraction(-2 * (a + b)), Fraction(4)]
    v = peval(V, x1)
    need(v == x1 * (a - 2 * x1) * (b - 2 * x1), "V in factored form")
    half = Fraction(b, 2)
    return rf"a = {a},\quad b = {b}", num(v), [
        step("opt.modelBox",
             rf"V(x) = x\left({a} - 2x\right)\left({b} - 2x\right) = {poly_tex(V)},\quad 0 < x < {rat_tex(half)}"),
        step("opt.derivative", f"V'(x) = {poly_tex(pderiv(V))}"),
        step("opt.critical",
             rf"V'(x) = 0 \;\Rightarrow\; x \in \left\{{{rat_tex(x1)}, {rat_tex(x2)}\right\}};\quad 0 < x < {rat_tex(half)} \;\Rightarrow\; x = {rat_tex(x1)}"),
        step("opt.maxTest", f"V''({rat_tex(x1)}) = {rat_tex(peval(pderiv(pderiv(V)), x1))} < 0"),
        step("opt.valueAt", rf"V({rat_tex(x1)}) = {rat_tex(x1)}\cdot {pb(a - 2 * x1)}\cdot {pb(b - 2 * x1)} = {rat_tex(v)}"),
        result(rf"V_{{\max}} = {rat_tex(v)}")]


def chk(ex):
    """SymPy's calculus maximum/minimum on the domain, and its simplex solver for the linear programmes."""
    d = ex["data"]
    x, y = sp.symbols("x y", real=True)
    k = d["kind"]
    if k == "vertex":
        f = sum(sp.Integer(c) * x ** i for i, c in enumerate(d["f"]))
        exp = (minimum if d["f"][2] > 0 else maximum)(f, x, sp.S.Reals)
    elif k == "interval":
        f = sum(sp.Integer(c) * x ** i for i, c in enumerate(d["f"]))
        exp = (maximum if d["goal"] == "max" else minimum)(f, x, sp.Interval(d["p"], d["q"]))
    elif k in ("lpMax", "lpMin"):
        z = d["obj"][0] * x + d["obj"][1] * y
        rel = (lambda e, c: e <= c) if k == "lpMax" else (lambda e, c: e >= c)  # noqa: E731
        cons = [rel(a * x + b * y, c) for a, b, c in d["cons"]] + [x >= 0, y >= 0]
        exp = (lpmax if k == "lpMax" else lpmin)(z, cons)[0]
    elif k == "fencing":
        L, m = d["L"], d["n"] + 1
        # y from the fence used: (n + 1)x + y = L (wall) or (n + 1)x + 2y = L (all around)
        yv = (L - m * x) if d["wall"] else (L - m * x) / 2
        exp = maximum(x * yv, x, sp.Interval.open(0, sp.Rational(L, m)))
    else:
        a, b = d["a"], d["b"]
        exp = maximum(x * (a - 2 * x) * (b - 2 * x), x, sp.Interval.open(0, sp.Rational(b, 2)))
    got = one_value(ex)
    assert answer_form(ex)["t"] == "num" and got.is_Rational and sp.Rational(exp) == got, f"{got} != {exp}"
