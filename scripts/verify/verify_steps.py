"""Independent verification of every worked-solution step in the published Algevia corpus (roadmap R-001).

verify_corpus_sympy.py re-derives final answers. This script re-derives the *steps*: every number, matrix,
row operation, substitution and intermediate equation shown in `solutionSteps` is recomputed from the record's
structured `data` with exact rational arithmetic (texmath.py, standard library only — no project code, no SymPy)
and compared with what the step displays. Every step kind must have a checker; an unknown kind is a failure, so
coverage cannot silently shrink.

Presentation observations that are not mathematical errors (e.g. ambiguous notation) are counted as "notes".

Usage: python -I scripts/verify/verify_steps.py [--root mathematics-ext/manifest.json | cs/manifest.json] [--only C02,C13] [--sample N]
       [--json out.json] [--jobs N]
--root picks the dataset (default: the baseline manifest.json; the extension dataset 3.0.0 is checked by steps_ext.py,
the Computer Science dataset 1.0.0 by steps_cs.py).
Exit code 0 = every step of every checked record verified.
"""
import json
import math
import multiprocessing as mp
import os
import re
import sys
import time
from collections import Counter
from fractions import Fraction
from itertools import permutations

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texmath import (  # noqa: E402
    Lin, Mat, TexError, Vec, as_mat, chain, clean, cofactor_matrix, const, cross, det, dot, evaluate, identity,
    inverse, linear_system_rows, matmul, matrix_literal, minor, same, solve_linear, split_top, term_factors,
    to_scalar, transpose,
)
from steps_ext import ExtFail, families as ext_families  # noqa: E402
from steps_cs import CsFail, families as cs_families  # noqa: E402
from steps_cs11 import families as cs11_families  # noqa: E402
from steps_m32 import families as m32_families  # noqa: E402
from steps_cs12 import families as cs12_families  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATA = os.path.join(ROOT, "app", "frontend", "public", "data")
F = Fraction


class StepFail(Exception):
    pass


def ok(cond, msg):
    if not cond:
        raise StepFail(msg)


def eq_sides(tex, ctx):
    parts = split_top(clean(tex), r"=")
    ok(len(parts) == 2, f"expected one '=', got {len(parts) - 1}")
    return evaluate(parts[0], ctx), evaluate(parts[1], ctx)


def lin_diff(tex, variables):
    lhs, rhs = eq_sides(tex, {"vars": variables})
    return lhs - rhs


def assignments(tex, ctx=None):
    out = {}
    for part in split_top(clean(tex), r","):
        if not part:
            continue
        lhs, rhs = split_top(part, r"=")
        out[lhs.strip()] = to_scalar(evaluate(rhs, ctx))
    return out


def strip_text(tex):
    return re.sub(r"\\text\{[^}]*\}", "", tex)


def frac(x):
    return F(x)


def lin_entry(e, variables):
    """Algevia linear entry: int, [a, b] (= a x + b) or {'c': [...], 'k': ...} over `variables`."""
    if isinstance(e, list):
        return Lin({"x": F(e[0])}, F(e[1]))
    if isinstance(e, dict):
        return Lin({v: F(c) for v, c in zip(variables, e["c"])}, F(e["k"]))
    return const(F(e))


def det_lin(A):
    """Leibniz determinant of a matrix of Lin entries (products may contain at most one non-constant factor)."""
    n = len(A)
    total = const(0)
    for perm in permutations(range(n)):
        inv = sum(1 for i in range(n) for j in range(i + 1, n) if perm[i] > perm[j])
        t = const(1)
        for i in range(n):
            t = t.mul(A[i][perm[i]])
        total = total + (t if inv % 2 == 0 else -t)
    return total


def fmt_juxt(v):
    return str(v) if v >= 0 else f"\\left({v}\\right)"


class Ctx:
    """Per-record state shared by step handlers."""

    def __init__(self, ex):
        self.ex = ex
        self.d = ex["data"]
        self.ans = ex["answer"]["value"]
        self.notes = Counter()
        self.state = {}


# ============================================================ C04–C06 linear equations
def lin_setup(c):
    q = c.ex["question"]["latex"]
    c.d0 = lin_diff(q, ("x",))
    a = c.d0.c.get("x", F(0))
    ok(a != 0, "original equation has no unique solution")
    c.xs = -c.d0.k / a
    ok(c.xs.denominator == 1 and c.xs == c.ans["x"], f"independent solution {c.xs} != answer {c.ans.get('x')}")
    dens = [int(m) for m in re.findall(r"\\d?frac\{(?:[^{}]|\{[^{}]*\})*\}\{(\d+)\}", q)]
    c.lcm = math.lcm(*dens) if dens else None
    c.q = q
    c.prev = c.d0  # L - R of the previous equation in the chain


def lin_equivalent(c, s):
    """expand / expandInner / collect / moveTerms keep L - R exactly (moving everything across '=' flips the sign)."""
    d = lin_diff(s["tex"], ("x",))
    a = d.c.get("x", F(0))
    ok(set(d.c) <= {"x"} and a != 0, f"step is not a linear equation in x: {d}")
    ok(-d.k / a == c.xs, f"step has solution {-d.k / a}, expected {c.xs}")
    ok(d == c.prev, f"{s['k']} changed the equation: L-R is {d}, previous step had {c.prev}")
    c.prev = d


def lin_divide(c, s):
    d = lin_diff(s["tex"], ("x",))
    lhs, rhs = eq_sides(s["tex"], {"vars": ("x",)})
    ok(lhs == Lin({"x": 1}) and rhs.is_const(), "division step must read x = value")
    a = c.prev.c.get("x", F(0))
    ok(d == c.prev.scale(1 / a), f"dividing by {a} should give x = {-c.prev.k / a}")
    c.prev = d


def lin_lcm(c, s):
    ok(c.lcm is not None, "LCM step but the equation has no fractions")
    ok(F(s["p"]["m"]) == c.lcm, f"LCM shown {s['p']['m']}, expected {c.lcm}")


def lin_multiply_lcm(c, s):
    d = lin_diff(s["tex"], ("x",))
    ok(d == c.d0.scale(c.lcm), f"multiplying by {c.lcm} should give {c.d0.scale(c.lcm)} = 0, step shows {d} = 0")
    c.prev = d


def lin_result(c, s):
    v = assignments(s["tex"])
    ok(v == {"x": c.xs}, f"result {v} != x = {c.xs}")


def lin_verify(c, s):
    vals = [to_scalar(evaluate(p.split("=")[1])) for p in split_top(clean(strip_text(s["tex"])), r",")]
    lhs, rhs = split_top(clean(c.q), r"=")
    ctx = {"vars": ("x",)}
    expect = [evaluate(lhs, ctx).at({"x": c.xs}), evaluate(rhs, ctx).at({"x": c.xs})]
    ok(vals == expect, f"substitution shows LHS, RHS = {vals}, expected {expect}")


LIN = {
    "lin.lcm": lin_lcm, "lin.multiplyLcm": lin_multiply_lcm, "lin.expand": lin_equivalent,
    "lin.expandInner": lin_equivalent, "lin.collect": lin_equivalent, "lin.moveTerms": lin_equivalent,
    "lin.divide": lin_divide, "result": lin_result, "verify.substitute": lin_verify,
}


# ============================================================ C01-A / C01-B determinants
# The 2×2 formula and 3×3 cofactor checkers work on c.L, the entries as linear forms in x, so the same checkers verify
# a numeric determinant and the expansion of a determinant equation (R-008), whose entries may contain x.
X = {"vars": ("x",)}


