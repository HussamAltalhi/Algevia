"""Answer forms of Algevia 3.1 (D-72, docs/ANSWER_FORMS.md), read independently of the TypeScript code.

A stored form becomes a SymPy object built programmatically: never sympify, eval or parse of stored text. The
canonical form is checked too: a number in Q(i, √d) is stored as {"t": "num", "d": d, "c": [a, b, c, e]} meaning
a + b√d + (c + e√d)i with d squarefree, "p/q" strings in lowest terms, d = 1 exactly when there is no surd part.
"""
import re
from fractions import Fraction

import sympy as sp

RAT = re.compile(r"^-?(0|[1-9][0-9]*)(/[1-9][0-9]*)?$")


def rational(s):
    assert isinstance(s, str) and RAT.match(s), f"rational string {s!r}"
    q = Fraction(s)
    assert str(q) == s, f"{s!r} is not in lowest terms"
    return q


def squarefree(n):
    return n >= 1 and all(e == 1 for e in sp.factorint(n).values())


def num_parts(f):
    """(d, a, b, c, e) as Fractions after checking the canonical form."""
    assert f.get("t") == "num" and set(f) == {"t", "d", "c"}, f"num form {f}"
    d, cs = f["d"], f["c"]
    assert isinstance(d, int) and squarefree(d), f"d = {d} is not squarefree"
    assert isinstance(cs, list) and len(cs) == 4
    a, b, c, e = (rational(x) for x in cs)
    if d == 1:
        assert b == 0 and e == 0, "d = 1 with a surd part"
    else:
        assert b != 0 or e != 0, f"d = {d} without a surd part"
    return d, a, b, c, e


def num_value(f):
    d, a, b, c, e = num_parts(f)
    r = sp.sqrt(sp.Integer(d))
    R = lambda q: sp.Rational(q.numerator, q.denominator)  # noqa: E731
    return R(a) + R(b) * r + sp.I * (R(c) + R(e) * r)


def form_values(f):
    """A set/multiset/tuple form as a list of SymPy numbers; a num form as a one-element list."""
    if f.get("t") in ("set", "multiset", "tuple"):
        assert set(f) == {"t", "items"} and isinstance(f["items"], list) and 1 <= len(f["items"]) <= 12
        return [num_value(x) for x in f["items"]]
    return [num_value(f)]


def is_zero(x):
    """Exact zero test for numbers built from rationals, one square root and i."""
    return sp.expand(sp.radsimp(x)) == 0
