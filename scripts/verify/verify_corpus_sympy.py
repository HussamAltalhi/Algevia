"""Independent SymPy verification of the published V2 mathematics corpus.

Re-derives every answer from the record's structured `data` using SymPy (never from solution steps or the
TypeScript engines), checks uniqueness/rank conditions, integer answers, duplicate fingerprints, id uniqueness,
manifest checksums and counts. Writes sympy-verification.json (see report_dir) and, with --stamp, records the
result in each category manifest (validation.sympy).

Usage: python -I scripts/verify/verify_corpus_sympy.py [--root mathematics-ext/manifest.json | mathematics-31/manifest.json
       | cs/manifest.json | cs-11/manifest.json] [--stamp] [--only C04,C05]
       [--sample N]
--root picks the dataset: the baseline manifest.json (default, report sympy-verification.json) or the extension
dataset 3.0.0 (report sympy-verification-ext.json); --stamp writes only the manifests of the dataset checked.
"""
import hashlib
import itertools
import json
import multiprocessing as mp
import os
import sys
import time
from fractions import Fraction

import sympy as sp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from forms import form_values, is_zero  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATA = os.path.join(ROOT, "app", "frontend", "public", "data")
X = sp.Symbol("x")


def R(v):
    return sp.Rational(str(v))


def M(a):
    return sp.Matrix([[R(v) for v in row] for row in a])


# ------------------------------------------------------------------ per-category checks
def chk_det(ex):
    d, v = ex["data"], ex["answer"]["value"]
    if d["kind"] == "evaluate":
        val = M(d["A"]).det()
        assert val == v["det"], f"det {val} != {v['det']}"
        assert isinstance(v["det"], int)
        return
    A = sp.Matrix([[X * c[0] + c[1] if isinstance(c, list) else R(c) for c in row] for row in d["A"]])
    sols = sp.solve(sp.Eq(sp.expand(A.det()), d["rhs"]), X)
    assert sols == [v["x"]], f"det-eq sols {sols} != {v['x']}"


def chk_sys(ex):
    d, v = ex["data"], ex["answer"]["value"]
    A, b = M(d["A"]), M([[t] for t in d["b"]])
    assert A.rank() == len(d["vars"]), "rank"
    syms = sp.symbols(" ".join(d["vars"]))
    syms = syms if isinstance(syms, tuple) else (syms,)
    sol = sp.linsolve((A, b), *syms)
    assert len(sol) == 1, "not unique"
    (s,) = list(sol)
    exp = [v[k] for k in d["vars"]]
    assert list(s) == exp, f"{list(s)} != {exp}"
    assert all(isinstance(t, int) for t in exp)
    if ex["category"] == "C02":
        D = A.det()
        assert D == d["D"] and D != 0
        for j, Dj in enumerate(d["Ds"]):
            Aj = A.copy()
            Aj[:, j] = b
            assert Aj.det() == Dj, "Dj"


def node_expr(n):
    t = n["t"]
    if t == "term":
        return R(n["c"]) * (X if n["x"] else 1)
    if t == "sum":
        return sp.Add(*[node_expr(i) for i in n["items"]]) if n["items"] else sp.Integer(0)
    if t == "group":
        return R(n["k"]) * node_expr(n["in"])
    if t == "frac":
        return R(n["k"]) * node_expr(n["in"]) / n["den"]
    raise ValueError(t)


def chk_lin(ex):
    e = ex["data"]["eq"]
    sols = sp.solve(sp.Eq(node_expr(e["L"]), node_expr(e["R"])), X)
    assert sols == [ex["answer"]["value"]["x"]], f"{sols}"


def chk_poly(ex):
    d = ex["data"]
    A = M(d["A"])
    P = sp.zeros(A.rows)
    for k, c in enumerate(d["coefs"]):
        P += c * (A ** k)
    assert P == M(ex["answer"]["value"]["P"])


def chk_cof(ex):
    A = M(ex["data"]["A"])
    C = A.cofactor_matrix()
    v = ex["answer"]["value"]
    assert C == M(v["C"])
    if "adj" in v:
        assert A.adjugate() == M(v["adj"])


