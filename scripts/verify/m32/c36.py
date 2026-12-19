"""C36 linear algebra II: rank, an entry of the inverse, an eigenvector, a vector projection and A^k.

expect() repeats the fraction-free elimination, the cofactor computation, the eigenvector equation, the dot products
and the repeated squaring on `data` with integers and Fractions; chk() checks the answer with SymPy (Matrix.rank,
Matrix.inv, Matrix.eigenvects, the projection matrix v vᵀ/(vᵀv), Matrix ** k)."""
from fractions import Fraction
from math import gcd

import sympy as sp

from .common import form_values, answer_form, need, num, rat_tex, result, step, tuple_form

CID = "C36"
KINDS = ["linalg.eliminate", "linalg.det", "linalg.cofactor", "linalg.shift", "linalg.equation", "linalg.check",
         "linalg.dot", "linalg.normSq", "linalg.binary", "linalg.square", "linalg.combine", "result"]
LEVEL_KIND = {1: "rank", 2: "inverseEntry", 3: "eigenvector", 4: "projection", 5: "power"}


def pi(x):
    return rf"\left({x}\right)" if x < 0 else str(x)


def tex_mat(m, env="bmatrix"):
    rows = r" \\ ".join(" & ".join(str(x) for x in r) for r in m)
    return rf"\begin{{{env}}} {rows} \end{{{env}}}"


def tup(xs):
    return rf"\left({', '.join(rat_tex(Fraction(x)) for x in xs)}\right)"


def mm(X, Y):
    return [[sum(X[i][k] * Y[k][j] for k in range(len(Y))) for j in range(len(Y[0]))] for i in range(len(X))]


def minor2(A, r, c):
    return [[x for j, x in enumerate(row) if j != c] for i, row in enumerate(A) if i != r]


def det2(m):
    return m[0][0] * m[1][1] - m[0][1] * m[1][0]


def cof(A, r, c):
    return (-1 if (r + c) % 2 else 1) * det2(minor2(A, r, c))


def coef_r(a, i):
    return f"{'' if a == 1 else a}R_{{{i}}}"


