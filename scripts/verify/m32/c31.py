"""C31 numerical methods: bisection, Newton's method, the secant method, composite trapezoidal and Simpson rules.

expect() re-derives the question, the answer form and every step from `data` with exact Fractions; chk() recomputes
the method's value with SymPy (symbolic derivative, the other arrangement of the secant formula, panel sums) and checks
the method's mathematical property: bisection's error bound around the exact root, and the exact quadrature error
identities against sp.integrate."""
from fractions import Fraction

import sympy as sp

from .common import need, num, one_value, par, rat_tex, result, step, sum_tex

CID = "C31"
KINDS = ["numer.signChange", "numer.bisect", "numer.derivative", "numer.newtonEval", "numer.newtonStep",
         "numer.secantEval", "numer.secantStep", "numer.width", "numer.value", "numer.interiorSum", "numer.oddSum",
         "result"]
LEVEL_KIND = {1: "bisection", 2: "newton", 3: "secant", 4: "trapezoid", 5: "simpson"}


def poly_tex(c):
    deg = len(c) - 1
    out = ""
    for i, a in enumerate(c):
        if a == 0:
            continue
        e = deg - i
        mon = "" if e == 0 else "x" if e == 1 else f"x^{{{e}}}"
        coef = "" if e > 0 and abs(a) == 1 else str(abs(a))
        if out == "":
            out = ("-" if a < 0 else "") + coef + mon
        else:
            out += (" - " if a < 0 else " + ") + coef + mon
    return out or "0"


def ev(c, x):
    acc = Fraction(0)
    for a in c:
        acc = acc * x + a
    return acc


def deriv(c):
    n = len(c) - 1
    return [a * (n - i) for i, a in enumerate(c[:-1])]


def sgn(x):
    return (x > 0) - (x < 0)


def cmp0(x):
    return "> 0" if x > 0 else "< 0"


