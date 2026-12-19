"""C27 differential calculus: f'(x0) by the power, product, quotient and chain rules; the tangent line to a cubic."""
from fractions import Fraction

import sympy as sp

from ._poly import pb, pderiv, peval, pn, poly_tex, shift_tex, subst_tex, trim
from .common import answer_form, form_values, need, num, rat_tex, result, step, tuple_form

CID = "C27"
KINDS = ["diff.derivative", "diff.factors", "diff.factorDerivs", "diff.valuesAt", "diff.quotientRule", "diff.inner",
         "diff.chainRule", "diff.slope", "diff.pointValue", "diff.tangentLine", "result"]
LEVEL_KIND = {1: "poly", 2: "product", 3: "quotient", 4: "chain", 5: "tangent"}


def _ints(xs, n):
    need(isinstance(xs, list) and len(xs) == n and all(isinstance(c, int) for c in xs), "integer coefficients")
    need(xs[-1] != 0, "the leading coefficient is not zero")
    return trim(xs)


def _scaled(k, inner):
    return f"{'' if k == 1 else '-' if k == -1 else k}" + rf"\left({inner}\right)"


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    x0 = d["x0"]
    need(isinstance(x0, int), "an integer point")
    at = rf",\quad x_{{0}} = {x0}"
    if kind in ("poly", "tangent"):
        f = _ints(d["f"], len(d["f"]))
        need(2 <= len(f) - 1 <= 4 if kind == "poly" else len(f) == 4, "degree")
        df = pderiv(f)
        m = peval(df, x0)
        q = f"f(x) = {poly_tex(f)}{at}"
        first = step("diff.derivative", f"f'(x) = {poly_tex(df)}")
        if kind == "poly":
            need(m != 0, "a nonzero derivative")
            return q, num(m), [first, result(f"f'({x0}) = {subst_tex(df, x0)} = {rat_tex(m)}")]
        y0 = peval(f, x0)
        k = y0 - m * x0
        if x0 == 0:
            rhs = poly_tex([0, m])
        elif m == 0:
            rhs = "0"
        else:
            rhs = ("" if m == 1 else "-" if m == -1 else rat_tex(m)) + rf"\left({shift_tex('x', x0)}\right)"
        return q, tuple_form([m, k]), [
            first,
            step("diff.slope", f"m = f'({x0}) = {subst_tex(df, x0)} = {rat_tex(m)}"),
            step("diff.pointValue", f"f({x0}) = {subst_tex(f, x0)} = {rat_tex(y0)}"),
            step("diff.tangentLine", f"{shift_tex('y', y0)} = {rhs}"),
            result(f"y = {poly_tex([k, m])}")]
    if kind == "product":
        u, w = _ints(d["u"], 2), _ints(d["v"], 3)
        U, U1, V, V1 = peval(u, x0), peval(pderiv(u), x0), peval(w, x0), peval(pderiv(w), x0)
        v = U1 * V + U * V1
        need(v != 0, "a nonzero derivative")
        q = rf"f(x) = \left({poly_tex(u)}\right)\left({poly_tex(w)}\right){at}"
        return q, num(v), [
            step("diff.factors", rf"u(x) = {poly_tex(u)},\quad v(x) = {poly_tex(w)}"),
            step("diff.factorDerivs", rf"u'(x) = {poly_tex(pderiv(u))},\quad v'(x) = {poly_tex(pderiv(w))}"),
            step("diff.valuesAt", rf"u({x0}) = {rat_tex(U)},\quad u'({x0}) = {rat_tex(U1)},\quad v({x0}) = {rat_tex(V)},\quad v'({x0}) = {rat_tex(V1)}",
                 {"x": x0}),
            result(rf"f'({x0}) = u'({x0})v({x0}) + u({x0})v'({x0}) = {pn(U1)}\cdot {pn(V)} + {pn(U)}\cdot {pn(V1)} = {rat_tex(v)}")]
    if kind == "quotient":
        u, w = _ints(d["u"], 2), _ints(d["v"], 2)
        b, a, dd, c = d["u"][0], d["u"][1], d["v"][0], d["v"][1]
        K = a * dd - b * c
        V = c * x0 + dd
        need(K != 0 and V != 0, "not constant, no pole at x0")
        v = Fraction(K, V * V)
        uT, vT = poly_tex(u), poly_tex(w)
        second = f" - {_scaled(c, uT)}" if c > 0 else f" + {_scaled(-c, uT)}"
        q = rf"f(x) = \frac{{{uT}}}{{{vT}}}{at}"
        return q, num(v), [
            step("diff.factors", rf"u(x) = {uT},\quad v(x) = {vT}"),
            step("diff.factorDerivs", rf"u'(x) = {a},\quad v'(x) = {c}"),
            step("diff.quotientRule",
                 rf"f'(x) = \frac{{u'(x)v(x) - u(x)v'(x)}}{{v(x)^{{2}}}} = \frac{{{_scaled(a, vT)}{second}}}{{\left({vT}\right)^{{2}}}} = \frac{{{K}}}{{\left({vT}\right)^{{2}}}}"),
            result(rf"f'({x0}) = \frac{{{K}}}{{{pb(V)}^{{2}}}} = {rat_tex(v)}")]
    need(kind == "chain", f"kind {kind}")
    u = _ints(d["u"], 3)
    n = d["n"]
    need(isinstance(n, int) and 2 <= n <= 4, "exponent 2-4")
    du = pderiv(u)
    U, U1 = peval(u, x0), peval(du, x0)
    v = n * U ** (n - 1) * U1
    need(v != 0, "a nonzero derivative")
    e = f"^{{{n - 1}}}" if n - 1 > 1 else ""
    q = rf"f(x) = \left({poly_tex(u)}\right)^{{{n}}}{at}"
    return q, num(v), [
        step("diff.inner", rf"u(x) = {poly_tex(u)},\quad u'(x) = {poly_tex(du)}"),
        step("diff.chainRule", rf"f'(x) = {n}\left({poly_tex(u)}\right){e}\left({poly_tex(du)}\right)"),
        step("diff.valuesAt", rf"u({x0}) = {rat_tex(U)},\quad u'({x0}) = {rat_tex(U1)}", {"x": x0}),
        result(rf"f'({x0}) = {n}\cdot {pb(U)}{e}\cdot {pn(U1)} = {rat_tex(v)}")]


def chk(ex):
    """SymPy differentiates the function as given (not expanded); the tangent must touch f doubly at x0."""
    d = ex["data"]
    x = sp.Symbol("x")
    P = lambda cs: sum(sp.Integer(c) * x ** k for k, c in enumerate(cs))  # noqa: E731
    k = d["kind"]
    if k == "product":
        f = P(d["u"]) * P(d["v"])
    elif k == "quotient":
        f = P(d["u"]) / P(d["v"])
    elif k == "chain":
        f = P(d["u"]) ** d["n"]
    else:
        f = P(d["f"])
    x0 = sp.Integer(d["x0"])
    m = sp.diff(f, x).subs(x, x0)
    got = form_values(answer_form(ex))
    if k == "tangent":
        assert answer_form(ex)["t"] == "tuple" and len(got) == 2
        assert got[0] == m, f"slope {got[0]} != {m}"
        line = got[0] * x + got[1]
        assert sp.rem(sp.expand(f - line), (x - x0) ** 2, x) == 0, "the line does not touch f at x0"
        return
    assert m.is_Rational and len(got) == 1 and got[0].is_Rational and got[0] == m, f"{got} != {m}"
