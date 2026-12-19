"""Exact polynomials over Q for the 3.2.0 analysis checkers (C27, C28, C30); mirrors the TeX conventions of
app/frontend/src/engines/math/m32/poly.ts without importing it.

A polynomial is a list of Fractions in ASCENDING powers, trailing zeros removed; the zero polynomial is [].
TeX: descending powers, zero terms omitted, coefficient 1/-1 shown as x / -x, powers as x^{k}, x^{1} as x, separators
" + " / " - ", a leading negative term as "-...", the zero polynomial as "0", rational coefficients as \\frac{p}{q}.
"""
from fractions import Fraction

from .common import rat_tex


def trim(p):
    q = [Fraction(c) for c in p]
    while q and q[-1] == 0:
        q.pop()
    return q


def padd(p, q):
    n = max(len(p), len(q))
    return trim([(p[k] if k < len(p) else 0) + (q[k] if k < len(q) else 0) for k in range(n)])


def pscale(p, r):
    return trim([c * Fraction(r) for c in p])


def psub(p, q):
    return padd(p, pscale(q, -1))


def pmul(p, q):
    if not p or not q:
        return []
    out = [Fraction(0)] * (len(p) + len(q) - 1)
    for i, a in enumerate(p):
        for j, b in enumerate(q):
            out[i + j] += a * b
    return trim(out)


def ppow(p, n):
    out = [Fraction(1)]
    for _ in range(n):
        out = pmul(out, p)
    return out


def pderiv(p):
    return trim([c * (k + 1) for k, c in enumerate(p[1:])])


def pint(p):
    return trim([Fraction(0)] + [c / (k + 1) for k, c in enumerate(p)])


def peval(p, x):
    v = Fraction(0)
    for c in reversed(p):
        v = v * x + c
    return v


def pn(r):
    r = Fraction(r)
    return rf"\left({rat_tex(r)}\right)" if r < 0 else rat_tex(r)


def pb(r):
    r = Fraction(r)
    return rf"\left({rat_tex(r)}\right)" if r < 0 or r.denominator != 1 else rat_tex(r)


def _join(terms):
    if not terms:
        return "0"
    out = ""
    for i, (c, body) in enumerate(terms):
        if i == 0:
            out += ("-" if c < 0 else "") + body
        else:
            out += (" - " if c < 0 else " + ") + body
    return out


def _desc(p):
    return [(c, k) for k, c in reversed(list(enumerate(p))) if c != 0]


def poly_tex(p, v="x"):
    terms = []
    for c, k in _desc(trim(p)):
        a = abs(c)
        if k == 0:
            terms.append((c, rat_tex(a)))
            continue
        pw = v if k == 1 else f"{v}^{{{k}}}"
        terms.append((c, pw if a == 1 else rat_tex(a) + pw))
    return _join(terms)


def subst_tex(p, x0):
    terms = []
    for c, k in _desc(trim(p)):
        a = abs(c)
        if k == 0:
            terms.append((c, rat_tex(a)))
            continue
        base = pb(x0) if k == 1 else f"{pb(x0)}^{{{k}}}"
        terms.append((c, base if a == 1 else rf"{rat_tex(a)}\cdot {base}"))
    return _join(terms)


def shift_tex(v, a):
    a = Fraction(a)
    if a == 0:
        return v
    return f"{v} - {rat_tex(a)}" if a > 0 else f"{v} + {rat_tex(-a)}"


def coef_tex(r):
    r = Fraction(r)
    return "" if r == 1 else "-" if r == -1 else rat_tex(r)


def factored_tex(k, roots):
    rs = sorted(roots, key=lambda r: 0 if r == 0 else 1)
    return coef_tex(k) + "".join("x" if r == 0 else rf"\left({shift_tex('x', r)}\right)" for r in rs)


def lin_tex(a, b):
    t = []
    if a:
        t.append((a, f"{'' if abs(a) == 1 else abs(a)}x"))
    if b:
        t.append((b, f"{'' if abs(b) == 1 else abs(b)}y"))
    return _join(t)