def numeric_minor(c, i, j):
    """Minor of A at (i, j) as Fractions; None if it still contains x."""
    rows = [[e for jj, e in enumerate(r) if jj != j] for ii, r in enumerate(c.L) if ii != i]
    if any(not e.is_const() for r in rows for e in r):
        return None
    return tuple(tuple(e.k for e in r) for r in rows)


def det_setup(c):
    A = c.d["A"]
    c.n = len(A)
    c.L = [[lin_entry(e, ("x",)) for e in r] for r in A]
    if c.d["kind"] == "evaluate":
        c.M = tuple(tuple(F(e) for e in r) for r in A)
        c.det = det(c.M)
        ok(c.det == c.ans["det"], f"independent det {c.det} != answer {c.ans['det']}")
        ok(c.ans.get("singular", False) == (c.det == 0), "answer.singular flag inconsistent")
    else:
        c.dl = det_lin(c.L)
        a = c.dl.c.get("x", F(0))
        ok(set(c.dl.c) <= {"x"} and a != 0, f"det is not linear in x with non-zero slope: {c.dl}")
        c.xs = (F(c.d["rhs"]) - c.dl.k) / a
        ok(c.xs.denominator == 1 and c.xs == c.ans["x"], f"independent x {c.xs} != answer {c.ans['x']}")
    c.state["cofactors"] = set()


def det2_formula(c, s):
    ok(re.sub(r"\s", "", s["tex"]) == r"\begin{vmatrix}a&b\\c&d\end{vmatrix}=ad-bc", "2×2 formula text changed")


def det2_substitute(c, s):
    t = term_factors(s["tex"].strip().lstrip("=").strip(), X)
    (a, b), (cc, d) = c.L
    ok(t == [(1, [a, d]), (-1, [b, cc])], f"substitution {t} != a·d - b·c with entries of A")
    c.state["substituted"] = True


def det2_products(c, s):
    ok(c.state.get("substituted", False), "products shown before the entries were substituted")
    t = term_factors(s["tex"].strip().lstrip("=").strip(), X)
    (a, b), (cc, d) = c.L
    ok(t == [(1, [a.mul(d)]), (-1, [b.mul(cc)])], f"products {t} != {a.mul(d)} - {b.mul(cc)}")
    c.state["expanded"] = True


def det_result(c, s):
    tex = re.sub(r"^\s*\\det\s*A\s*", "", s["tex"]).strip()
    segs = [p for p in split_top(clean(tex), r"=") if p]
    vals = [evaluate(p) for p in segs]
    ok(all(v == const(c.det) for v in vals), f"result chain {vals} != det {c.det}")
    if c.state.get("sarrus"):
        down, up = c.state["sarrus"]
        if len(segs) > 1:
            ok(term_factors(segs[0]) == [(1, [const(down)]), (-1, [const(up)])], f"Sarrus difference should be {down} - ({up})")


def det_singular(c, s):
    ok(c.det == 0, "marked singular but det != 0")
    c.state["singular_marked"] = True


SARRUS_DOWN = [((0, 0), (1, 1), (2, 2)), ((0, 1), (1, 2), (2, 0)), ((0, 2), (1, 0), (2, 1))]
SARRUS_UP = [((0, 2), (1, 1), (2, 0)), ((0, 0), (1, 2), (2, 1)), ((0, 1), (1, 0), (2, 2))]


def det3_diag(c, s, diags, key):
    segs = split_top(clean(s["tex"]), r"=")
    ok(len(segs) == 3, "expected 'factors = products = sum'")
    factors = [[c.M[i][j] for i, j in d] for d in diags]
    prods = [f[0] * f[1] * f[2] for f in factors]
    expect_lhs = "+".join("".join(fmt_juxt(v) for v in f) for f in factors)
    ok(re.sub(r"\s", "", s["tex"].split("=")[0]) == expect_lhs, f"diagonal factors should be {expect_lhs}")
    if any(f[k] >= 0 and f[k + 1] >= 0 for f in factors for k in range(2)):
        c.notes["sarrus_juxtaposed_factors_ambiguous"] += 1
    ok(term_factors(segs[1]) == [(1, [const(p)]) for p in prods], f"diagonal products should be {prods}")
    ok(evaluate(segs[2]) == const(sum(prods)), f"diagonal sum should be {sum(prods)}")
    c.state.setdefault("sarrus_parts", {})[key] = sum(prods)
    if len(c.state["sarrus_parts"]) == 2:
        c.state["sarrus"] = (c.state["sarrus_parts"]["down"], c.state["sarrus_parts"]["up"])


def det3_line(c, s, kind):
    line = c.d.get("line") or {}
    ok(line.get("type") == kind and s["p"]["n"] == line.get("index", -1) + 1, f"expansion {kind} {s['p']['n']} != data line {line}")
    idx = line["index"]
    c.state["line"] = [(idx, j) for j in range(3)] if kind == "row" else [(i, idx) for i in range(3)]
    if c.d["kind"] == "equation":  # only a line through x leaves every minor on it free of x
        ok(any(not c.L[i][j].is_const() for i, j in c.state["line"]), f"expansion {kind} {idx + 1} does not contain x")


def det3_cofactor(c, s):
    i, j = s["p"]["i"] - 1, s["p"]["j"] - 1
    ok((i, j) in c.state.get("line", []), f"cofactor ({i + 1},{j + 1}) not on the expansion line")
    segs = split_top(clean(s["tex"]), r"=")
    ok(re.sub(r"\s", "", segs[0]) == f"C_{{{i + 1}{j + 1}}}", f"label {segs[0]} != C_{i + 1}{j + 1}")
    m = numeric_minor(c, i, j)
    ok(m is not None and matrix_literal(segs[1]) == m, "minor matrix shown is not the minor of A")
    sign = (-1) ** (i + j)
    ok(segs[1].lstrip()[0] == ("+" if sign > 0 else "-"), "cofactor sign wrong")
    cof = sign * det(m)
    ok(all(evaluate(p) == const(cof) for p in segs[1:]), f"cofactor chain {segs[1:]} != {cof}")
    c.state["cofactors"].add((i, j))


def det3_zero(c, s):
    i, j = s["p"]["i"] - 1, s["p"]["j"] - 1
    ok((i, j) in c.state.get("line", []) and c.L[i][j] == const(0), f"zero term ({i + 1},{j + 1}) is not a zero entry on the line")
    c.state["cofactors"].add((i, j))


def det3_sum(c, s):
    ok(c.state["cofactors"] == set(c.state.get("line", [None])), "not every entry of the expansion line was handled")
    segs = split_top(clean(re.sub(r"^\s*\\det\s*(A\s*)?=", "", s["tex"])), r"=")
    nz = [(i, j) for i, j in c.state["line"] if c.L[i][j] != const(0)]
    total = c.dl if c.d["kind"] == "equation" else const(c.det)
    c.state["expanded"] = True
    if not nz:  # the whole expansion line is zero: det A = 0 with no terms
        ok(total == const(0) and all(evaluate(p) == const(0) for p in segs), "all-zero line must give det A = 0")
        return
    cof = {(i, j): (-1) ** (i + j) * det(numeric_minor(c, i, j)) for i, j in nz}
    ok(term_factors(segs[0], X) == [(1, [c.L[i][j], const(cof[i, j])]) for i, j in nz], "expansion terms a_ij·C_ij wrong")
    if len(segs) > 1:
        ok(term_factors(segs[1], X) == [(1, [c.L[i][j].scale(cof[i, j])]) for i, j in nz], "expansion products wrong")
    for p in segs[2:]:
        ok(evaluate(p, X) == total, "expansion total wrong")