def chk_triple(ex):
    d, v = ex["data"], ex["answer"]["value"]
    a, b, c = (sp.Matrix(d[k]) for k in ("a", "b", "c"))
    if d["form"] in ("left", "both"):
        assert a.cross(b.cross(c)) == sp.Matrix(v["left"])
    if d["form"] in ("right", "both"):
        assert (a.cross(b)).cross(c) == sp.Matrix(v["right"])


def chk_seidel(ex):
    d, v = ex["data"], ex["answer"]["value"]
    A, b = M(d["A"]), M([[t] for t in d["b"]])
    n = A.rows
    for i in range(n):
        assert abs(A[i, i]) > sum(abs(A[i, j]) for j in range(n) if j != i), "not strictly diagonally dominant"
    exact = list(A.LUsolve(b))
    assert exact == list(v["exact"].values()), "exact"
    x = [Fraction(t) for t in d["x0"]]
    tol = Fraction(d["tolerance"])
    Af = [[Fraction(int(A[i, j])) for j in range(n)] for i in range(n)]
    bf = [Fraction(t) for t in d["b"]]
    k, conv = 0, False
    for k in range(1, d["iterations"] + 1):
        ch = Fraction(0)
        for i in range(n):
            nx = (bf[i] - sum(Af[i][j] * x[j] for j in range(n) if j != i)) / Af[i][i]
            ch = max(ch, abs(nx - x[i]))
            x[i] = nx
        if ch < tol:
            conv = True
            break
    assert k == v["iterationsPerformed"] and conv == v["converged"], "iteration/convergence claim"
    for i in range(n):
        assert abs(float(x[i]) - float(v["approximation"][i])) <= 10 ** (-d["digits"]), "approximation"


def me_residual(d, Xm):
    k = [R(s) for s in d["k"]]
    mats = {name: M(a) for name, a in d["mats"].items()}
    A, B, C = mats.get("A"), mats.get("B"), mats.get("C")
    f = d["form"]
    n = d["n"]
    if f == "basic":
        return Xm + A - B
    if f == "scalar":
        return k[0] * Xm - A - B
    if f == "both_sides":
        return k[0] * Xm + A - (k[1] * Xm + B)
    if f == "transpose":
        return k[0] * Xm + A.T - B
    if f == "parentheses":
        return k[0] * (Xm - A) + B - C
    if f == "nested":
        return k[0] * (k[1] * (Xm + A) - B) - C
    if f == "fractional":
        return k[0] * (Xm + A) - B
    if f == "multiple_known":
        return k[0] * Xm + A - B - C
    if f == "AX":
        return A * Xm - B
    if f == "XA":
        return Xm * A - B
    if f == "AXB":
        return A * Xm * B - C
    if f == "combined":
        return A * Xm + k[0] * Xm - B
    raise ValueError(f)


def chk_me(ex):
    d = ex["data"]
    n = d["n"]
    syms = sp.symbols(f"x0:{n * n}")
    Xm = sp.Matrix(n, n, syms)
    eqs = list(me_residual(d, Xm))
    sol = sp.solve(eqs, syms, dict=True)
    assert len(sol) == 1 and len(sol[0]) == n * n, "not unique"
    got = [[sol[0][syms[i * n + j]] for j in range(n)] for i in range(n)]
    assert got == ex["answer"]["value"]["X"], f"{got}"


def chk_mq(ex):
    d = ex["data"]
    syms = sp.symbols(" ".join(d["vars"]))
    syms = syms if isinstance(syms, tuple) else (syms,)

    def side(terms):
        tot = sp.zeros(d["n"])
        for t in terms:
            m = sp.Matrix([[sum(R(c) * s for c, s in zip(e["c"], syms)) + R(e["k"]) for e in row] for row in t["M"]])
            tot += R(t["s"]) * m
        return tot

    eqs = [e for e in list(side(d["lhs"]) - side(d["rhs"])) if e != 0]
    sol = sp.solve(eqs, syms, dict=True)
    assert len(sol) == 1 and len(sol[0]) == len(syms), "not unique"
    exp = ex["answer"]["value"]
    assert all(sol[0][s] == exp[str(s)] for s in syms), f"{sol}"


# ------------------------------------------------------------------ extension dataset 3.0.0 (Release C, D-65)
EXT_DIGITS = "0123456789ABCDEFGHIJ"