def echelon(A):
    M = [list(r) for r in A]
    rows = len(M)
    steps = []
    r = 0
    for c in range(len(M[0])):
        if r >= rows:
            break
        p = -1
        for i in range(r, rows):
            if M[i][c] != 0 and (p < 0 or abs(M[i][c]) < abs(M[p][c])):
                p = i
        if p < 0:
            continue
        ops = []
        if p != r:
            M[p], M[r] = M[r], M[p]
            ops.append(rf"R_{{{r + 1}}} \leftrightarrow R_{{{p + 1}}}")
        for i in range(r + 1, rows):
            if M[i][c] == 0:
                continue
            g0 = gcd(M[r][c], M[i][c])
            a, b = M[r][c] // g0, M[i][c] // g0
            if a < 0:
                a, b = -a, -b
            row = [a * x - b * y for x, y in zip(M[i], M[r])]
            g = 0
            for x in row:
                g = gcd(g, x)
            M[i] = [x // g for x in row] if g > 1 else row
            comb = f"{coef_r(a, i + 1)} {'-' if b > 0 else '+'} {coef_r(abs(b), r + 1)}"
            ops.append(rf"R_{{{i + 1}}} \to " + (rf"\frac{{1}}{{{g}}}\left({comb}\right)" if g > 1 else comb))
        r += 1
        if ops:
            steps.append(step("linalg.eliminate", rf"{r',\; '.join(ops)}:\quad {tex_mat(M)}", {"c": c + 1}))
    return steps, r


def lin_tex(p, q):
    def t(c, x, first):
        a = x if abs(c) == 1 else f"{abs(c)}{x}"
        return f"{'-' if c < 0 else ''}{a}" if first else f" {'-' if c < 0 else '+'} {a}"
    if p == 0:
        return t(q, "y", True)
    return t(p, "x", True) + ("" if q == 0 else t(q, "y", False))


def pow_tex(e):
    return "A" if e == 1 else f"A^{{{e}}}"


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    if kind == "rank":
        A = d["A"]
        need(len(A) == 3 and len(A[0]) in (3, 4), "a 3×3 or 3×4 matrix")
        steps, rank = echelon(A)
        need(steps, "at least one elimination")
        return f"A = {tex_mat(A)}", num(rank), steps + [result(rf"\operatorname{{rank}}(A) = {rank}")]
    if kind == "inverseEntry":
        A, i, j = d["A"], d["i"], d["j"]
        C1 = [cof(A, 0, c) for c in range(3)]
        D = sum(a * c for a, c in zip(A[0], C1))
        need(D != 0, "invertible")
        m = det2(minor2(A, j - 1, i - 1))
        C = cof(A, j - 1, i - 1)
        v = Fraction(C, D)
        terms = " + ".join(rf"{pi(a)}\cdot {pi(c)}" for a, c in zip(A[0], C1))
        return (rf"A = {tex_mat(A)},\qquad \left(A^{{-1}}\right)_{{{i}{j}}}", num(v), [
            step("linalg.det", rf"\det A = a_{{11}}C_{{11}} + a_{{12}}C_{{12}} + a_{{13}}C_{{13}} = {terms} = {D}"),
            step("linalg.cofactor", rf"C_{{{j}{i}}} = (-1)^{{{j}+{i}}}{tex_mat(minor2(A, j - 1, i - 1), 'vmatrix')} = "
                                    rf"(-1)^{{{i + j}}}\cdot {pi(m)} = {C}", {"r": j, "c": i}),
            result(rf"\left(A^{{-1}}\right)_{{{i}{j}}} = \frac{{C_{{{j}{i}}}}}{{\det A}} = \frac{{{C}}}{{{D}}} = {rat_tex(v)}")])
    if kind == "eigenvector":
        A, lam = d["A"], d["lambda"]
        S = [[A[0][0] - lam, A[0][1]], [A[1][0], A[1][1] - lam]]
        need(det2(S) == 0 and any(S[0] + S[1]), "λ is an eigenvalue and A ≠ λI")
        p, q = S[0] if (S[0][0] or S[0][1]) else S[1]
        v = [Fraction(0), Fraction(1)] if q == 0 else [Fraction(1), Fraction(0)] if p == 0 else [Fraction(1), Fraction(-p, q)]
        Av = [v[0] * A[r][0] + v[1] * A[r][1] for r in (0, 1)]
        need(Av == [lam * x for x in v], "Av = λv")
        return rf"A = {tex_mat(A)},\qquad \lambda = {lam}", tuple_form(v), [
            step("linalg.shift", rf"A - \lambda I = {tex_mat(S)}"),
            step("linalg.equation", f"{lin_tex(p, q)} = 0"),
            step("linalg.check", f"A{tup(v)}^{{T}} = {tup(Av)}^{{T}} = {lam}{tup(v)}^{{T}}"),
            result(rf"\mathbf{{v}} = {tup(v)}")]
    if kind == "projection":
        u, w = d["u"], d["v"]
        s = sum(a * b for a, b in zip(u, w))
        q = sum(b * b for b in w)
        need(s != 0, "u·v ≠ 0")
        f = Fraction(s, q)
        v = [f * b for b in w]
        return (rf"\mathbf{{u}} = \left({', '.join(map(str, u))}\right),\quad \mathbf{{v}} = \left({', '.join(map(str, w))}\right)",
                tuple_form(v), [
                    step("linalg.dot", rf"\mathbf{{u}}\cdot\mathbf{{v}} = {' + '.join(rf'{pi(a)}\cdot {pi(b)}' for a, b in zip(u, w))} = {s}"),
                    step("linalg.normSq", rf"\mathbf{{v}}\cdot\mathbf{{v}} = {' + '.join(f'{pi(b)}^{{2}}' for b in w)} = {q}"),
                    result(rf"\operatorname{{proj}}_{{\mathbf{{v}}}}\mathbf{{u}} = \frac{{{s}}}{{{q}}}\,\mathbf{{v}} = "
                           rf"{rat_tex(f)}\left({', '.join(map(str, w))}\right) = {tup(v)}")])
    need(kind == "power", f"kind {kind}")
    A, k = d["A"], d["k"]
    need(3 <= k <= 7, "3 ≤ k ≤ 7")
    parts = [b for b in (16, 8, 4, 2, 1) if k & b]
    sq = {1: A}
    steps = []
    e = 2
    while e <= parts[0]:
        sq[e] = mm(sq[e // 2], sq[e // 2])
        steps.append(step("linalg.square", rf"A^{{{e}}} = {pow_tex(e // 2)}\,{pow_tex(e // 2)} = {tex_mat(sq[e])}", {"e": e}))
        e *= 2
    acc, acc_e = sq[parts[0]], parts[0]
    for p in parts[1:]:
        acc = mm(acc, sq[p])
        steps.append(step("linalg.combine", rf"A^{{{acc_e + p}}} = A^{{{acc_e}}}\,{pow_tex(p)} = {tex_mat(acc)}",
                          {"e": acc_e + p}))
        acc_e += p
    out = [step("linalg.binary", f"{k} = {' + '.join(map(str, parts))}", {"k": k})] if len(parts) > 1 else []
    out += steps[:-1] + [result(steps[-1]["tex"])]
    return rf"A = {tex_mat(A)},\qquad k = {k}", tuple_form([x for r in acc for x in r]), out


def chk(ex):
    d = ex["data"]
    k = d["kind"]
    got = form_values(answer_form(ex))
    assert all(x.is_Rational for x in got), "rational entries"
    if k == "rank":
        assert got == [sp.Matrix(d["A"]).rank()]
        return
    if k == "inverseEntry":
        A = sp.Matrix(d["A"])
        assert A.det() != 0 and got == [A.inv()[d["i"] - 1, d["j"] - 1]]
        return
    if k == "eigenvector":
        A = sp.Matrix(d["A"])
        lam = sp.Integer(d["lambda"])
        (vec,) = [vs for ev, _, vs in A.eigenvects() if ev == lam]
        assert len(vec) == 1, "a one-dimensional eigenspace"
        v = vec[0]
        lead = next(x for x in v if x != 0)
        assert list(v / lead) == got
        return
    if k == "projection":
        u, w = sp.Matrix(d["u"]), sp.Matrix(d["v"])
        P = (w * w.T) / (w.T * w)[0]
        assert list(P * u) == got
        return
    M = sp.Matrix(d["A"]) ** d["k"]
    assert list(M) == got, f"{list(M)} != {got}"