def deteq_expand(c, s):
    ok(c.state.get("expanded", False), "the expansion of the determinant (ad - bc, or along a line through x) is not shown before its linear form")
    segs = split_top(clean(s["tex"]), r"=")
    ok(re.sub(r"\s", "", segs[0]) == r"\det" and len(segs) == 2, "expected '\\det = ...'")
    ok(evaluate(segs[1], {"vars": ("x",)}) == c.dl, f"det expression should be {c.dl}")
    if re.search(r"[+-]\s*0\s*$", segs[1]):
        c.notes["zero_constant_term_shown"] += 1


def deteq_set(c, s):
    lhs, rhs = eq_sides(s["tex"], {"vars": ("x",)})
    ok(lhs == c.dl and rhs == const(c.d["rhs"]), "equation should be det(x) = rhs")


def deteq_isolate(c, s):
    lhs, rhs = eq_sides(s["tex"], {"vars": ("x",)})
    d = lhs - rhs
    ok(lhs.k == 0 and rhs.is_const(), "isolation step must read a·x = b")
    ok(d == c.dl - const(c.d["rhs"]), f"isolation changed the equation: {d} = 0 instead of {c.dl - const(c.d['rhs'])} = 0")


def deteq_result(c, s):
    ok(assignments(s["tex"]) == {"x": c.xs}, f"result should be x = {c.xs}")


def deteq_verify(c, s):
    m = re.match(r"\s*\\det\\big\|_\{x=(.+?)\}(.*)$", s["tex"])
    ok(m is not None, "unexpected verification format")
    ok(to_scalar(evaluate(m.group(1))) == c.xs, "substituted x wrong")
    rhs = F(c.d["rhs"])
    vals = [evaluate(p) for p in split_top(clean(m.group(2)), r"=") if p]
    ok(c.dl.at({"x": c.xs}) == rhs and all(v == const(rhs) for v in vals), f"verification values {vals} != {rhs}")


DET = {
    "det2.formula": det2_formula, "det2.substitute": det2_substitute, "det2.products": det2_products,
    "result": lambda c, s: (deteq_result if c.d["kind"] == "equation" else det_result)(c, s),
    "det.singular": det_singular, "det3.sarrus": lambda c, s: ok(s["tex"] == r"\text{Sarrus}", "label"),
    "det3.diagDown": lambda c, s: det3_diag(c, s, SARRUS_DOWN, "down"),
    "det3.diagUp": lambda c, s: det3_diag(c, s, SARRUS_UP, "up"),
    "det3.expandRow": lambda c, s: det3_line(c, s, "row"), "det3.expandCol": lambda c, s: det3_line(c, s, "col"),
    "det3.cofactor": det3_cofactor, "det3.zeroTerm": det3_zero, "det3.sum": det3_sum,
    "deteq.expand": deteq_expand, "deteq.setEqual": deteq_set, "deteq.isolate": deteq_isolate,
    "verify.substitute": deteq_verify,
}


def det_final(c):
    if c.d["kind"] == "evaluate":
        ok(c.state.get("singular_marked", False) == (c.det == 0), "singular determinant not marked (or marked wrongly)")


# ============================================================ systems: C02 Cramer, C03, C07, C08, (C14)
def sys_setup(c):
    c.vars = tuple(c.d["vars"])
    c.A = [[F(v) for v in r] for r in c.d["A"]]
    c.b = [F(v) for v in c.d["b"]]
    sol = solve_linear(c.A, c.b)
    ok(sol is not None, "system has no unique solution")
    c.sol = dict(zip(c.vars, sol))
    ok(all(v.denominator == 1 for v in sol) and all(c.sol[v] == c.ans[v] for v in c.vars), f"independent solution {c.sol} != answer")
    c.rows = None


def sys_init_rows(c, rows, exact=True):
    if exact:
        ok(rows == [r + [bb] for r, bb in zip(c.A, c.b)], "initial system/augmented matrix differs from the exercise data")
    c.rows = [list(r) for r in rows]


def sys_start(c, s):
    sys_init_rows(c, linear_system_rows(s["tex"], c.vars))


def gauss_augmented(c, s):
    sys_init_rows(c, [list(r) for r in matrix_literal(s["tex"])])


def apply_row_ops(c, s, kind):
    ok(c.rows is not None, "row operation before the system was stated")
    n = len(c.rows)
    names = tuple(f"R_{i + 1}" for i in range(n))
    targets = []
    for op in split_top(clean(s["tex"]), r","):
        if "\\leftrightarrow" in op:
            a, b = (int(re.sub(r"\D", "", x)) - 1 for x in op.split("\\leftrightarrow"))
            ok(a != b, "swap of a row with itself")
            c.rows[a], c.rows[b] = c.rows[b], c.rows[a]
            continue
        lhs, rhs = op.split("\\leftarrow")
        t = int(re.sub(r"\D", "", lhs)) - 1
        comb = evaluate(rhs, {"vars": names})
        ok(comb.k == 0 and comb.c.get(names[t], 0) != 0, f"'{op.strip()}' is not an invertible row operation")
        new = [sum((coef * c.rows[int(nm[2:]) - 1][j] for nm, coef in comb.c.items()), F(0)) for j in range(len(c.rows[0]))]
        c.rows[t] = new
        targets.append((t, comb))
    if kind in ("gauss.eliminate", "gj.eliminate"):
        col = s["p"]["col"] - 1
        ok(targets and all(c.rows[t][col] == 0 for t, _ in targets), f"elimination did not clear column {col + 1}")
    if kind == "gj.normalize":
        ok(len(targets) == 1 and targets[0][0] == s["p"]["row"] - 1, "normalized row differs from step parameter")
        row = c.rows[targets[0][0]]
        lead = next((v for v in row[:-1] if v != 0), None)
        ok(lead == 1, f"pivot after normalization is {lead}, not 1")
    if kind == "gauss.swap":
        ok(not targets, "swap step contains other operations")


def gauss_matrix(c, s):
    shown = linear_system_rows(s["tex"], c.vars)
    ok(shown == c.rows, "displayed matrix/system differs from the result of the row operations")


def gauss_upper(c, s):
    n = len(c.vars)
    ok(all(c.rows[i][j] == 0 for i in range(n) for j in range(i)) and all(c.rows[i][i] != 0 for i in range(n)), "system is not upper triangular with non-zero pivots")


def gauss_back(c, s):
    v = s["p"]["v"]
    j = c.vars.index(v)
    eq, assign = split_top(clean(s["tex"]), r"\\Rightarrow")
    row = next((r for r in c.rows if all(x == 0 for x in r[:j]) and r[j] != 0), None)
    ok(row is not None, f"no row has {v} as its leading variable")
    lhs, rhs = split_top(eq, r"=")
    expect = [(1, [Lin({v: row[j]})])] + [(1, [const(row[u]), const(c.sol[c.vars[u]])]) for u in range(j + 1, len(c.vars)) if row[u] != 0]
    got = term_factors(lhs, {"vars": (v,)})
    flat = [(sg, [f.scale(sg) if k == 0 else f for k, f in enumerate(fs)]) for sg, fs in got]
    ok([(1, fs) for _, fs in flat] == expect, f"back-substitution terms {got} != {expect}")
    ok(evaluate(rhs) == const(row[-1]), "right-hand side differs from the reduced system")
    ok(assignments(assign) == {v: c.sol[v]}, f"{assign} != {v} = {c.sol[v]}")


