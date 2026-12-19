"""C29 trigonometry: right-triangle ratios, special angles (degrees/radians), expressions, equations, double angles."""
from fractions import Fraction

import sympy as sp

from steps_ext import sqfree, surd_tex

from .common import answer_form, form_values, need, num, one_value, par, rat_tex, result, step, surd

CID = "C29"
KINDS = ["trig.pythagoras", "trig.ratio", "trig.rationalise", "trig.reduce", "trig.reference", "trig.unitPoint",
         "trig.definition", "trig.values", "trig.substitute", "trig.termValues", "trig.isolate",
         "trig.generalSolution", "trig.interval", "trig.argValues", "trig.pythagoreanIdentity", "trig.quadrantSign",
         "trig.sinDouble", "trig.cosDouble", "trig.tanValue", "trig.tanDouble", "result"]
LEVEL_KINDS = {1: {"rightTriangle"}, 2: {"specialDeg", "specialRad"}, 3: {"expression"}, 4: {"equation"},
               5: {"doubleAngle"}}
FNS = ("sin", "cos", "tan", "csc", "sec", "cot")

# ---------- exact numbers a + b√d (real) as (a, b, d) ----------
F = Fraction


def Q(a, b=0, d=1):
    a, b = F(a), F(b)
    if d == 1:
        return (a + b, F(0), 1)
    if b == 0:
        return (a, F(0), 1)
    return (a, b, d)


def _join(x, y):
    if x[2] == 1:
        return y[2]
    need(y[2] in (1, x[2]), "one surd")
    return x[2]


def qadd(x, y):
    return Q(x[0] + y[0], x[1] + y[1], _join(x, y))


def qneg(x):
    return Q(-x[0], -x[1], x[2])


def qmul(x, y):
    d = _join(x, y)
    return Q(x[0] * y[0] + x[1] * y[1] * d, x[0] * y[1] + x[1] * y[0], d)


def qdiv(x, y):
    if y[0] == 0 and y[1] == 0:
        return None
    n = y[0] * y[0] - y[1] * y[1] * y[2]
    return qmul(x, Q(y[0] / n, -y[1] / n, y[2]))


def qtex(x):
    return surd_tex(x[0], x[1], x[2])


def qform(x):
    return surd(x[0], x[1], x[2])


def qpar(x):
    t = qtex(x)
    return rf"\left({t}\right)" if t.startswith("-") else t


def qsqrt(q):
    """√q for a rational q ≥ 0."""
    q = F(q)
    if q == 0:
        return Q(0)
    k, m = sqfree(q.numerator * q.denominator)
    r = F(k, q.denominator)
    return Q(r) if m == 1 else Q(0, r, m)


def msign(x):
    return (x[0] > 0) - (x[0] < 0) if x[0] != 0 else (x[1] > 0) - (x[1] < 0)


H = F(1, 2)
REF = {0: (Q(1), Q(0)), 30: (Q(0, H, 3), Q(H)), 45: (Q(0, H, 2), Q(0, H, 2)), 60: (Q(H), Q(0, H, 3)),
       90: (Q(0), Q(1))}


def unit_point(deg):
    t = deg % 360
    if t <= 90:
        return REF[t]
    if t <= 180:
        x, y = REF[180 - t]
        return qneg(x), y
    if t < 270:
        x, y = REF[t - 180]
        return qneg(x), qneg(y)
    x, y = REF[360 - t]
    return x, qneg(y)


def from_point(fn, p):
    x, y = p
    one = Q(1)
    return {"sin": lambda: y, "cos": lambda: x, "tan": lambda: qdiv(y, x), "csc": lambda: qdiv(one, y),
            "sec": lambda: qdiv(one, x), "cot": lambda: qdiv(x, y)}[fn]()


def tval(fn, deg):
    return from_point(fn, unit_point(deg))


# ---------- TeX ----------
def deg_tex(g):
    return f"{g}^{{\\circ}}"


def rad_tex(g):
    r = F(g, 180)
    if r == 0:
        return "0"
    sign = "-" if r < 0 else ""
    n = abs(r.numerator)
    core = r"\pi" if n == 1 else rf"{n}\pi"
    return f"{sign}{core}" if r.denominator == 1 else rf"{sign}\frac{{{core}}}{{{r.denominator}}}"