def _value(ex):
    v = ex["answer"]["value"]["value"]
    assert isinstance(v, int), "integer answer"
    return v


def chk_base(ex):
    d = ex["data"]
    v = _value(ex)
    # the other direction: write the answer in the base and compare digit by digit
    assert sp.ntheory.digits(v, d["base"])[1:] == [EXT_DIGITS.index(ch) for ch in d["digits"]]


def chk_mod(ex):
    d = ex["data"]
    n, a, v = sp.Integer(d["n"]), sp.Integer(d["a"]), _value(ex)
    kind = d["kind"]
    if kind == "reduce":
        exp = sp.Mod(a, n)
    elif kind == "product":
        exp = sp.Mod(a * d["b"], n)
    elif kind == "power":
        exp = sp.Mod(a ** d["k"], n)
    elif kind == "inverse":
        assert sp.gcd(a, n) == 1
        exp = sp.mod_inverse(a, n)
    else:
        assert sp.gcd(a, n) == 1
        exp = sp.Mod(sp.mod_inverse(a, n) * d["b"], n)
        assert sp.Mod(a * v - d["b"], n) == 0
    assert exp == v and 0 <= v < n, f"{exp} != {v}"


def chk_gcd(ex):
    d = ex["data"]
    facs = [sp.factorint(x) for x in d["nums"]]
    primes = set().union(*facs)
    pick = min if d["kind"] == "gcd" else max
    exp = sp.prod([p ** pick(f.get(p, 0) for f in facs) for p in primes]) if primes else 1
    assert sp.Integer(exp) == _value(ex)


def chk_comb(ex):
    d = ex["data"]
    n, kind = d["n"], d["kind"]
    if kind == "factorialQuotient":
        exp = sp.factorial(n) / sp.factorial(d["m"])
    elif kind == "permutations":
        exp = sp.ff(n, d["r"])
    elif kind == "combinations":
        exp = sp.binomial(n, d["r"])
    elif kind == "arrangements":
        assert sum(d["counts"]) == n == len(d["word"])
        exp = sp.factorial(n) / sp.prod([sp.factorial(c) for c in d["counts"]])
    else:
        exp = sp.binomial(d["m"] + d["w"], d["r"]) - sp.binomial(d["m"], d["r"])
    assert exp.is_Integer and exp == _value(ex), f"{exp}"


def chk_eig(ex):
    vals = ex["answer"]["value"]["values"]
    ev = sp.Matrix(ex["data"]["A"]).eigenvals()
    exp = sorted(int(k) for k, m in ev.items() for _ in range(m) if k.is_Integer)
    assert sum(ev.values()) == len(vals) and exp == vals, f"{ev}"


def chk_sets(ex):
    d = ex["data"]
    g, v = d["given"], _value(ex)
    if d["kind"] == "divisible":
        sets = [sp.FiniteSet(*range(p, g["N"] + 1, p)) for p in g["divisors"]]
        assert len(sp.Union(*sets)) == v
        return
    if d["kind"] == "union3":
        # Venn regions from the given sizes, then real sets
        r = {"abc": g["ABC"], "ab": g["AB"] - g["ABC"], "ac": g["AC"] - g["ABC"], "bc": g["BC"] - g["ABC"]}
        r["a"] = g["A"] - r["ab"] - r["ac"] - r["abc"]
        r["b"] = g["B"] - r["ab"] - r["bc"] - r["abc"]
        r["c"] = g["C"] - r["ac"] - r["bc"] - r["abc"]
        assert all(x >= 0 for x in r.values())
        start, el = 0, {}
        for k, size in r.items():
            el[k] = set(range(start, start + size))
            start += size
        A = sp.FiniteSet(*(el["a"] | el["ab"] | el["ac"] | el["abc"]))
        B = sp.FiniteSet(*(el["b"] | el["ab"] | el["bc"] | el["abc"]))
        C = sp.FiniteSet(*(el["c"] | el["ac"] | el["bc"] | el["abc"]))
        assert (len(A), len(B), len(C), len(A & B), len(A & C), len(B & C), len(A & B & C)) == (
            g["A"], g["B"], g["C"], g["AB"], g["AC"], g["BC"], g["ABC"])
        assert len(A | B | C) == v
        return
    ab = g["AB"] if "AB" in g else g["A"] + g["B"] - g["AuB"]
    both = set(range(ab))
    A = sp.FiniteSet(*(both | set(range(1000, 1000 + g["A"] - ab))))
    B = sp.FiniteSet(*(both | set(range(2000, 2000 + g["B"] - ab))))
    assert len(A) == g["A"] and len(B) == g["B"]
    if d["kind"] == "union2":
        assert len(A | B) == v
    elif d["kind"] == "intersection2":
        assert len(A | B) == g["AuB"] and len(A & B) == v
    else:
        U = A | B | sp.FiniteSet(*range(3000, 3000 + g["U"] - len(A | B)))
        assert len(U) == g["U"] and len(U - (A | B)) == v