def gj_rref(c, s):
    gauss_matrix(c, s)
    n = len(c.vars)
    ok(all(c.rows[i][:n] == list(identity(n)[i]) for i in range(n)), "not in reduced row echelon form")
    ok([c.rows[i][n] for i in range(n)] == [c.sol[v] for v in c.vars], "RREF column differs from the solution")


def sys_result(c, s):
    ok(assignments(s["tex"]) == c.sol, f"result {s['tex']} != {c.sol}")


def sys_verify(c, s):
    lines = [ln for ln in re.split(r"\\\\", s["tex"]) if ln.strip()]
    ok(len(lines) == len(c.A), "one substitution line per equation expected")
    for i, ln in enumerate(lines):
        lhs, rhs = split_top(clean(ln), r"=")
        expect = [(1, [const(a), const(c.sol[v])]) for a, v in zip(c.A[i], c.vars)]
        ok(term_factors(lhs) == expect, f"substitution line {i + 1} uses wrong coefficients/values")
        ok(evaluate(rhs) == const(c.b[i]) and evaluate(lhs) == const(c.b[i]), f"line {i + 1} does not evaluate to b_{i + 1}")


def cramer_D(c):
    return det(c.A)


def cramer_main(c, s):
    segs = split_top(clean(s["tex"]), r"=")
    ok(segs[0].strip() == "D" and matrix_literal(segs[1]) == tuple(map(tuple, c.A)), "D must be the determinant of A")
    ok(all(evaluate(p) == const(cramer_D(c)) for p in segs[1:]), f"D should be {cramer_D(c)}")


def cramer_nonzero(c, s):
    m = re.match(r"\s*D\s*=\s*(.+?)\\neq\s*0\s*$", s["tex"])
    ok(m and to_scalar(evaluate(m.group(1))) == cramer_D(c) != 0, "D ≠ 0 statement wrong")


def cramer_replace(c, s):
    v = s["p"]["v"]
    j = c.vars.index(v)
    Aj = tuple(tuple(c.b[i] if k == j else c.A[i][k] for k in range(len(c.vars))) for i in range(len(c.vars)))
    segs = split_top(clean(s["tex"]), r"=")
    ok(re.sub(r"\s", "", segs[0]) == f"D_{{{v}}}" and matrix_literal(segs[1]) == Aj, f"D_{v} must replace column {j + 1} by b")
    ok(all(evaluate(p) == const(det(Aj)) for p in segs[1:]), f"D_{v} should be {det(Aj)}")
    c.state.setdefault("Dv", {})[v] = det(Aj)


