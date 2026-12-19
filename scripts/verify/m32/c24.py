"""C24 descriptive statistics: mean, median, mean of a frequency table, population and sample variance."""
import statistics
from fractions import Fraction

import sympy as sp

from .common import lst, need, num, one_value, par, rat_tex, result, step, sum_tex

CID = "C24"
KINDS = ["stat.sum", "stat.sorted", "stat.middleOdd", "stat.middleEven", "stat.freqTotal", "stat.weightedSum",
         "stat.mean", "stat.squaredDeviations", "stat.sumSquares", "stat.shortcut", "result"]
LEVEL_KIND = {1: "mean", 2: "median", 3: "weightedMean", 4: "pvariance", 5: "svariance"}


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    if kind == "weightedMean":
        vals, fr = d["values"], d["freqs"]
        need(len(vals) == len(fr) >= 3 and all(f >= 1 for f in fr), "a frequency table")
        need(all(b > a for a, b in zip(vals, vals[1:])), "values increase")
        n = sum(fr)
        s = sum(x * f for x, f in zip(vals, fr))
        v = Fraction(s, n)
        q = rf"x_{{i}} = {lst(vals)};\quad f_{{i}} = {lst(fr)}"
        prods = " + ".join(rf"{f}\cdot {f'({x})' if x < 0 else x}" for x, f in zip(vals, fr))
        return q, num(v), [step("stat.freqTotal", rf"\sum f_{{i}} = {' + '.join(map(str, fr))} = {n}", {"n": n}),
                           step("stat.weightedSum", rf"\sum f_{{i}}x_{{i}} = {prods} = {s}", {"s": s}),
                           result(rf"\bar{{x}} = \frac{{{s}}}{{{n}}} = {rat_tex(v)}")]
    xs = d["xs"]
    n = len(xs)
    need(n >= 4, "at least four values")
    S = sum(xs)
    q = lst(xs)
    if kind == "mean":
        v = Fraction(S, n)
        return q, num(v), [step("stat.sum", rf"\sum x_{{i}} = {sum_tex(xs)} = {S}", {"s": S}),
                           result(rf"\bar{{x}} = \frac{{{S}}}{{{n}}} = {rat_tex(v)}")]
    if kind == "median":
        s = sorted(xs)
        if n % 2:
            v = Fraction(s[n // 2])
            mid = step("stat.middleOdd", rf"x_{{({(n + 1) // 2})}} = {s[n // 2]}", {"n": n, "i": (n + 1) // 2})
        else:
            v = Fraction(s[n // 2 - 1] + s[n // 2], 2)
            mid = step("stat.middleEven",
                       rf"\frac{{x_{{({n // 2})}} + x_{{({n // 2 + 1})}}}}{{2}} = \frac{{{s[n // 2 - 1]} + {s[n // 2]}}}{{2}}",
                       {"n": n, "i": n // 2, "j": n // 2 + 1})
        return q, num(v), [step("stat.sorted", lst(s)), mid, result(rf"\tilde{{x}} = {rat_tex(v)}")]
    mean = Fraction(S, n)
    devs = [x - mean for x in xs]
    SS = sum(r * r for r in devs)
    need(SS > 0, "the data vary")
    if kind == "pvariance":
        v = SS / n
        return q, num(v), [
            step("stat.mean", rf"\mu = \frac{{{S}}}{{{n}}} = {rat_tex(mean)}"),
            step("stat.squaredDeviations",
                 rf"\sum (x_{{i}} - \mu)^{{2}} = {' + '.join(par(r) + '^{2}' for r in devs)} = {rat_tex(SS)}"),
            result(rf"\sigma^{{2}} = \frac{{{rat_tex(SS)}}}{{{n}}} = {rat_tex(v)}")]
    need(kind == "svariance", f"kind {kind}")
    Q = sum(x * x for x in xs)
    need(Fraction(Q) - Fraction(S * S, n) == SS, "the computational formula agrees with the definition")
    v = SS / (n - 1)
    return q, num(v), [
        step("stat.sum", rf"\sum x_{{i}} = {S}", {"s": S}),
        step("stat.sumSquares", rf"\sum x_{{i}}^{{2}} = {Q}", {"q": Q}),
        step("stat.shortcut", rf"S_{{xx}} = \sum x_{{i}}^{{2}} - \frac{{\left(\sum x_{{i}}\right)^{{2}}}}{{n}} = {Q} - \frac{{{S * S}}}{{{n}}} = {rat_tex(SS)}"),
        result(rf"s^{{2}} = \frac{{S_{{xx}}}}{{n - 1}} = \frac{{{rat_tex(SS)}}}{{{n - 1}}} = {rat_tex(v)}")]


def chk(ex):
    """Python's statistics module on exact Fractions (a different algorithm from the steps)."""
    d = ex["data"]
    k = d["kind"]
    if k == "weightedMean":
        xs = [Fraction(x) for x, f in zip(d["values"], d["freqs"]) for _ in range(f)]
    else:
        xs = [Fraction(x) for x in d["xs"]]
    exp = Fraction({"mean": statistics.mean, "weightedMean": statistics.mean, "median": statistics.median,
                    "pvariance": statistics.pvariance, "svariance": statistics.variance}[k](xs))
    got = one_value(ex)
    assert got.is_Rational and got == sp.Rational(exp.numerator, exp.denominator), f"{got} != {exp}"
    if k in ("pvariance", "svariance"):
        assert got > 0