# ------------------------------------------------------------------ Computer Science dataset 1.0.0 (Release D, D-66)
# The answer is re-derived by the standard-library oracles of steps_cs.py (sqlite3 in memory, ipaddress, heapq, a
# unit-time scheduler, brute force, an interpreter without eval) and, where SymPy offers a different route, by SymPy:
# truth tables with sympy.logic (CS02), inversions with sympy.combinatorics (CS04), path counts by matrix powers (CS08).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I leaves the script folder off the path
import steps_cs  # noqa: E402


def chk_cs(ex):
    _, v, _ = steps_cs.EXPECT[ex["category"]](ex)
    a = ex["answer"]["value"]
    assert (a.get("sequence") if isinstance(v, list) else a.get("value")) == v
    d = ex["data"]
    if ex["category"] == "CS02" and d["kind"] != "eval":
        syms = sp.symbols(" ".join(d["vars"]))
        syms = syms if isinstance(syms, tuple) else (syms,)
        env = dict(zip(d["vars"], syms))

        def conv(e):
            if e["op"] == "var":
                return env[e["v"]]
            if e["op"] == "not":
                return sp.Not(conv(e["x"]))
            f = {"and": sp.And, "or": sp.Or, "xor": sp.Xor, "nand": sp.Nand, "nor": sp.Nor}[e["op"]]
            return f(conv(e["l"]), conv(e["r"]))

        expr = conv(d["expr"])
        col = [1 if expr.subs({x: (sp.true if b else sp.false) for x, b in zip(syms, bits)}) == sp.true else 0
               for bits in itertools.product((0, 1), repeat=len(syms))]
        assert (col if d["kind"] == "table" else sum(col)) == v
    if ex["category"] == "CS04" and d["kind"] == "insertionShifts":
        from sympy.combinatorics import Permutation
        order = sorted(d["a"])
        assert Permutation([order.index(x) for x in d["a"]]).inversions() == v
    if ex["category"] == "CS08" and d["kind"] == "count":
        n = len(d["delta"])
        M = sp.zeros(n, n)
        for s, row in enumerate(d["delta"]):
            for t in row:
                M[s, t] += 1
        P = M ** d["len"]
        assert sum(P[0, q] for q in d["accept"]) == v


# ------------------------------------------------------------------ extension dataset 3.1.0 (Release J, D-72)
# Answers are forms (exact numbers in Q(i, √d)); forms.py builds them as SymPy objects, never by parsing text.
def _form(ex):
    v = ex["answer"]["value"]
    assert set(v) == {"form"}, "answer value is a form only"
    return v["form"]


def chk_quad(ex):
    d = ex["data"]
    a, b, c = d["a"], d["b"], d["c"]
    if d["kind"] == "rearrange":
        p, q, r, s_, t = d["shown"]
        lhs, rhs = p * X**2 + q * X + r, s_ * X + t
        assert sp.expand(lhs - rhs - (a * X**2 + b * X + c)) == 0, "the shown equation reduces to ax² + bx + c = 0"
    f = _form(ex)
    assert f["t"] == "set"
    got = form_values(f)
    exp = sp.roots(sp.Poly(a * X**2 + b * X + c, X))  # {root: multiplicity}
    assert sum(exp.values()) == 2 and len(got) == len(exp), f"{len(got)} roots stored, {exp}"
    for r in exp:
        assert sum(1 for g in got if is_zero(g - r)) == 1, f"root {r} not stored exactly once"