def f_at(x):
    return rf"f\left({rat_tex(x)}\right)"


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    f = d["f"]
    need(f[0] != 0 and all(isinstance(a, int) for a in f), "integer polynomial")
    fx = f"f(x) = {poly_tex(f)}"
    if kind == "bisection":
        a, b = d["a"], d["b"]
        fa, fb = ev(f, Fraction(a)), ev(f, Fraction(b))
        need(fa * fb < 0, "f changes sign on [a, b]")
        steps = [step("numer.signChange", rf"f({a}) = {rat_tex(fa)} {cmp0(fa)},\quad f({b}) = {rat_tex(fb)} {cmp0(fb)}")]
        lo, hi = Fraction(a), Fraction(b)
        for i in (1, 2):
            m = (lo + hi) / 2
            fm = ev(f, m)
            need(fm != 0, "f does not vanish at a midpoint")
            nlo, nhi = (m, hi) if sgn(fm) == sgn(ev(f, lo)) else (lo, m)
            steps.append(step("numer.bisect",
                              rf"m_{{{i}}} = \frac{{1}}{{2}}\left({rat_tex(lo)} + {par(hi)}\right) = {rat_tex(m)},\quad "
                              rf"f(m_{{{i}}}) = {rat_tex(fm)} {cmp0(fm)}\quad\Rightarrow\quad "
                              rf"\left[{rat_tex(nlo)}, {rat_tex(nhi)}\right]", {"i": i}))
            lo, hi = nlo, nhi
        v = (lo + hi) / 2
        steps.append(result(rf"m_{{3}} = \frac{{1}}{{2}}\left({rat_tex(lo)} + {par(hi)}\right) = {rat_tex(v)}"))
        return rf"{fx},\quad [a, b] = [{a}, {b}]", num(v), steps
    if kind == "newton":
        need(len(f) == 3 and f[0] == 1, "monic quadratic")
        fp = deriv(f)
        xs = [Fraction(d["x0"])]
        steps = [step("numer.derivative", f"f'(x) = {poly_tex(fp)}")]
        for i in (0, 1):
            F, D = ev(f, xs[i]), ev(fp, xs[i])
            need(D != 0, "f' does not vanish")
            xs.append(xs[i] - F / D)
            steps.append(step("numer.newtonEval",
                              rf"f(x_{{{i}}}) = {f_at(xs[i])} = {rat_tex(F)},\quad f'(x_{{{i}}}) = {rat_tex(D)}"))
            tex = (rf"x_{{{i + 1}}} = x_{{{i}}} - \frac{{f(x_{{{i}}})}}{{f'(x_{{{i}}})}} = "
                   rf"{rat_tex(xs[i])} - {par(F / D)} = {rat_tex(xs[i + 1])}")
            steps.append(step("numer.newtonStep", tex, {"i": 1}) if i == 0 else result(tex))
        return rf"{fx},\quad x_{{0}} = {d['x0']}", num(xs[2]), steps
    if kind == "secant":
        need(len(f) == 3 and f[0] == 1, "monic quadratic")
        xs = [Fraction(d["x0"]), Fraction(d["x1"])]
        F = [ev(f, xs[0]), ev(f, xs[1])]
        steps = [step("numer.secantEval", rf"f(x_{{0}}) = {f_at(xs[0])} = {rat_tex(F[0])},\quad "
                                          rf"f(x_{{1}}) = {f_at(xs[1])} = {rat_tex(F[1])}")]
        for i in (1, 2):
            if i == 2:
                F.append(ev(f, xs[2]))
                steps.append(step("numer.secantEval", rf"f(x_{{2}}) = {f_at(xs[2])} = {rat_tex(F[2])}"))
            need(F[i] != F[i - 1], "distinct function values")
            ratio = (xs[i] - xs[i - 1]) / (F[i] - F[i - 1])
            xs.append(xs[i] - F[i] * ratio)
            tex = (rf"x_{{{i + 1}}} = x_{{{i}}} - f(x_{{{i}}})\,\frac{{x_{{{i}}} - x_{{{i - 1}}}}}"
                   rf"{{f(x_{{{i}}}) - f(x_{{{i - 1}}})}} = {rat_tex(xs[i])} - {par(F[i])}\cdot {par(ratio)} = "
                   rf"{rat_tex(xs[i + 1])}")
            steps.append(step("numer.secantStep", tex, {"i": 2}) if i == 1 else result(tex))
        return rf"{fx},\quad x_{{0}} = {d['x0']},\quad x_{{1}} = {d['x1']}", num(xs[3]), steps
    a, b, n = d["a"], d["b"], d["n"]
    need(b > a and n >= 2, "an interval and subintervals")
    h = Fraction(b - a, n)
    xs = [a + i * h for i in range(n + 1)]
    ys = [ev(f, x) for x in xs]
    q = rf"\int_{{{a}}}^{{{b}}} \left({poly_tex(f)}\right) dx,\quad n = {n}"
    steps = [step("numer.width", rf"h = \frac{{b - a}}{{n}} = \frac{{{b} - {par(a)}}}{{{n}}} = {rat_tex(h)}", {"n": n})]
    steps += [step("numer.value", rf"f(x_{{{i}}}) = {f_at(x)} = {rat_tex(ys[i])}", {"i": i}) for i, x in enumerate(xs)]
    if kind == "trapezoid":
        need(len(f) <= 4, "degree at most 3")
        inner = ys[1:n]
        S = sum(inner, Fraction(0))
        if n >= 3:
            names = " + ".join(f"f(x_{{{i + 1}}})" for i in range(len(inner)))
            steps.append(step("numer.interiorSum", f"{names} = {sum_tex(inner)} = {rat_tex(S)}"))
        v = h / 2 * (ys[0] + 2 * S + ys[n])
        steps.append(result(rf"T_{{{n}}} = \frac{{h}}{{2}}\left[f(x_{{0}}) + 2\sum_{{i=1}}^{{{n - 1}}} f(x_{{i}}) + "
                            rf"f(x_{{{n}}})\right] = {rat_tex(h / 2)}\cdot\left[{rat_tex(ys[0])} + 2\cdot {par(S)} + "
                            rf"{par(ys[n])}\right] = {rat_tex(v)}"))
        return q, num(v), steps
    need(kind == "simpson" and n in (2, 4) and len(f) <= 5, "Simpson with n = 2 or 4, degree at most 4")
    if n == 2:
        v = h / 3 * (ys[0] + 4 * ys[1] + ys[2])
        steps.append(result(rf"S_{{2}} = \frac{{h}}{{3}}\left[f(x_{{0}}) + 4f(x_{{1}}) + f(x_{{2}})\right] = "
                            rf"{rat_tex(h / 3)}\cdot\left[{rat_tex(ys[0])} + 4\cdot {par(ys[1])} + {par(ys[2])}\right] = "
                            rf"{rat_tex(v)}"))
        return q, num(v), steps
    S1 = ys[1] + ys[3]
    v = h / 3 * (ys[0] + 4 * S1 + 2 * ys[2] + ys[4])
    steps.append(step("numer.oddSum", f"f(x_{{1}}) + f(x_{{3}}) = {sum_tex([ys[1], ys[3]])} = {rat_tex(S1)}"))
    steps.append(result(rf"S_{{4}} = \frac{{h}}{{3}}\left[f(x_{{0}}) + 4\left(f(x_{{1}}) + f(x_{{3}})\right) + 2f(x_{{2}}) + "
                        rf"f(x_{{4}})\right] = {rat_tex(h / 3)}\cdot\left[{rat_tex(ys[0])} + 4\cdot {par(S1)} + "
                        rf"2\cdot {par(ys[2])} + {par(ys[4])}\right] = {rat_tex(v)}"))
    return q, num(v), steps


