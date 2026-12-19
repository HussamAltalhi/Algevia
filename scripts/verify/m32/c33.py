"""C33 Boolean algebra: minterms of an SOP, maxterms of a POS, counting 1s by inclusion–exclusion, maxterms of an SOP,
minterms of F ⊕ G, F·G or F̄·G. Terms are cubes (1 the variable, 0 its complement, −1 absent); A is the most
significant bit of an index."""
from sympy import Symbol
from sympy.logic.boolalg import And, Not, Or, Xor, truth_table

from .common import answer_form, form_values, need, num, one_value, result, set_form, step

CID = "C33"
KINDS = ["bool.term", "bool.sumTerm", "bool.minterms", "bool.maxterms", "bool.complement", "bool.termSize",
         "bool.pair", "bool.pairZero", "bool.triple", "bool.tripleZero", "bool.inclusionExclusion", "bool.mintermsF",
         "bool.mintermsG", "bool.xor", "bool.and", "bool.andNot", "result"]
LEVEL_KIND = {1: "sopMinterms", 2: "posMaxterms", 3: "countOnes", 4: "maxterms", 5: "combine"}
VARS = "ABCD"
OP_TEX = {"xor": r"F \oplus G", "and": r"F \cdot G", "andNot": r"\overline{F} \cdot G"}


def lit(j, b):
    return VARS[j] if b == 1 else rf"\overline{{{VARS[j]}}}"


def present(c):
    return [j for j, b in enumerate(c) if b >= 0]


def prod_tex(c):
    return r"\,".join(lit(j, c[j]) for j in present(c))


def sum_term_tex(c):
    return " + ".join(lit(j, c[j]) for j in present(c))


def sop_tex(ts):
    return " + ".join(prod_tex(c) for c in ts)


def pos_tex(ts):
    return "".join(f"({sum_term_tex(c)})" for c in ts)


def bit(x, j, n):
    return (x >> (n - 1 - j)) & 1


def cube_indices(c, n):
    return [x for x in range(2 ** n) if all(bit(x, j, n) == c[j] for j in present(c))]


def sum_zeros(c, n):
    return cube_indices([b if b < 0 else 1 - b for b in c], n)


def union(sets):
    return sorted(set(x for s in sets for x in s))


def cond(c, zero):
    return r",\; ".join(f"{VARS[j]} = {1 - c[j] if zero else c[j]}" for j in present(c))


def idx(letter, xs):
    return ", ".join(f"{letter}_{{{x}}}" for x in xs)


def set_tex(xs):
    return r"\{" + ", ".join(map(str, xs)) + r"\}" if xs else r"\varnothing"


def sop_minterms(ts, n):
    return union(cube_indices(c, n) for c in ts)


def meet(a, b):
    out = []
    for x, y in zip(a, b):
        if x >= 0 and y >= 0 and x != y:
            return None
        out.append(x if x >= 0 else y)
    return out


def check_cubes(ts, n, k_lo, k_hi):
    need(all(len(c) == n and all(b in (-1, 0, 1) for b in c) and k_lo <= len(present(c)) <= k_hi for c in ts),
         "cubes")
    need(len({tuple(c) for c in ts}) == len(ts), "distinct terms")