def cramer_ratios(c, s):
    D = cramer_D(c)
    ctx = {"D": const(D), **{f"D_{v}": const(x) for v, x in c.state.get("Dv", {}).items()}}
    parts = split_top(clean(s["tex"]), r",")
    ok(len(parts) == len(c.vars), "one ratio per unknown expected")
    for v, part in zip(c.vars, parts):
        segs = split_top(part, r"=")
        ok(segs[0].strip() == v, f"ratio order: expected {v}")
        nums = re.findall(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", segs[2])
        ok(nums and to_scalar(evaluate(nums[0][0])) == c.state["Dv"][v] and to_scalar(evaluate(nums[0][1])) == D, f"{v}: numerator/denominator must be D_{v}/D")
        ok(all(evaluate(p, ctx) == const(c.sol[v]) for p in segs[1:]), f"{v} ratio should equal {c.sol[v]}")


SYS = {
    "sys.start": sys_start, "sys.rearrange": sys_start, "gauss.augmented": gauss_augmented,
    "gauss.swap": lambda c, s: apply_row_ops(c, s, "gauss.swap"),
    "gauss.eliminate": lambda c, s: apply_row_ops(c, s, "gauss.eliminate"),
    "gj.eliminate": lambda c, s: apply_row_ops(c, s, "gj.eliminate"),
    "gj.normalize": lambda c, s: apply_row_ops(c, s, "gj.normalize"),
    "gauss.matrix": gauss_matrix, "gauss.upper": gauss_upper, "gauss.back": gauss_back, "gj.rref": gj_rref,
    "result": sys_result, "verify.substitute": sys_verify,
    "cramer.main": cramer_main, "cramer.nonzero": cramer_nonzero, "cramer.replace": cramer_replace,
    "cramer.ratios": cramer_ratios,
}


# ============================================================ C09 matrix polynomials
def poly_setup(c):
    c.A = Mat(c.d["A"])
    c.n = len(c.d["A"])
    c.coefs = [F(x) for x in c.d["coefs"]]

    def p(m):
        r, acc = Mat(identity(c.n)), Mat(tuple(tuple(F(0) for _ in range(c.n)) for _ in range(c.n)))
        for k, a in enumerate(c.coefs):
            acc = Mat(tuple(tuple(x + a * y for x, y in zip(ra, rb)) for ra, rb in zip(acc.r, r.r)))
            r = Mat(matmul(r.r, m.r))
        return acc

    c.P = p(c.A)
    c.ctx = {"A": c.A, "n": c.n, "p": p}
    ok(c.P == Mat(c.ans["P"]), "independent p(A) differs from the answer")
    c.state["terms"] = set()


def poly_chain(c, s, expect):
    vals = chain(s["tex"], c.ctx)
    ok(all(v == expect for v in vals), f"chain values {vals} != {expect}")


_POLY_TERM = re.compile(r"([+-]?)\s*(\d*|\(-?\d+\))\s*(?:A\^\{(\d+)\}|(A)(?!\^)|(I))")


def poly_coefs(expr):
    """Structural read of 'c3A^{3} + c2A^{2} + c1A + c0I' -> {power: coefficient} (independent of A's values,
    so a wrong exponent is caught even when A is nilpotent/idempotent)."""
    out, pos = {}, 0
    expr = re.sub(r"\s", "", expr)
    for m in _POLY_TERM.finditer(expr):
        ok(m.start() == pos, f"unexpected text in polynomial: {expr[pos:m.start()]}")
        k = int(m.group(3)) if m.group(3) else (1 if m.group(4) else 0)
        ok(k not in out, f"power {k} appears twice")
        coef = int(m.group(2).strip("()")) if m.group(2) else 1
        out[k] = F(coef * (-1 if m.group(1) == "-" else 1))
        pos = m.end()
    ok(pos == len(expr), f"unexpected text in polynomial: {expr[pos:]}")
    return out


def poly_define(c, s):
    lhs, rhs = split_top(clean(s["tex"]), r"=")
    ok(re.sub(r"\s", "", lhs) == "p(A)", "definition must start with p(A)")
    ok(poly_coefs(rhs) == {k: a for k, a in enumerate(c.coefs) if a != 0}, f"p(A) coefficients should be {c.coefs}")
    poly_chain(c, s, c.P)


def poly_power(c, s):
    k = s["p"]["k"]
    segs = [re.sub(r"\s", "", p) for p in split_top(clean(s["tex"]), r"=")]
    ok(segs[0] == f"A^{{{k}}}", f"power label should be A^{{{k}}}")
    ok(segs[1] == ("A\\cdotA" if k == 2 else f"A^{{{k - 1}}}\\cdotA"), "power must be computed from the previous power times A")
    r = identity(c.n)
    for _ in range(k):
        r = matmul(r, c.A.r)
    poly_chain(c, s, Mat(r))


def poly_term(c, s):
    k = s["p"]["k"]
    lhs = split_top(clean(s["tex"]), r"=")[0]
    ok(poly_coefs(lhs) == {k: c.coefs[k]}, f"term should be {c.coefs[k]}·A^{k}")
    r = identity(c.n)
    for _ in range(k):
        r = matmul(r, c.A.r)
    poly_chain(c, s, Mat(tuple(tuple(c.coefs[k] * x for x in row) for row in r)))
    ok(c.coefs[k] != 0, "term with zero coefficient shown")
    c.state["terms"].add(k)


def poly_sum(c, s):
    poly_chain(c, s, c.P)
    ok(c.state["terms"] == {k for k, a in enumerate(c.coefs) if a != 0}, "not every non-zero term was computed")


POLY = {"poly.define": poly_define, "poly.power": poly_power, "poly.term": poly_term, "poly.sum": poly_sum}


# ============================================================ C10 cofactor matrix
def cof_setup(c):
    c.M = tuple(tuple(F(v) for v in r) for r in c.d["A"])
    c.n = len(c.M)
    c.C = cofactor_matrix(c.M)
    c.ctx = {"A": Mat(c.M), "C": Mat(c.C), "n": c.n}
    ok(Mat(c.C) == Mat(c.ans["C"]), "independent cofactor matrix differs from the answer")
    if c.d.get("withAdjugate"):
        ok(Mat(transpose(c.C)) == Mat(c.ans["adj"]), "independent adjugate differs from the answer")
    c.state["entries"] = []


def cof_entry(c, s):
    i, j = s["p"]["i"] - 1, s["p"]["j"] - 1
    mpart, cpart = split_top(clean(s["tex"]), r",")
    msegs = split_top(mpart, r"=")
    ok(re.sub(r"\s", "", msegs[0]) == f"M_{{{i + 1}{j + 1}}}", "minor label")
    m = minor(c.M, i, j)
    md = det(m)
    lit = msegs[1].strip()
    if c.n == 2:
        mm = re.fullmatch(r"\|(.+)\|", lit)
        ok(mm is not None and to_scalar(evaluate(mm.group(1))) == m[0][0], "1×1 minor entry wrong")
        if m[0][0] < 0:
            c.notes["one_by_one_minor_written_with_bars_negative"] += 1
    else:
        ok(matrix_literal(lit) == m and evaluate(lit) == const(md), "minor matrix wrong")
    ok(evaluate(msegs[2]) == const(md), f"minor value should be {md}")
    csegs = split_top(cpart, r"=")
    ok(re.sub(r"\s", "", csegs[0]) == f"C_{{{i + 1}{j + 1}}}", "cofactor label")
    sign = (-1) ** (i + j)
    ok(csegs[1].strip()[0] == ("+" if sign > 0 else "-"), "cofactor sign wrong")
    inner = re.fullmatch(r"[+-]\((.+)\)", csegs[1].strip())
    ok(inner is not None and evaluate(inner.group(1)) == const(md), "cofactor must use the minor value")
    ok(all(evaluate(p) == const(sign * md) for p in csegs[1:]), f"cofactor should be {sign * md}")
    c.state["entries"].append((i, j))


def cof_matrix(c, s):
    ok(c.state["entries"] == [(i, j) for i in range(c.n) for j in range(c.n)], "cofactors not computed for every entry in order")
    poly_like = chain(s["tex"], c.ctx)
    ok(all(v == Mat(c.C) for v in poly_like), "cofactor matrix shown is wrong")


def cof_adj(c, s):
    ok(all(v == Mat(transpose(c.C)) for v in chain(s["tex"], c.ctx)), "adjugate shown is wrong")


def cof_check(c, s):
    vals = chain(s["tex"], c.ctx)
    ok(all(v == Mat(tuple(tuple(det(c.M) * x for x in r) for r in identity(c.n))) for v in vals), "A·C^T should equal det(A)·I")


COF = {
    "cof.definition": lambda c, s: ok(re.sub(r"\s", "", s["tex"]) == "C_{ij}=(-1)^{i+j}M_{ij}", "definition text changed"),
    "cof.entry": cof_entry, "cof.matrix": cof_matrix, "cof.adjugate": cof_adj, "cof.check": cof_check,
}


# ============================================================ C11 vector triple product
def vec_setup(c):
    a, b, cc = (Vec(c.d[k]) for k in "abc")
    c.vecs = {"a": a, "b": b, "c": cc}
    c.left = Vec(cross(a.v, cross(b.v, cc.v)))
    c.right = Vec(cross(cross(a.v, b.v), cc.v))
    c.ctx = {"bf:a": a, "bf:b": b, "bf:c": cc}
    form = c.d["form"]
    if form in ("left", "both"):
        ok(Vec(c.ans["left"]) == c.left, "independent a×(b×c) differs from answer")
    if form in ("right", "both"):
        ok(Vec(c.ans["right"]) == c.right, "independent (a×b)×c differs from answer")


VEC_OPERANDS = {
    r"\mathbf{b}\times\mathbf{c}": ("b", "c"), r"\mathbf{a}\times\mathbf{b}": ("a", "b"),
    r"\mathbf{a}\times(\mathbf{b}\times\mathbf{c})": ("a", "bc"), r"(\mathbf{a}\times\mathbf{b})\times\mathbf{c}": ("ab", "c"),
}


def vec_cross_step(c, s):
    segs = split_top(clean(s["tex"]), r"=")
    key = re.sub(r"\s", "", segs[0])
    ok(key in VEC_OPERANDS, f"unexpected product {segs[0]}")
    named = {**{k: v.v for k, v in c.vecs.items()}, "bc": cross(c.vecs["b"].v, c.vecs["c"].v), "ab": cross(c.vecs["a"].v, c.vecs["b"].v)}
    u, w = (named[x] for x in VEC_OPERANDS[key])
    rows = re.search(r"\\begin\{vmatrix\}(.*)\\end\{vmatrix\}", s["tex"], re.S).group(1)
    r = [[to_scalar(evaluate(x)) for x in ln.split("&")] for ln in re.split(r"\\\\", rows)[1:]]
    ok(tuple(r[0]) == u and tuple(r[1]) == w, "determinant rows are not the operands")
    vals = [evaluate(p, c.ctx) for p in segs]
    ok(all(v == Vec(cross(u, w)) for v in vals), f"cross product should be {cross(u, w)}")


def vec_identity(c, s):
    segs = split_top(clean(s["tex"]), r"=")
    key = re.sub(r"\s", "", segs[0])
    if key == r"(\mathbf{a}\cdot\mathbf{c})\mathbf{b}-(\mathbf{a}\cdot\mathbf{b})\mathbf{c}":
        target, terms = c.left, [(dot(c.vecs["a"].v, c.vecs["c"].v), "b"), (dot(c.vecs["a"].v, c.vecs["b"].v), "c")]
    elif key == r"(\mathbf{a}\cdot\mathbf{c})\mathbf{b}-(\mathbf{b}\cdot\mathbf{c})\mathbf{a}":
        target, terms = c.right, [(dot(c.vecs["a"].v, c.vecs["c"].v), "b"), (dot(c.vecs["b"].v, c.vecs["c"].v), "a")]
    else:
        raise StepFail(f"unknown identity {segs[0]}")
    shown = re.findall(r"([+-]?)\s*(\(\s*-?\d+\s*\)|-?\d+)\s*\\langle([^\\]*)\\rangle", segs[1])
    ok(len(shown) == 2 and shown[1][0] == "-", "identity should show s1<b> - s2<c>")
    got = [(to_scalar(evaluate(sc)), Vec([to_scalar(evaluate(x)) for x in v.split(",")])) for _, sc, v in shown]
    ok(got == [(terms[0][0], c.vecs[terms[0][1]]), (terms[1][0], c.vecs[terms[1][1]])], f"identity coefficients/vectors {got} wrong")
    ok(all(evaluate(p, c.ctx) == target for p in segs), "identity value wrong")


def vec_compare(c, s):
    ok(s["p"]["equal"] == ("true" if c.left == c.right else "false"), "comparison flag wrong")


VEC = {"vec.inner": vec_cross_step, "vec.outer": vec_cross_step, "vec.identity": vec_identity, "vec.compare": vec_compare}


# ============================================================ C12 Gauss-Seidel
def gs_setup(c):
    c.A = [[F(v) for v in r] for r in c.d["A"]]
    c.b = [F(v) for v in c.d["b"]]
    c.n = len(c.A)
    c.vars = ("x", "y", "z")[: c.n]
    sol = solve_linear(c.A, c.b)
    ok(sol is not None and all(v.denominator == 1 for v in sol), "no unique integer solution")
    c.exact = dict(zip(c.vars, sol))
    ok(all(c.exact[v] == c.ans["exact"][v] for v in c.vars), "independent exact solution differs from answer")
    tol = F(c.d["tolerance"])
    x = [F(v) for v in c.d["x0"]]
    rows, conv = [], False
    for k in range(1, c.d["iterations"] + 1):
        old = list(x)
        for i in range(c.n):
            x[i] = (c.b[i] - sum((c.A[i][j] * x[j] for j in range(c.n) if j != i), F(0))) / c.A[i][i]
        change = max(abs(p - q) for p, q in zip(x, old))
        res = max(abs(c.b[i] - sum((c.A[i][j] * x[j] for j in range(c.n)), F(0))) for i in range(c.n))
        rows.append((list(x), change, res))
        if change < tol:
            conv = True
            break
    c.rows, c.conv = rows, conv
    ok(c.ans["iterationsPerformed"] == len(rows) and c.ans["converged"] == conv, "iteration count/convergence flag in answer wrong")
    ok(all(close(c.ans["approximation"][i], rows[-1][0][i], c.d["digits"]) for i in range(c.n)), "answer approximation wrong")
    c.state["k"] = 0


def close(text, exact, digits):
    text = text.strip()
    ok(re.fullmatch(r"-?\d+\.\d{%d}" % digits, text) is not None, f"{text} should have {digits} decimals")
    return abs(F(text) - exact) <= F(1, 2 * 10 ** digits)


def gs_dominance(c, s):
    parts = split_top(clean(s["tex"]), r",")
    ok(len(parts) == c.n, "one dominance inequality per row")
    for i, p in enumerate(parts):
        lhs, rhs = p.split(">")
        inside = [to_scalar(evaluate(x)) for x in re.findall(r"\|([^|]*)\|", p)]
        ok(inside == [c.A[i][i]] + [c.A[i][j] for j in range(c.n) if j != i], f"row {i + 1}: entries inside |·| must be the signed matrix entries")
        ok(evaluate(lhs) == const(abs(c.A[i][i])), f"row {i + 1}: |a_ii| wrong")
        t = term_factors(rhs)
        ok(t == [(1, [const(abs(c.A[i][j]))]) for j in range(c.n) if j != i], f"row {i + 1}: off-diagonal sum |a_ij| + ... wrong")
        ok(abs(c.A[i][i]) > sum(abs(c.A[i][j]) for j in range(c.n) if j != i), f"row {i + 1} is not strictly dominant")


def gs_formulas(c, s):
    names = {}
    tex = s["tex"]
    for i, v in enumerate(c.vars):
        tex = tex.replace(f"{v}^{{(k+1)}}", f"N_{{{i}}}").replace(f"{v}^{{(k)}}", f"O_{{{i}}}")
    lines = [ln for ln in re.split(r"\\\\", tex) if ln.strip()]
    ok(len(lines) == c.n, "one update formula per unknown")
    variables = tuple(f"N_{i}" for i in range(c.n)) + tuple(f"O_{i}" for i in range(c.n))
    for i, ln in enumerate(lines):
        lhs, rhs = split_top(clean(ln), r"=")
        ok(re.sub(r"\s", "", lhs) == f"N_{{{i}}}", f"formula {i + 1} updates the wrong unknown")
        m = re.match(r"\s*\\frac\{1\}\{(-?\d+)\}", rhs)
        ok(m is not None and F(m.group(1)) == c.A[i][i], f"formula {i + 1} must divide by a_{i + 1}{i + 1} = {c.A[i][i]}")
        if c.A[i][i] < 0:
            c.notes["gs_formula_negative_denominator"] += 1
        got = evaluate(rhs, {"vars": variables})
        terms = {f"N_{j}" if j < i else f"O_{j}": -c.A[i][j] / c.A[i][i] for j in range(c.n) if j != i}
        ok(got == Lin(terms, c.b[i] / c.A[i][i]), f"formula {i + 1} is not the Gauss-Seidel update")
        names[i] = got


def gs_initial(c, s):
    lhs, rhs = split_top(clean(s["tex"]), r"=")
    ok(re.sub(r"\s", "", lhs) == ",".join(f"{v}^{{(0)}}" for v in c.vars), "initial-vector labels wrong")
    vals = [to_scalar(evaluate(x)) for x in split_top(rhs, r",")]
    ok(vals == [F(v) for v in c.d["x0"]], "initial vector wrong")


def gs_iteration(c, s):
    k = s["p"]["k"]
    c.state["k"] += 1
    ok(k == c.state["k"] and k <= len(c.rows), f"iteration {k} out of order or beyond the stopping point")
    ok(re.match(r"\s*k=%d:" % k, s["tex"]) is not None, f"iteration label should read k={k}")
    x, change, res = c.rows[k - 1]
    dg = c.d["digits"]
    for i, v in enumerate(c.vars):
        m = re.search(r"(?<![a-z])%s \\approx (-?[\d.]+)" % v, s["tex"])
        ok(m and close(m.group(1), x[i], dg), f"{v}^({k}) should be ≈ {float(x[i]):.{dg}f}")
    m = re.search(r"\\max\|\\Delta\| \\approx (-?[\d.]+)", s["tex"])
    ok(m and close(m.group(1), change, dg + 1), f"max|Δ| at k={k} should be ≈ {float(change):.{dg + 1}f}")
    m = re.search(r"\\\|r\\\|_\\infty \\approx (-?[\d.]+)", s["tex"])
    ok(m and close(m.group(1), res, dg), f"residual at k={k} should be ≈ {float(res):.{dg}f}")


def gs_stop(c, s, converged):
    ok(converged == c.conv and s["p"]["k"] == len(c.rows) == c.state["k"] and s["p"]["tol"] == c.d["tolerance"], "stopping statement wrong")


def gs_exact(c, s):
    ok(assignments(strip_text(s["tex"])) == c.exact, "exact solution wrong")


GS = {
    "gs.dominance": gs_dominance, "gs.formulas": gs_formulas, "gs.initial": gs_initial, "gs.iteration": gs_iteration,
    "gs.converged": lambda c, s: gs_stop(c, s, True), "gs.notConverged": lambda c, s: gs_stop(c, s, False),
    "gs.exact": gs_exact,
}


# ============================================================ C13 matrix equations
def me_setup(c):
    c.n = c.d["n"]
    c.mats = {k: Mat(v) for k, v in c.d["mats"].items()}
    q = clean(c.ex["question"]["latex"])
    if re.search(r"(?<![\d.])0X", q):
        c.notes["zero_coefficient_X_in_question"] += 1
    parts = split_top(q, r",")
    eq = parts[0]
    for p in parts[1:]:  # the question's matrices must be the data matrices
        if p:
            nm, lit = split_top(p, r"=")
            ok(evaluate(lit) == c.mats[nm.strip()], f"question shows a different {nm.strip()}")
    lhs, rhs = split_top(eq, r"=")

    def F_(X):
        ctx = {**c.mats, "X": X, "n": c.n}
        v = evaluate(lhs, ctx)
        w = evaluate(rhs, ctx)
        return [x - y for rv, rw in zip(v.r, w.r) for x, y in zip(rv, rw)]

    zero = Mat(tuple(tuple(F(0) for _ in range(c.n)) for _ in range(c.n)))
    f0 = F_(zero)
    cols = []
    for p in range(c.n * c.n):
        E = [[F(0)] * c.n for _ in range(c.n)]
        E[p // c.n][p % c.n] = F(1)
        fe = F_(Mat(E))
        cols.append([a - b for a, b in zip(fe, f0)])
    L = [[cols[j][i] for j in range(c.n * c.n)] for i in range(c.n * c.n)]
    sol = solve_linear(L, [-v for v in f0])
    ok(sol is not None, "matrix equation has no unique solution")
    c.X = Mat(tuple(tuple(sol[i * c.n + j] for j in range(c.n)) for i in range(c.n)))
    ok(c.X == Mat(c.ans["X"]), f"independent X {c.X} differs from answer")
    c.ctx = {**c.mats, "X": c.X, "n": c.n}
    c.state["det"] = None


def me_clauses(tex):
    return [p for p in split_top(clean(tex), r",|\\Rightarrow") if p]


ME_FORMULAS = {  # structural shape of the solving formula (value checks alone cannot tell A^{-1} from A when A = A^{-1})
    "me.leftMultiply": re.compile(r"X=(A|\(A[+-]\d*I\))\^\{-1\}B"),
    "me.rightMultiply": re.compile(r"X=BA\^\{-1\}"),
    "me.bothSides": re.compile(r"X=A\^\{-1\}CB\^\{-1\}"),
}


def me_generic(c, s):
    if s["k"] in ME_FORMULAS:
        segs = [re.sub(r"\s", "", p) for p in split_top(clean(s["tex"]), r"=")]
        ok(ME_FORMULAS[s["k"]].fullmatch("=".join(segs[:2])) is not None, f"formula shape wrong: {'='.join(segs[:2])}")
    for cl in me_clauses(s["tex"]):
        vals = chain(cl, c.ctx)
        ok(all(same(v, vals[0]) for v in vals), f"'{cl[:60]}' is false for the solution X")


def me_det(c, s):
    for cl in me_clauses(s["tex"]):
        m = re.fullmatch(r"\s*\\det\s*=\s*(.+?)\\neq\s*0\s*", cl)
        if m:
            d = to_scalar(evaluate(m.group(1)))
            ok(d != 0, "det must be non-zero")
            c.state["det"] = d
        else:
            vals = chain(cl, c.ctx)
            ok(all(same(v, vals[0]) for v in vals) and to_scalar(vals[-1]) != 0, f"'{cl}' wrong")


def me_inverse(c, s):
    for cl in me_clauses(s["tex"]):
        segs = split_top(cl, r"=")
        base = re.fullmatch(r"\s*(.+)\^\{-1\}\s*", segs[0])
        ok(base is not None, "inverse statement must start with M^{-1}")
        K = evaluate(base.group(1), c.ctx)
        Kinv = Mat(inverse(K.r))
        for p in segs[1:]:
            m = re.fullmatch(r"\s*\\frac\{1\}\{(.+?)\}\s*\\operatorname\{adj\}\s*", p)
            if m:
                d = to_scalar(evaluate(m.group(1)))
                ok(d == det(K.r), f"1/det uses {d}, det is {det(K.r)}")
                ok(c.state["det"] in (None, d), "inverse uses a different determinant than the previous step")
            else:
                ok(evaluate(p, c.ctx) == Kinv, "inverse matrix wrong")


def me_verify(c, s):
    m = re.fullmatch(r"\s*F\(X\)\s*=\s*(.+?)\s*", clean(s["tex"]))
    ok(m is not None and evaluate(m.group(1)) == Mat(tuple(tuple(F(0) for _ in range(c.n)) for _ in range(c.n))), "F(X) should be the zero matrix")


ME = {
    "me.det": me_det, "me.inverse": me_inverse, "verify.substitute": me_verify,
    **{k: me_generic for k in ("me.isolate", "me.divideScalar", "me.collectX", "me.transpose", "me.leftMultiply",
                               "me.rightMultiply", "me.multiplyReciprocal", "me.outerDivide", "me.factor",
                               "me.bothSides", "result")},
}


# ============================================================ C14 matrix equality
def mq_setup(c):
    c.vars = tuple(c.d["vars"])
    n = c.d["n"]

    def side(terms):
        out = [[const(0) for _ in range(n)] for _ in range(n)]
        for t in terms:
            sc = F(t["s"])
            for i in range(n):
                for j in range(n):
                    out[i][j] = out[i][j] + lin_entry(t["M"][i][j], c.vars).scale(sc)
        return out

    L, R = side(c.d["lhs"]), side(c.d["rhs"])
    c.entries = {(i, j): L[i][j] - R[i][j] for i in range(n) for j in range(n)}
    eqs = [d for d in c.entries.values() if not d.is_const()]
    ok(all(d == const(0) for d in c.entries.values() if d.is_const()), "a constant entry differs between the two sides")
    # independent solve: Gaussian elimination over all entry equations
    rows = [[d.c.get(v, F(0)) for v in c.vars] + [-d.k] for d in eqs]
    sol, r = {}, [list(x) for x in rows]
    piv_rows = []
    for col in range(len(c.vars)):
        p = next((i for i in range(len(r)) if i not in piv_rows and r[i][col] != 0), None)
        ok(p is not None, f"{c.vars[col]} is not determined")
        piv_rows.append(p)
        r[p] = [x / r[p][col] for x in r[p]]
        for i in range(len(r)):
            if i != p and r[i][col] != 0:
                f = r[i][col]
                r[i] = [x - f * y for x, y in zip(r[i], r[p])]
    for col, p in enumerate(piv_rows):
        sol[c.vars[col]] = r[p][-1]
    ok(all(all(x == 0 for x in r[i]) for i in range(len(r)) if i not in piv_rows), "entry equations are inconsistent")
    c.sol = sol
    ok(all(sol[v] == c.ans[v] and sol[v].denominator == 1 for v in c.vars), f"independent solution {sol} differs from answer")
    c.nonconst = {k for k, d in c.entries.items() if not d.is_const()}
    c.state["entries"] = set()
    c.rows = None
    c.A = None


def mq_entry(c, s):
    i, j = s["p"]["i"] - 1, s["p"]["j"] - 1
    ok((i, j) in c.nonconst, "entry equation shown for an entry without unknowns")
    d = lin_diff(s["tex"], c.vars)
    e = c.entries[(i, j)]
    ok(d == e, f"entry ({i + 1},{j + 1}) equation {d} = 0 is not the matrix entry equation {e} = 0")
    c.state["entries"].add((i, j))


def mq_solve(c, s):
    v = s["p"]["v"]
    ok(assignments(s["tex"]) == {v: c.sol[v]}, f"{v} should be {c.sol[v]}")


def mq_check(c, s):
    m = re.match(r"\s*(\d+)\\ \\text\{entries\}", s["tex"])
    ok(m and int(m.group(1)) == len(c.nonconst), f"should report {len(c.nonconst)} entries")
    ok(c.state["entries"] == c.nonconst, "not every entry with unknowns was turned into an equation")
    ok(all(d.at(c.sol) == 0 for d in c.entries.values()), "solution does not satisfy every entry")


def mq_sys_start(c, s):
    rows = linear_system_rows(s["tex"], c.vars)
    for r in rows:
        d = Lin(dict(zip(c.vars, r[:-1])), -r[-1])
        ok(any(d.proportional_to(e) for e in c.entries.values() if not e.is_const()), "system row is not one of the entry equations")
    c.rows = [list(r) for r in rows]
    c.A = [r[:-1] for r in rows]
    c.b = [r[-1] for r in rows]


MQ = {
    "mq.entrywise": lambda c, s: ok("tex" not in s or not s["tex"], "unexpected text"), "mq.entry": mq_entry,
    "mq.solveEach": mq_solve, "mq.checkAll": mq_check, "sys.start": mq_sys_start,
    **{k: SYS[k] for k in ("gauss.swap", "gauss.eliminate", "gauss.matrix", "gauss.upper", "gauss.back")},
}


# ============================================================ driver
FAMILIES = {
    "C01-A": (det_setup, DET, det_final), "C01-B": (det_setup, DET, det_final),
    "C02": (sys_setup, SYS, None), "C03": (sys_setup, SYS, None), "C07": (sys_setup, SYS, None), "C08": (sys_setup, SYS, None),
    "C04": (lin_setup, LIN, None), "C05": (lin_setup, LIN, None), "C06": (lin_setup, LIN, None),
    "C09": (poly_setup, POLY, None), "C10": (cof_setup, COF, None), "C11": (vec_setup, VEC, None),
    "C12": (gs_setup, GS, None), "C13": (me_setup, ME, None), "C14": (mq_setup, MQ, None),
    **ext_families(),  # C15–C20, extension dataset 3.0.0 (Release C, D-65)
    **cs_families(),  # CS01–CS09, Computer Science dataset 1.0.0 (Release D, D-66)
    **cs11_families(),  # CS10–CS16, Computer Science dataset 1.1.0 (Release K, D-73)
    **m32_families(),  # C24 onwards, mathematics extension 3.2.0 (Algevia 3.5 Release O, D-77)
    **cs12_families(),  # CS17 onwards, Computer Science dataset 1.2.0 (Algevia 3.5 Release P, D-78)
}
ERRORS = (ExtFail, CsFail, StepFail, TexError, AssertionError, ValueError, KeyError, IndexError, ZeroDivisionError, TypeError, AttributeError)


def verify_exercise(ex):
    """Return (failures, steps_checked, notes) for one exercise record."""
    setup, handlers, final = FAMILIES[ex["category"]]
    c = Ctx(ex)
    fails = []
    try:
        setup(c)
    except ERRORS as e:
        return [{"id": ex["id"], "step": None, "kind": "setup", "error": f"{type(e).__name__}: {e}"[:300]}], 0, c.notes
    for idx, s in enumerate(ex["solutionSteps"]):
        h = handlers.get(s["k"])
        try:
            if h is None:
                raise StepFail(f"no checker for step kind {s['k']}")
            h(c, s)
        except ERRORS as e:
            fails.append({"id": ex["id"], "step": idx + 1, "kind": s["k"], "error": f"{type(e).__name__}: {e}"[:300]})
    if final:
        try:
            final(c)
        except ERRORS as e:
            fails.append({"id": ex["id"], "step": None, "kind": "final", "error": f"{type(e).__name__}: {e}"[:300]})
    return fails, len(ex["solutionSteps"]), c.notes


def verify_file(args):
    path, sample = args
    doc = json.load(open(path, encoding="utf-8"))
    out = {"records": 0, "steps": 0, "fails": [], "notes": Counter(), "kinds": Counter()}
    for i, ex in enumerate(doc["exercises"]):
        if sample and i % sample:
            continue
        f, n, notes = verify_exercise(ex)
        out["records"] += 1
        out["steps"] += n
        out["fails"].extend(f)
        out["notes"].update(notes)
        out["kinds"].update(s["k"] for s in ex["solutionSteps"])
    return doc["category"] if "category" in doc else doc["exercises"][0]["category"], out


def main(argv):
    only = argv[argv.index("--only") + 1].split(",") if "--only" in argv else None
    sample = int(argv[argv.index("--sample") + 1]) if "--sample" in argv else 0
    out_json = argv[argv.index("--json") + 1] if "--json" in argv else None
    jobs = int(argv[argv.index("--jobs") + 1]) if "--jobs" in argv else max(1, (os.cpu_count() or 2) - 1)
    root_rel = argv[argv.index("--root") + 1] if "--root" in argv else "manifest.json"
    root = json.load(open(os.path.join(DATA, root_rel), encoding="utf-8"))
    files = []
    for c in root["categories"]:
        if only and c["id"] not in only:
            continue
        mpath = os.path.join(DATA, c["manifest"])
        man = json.load(open(mpath, encoding="utf-8"))
        files += [(os.path.join(os.path.dirname(mpath), f["path"]), sample) for f in man["files"]]
    t0 = time.time()
    with mp.Pool(jobs) as pool:
        results = pool.map(verify_file, files, chunksize=1)
    cats = {}
    for cat, r in results:
        agg = cats.setdefault(cat, {"records": 0, "steps": 0, "fails": [], "notes": Counter(), "kinds": Counter()})
        for k in ("records", "steps"):
            agg[k] += r[k]
        agg["fails"] += r["fails"]
        agg["notes"].update(r["notes"])
        agg["kinds"].update(r["kinds"])
    total = {"records": sum(a["records"] for a in cats.values()), "steps": sum(a["steps"] for a in cats.values()),
             "failures": sum(len(a["fails"]) for a in cats.values()),
             "failedRecords": len({f["id"] for a in cats.values() for f in a["fails"]})}
    report = {"tool": "verify_steps.py (exact rational re-derivation, stdlib only)", "date": time.strftime("%Y-%m-%d %H:%M:%S"),
              "sampleEvery": sample or 1, "seconds": round(time.time() - t0, 1), "totals": total, "passed": total["failures"] == 0,
              "categories": {k: {"records": v["records"], "steps": v["steps"], "failures": len(v["fails"]),
                                 "failedRecords": len({f["id"] for f in v["fails"]}), "notes": dict(v["notes"]),
                                 "stepKinds": dict(v["kinds"]), "firstFailures": v["fails"][:25]} for k, v in sorted(cats.items())}}
    for k, v in report["categories"].items():
        print(f"{k:6} records {v['records']:6} steps {v['steps']:7} failures {v['failures']:5} failedRecords {v['failedRecords']:5} notes {v['notes'] or ''}")
        for f in v["firstFailures"][:3]:
            print(f"        {f['id']} step {f['step']} [{f['kind']}] {f['error']}")
    print(json.dumps({"totals": total, "passed": report["passed"], "seconds": report["seconds"]}))
    if out_json:
        with open(out_json, "w", encoding="utf-8") as fh:
            json.dump(report, fh, ensure_ascii=False, indent=1)
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
