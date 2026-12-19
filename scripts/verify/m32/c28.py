"""C28 integral calculus: definite integrals of polynomials, area between a parabola and a line, substitution,
average value."""
from fractions import Fraction

import sympy as sp

from ._poly import coef_tex, factored_tex, peval, pint, pn, poly_tex, pscale, psub, trim
from .common import answer_form, need, num, one_value, rat_tex, result, step

CID = "C28"
KINDS = ["integ.antiderivative", "integ.values", "integ.intersections", "integ.difference", "integ.substitution",
         "integ.newLimits", "integ.transformed", "integ.integralValue", "result"]
LEVEL_KIND = {1: "definite", 2: "cubic", 3: "area", 4: "substitution", 5: "average"}


def _ints(xs, lo, hi):
    need(isinstance(xs, list) and lo <= len(xs) <= hi and all(isinstance(c, int) for c in xs), "integer coefficients")
    return xs


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    if kind == "substitution":
        a, b, k, c, n = d["a"], d["b"], d["k"], d["c"], d["n"]
        need(a < b and a != -b and k != 0 and n in (2, 3), "substitution data")
        Ua, Ub = a * a + c, b * b + c
        F = [Fraction(0)] * (n + 1) + [Fraction(k, 2 * (n + 1))]
        Fb, Fa = peval(F, Ub), peval(F, Ua)
        v = Fb - Fa
        need(v != 0, "a nonzero integral")
        uT, kx = poly_tex([c, 0, 1]), poly_tex(trim([0, k]))
        lhs = rf"\int_{{{a}}}^{{{b}}} {kx}\left({uT}\right)^{{{n}}}\,dx"
        return lhs, num(v), [
            step("integ.substitution", rf"u = {uT},\quad du = 2x\,dx"),
            step("integ.newLimits", rf"u({a}) = {Ua},\quad u({b}) = {Ub}"),
            step("integ.transformed", rf"{lhs} = {coef_tex(Fraction(k, 2))}\int_{{{Ua}}}^{{{Ub}}} u^{{{n}}}\,du"),
            step("integ.antiderivative", f"F(u) = {poly_tex(F, 'u')}"),
            step("integ.values", rf"F({Ub}) = {rat_tex(Fb)},\quad F({Ua}) = {rat_tex(Fa)}"),
            result(f"F({Ub}) - F({Ua}) = {rat_tex(Fb)} - {pn(Fa)} = {rat_tex(v)}")]
    if kind == "area":
        f, g = _ints(d["f"], 3, 3), _ints(d["g"], 2, 2)
        a, b = d["x1"], d["x2"]
        need(a < b, "x1 < x2")
        D = psub(trim(f), trim(g))
        need(len(D) == 3 and peval(D, a) == 0 and peval(D, b) == 0, "f - g is quadratic with roots x1, x2")
        h, top = (D, "f(x) - g(x)") if D[2] < 0 else (pscale(D, -1), "g(x) - f(x)")
        q = f"f(x) = {poly_tex(trim(f))},\\quad g(x) = {poly_tex(trim(g))}"
    else:
        need(kind in ("definite", "cubic", "average"), f"kind {kind}")
        f = _ints(d["f"], 3, 4)
        need(f[-1] != 0 and (len(f) == 3 if kind == "definite" else len(f) == 4 if kind == "cubic" else True),
             "degree")
        a, b = d["a"], d["b"]
        need(a < b, "a < b")
        h = trim(f)
        if kind == "average":
            q = rf"f(x) = {poly_tex(h)},\quad \left[{a}, {b}\right]"
        else:
            q = rf"f(x) = {poly_tex(h)};\quad \int_{{{a}}}^{{{b}}} f(x)\,dx"
    F = pint(h)
    Fb, Fa = peval(F, b), peval(F, a)
    I = Fb - Fa
    anti = step("integ.antiderivative", f"F(x) = {poly_tex(F)}")
    vals = step("integ.values", rf"F({b}) = {rat_tex(Fb)},\quad F({a}) = {rat_tex(Fa)}")
    diff = f"F({b}) - F({a}) = {rat_tex(Fb)} - {pn(Fa)}"
    if kind == "area":
        need(I > 0, "a positive area")
        return q, num(I), [
            step("integ.intersections",
                 rf"f(x) - g(x) = {poly_tex(D)} = {factored_tex(D[2], [a, b])} = 0 \;\Rightarrow\; x_{{1}} = {a},\; x_{{2}} = {b}"),
            step("integ.difference", f"{top} = {poly_tex(h)}"),
            anti, vals,
            result(rf"A = \int_{{{a}}}^{{{b}}} \left({top}\right)dx = {diff} = {rat_tex(I)}")]
    if kind == "average":
        v = I / (b - a)
        need(v != 0, "a nonzero average")
        return q, num(v), [
            anti, vals,
            step("integ.integralValue", rf"\int_{{{a}}}^{{{b}}} f(x)\,dx = {diff} = {rat_tex(I)}"),
            result(rf"\bar{{f}} = \frac{{1}}{{b - a}}\int_{{a}}^{{b}} f(x)\,dx = \frac{{1}}{{{b - a}}}\cdot {pn(I)} = {rat_tex(v)}")]
    need(I != 0, "a nonzero integral")
    return q, num(I), [anti, vals, result(rf"\int_{{{a}}}^{{{b}}} f(x)\,dx = {diff} = {rat_tex(I)}")]


def chk(ex):
    """SymPy integrates the integrand as given (area: |f - g| between the roots SymPy finds)."""
    d = ex["data"]
    x = sp.Symbol("x")
    P = lambda cs: sum(sp.Integer(c) * x ** k for k, c in enumerate(cs))  # noqa: E731
    k = d["kind"]
    if k == "substitution":
        exp = sp.integrate(d["k"] * x * (x ** 2 + d["c"]) ** d["n"], (x, d["a"], d["b"]))
    elif k == "area":
        diff = P(d["f"]) - P(d["g"])
        roots = sorted(sp.solve(sp.Eq(diff, 0), x))
        assert roots == [d["x1"], d["x2"]], f"intersections {roots}"
        # f - g keeps one sign between its roots: integrate (upper - lower), the sign read at the midpoint
        sign = sp.sign(diff.subs(x, (roots[0] + roots[1]) / 2))
        exp = sp.integrate(sign * diff, (x, roots[0], roots[1]))
        assert exp > 0
    else:
        exp = sp.integrate(P(d["f"]), (x, d["a"], d["b"]))
        if k == "average":
            exp = exp / (d["b"] - d["a"])
    got = one_value(ex)
    assert answer_form(ex)["t"] == "num" and got.is_Rational and exp.is_Rational and got == exp, f"{got} != {exp}"