def ang(g, rad):
    return rad_tex(g) if rad else deg_tex(g)


def apply(fn, g, rad):
    return rf"\{fn}\left({ang(g, rad)}\right)" if g < 0 else rf"\{fn} {ang(g, rad)}"


def pb(r):
    r = F(r)
    return rat_tex(r) if r.denominator == 1 and r >= 0 else rf"\left({rat_tex(r)}\right)"


# ---------- level 1 ----------
NEEDS = {"sin": ("a", "c"), "cos": ("b", "c"), "tan": ("a", "b")}


def triangle(d):
    given = [s for s in "abc" if s in d]
    need(len(given) == 2, "two sides")
    if "c" not in d:
        sq = {"a": d["a"] ** 2, "b": d["b"] ** 2, "c": d["a"] ** 2 + d["b"] ** 2}
    elif "a" in d:
        need(0 < d["a"] < d["c"], "a leg shorter than the hypotenuse")
        sq = {"a": d["a"] ** 2, "b": d["c"] ** 2 - d["a"] ** 2, "c": d["c"] ** 2}
    else:
        need(0 < d["b"] < d["c"], "a leg shorter than the hypotenuse")
        sq = {"a": d["c"] ** 2 - d["b"] ** 2, "b": d["b"] ** 2, "c": d["c"] ** 2}
    missing = next(s for s in "abc" if s not in d)
    side = {s: (qsqrt(sq[s]) if s == missing else Q(d[s])) for s in "abc"}
    return sq, missing, side


def expect_triangle(d):
    fn = d["fn"]
    sq, missing, side = triangle(d)
    u, w = NEEDS[fn]
    v = qdiv(side[u], side[w])
    q = rf"{r',\; '.join(f'{s} = {d[s]}' for s in 'abc' if s in d)};\quad \{fn} A"
    steps = []
    if missing in (u, w):
        N = sq[missing]
        root = qtex(side[missing])
        tail = "" if root == rf"\sqrt{{{N}}}" else f" = {root}"
        rule = {"c": rf"c = \sqrt{{a^{{2}} + b^{{2}}}} = \sqrt{{{d.get('a')}^{{2}} + {d.get('b')}^{{2}}}}",
                "a": rf"a = \sqrt{{c^{{2}} - b^{{2}}}} = \sqrt{{{d.get('c')}^{{2}} - {d.get('b')}^{{2}}}}",
                "b": rf"b = \sqrt{{c^{{2}} - a^{{2}}}} = \sqrt{{{d.get('c')}^{{2}} - {d.get('a')}^{{2}}}}"}[missing]
        steps.append(step("trig.pythagoras", rf"{rule} = \sqrt{{{N}}}{tail}"))
    frac = rf"\frac{{{qtex(side[u])}}}{{{qtex(side[w])}}}"
    steps.append(step("trig.ratio", rf"\{fn} A = \frac{{{u}}}{{{w}}} = {frac}"))
    den = side[w]
    if den[1] != 0:
        steps.append(step("trig.rationalise",
                          rf"{frac} \cdot \frac{{\sqrt{{{den[2]}}}}}{{\sqrt{{{den[2]}}}}} = {qtex(v)}"))
    steps.append(result(rf"\{fn} A = {qtex(v)}"))
    return q, qform(v), steps


