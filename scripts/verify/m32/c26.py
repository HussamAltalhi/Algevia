"""C26 sequences and series: arithmetic/geometric terms and partial sums, infinite geometric series, repeating decimals."""
from fractions import Fraction

import sympy as sp

from .common import lst, need, num, one_value, par, rat_tex, result, step

CID = "C26"
KINDS = ["seq.difference", "seq.arithTerm", "seq.lastTerm", "seq.arithSum", "seq.ratio", "seq.geoTerm", "seq.power",
         "seq.geoSum", "seq.geoParts", "seq.converges", "seq.infiniteSum", "seq.decimalSplit", "seq.decimalSeries",
         "seq.identify", "result"]
LEVEL_KINDS = {1: {"arithTerm"}, 2: {"arithSum"}, 3: {"geoTerm"}, 4: {"geoSum"},
               5: {"infiniteSum", "repeatingDecimal"}}
KEYS = {"arithTerm": {"a1", "d", "n"}, "arithSum": {"a1", "d", "n"}, "geoTerm": {"a1", "rn", "rd", "n"},
        "geoSum": {"a1", "rn", "rd", "n"}, "infiniteSum": {"a1", "rn", "rd"},
        "repeatingDecimal": {"whole", "pre", "rep"}}


def pb(r):
    r = Fraction(r)
    return rat_tex(r) if r.denominator == 1 and r >= 0 else rf"\left({rat_tex(r)}\right)"


def plus(x, y):
    return f"{rat_tex(Fraction(x))} {'-' if y < 0 else '+'} {rat_tex(abs(Fraction(y)))}"


def dec_tex(d):
    return rf"{d['whole']}.{d['pre']}\overline{{{d['rep']}}}"


