"""Shared helpers for the 3.2.0 checkers: TeX formatting that mirrors the engines' conventions, answer forms."""
from fractions import Fraction

import sympy as sp

from forms import form_values, is_zero  # noqa: F401
from steps_ext import ExtFail, need, norm, qn, qn_json, rat_tex, result, step  # noqa: F401


def num(v):
    """The answer form of a rational number: {"t": "num", "d": 1, "c": [v, "0", "0", "0"]}."""
    return qn_json(qn(Fraction(v)))


def surd(a, b, d):
    """The answer form of a + b√d (a, b rational, d squarefree > 1, b ≠ 0) — or of a when b = 0."""
    return qn_json(qn(Fraction(a), Fraction(b), d))


def tuple_form(vals):
    return {"t": "tuple", "items": [num(v) for v in vals]}


def set_form(vals):
    """A set of rationals, stored in increasing order."""
    return {"t": "set", "items": [num(v) for v in sorted(set(Fraction(x) for x in vals))]}


def lst(xs):
    return r",\; ".join(rat_tex(Fraction(x)) for x in xs)


def sum_tex(xs):
    out = rat_tex(Fraction(xs[0]))
    for x in xs[1:]:
        x = Fraction(x)
        out += f" - {rat_tex(-x)}" if x < 0 else f" + {rat_tex(x)}"
    return out


def par(q):
    q = Fraction(q)
    return rf"\left({rat_tex(q)}\right)" if q < 0 else rat_tex(q)


def answer_form(ex):
    v = ex["answer"]["value"]
    assert set(v) == {"form"}, "answer value is a form only"
    return v["form"]


def one_value(ex):
    got = form_values(answer_form(ex))
    assert len(got) == 1, "one number"
    return got[0]


def R(q):
    q = Fraction(q)
    return sp.Rational(q.numerator, q.denominator)