# ---------- level 2 ----------
def expect_special(d, rad):
    fn, deg = d["fn"], d["deg"]
    need(fn in FNS and deg % 15 == 0 and (deg % 30 == 0 or deg % 45 == 0), "a special angle")
    v = tval(fn, deg)
    need(v is not None, "defined")
    red = deg % 360
    turns = (deg - red) // 360
    q = apply(fn, deg, rad)
    steps = []
    if turns:
        n = abs(turns)
        shift = rf"{2 * n}\pi" if rad else f"{'' if n == 1 else f'{n} \\cdot '}360^{{\\circ}}"
        steps.append(step("trig.reduce", rf"{ang(deg, rad)} = {ang(red, rad)} {'-' if turns < 0 else '+'} {shift} "
                                         rf"\;\Rightarrow\; {q} = {apply(fn, red, rad)}"))
    if red > 90 and red % 90:
        qd = red // 90 + 1
        A = lambda g: ang(g, rad)  # noqa: E731
        tex = {2: f"{A(red)} = {A(180)} - {A(180 - red)}", 3: f"{A(red)} = {A(180)} + {A(red - 180)}",
               4: f"{A(red)} = {A(360)} - {A(360 - red)}"}[qd]
        steps.append(step("trig.reference", tex, {"q": qd}))
    x, y = unit_point(red)
    a = ang(red, rad)
    steps.append(step("trig.unitPoint",
                      rf"\left(\cos {a},\; \sin {a}\right) = \left({qtex(x)},\; {qtex(y)}\right)"))
    Fr = apply(fn, red, rad)
    definition = {"tan": rf"{Fr} = \frac{{\sin {a}}}{{\cos {a}}} = {qtex(y)} \div {qpar(x)}",
                  "cot": rf"{Fr} = \frac{{\cos {a}}}{{\sin {a}}} = {qtex(x)} \div {qpar(y)}",
                  "csc": rf"{Fr} = \frac{{1}}{{\sin {a}}} = 1 \div {qpar(y)}",
                  "sec": rf"{Fr} = \frac{{1}}{{\cos {a}}} = 1 \div {qpar(x)}"}
    if fn in definition:
        steps.append(step("trig.definition", definition[fn]))
    steps.append(result(f"{q} = {qtex(v)}"))
    return q, qform(v), steps


# ---------- level 3 ----------
def term_body(t):
    if "fn2" in t:
        return rf"\{t['fn']} {deg_tex(t['deg'])} \{t['fn2']} {deg_tex(t['deg2'])}"
    if t.get("pow") == 2:
        return rf"\{t['fn']}^{{2}} {deg_tex(t['deg'])}"
    return rf"\{t['fn']} {deg_tex(t['deg'])}"


def term_subst(t):
    v1 = rf"\left({qtex(tval(t['fn'], t['deg']))}\right)"
    if "fn2" in t:
        return rf"{v1}\left({qtex(tval(t['fn2'], t['deg2']))}\right)"
    return f"{v1}^{{2}}" if t.get("pow") == 2 else v1


def join_terms(terms, body):
    out = ""
    for i, t in enumerate(terms):
        c = "" if abs(t["c"]) == 1 else f"{abs(t['c'])}"
        if i == 0:
            out += f"{'-' if t['c'] < 0 else ''}{c}{body(t)}"
        else:
            out += f" {'-' if t['c'] < 0 else '+'} {c}{body(t)}"
    return out


def term_value(t):
    v1 = tval(t["fn"], t["deg"])
    f = qmul(v1, tval(t["fn2"], t["deg2"])) if "fn2" in t else qmul(v1, v1) if t.get("pow") == 2 else v1
    return qmul(f, Q(t["c"]))


def expect_expression(d):
    terms = d["terms"]
    need(2 <= len(terms) <= 3, "two or three terms")
    pairs = []
    for t in terms:
        need(set(t) <= {"c", "fn", "deg", "fn2", "deg2", "pow"} and t["c"] != 0, "a term")
        need(not ("fn2" in t and "pow" in t), "a product or a square")
        for pr in [(t["fn"], t["deg"])] + ([(t["fn2"], t["deg2"])] if "fn2" in t else []):
            need(pr[0] in ("sin", "cos", "tan") and 0 <= pr[1] < 360 and tval(*pr) is not None, "a defined value")
            if pr not in pairs:
                pairs.append(pr)
    tvs = [term_value(t) for t in terms]
    v = Q(0)
    for x in tvs:
        v = qadd(v, x)
    q = join_terms(terms, term_body)
    tv_tex = "".join(qtex(x) if i == 0 else (f" - {qtex(qneg(x))}" if msign(x) < 0 else f" + {qtex(x)}")
                     for i, x in enumerate(tvs))
    return q, qform(v), [
        step("trig.values", r",\quad ".join(rf"\{f} {deg_tex(g)} = {qtex(tval(f, g))}" for f, g in pairs)),
        step("trig.substitute", join_terms(terms, term_subst)),
        step("trig.termValues", tv_tex),
        result(f"{q} = {qtex(v)}")]