def chk_cx(ex):
    d = ex["data"]
    z = d["z"][0] + d["z"][1] * sp.I
    w = d["w"][0] + d["w"][1] * sp.I if "w" in d else None
    k = d["kind"]
    exp = {"add": lambda: z + w, "sub": lambda: z - w, "mul": lambda: z * w, "div": lambda: z / w,
           "pow": lambda: z ** d["n"], "modQuot": lambda: sp.Abs(z / w)}[k]()
    got = form_values(_form(ex))
    assert len(got) == 1 and is_zero(got[0] - exp), f"{got} != {exp}"


def chk_prob(ex):
    d = ex["data"]
    k = d["kind"]
    if k in ("single", "twoDraws"):
        balls = [i for i, n in enumerate(d["bag"]) for _ in range(n)]
        if k == "single":
            exp = sp.Rational(sum(1 for x in balls if x == d["colour"]), len(balls))
        else:
            pairs = list(itertools.permutations(range(len(balls)), 2))
            want = sorted([d["colour"], d.get("other", d["colour"])])
            exp = sp.Rational(sum(1 for i, j in pairs if sorted([balls[i], balls[j]]) == want), len(pairs))
    elif k == "dice":
        m, n = d["faces"]
        ev = {"sumEq": lambda x, y: x + y == d["value"], "sumAtLeast": lambda x, y: x + y >= d["value"],
              "sumAtMost": lambda x, y: x + y <= d["value"], "diffEq": lambda x, y: abs(x - y) == d["value"]}[d["event"]]
        exp = sp.Rational(sum(1 for x in range(1, m + 1) for y in range(1, n + 1) if ev(x, y)), m * n)
    else:
        from sympy.stats import Bernoulli, Binomial, P  # noqa: PLC0415
        p = sp.Rational(d["p"])
        if k == "atLeastOne":
            exp = P(sp.Ge(Binomial("X", d["n"], p), 1))
        elif k == "eitherOf":
            A, B = Bernoulli("A", p), Bernoulli("B", sp.Rational(d["q"]))
            exp = P(sp.Or(sp.Eq(A, 1), sp.Eq(B, 1)))
        else:
            exp = P(sp.Eq(Binomial("X", d["n"], p), d["k"]))
    got = form_values(_form(ex))
    assert len(got) == 1 and got[0].is_Rational and got[0] == exp and 0 < exp < 1, f"{got} != {exp}"


CS_IDS = ["CS01", "CS02", "CS03", "CS04", "CS05", "CS06", "CS07", "CS08", "CS09"]


# ------------------------------------------------------------------ Computer Science dataset 1.1.0 (Release K, D-73)
# The answer is re-derived by steps_cs11.py (sqlite3 in memory, loop runs, subset enumeration, page-replacement
# simulation with a DP optimum, Python integer arithmetic); SymPy adds an independent route where it has one:
# number theory for CS14, GF(2) polynomial division for CRC, closed-form sums for loop counts.
import steps_cs11  # noqa: E402


def chk_cs11(ex):
    _, v, _ = steps_cs11.EXPECT[ex["category"]](ex)
    a = ex["answer"]["value"]
    if isinstance(v, dict):
        assert a == v
    else:
        assert (a.get("sequence") if isinstance(v, list) else a.get("value")) == v
    d, cat = ex["data"], ex["category"]
    if cat == "CS14":
        k = d["kind"]
        if k == "modPow":
            assert sp.Mod(sp.Integer(d["a"]) ** d["b"], d["m"]) == v
        elif k == "inverse":
            assert sp.mod_inverse(d["a"], d["m"]) == v
        elif k == "rsaKey":
            assert sp.isprime(d["p"]) and sp.isprime(d["q"])
            assert sp.mod_inverse(d["e"], sp.totient(d["p"] * d["q"])) == v
        elif k == "dh":
            from sympy.ntheory.residue_ntheory import is_primitive_root
            assert is_primitive_root(d["g"], d["p"])
            assert sp.Mod(sp.Integer(d["g"]) ** (d["ka"] * d["kb"]), d["p"]) == v
        elif k == "crt":
            from sympy.ntheory.modular import crt
            assert crt(d["mods"], d["r"])[0] == v
        elif k in ("rsaEncrypt", "rsaDecrypt"):
            e = d["e"] if k == "rsaEncrypt" else d["d"]
            assert sp.Mod(sp.Integer(d["x"]) ** e, d["n"]) == v
    if cat == "CS15" and d["kind"] == "crc":
        x = sp.Symbol("x")
        r = len(d["gen"]) - 1
        m = sp.Poly(d["msg"], x, modulus=2) * sp.Poly(x ** r, x, modulus=2)
        rem = m.rem(sp.Poly(d["gen"], x, modulus=2))
        coeffs = [int(c) % 2 for c in rem.all_coeffs()]
        assert [0] * (r - len(coeffs)) + coeffs == v
    if cat == "CS11" and "n" in d and d["kind"] in ("triangular", "geometric"):
        i, n = sp.symbols("i n", integer=True, nonnegative=True)
        if d["kind"] == "triangular":
            term = [n - i, i, n - i - 1, i + 1][d["v"]]
            assert sp.summation(term, (i, 0, n - 1)).subs(n, d["n"]) == v
        else:
            t = sp.ceiling(sp.log(d["n"], 2))
            assert sp.Integer(2) ** int(t) - 1 == v