def chk(ex):
    d = ex["data"]
    k = d["kind"]
    x = sp.Symbol("x")
    f = sum(sp.Integer(c) * x ** (len(d["f"]) - 1 - i) for i, c in enumerate(d["f"]))
    got = one_value(ex)
    assert got.is_Rational, "a rational answer"
    if k == "bisection":
        a, b = sp.Integer(d["a"]), sp.Integer(d["b"])
        roots = [r for r in sp.real_roots(sp.Poly(f, x)) if a < r < b]
        assert len(roots) == 1, "exactly one root on (a, b)"
        w = (b - a) / 8
        assert got - w < roots[0] < got + w, "the root lies within (b − a)/8 of the third midpoint"
        assert any(got == a + (2 * j + 1) * w for j in range(4)), "the midpoint of a quarter of [a, b]"
        return
    if k == "newton":
        it = sp.Integer(d["x0"])
        fp = sp.diff(f, x)
        for _ in range(2):
            it = it - f.subs(x, it) / fp.subs(x, it)
        assert it == got, f"{it} != {got}"
        return
    if k == "secant":
        xs = [sp.Integer(d["x0"]), sp.Integer(d["x1"])]
        for _ in range(2):
            p, q = xs[-2], xs[-1]
            fp_, fq = f.subs(x, p), f.subs(x, q)
            xs.append((p * fq - q * fp_) / (fq - fp_))
        assert xs[-1] == got, f"{xs[-1]} != {got}"
        return
    a, b, n = sp.Integer(d["a"]), sp.Integer(d["b"]), d["n"]
    h = (b - a) / n
    ys = [f.subs(x, a + i * h) for i in range(n + 1)]
    exact = sp.integrate(f, (x, a, b))
    if k == "trapezoid":
        val = sum((h * (ys[i] + ys[i + 1]) / 2 for i in reversed(range(n))), sp.Integer(0))
        assert val == got, f"{val} != {got}"
        f2 = sp.diff(f, x, 2)
        curv = sum(f2.subs(x, a + (2 * i + 1) * h / 2) for i in range(n))
        assert exact - got == -h ** 3 / 12 * curv, "trapezoid error identity for degree ≤ 3"
        return
    val = sum((h / 3 * (ys[i] + 4 * ys[i + 1] + ys[i + 2]) for i in reversed(range(0, n, 2))), sp.Integer(0))
    assert val == got, f"{val} != {got}"
    assert exact - got == -(b - a) * h ** 4 * sp.diff(f, x, 4) / 180, "Simpson error identity for degree ≤ 4"