# ---------- level 4 ----------
def arg_tex(k, phi):
    kx = "x" if k == 1 else f"{k}x"
    return kx if phi == 0 else f"{kx} {'-' if phi < 0 else '+'} {deg_tex(abs(phi))}"


def apply_arg(fn, k, phi):
    return rf"\{fn} {arg_tex(k, phi)}" if phi == 0 else rf"\{fn}\left({arg_tex(k, phi)}\right)"


def base_angles(fn, arc):
    if fn == "tan":
        out = [arc % 180]
    elif fn == "sin":
        out = [arc % 360, (180 - arc) % 360]
    else:
        out = [arc % 360, (-arc) % 360]
    return sorted(set(out))


def deg_set(xs):
    return rf"\left\{{{r',\; '.join(deg_tex(x) for x in xs)}\right\}}"


def expect_equation(d):
    fn, arc, m, k, phi = d["fn"], d["arc"], d["m"], d["k"], d["phi"]
    need(fn in ("sin", "cos", "tan") and k in (1, 2, 3) and m >= 1 and phi % 15 == 0, "an equation")
    c = tval(fn, arc)
    need(c is not None and (m == 1 or c != Q(0)), "a special value")
    P = 180 if fn == "tan" else 360
    us = []
    for a in base_angles(fn, arc):
        u = a + P * -((a - phi) // P)  # the first a + Pn ≥ φ
        while u < 360 * k + phi:
            us.append(u)
            u += P
    us.sort()
    need(all((u - phi) % k == 0 for u in us), "whole degrees")
    xs = [(u - phi) // k for u in us]
    need(1 <= len(xs) <= 12, "a set of 1 to 12 angles")
    arg = arg_tex(k, phi)
    q = f"{m if m > 1 else ''}{apply_arg(fn, k, phi)} = {qtex(qmul(c, Q(m)))}"
    steps = []
    if m > 1:
        steps.append(step("trig.isolate", f"{apply_arg(fn, k, phi)} = {qtex(c)}"))
    steps.append(step("trig.generalSolution",
                      r",\quad ".join(f"{arg} = {deg_tex(a)} + {deg_tex(P)}n" for a in base_angles(fn, arc))
                      + r",\quad n \in \mathbb{Z}"))
    if arg != "x":
        steps.append(step("trig.interval", rf"0^{{\circ}} \le x < 360^{{\circ}} \;\Rightarrow\; {deg_tex(phi)} \le "
                                           rf"{arg} < {deg_tex(360 * k + phi)}"))
        steps.append(step("trig.argValues", rf"{arg} \in {deg_set(us)}"))
    steps.append(result(rf"x \in {deg_set(xs)}"))
    return q, {"t": "set", "items": [num(x) for x in xs]}, steps


# ---------- level 5 ----------
QUAD = {1: (0, 90), 2: (90, 180), 3: (180, 270), 4: (270, 360)}


def expect_double(d):
    given, p, r, quadrant, ask = d["given"], d["p"], d["r"], d["quadrant"], d["ask"]
    g = F(p, r)
    need(g.denominator == r and 0 < abs(g) < 1, "a ratio p/r in lowest terms")
    other2 = 1 - g * g
    o = qsqrt(other2)
    need(o[1] == 0, "a Pythagorean triple")
    neg = quadrant in (2, 3) if given == "sin" else quadrant in (3, 4)
    need((g > 0) == (quadrant in (1, 2) if given == "sin" else quadrant in (1, 4)), "the sign fits the quadrant")
    other = -o[0] if neg else o[0]
    s, c = (g, other) if given == "sin" else (other, g)
    ot = "cos" if given == "sin" else "sin"
    lo, hi = QUAD[quadrant]
    q = rf"\{given}\theta = {rat_tex(g)},\quad {deg_tex(lo)} < \theta < {deg_tex(hi)};\quad \{ask} 2\theta"
    steps = [step("trig.pythagoreanIdentity",
                  rf"\{ot}^{{2}}\theta = 1 - \{given}^{{2}}\theta = 1 - {pb(g)}^{{2}} = {rat_tex(other2)}"),
             step("trig.quadrantSign",
                  rf"\{ot}\theta = {'-' if neg else ''}\sqrt{{{rat_tex(other2)}}} = {rat_tex(other)}", {"q": quadrant})]
    if ask == "sin":
        v = 2 * s * c
        steps.append(step("trig.sinDouble", rf"\sin 2\theta = 2\sin\theta\cos\theta = 2 \cdot {par(s)} \cdot {par(c)}"))
    elif ask == "cos":
        v = c * c - s * s
        steps.append(step("trig.cosDouble",
                          rf"\cos 2\theta = \cos^{{2}}\theta - \sin^{{2}}\theta = {rat_tex(c * c)} - {rat_tex(s * s)}"))
    else:
        t = s / c
        need(t * t != 1, "tan 2θ defined")
        v = 2 * t / (1 - t * t)
        steps.append(step("trig.tanValue",
                          rf"\tan\theta = \frac{{\sin\theta}}{{\cos\theta}} = {par(s)} \div {par(c)} = {rat_tex(t)}"))
        steps.append(step("trig.tanDouble", rf"\tan 2\theta = \frac{{2\tan\theta}}{{1 - \tan^{{2}}\theta}} = "
                                            rf"\frac{{{rat_tex(2 * t)}}}{{{rat_tex(1 - t * t)}}}"))
    steps.append(result(rf"\{ask} 2\theta = {rat_tex(v)}"))
    return q, num(v), steps


KEYS = {"rightTriangle": None, "specialDeg": {"fn", "deg"}, "specialRad": {"fn", "deg"}, "expression": {"terms"},
        "equation": {"fn", "arc", "m", "k", "phi"}, "doubleAngle": {"given", "p", "r", "quadrant", "ask"}}


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(kind in LEVEL_KINDS[ex["difficulty"]], "level and kind agree")
    if KEYS[kind] is not None:
        need(set(d) == KEYS[kind] | {"kind"}, "data fields")
    if kind == "rightTriangle":
        need("fn" in d and set(d) - {"kind", "fn"} <= {"a", "b", "c"}, "data fields")
        return expect_triangle(d)
    if kind in ("specialDeg", "specialRad"):
        return expect_special(d, kind == "specialRad")
    if kind == "expression":
        return expect_expression(d)
    if kind == "equation":
        return expect_equation(d)
    return expect_double(d)


SP = {"sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "csc": sp.csc, "sec": sp.sec, "cot": sp.cot}


def _rad(g):
    return sp.pi * sp.Rational(g, 180)


def chk(ex):
    """SymPy: exact trigonometric functions at rational multiples of π, atan2 angles and solveset."""
    d = ex["data"]
    k = d["kind"]
    if k == "equation":
        got = form_values(answer_form(ex))
        x = sp.Symbol("x", real=True)
        c = SP[d["fn"]](_rad(d["arc"]))
        sols = sp.solveset(SP[d["fn"]](d["k"] * x + _rad(d["phi"])) - c, x, sp.Interval.Ropen(0, 2 * sp.pi))
        assert isinstance(sols, sp.FiniteSet), f"solveset {sols}"
        exp = sorted(sp.nsimplify(s * 180 / sp.pi) for s in sols)
        assert exp == got, f"{exp} != {got}"
        return
    got = one_value(ex)
    if k == "rightTriangle":
        sq, _, _ = triangle(d)
        A = sp.atan2(sp.sqrt(sq["a"]), sp.sqrt(sq["b"]))
        exp = SP[d["fn"]](A)
    elif k in ("specialDeg", "specialRad"):
        exp = SP[d["fn"]](_rad(d["deg"]))
    elif k == "expression":
        exp = 0
        for t in d["terms"]:
            f = SP[t["fn"]](_rad(t["deg"]))
            f = f * SP[t["fn2"]](_rad(t["deg2"])) if "fn2" in t else f ** 2 if t.get("pow") == 2 else f
            exp += t["c"] * f
    else:
        g = sp.Rational(d["p"], d["r"])
        o = sp.sqrt(1 - g ** 2)
        neg = d["quadrant"] in (2, 3) if d["given"] == "sin" else d["quadrant"] in (3, 4)
        o = -o if neg else o
        s, c = (g, o) if d["given"] == "sin" else (o, g)
        exp = sp.simplify(sp.expand_trig(SP[d["ask"]](2 * sp.atan2(s, c))))
    assert sp.simplify(sp.radsimp(exp - got)) == 0, f"{exp} != {got}"