def question(d):
    k = d["kind"]
    if k in ("arithTerm", "arithSum"):
        ts = [d["a1"] + i * d["d"] for i in range(4)]
        return rf"{lst(ts)},\; \ldots;\quad {'a' if k == 'arithTerm' else 'S'}_{{{d['n']}}}"
    if k == "repeatingDecimal":
        return dec_tex(d)
    r = Fraction(d["rn"], d["rd"])
    ts = [d["a1"] * r ** i for i in range(3)]
    if k in ("geoTerm", "geoSum"):
        return rf"{lst(ts)},\; \ldots;\quad {'a' if k == 'geoTerm' else 'S'}_{{{d['n']}}}"
    out = "".join(rat_tex(t) if i == 0 else f"{' - ' if t < 0 else ' + '}{rat_tex(abs(t))}" for i, t in enumerate(ts))
    return rf"{out} {'-' if ts[2] * r < 0 else '+'} \cdots"


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(kind in LEVEL_KINDS[ex["difficulty"]], "level and kind agree")
    need(set(d) == KEYS[kind] | {"kind"}, "data fields")
    q = question(d)
    if kind in ("arithTerm", "arithSum"):
        a1, dd, n = d["a1"], d["d"], d["n"]
        need(dd != 0 and n >= 5, "a proper arithmetic sequence")
        diff = step("seq.difference", f"d = {a1 + dd} - {par(a1)} = {dd}")
        stp = (n - 1) * dd
        an = a1 + stp
        if kind == "arithTerm":
            return q, num(an), [
                diff,
                step("seq.arithTerm",
                     rf"a_{{n}} = a_{{1}} + (n - 1)d \;\Rightarrow\; a_{{{n}}} = {a1} + {n - 1} \cdot {par(dd)}"),
                result(f"a_{{{n}}} = {a1} + {par(stp)} = {an}")]
        S = Fraction((a1 + an) * n, 2)
        return q, num(S), [
            diff,
            step("seq.lastTerm", rf"a_{{{n}}} = {a1} + {n - 1} \cdot {par(dd)} = {an}"),
            step("seq.arithSum", r"S_{n} = \frac{n}{2}\left(a_{1} + a_{n}\right)"),
            result(rf"S_{{{n}}} = \frac{{{n}}}{{2}}\left({plus(a1, an)}\right) = {rat_tex(S)}")]
    if kind == "repeatingDecimal":
        whole, pre, rep = d["whole"], d["pre"], d["rep"]
        a, b = len(pre), len(rep)
        need(pre.isdigit() or pre == "", "digits")
        need(rep.isdigit() and set(rep) != {"0"} and set(rep) != {"9"}, "a proper repeating block")
        need(not any(b % p == 0 and rep[:p] * (b // p) == rep for p in range(1, b)), "the shortest block")
        need(not pre or pre[-1] != rep[-1], "the shortest pre-period")
        B = int(rep)
        tail = rf"0.{'0' * a}\overline{{{rep}}}"
        S = Fraction(B, 10 ** a * (10 ** b - 1))
        F = Fraction(whole * 10 ** a + int(pre or "0"), 10 ** a)
        v = F + S
        split = whole > 0 or a > 0
        steps = []
        if split:
            steps.append(step("seq.decimalSplit", f"{dec_tex(d)} = {whole}{'.' + pre if a else ''} + {tail}"))
        steps += [
            step("seq.decimalSeries", rf"{tail} = \frac{{{B}}}{{{10 ** (a + b)}}} + \frac{{{B}}}{{{10 ** (a + 2 * b)}}} + \cdots"),
            step("seq.identify", rf"a_{{1}} = \frac{{{B}}}{{{10 ** (a + b)}}},\quad r = \frac{{1}}{{{10 ** b}}}"),
            step("seq.infiniteSum",
                 rf"S = \frac{{a_{{1}}}}{{1 - r}} = \frac{{{B}}}{{{10 ** (a + b)}}} \div \frac{{{10 ** b - 1}}}{{{10 ** b}}} = {rat_tex(S)}"),
            result(f"{dec_tex(d)} = {rat_tex(F)} + {rat_tex(S)} = {rat_tex(v)}" if split
                   else f"{dec_tex(d)} = {rat_tex(v)}")]
        return q, num(v), steps
    a1 = Fraction(d["a1"])
    r = Fraction(d["rn"], d["rd"])
    need(r.numerator == d["rn"] and r.denominator == d["rd"] and r != 0 and abs(r) != 1, "a ratio in lowest terms")
    need((a1 * r * r).denominator == 1, "the first three terms are integers")
    rat = step("seq.ratio", rf"r = \frac{{a_{{2}}}}{{a_{{1}}}} = \frac{{{rat_tex(a1 * r)}}}{{{rat_tex(a1)}}} = {rat_tex(r)}")
    if kind == "geoTerm":
        n = d["n"]
        rp = r ** (n - 1)
        v = a1 * rp
        return q, num(v), [
            rat,
            step("seq.geoTerm", rf"a_{{n}} = a_{{1}}r^{{n - 1}} \;\Rightarrow\; a_{{{n}}} = {rat_tex(a1)} \cdot {pb(r)}^{{{n - 1}}}"),
            step("seq.power", f"{pb(r)}^{{{n - 1}}} = {rat_tex(rp)}"),
            result(rf"a_{{{n}}} = {rat_tex(a1)} \cdot {par(rp)} = {rat_tex(v)}")]
    if kind == "geoSum":
        n = d["n"]
        rp = r ** n
        X, Y = 1 - rp, 1 - r
        v = a1 * X / Y
        return q, num(v), [
            rat,
            step("seq.geoSum", rf"S_{{n}} = a_{{1}}\frac{{1 - r^{{n}}}}{{1 - r}} \;\Rightarrow\; S_{{{n}}} = {rat_tex(a1)} \cdot \frac{{1 - {pb(r)}^{{{n}}}}}{{1 - {par(r)}}}"),
            step("seq.geoParts", rf"1 - {pb(r)}^{{{n}}} = 1 - {par(rp)} = {rat_tex(X)},\quad 1 - {par(r)} = {rat_tex(Y)}"),
            result(rf"S_{{{n}}} = {rat_tex(a1)} \cdot {par(X)} \div {par(Y)} = {rat_tex(v)}")]
    need(kind == "infiniteSum" and abs(r) < 1, "a convergent series")
    Y = 1 - r
    v = a1 / Y
    return q, num(v), [
        rat,
        step("seq.converges", rf"\left|r\right| = {rat_tex(abs(r))} < 1"),
        step("seq.infiniteSum", rf"S = \frac{{a_{{1}}}}{{1 - r}} = \frac{{{rat_tex(a1)}}}{{1 - {par(r)}}}"),
        result(rf"S = {rat_tex(a1)} \div {rat_tex(Y)} = {rat_tex(v)}")]


def chk(ex):
    """SymPy summation of the general term (finite and infinite); a repeating decimal by SymPy's own conversion."""
    d = ex["data"]
    k = d["kind"]
    got = one_value(ex)
    assert got.is_Rational
    i = sp.Symbol("i", integer=True, nonnegative=True)
    if k == "repeatingDecimal":
        b, a = len(d["rep"]), len(d["pre"])
        # the shift method: 10^(a+b)·x − 10^a·x removes the repeating tail
        big, small = int(f"{d['whole']}{d['pre']}{d['rep']}"), int(f"{d['whole']}{d['pre']}")
        assert sp.Rational(big - small, 10 ** (a + b) - 10 ** a) == got, "shift method"
        series = sp.summation(sp.Integer(int(d["rep"])) / sp.Integer(10) ** (a + b) * sp.Rational(1, 10 ** b) ** i, (i, 0, sp.oo))
        assert sp.Rational(d["whole"] * 10 ** a + int(d["pre"] or "0"), 10 ** a) + series == got
        return
    a1 = sp.Integer(d["a1"])
    if k.startswith("arith"):
        term = a1 + i * d["d"]
    else:
        term = a1 * sp.Rational(d["rn"], d["rd"]) ** i
    if k in ("arithTerm", "geoTerm"):
        exp = term.subs(i, d["n"] - 1)
    elif k in ("arithSum", "geoSum"):
        exp = sp.summation(term, (i, 0, d["n"] - 1))
    else:
        exp = sp.summation(term, (i, 0, sp.oo))
    assert sp.simplify(exp - got) == 0, f"{exp} != {got}"