import m32_sympy  # noqa: E402
import cs12_checks  # noqa: E402
import steps_cs12  # noqa: E402


def chk_cs12(ex):
    """CS 1.2.0 (Algevia 3.5 Release P, D-78): the stored answer equals the re-derivation from data, and the category's
    independent check accepts it."""
    _, v, _ = steps_cs12.EXPECT[ex["category"]](ex)
    assert ex["answer"]["value"] == v, "answer differs from the re-derivation"
    cs12_checks.CHECKS[ex["category"]](ex)


CS11_IDS = ["CS10", "CS11", "CS12", "CS13", "CS14", "CS15", "CS16"]
CHECKS = {**{c: chk_cs for c in CS_IDS}, **{c: chk_cs11 for c in CS11_IDS},
    "C01-A": chk_det, "C01-B": chk_det, "C02": chk_sys, "C03": chk_sys, "C07": chk_sys, "C08": chk_sys,
    "C04": chk_lin, "C05": chk_lin, "C06": chk_lin, "C09": chk_poly, "C10": chk_cof, "C11": chk_triple,
    "C12": chk_seidel, "C13": chk_me, "C14": chk_mq,
    "C15": chk_base, "C16": chk_mod, "C17": chk_gcd, "C18": chk_comb, "C19": chk_eig, "C20": chk_sets,
    "C21": chk_quad, "C22": chk_cx, "C23": chk_prob,
    **m32_sympy.CHECKS,  # C24 onwards, extension dataset 3.2.0 (Algevia 3.5 Release O, D-77)
    **{c: chk_cs12 for c in cs12_checks.CHECKS},  # CS17 onwards, CS dataset 1.2.0 (Algevia 3.5 Release P, D-78)
}


def verify_file(args):
    path, sample = args
    raw = open(path, "rb").read()
    doc = json.loads(raw)
    fails, n = [], 0
    for i, ex in enumerate(doc["exercises"]):
        if sample and i % sample:
            continue
        n += 1
        try:
            assert ex["verification"]["passed"] is True
            CHECKS[ex["category"]](ex)
        except Exception as e:  # noqa: BLE001
            fails.append({"id": ex["id"], "error": repr(e)[:300]})
    meta = [(ex["id"], ex["fingerprint"], ex.get("crossFingerprint"), ex["category"]) for ex in doc["exercises"]]
    return path, hashlib.sha256(raw).hexdigest(), n, fails, meta


def report_dir(stamp, partial, env=None):
    """Folder for sympy-verification.json (AUD-018, same rule as app/frontend/scripts/evidence.ts).

    The tracked reports/data/ copy is the evidence for the published corpus: only a full run replaces it, and only
    when that run stamps the manifests (--stamp) or evidence is refreshed on purpose (ALGEVIA_EVIDENCE=1). Ordinary
    checks and partial runs (--only, --sample) write to the git-ignored reports/local/latest/data/.
    """
    env = os.environ if env is None else env
    if not partial and (stamp or env.get("ALGEVIA_EVIDENCE") == "1"):
        return os.path.join(ROOT, "reports", "data")
    return os.path.join(ROOT, "reports", "local", "latest", "data")