def expect(ex):
    d = ex["data"]
    kind, n, ts = d["kind"], d["n"], d["terms"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    need(n == (3 if kind in ("sopMinterms", "posMaxterms") else 4), "number of variables")
    full = list(range(2 ** n))

    def term_step(c, i):
        cnd = rf"\iff {cond(c, False)} " if len(present(c)) > 1 else ""
        return step("bool.term", rf"{prod_tex(c)} = 1 {cnd}\;\Rightarrow\; {idx('m', cube_indices(c, n))}", {"i": i})

    if kind == "posMaxterms":
        check_cubes(ts, n, 2, 3)
        steps = [step("bool.sumTerm",
                      rf"{sum_term_tex(c)} = 0 \iff {cond(c, True)} \;\Rightarrow\; {idx('M', sum_zeros(c, n))}",
                      {"i": i + 1}) for i, c in enumerate(ts)]
        zs = union(sum_zeros(c, n) for c in ts)
        need(1 <= len(zs) < 2 ** n, "a non-constant function")
        steps += [step("bool.maxterms", rf"F = \prod M({', '.join(map(str, zs))})"), result(set_tex(zs))]
        return f"F = {pos_tex(ts)}", set_form(zs), steps
    if kind == "countOnes":
        check_cubes(ts, n, 1, 3)
        need(len(ts) == 3, "three terms")

        def size(c):
            return len(present(c))

        def pw(c):
            return f"2^{{{n}-{size(c)}}} = {2 ** (n - size(c))}"
        steps = [step("bool.termSize", r",\; ".join(f"|T_{{{i + 1}}}| = {pw(c)}" for i, c in enumerate(ts)))]
        singles = [2 ** (n - size(c)) for c in ts]
        pairs = []
        for i, j in [(0, 1), (0, 2), (1, 2)]:
            m = meet(ts[i], ts[j])
            name = f"T_{{{i + 1}}}T_{{{j + 1}}}"
            pairs.append(2 ** (n - size(m)) if m else 0)
            steps.append(step("bool.pair", rf"{name} = {prod_tex(m)},\; |{name}| = {pw(m)}", {"i": i + 1, "j": j + 1})
                         if m else step("bool.pairZero", f"{name} = 0", {"i": i + 1, "j": j + 1}))
        need(any(pairs), "an overlapping pair")
        m12 = meet(ts[0], ts[1])
        m123 = meet(m12, ts[2]) if m12 else None
        triple = 2 ** (n - size(m123)) if m123 else 0
        name = "T_{1}T_{2}T_{3}"
        steps.append(step("bool.triple", rf"{name} = {prod_tex(m123)},\; |{name}| = {pw(m123)}") if m123
                     else step("bool.tripleZero", f"{name} = 0"))
        total = sum(singles) - sum(pairs) + triple
        need(total == len(sop_minterms(ts, n)) and 0 < total < 2 ** n, "inclusion–exclusion agrees with the expansion")
        steps.append(step("bool.inclusionExclusion",
                          f"{' + '.join(map(str, singles))} - {' - '.join(map(str, pairs))} + {triple} = {total}"))
        steps.append(result(rf"\#\{{F = 1\}} = {total}"))
        return f"F = {sop_tex(ts)}", num(total), steps
    if kind == "combine":
        g, op = d["g"], d["op"]
        check_cubes(ts, n, 2, 3)
        check_cubes(g, n, 2, 3)
        need(len(ts) == 2 and len(g) == 2 and sop_tex(ts) != sop_tex(g), "two different functions")
        f_m, g_m = sop_minterms(ts, n), sop_minterms(g, n)
        F, G = set(f_m), set(g_m)
        h = sorted({"xor": F ^ G, "and": F & G, "andNot": G - F}[op])
        need(1 <= len(h) <= 12, "one to twelve minterms")
        q = rf"F = {sop_tex(ts)};\quad G = {sop_tex(g)};\quad H = {OP_TEX[op]}"
        return q, set_form(h), [
            step("bool.mintermsF", rf"F = {sop_tex(ts)} = \sum m({', '.join(map(str, f_m))})"),
            step("bool.mintermsG", rf"G = {sop_tex(g)} = \sum m({', '.join(map(str, g_m))})"),
            step(f"bool.{op}", rf"H = {OP_TEX[op]} = \sum m({', '.join(map(str, h))})"),
            result(set_tex(h))]
    check_cubes(ts, n, 1, 3)
    ms = sop_minterms(ts, n)
    steps = [term_step(c, i + 1) for i, c in enumerate(ts)]
    steps.append(step("bool.minterms", rf"F = \sum m({', '.join(map(str, ms))})"))
    if kind == "sopMinterms":
        need(1 <= len(ms) < 2 ** n, "a non-constant function")
        return f"F = {sop_tex(ts)}", set_form(ms), steps + [result(set_tex(ms))]
    need(kind == "maxterms", f"kind {kind}")
    zs = [x for x in full if x not in ms]
    need(1 <= len(zs) <= 12, "one to twelve maxterms")
    steps += [step("bool.complement", rf"F = \prod M({', '.join(map(str, zs))})"), result(set_tex(zs))]
    return f"F = {sop_tex(ts)}", set_form(zs), steps


def to_sympy(ts, syms, pos=False):
    def lit_s(j, b):
        return syms[j] if b == 1 else Not(syms[j])
    if pos:
        return And(*[Or(*[lit_s(j, b) for j, b in enumerate(c) if b >= 0]) for c in ts])
    return Or(*[And(*[lit_s(j, b) for j, b in enumerate(c) if b >= 0]) for c in ts])


def chk(ex):
    """SymPy's Boolean functions and truth_table (indices from the input tuples), not the steps' cube expansion."""
    d = ex["data"]
    n = d["n"]
    syms = [Symbol(v) for v in VARS[:n]]
    kind = d["kind"]
    F = to_sympy(d["terms"], syms, pos=kind == "posMaxterms")
    if kind == "combine":
        G = to_sympy(d["g"], syms)
        F = {"xor": Xor(F, G), "and": And(F, G), "andNot": And(Not(F), G)}[d["op"]]
    ones, zeros = [], []
    for inputs, value in truth_table(F, syms):
        x = int("".join(str(int(b)) for b in inputs), 2)
        (ones if bool(value) else zeros).append(x)
    if kind == "countOnes":
        got = one_value(ex)
        assert got.is_Integer and int(got) == len(ones), f"{got} != {len(ones)}"
        return
    f = answer_form(ex)
    assert f["t"] == "set"
    got = [int(x) for x in form_values(f)]
    exp = sorted(zeros if kind in ("posMaxterms", "maxterms") else ones)
    assert got == exp, f"{got} != {exp}"