def main():
    stamp = "--stamp" in sys.argv
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else None
    sample = int(sys.argv[sys.argv.index("--sample") + 1]) if "--sample" in sys.argv else 0
    root_rel = sys.argv[sys.argv.index("--root") + 1] if "--root" in sys.argv else "manifest.json"
    root = json.load(open(os.path.join(DATA, root_rel), encoding="utf-8"))
    t0 = time.time()
    jobs, manifests = [], {}
    for c in root["categories"]:
        if only and c["id"] not in only:
            continue
        mpath = os.path.join(DATA, c["manifest"])
        man = json.load(open(mpath, encoding="utf-8"))
        manifests[c["id"]] = (mpath, man)
        for f in man["files"]:
            jobs.append((os.path.join(os.path.dirname(mpath), f["path"]), sample))
    with mp.Pool(max(1, (os.cpu_count() or 2) - 1)) as pool:
        results = pool.map(verify_file, jobs, chunksize=1)
    by_path = {r[0]: r for r in results}
    report = {"tool": f"sympy {sp.__version__}", "date": time.strftime("%Y-%m-%d %H:%M:%S"), "sampleEvery": sample or 1, "categories": [], "duplicates": {}}
    ids, fps, cross = {}, {}, {}
    total_checked = total_fail = 0
    for cid, (mpath, man) in manifests.items():
        checked, fails, sha_bad, count = 0, [], [], 0
        for f in man["files"]:
            p = os.path.join(os.path.dirname(mpath), f["path"])
            _, sha, n, fl, meta = by_path[p]
            if sha != f["sha256"]:
                sha_bad.append(f["path"])
            checked += n
            fails += fl
            count += len(meta)
            for (i, fp, cf, cat) in meta:
                ids[i] = ids.get(i, 0) + 1
                fps[(cat, fp)] = fps.get((cat, fp), 0) + 1
                if cf:
                    cross[cf] = cross.get(cf, 0) + 1
        ok = not fails and not sha_bad and count == man["exerciseCount"]
        report["categories"].append({"id": cid, "records": count, "manifestCount": man["exerciseCount"], "checked": checked, "failed": len(fails), "failures": fails[:20], "checksumMismatches": sha_bad, "passed": ok})
        total_checked += checked
        total_fail += len(fails)
        if stamp:
            man["validation"]["sympy"] = ("passed" if ok else "FAILED") + f" ({report['date']}, {report['tool']}, checked {checked}/{count})"
            json.dump(man, open(mpath, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    report["duplicates"] = {
        "duplicateIds": [k for k, v in ids.items() if v > 1][:50],
        "duplicateFingerprints": sum(1 for v in fps.values() if v > 1),
        "duplicateCrossFingerprints": sum(1 for v in cross.values() if v > 1),
    }
    report["totals"] = {"records": sum(c["records"] for c in report["categories"]), "checked": total_checked, "failed": total_fail, "seconds": round(time.time() - t0, 1)}
    report["passed"] = total_fail == 0 and all(c["passed"] for c in report["categories"]) and not report["duplicates"]["duplicateIds"] and report["duplicates"]["duplicateFingerprints"] == 0 and report["duplicates"]["duplicateCrossFingerprints"] == 0
    out_dir = report_dir(stamp, partial=bool(only or sample))
    os.makedirs(out_dir, exist_ok=True)
    report["dataset"] = {"root": root_rel, "version": root["datasetVersion"]}
    name = {"manifest.json": "sympy-verification.json", "cs/manifest.json": "sympy-verification-cs.json",
            "mathematics-31/manifest.json": "sympy-verification-31.json",
            "mathematics-32/manifest.json": "sympy-verification-32.json",
            "cs-11/manifest.json": "sympy-verification-cs11.json",
            "cs-12/manifest.json": "sympy-verification-cs12.json"}.get(root_rel, "sympy-verification-ext.json")
    out_path = os.path.join(out_dir, name)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1)
    print(json.dumps({k: report[k] for k in ("totals", "duplicates", "passed")}, indent=1))
    for c in report["categories"]:
        print(c["id"], c["records"], "checked", c["checked"], "failed", c["failed"], "OK" if c["passed"] else "FAIL", c["failures"][:2])
    print("report written to", os.path.relpath(out_path, ROOT).replace(os.sep, "/"))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
