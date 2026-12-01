"""pytest for the worked-solution step verifier (scripts/verify/verify_steps.py, roadmap R-001).

1. The exact helpers agree with SymPy (property tests).
2. The LaTeX evaluator reads the shapes the corpus uses and rejects ambiguous input.
3. Real records of every subcategory verify cleanly.
4. Mutation test: changing any single number, dropping a minus sign or turning '+' into '-' anywhere in any step
   of one record per subcategory must be reported. Only provably equivalent mutants are exempt (a sign on a
   literal zero), so the verifier cannot pass vacuously.
"""
import copy
import glob
import json
import os
import re
import sys
from fractions import Fraction

import pytest
import sympy as sp
from hypothesis import given, settings, strategies as st

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts", "verify"))
import texmath as T  # noqa: E402
import verify_steps as V  # noqa: E402

DATA = os.path.join(ROOT, "app", "frontend", "public", "data", "mathematics")
small = st.integers(min_value=-9, max_value=9)


@settings(max_examples=150, deadline=None)
@given(st.integers(min_value=1, max_value=4).flatmap(lambda n: st.lists(st.lists(small, min_size=n, max_size=n), min_size=n, max_size=n)))
def test_det_and_inverse_match_sympy(m):
    M = sp.Matrix(m)
    assert T.det(m) == M.det()
    if M.det() != 0:
        inv = T.inverse(tuple(tuple(Fraction(v) for v in r) for r in m))
        assert sp.Matrix(inv) == M.inv()


@settings(max_examples=100, deadline=None)
@given(st.lists(st.lists(small, min_size=3, max_size=3), min_size=3, max_size=3), st.lists(small, min_size=3, max_size=3))
def test_solve_linear_matches_sympy(a, b):
    M = sp.Matrix(a)
    got = T.solve_linear(a, b)
    if M.det() == 0:
        assert got is None
    else:
        assert sp.Matrix(got) == M.LUsolve(sp.Matrix(b))


def test_evaluator_reads_corpus_shapes():
    A, B, C = T.as_mat([[1, 3], [0, -1]]), T.as_mat([[1, 1], [0, 1]]), T.as_mat([[12, 20], [-3, -7]])
    ctx = {"A": A, "B": B, "C": C, "n": 2, "X": T.as_mat([[3, -4], [3, 4]])}
    vals = T.chain(r"X = A^{-1}CB^{-1} = \begin{bmatrix} 3 & -4 \\ 3 & 4 \end{bmatrix}", ctx)
    assert all(v == vals[0] for v in vals)
    assert T.evaluate(r"{\def\arraystretch{1.5}\begin{bmatrix} -\frac{1}{3} & \frac{1}{3} \end{bmatrix}}") == T.Mat([[Fraction(-1, 3), Fraction(1, 3)]])
    assert T.evaluate(r"\begin{vmatrix} 1 & -7 \\ 9 & 10 \end{vmatrix}") == T.const(73)
    assert T.term_factors(r"\left(-11\right)\cdot73 + 8\cdot\left(-15\right)") == [(1, [T.const(-11), T.const(73)]), (1, [T.const(8), T.const(-15)])]
    assert T.term_factors(r"|0| + |-3|") == [(1, [T.const(0)]), (1, [T.const(3)])]
    rows = T.linear_system_rows(r"\left\{\begin{array}{rcrcl} 4x & - & 5y & = & 57 \\  &  & -y & = & 25 \end{array}\right.", ("x", "y"))
    assert rows == [[4, -5, 57], [0, -1, 25]]
    assert T.evaluate(r"-3\left\{ 2x - \left[ x + 1 \right] \right\}", {"vars": ("x",)}) == T.Lin({"x": -3}, 3)
    a, b, c = T.Vec([-3, 2, -1]), T.Vec([2, 4, 4]), T.Vec([5, 1, 3])
    v = T.evaluate(r"\mathbf{a}\times(\mathbf{b}\times\mathbf{c})", {"bf:a": a, "bf:b": b, "bf:c": c})
    assert v == T.Vec([-22, -62, -58])


@pytest.mark.parametrize("bad", ["3 4", r"\begin{bmatrix} 1 & 2 \\ 3 \end{bmatrix}", r"\frac{1}{0}", "2 +"])
def test_evaluator_rejects_ambiguous_or_invalid(bad):
    with pytest.raises(T.TexError):
        T.evaluate(bad)


def one_per_subcategory():
    seen, out = set(), []
    for f in sorted(glob.glob(os.path.join(DATA, "*", "level-*", "part-*.json"))):
        for ex in json.load(open(f, encoding="utf-8"))["exercises"]:
            key = (ex["category"], ex["subcategory"])
            if key not in seen:
                seen.add(key)
                out.append(ex)
    return out


RECORDS = one_per_subcategory()


def test_every_subcategory_verifies():
    assert len({ex["category"] for ex in RECORDS}) == 15
    for ex in RECORDS:
        fails, n, _ = V.verify_exercise(ex)
        assert not fails, fails
        assert n == len(ex["solutionSteps"])


_NUM = re.compile(r"(?<![A-Za-z_])\d+(?:\.\d+)?")
_SKIP = re.compile(r"\\def\\arraystretch\{[\d.]+\}")


def mutations(tex):
    skip = [(m.start(), m.end()) for m in _SKIP.finditer(tex)]
    for m in _NUM.finditer(tex):
        if any(a <= m.start() < b for a, b in skip):
            continue
        t = m.group(0)
        new = f"{int(t.split('.')[0]) + 1}.{t.split('.')[1]}" if "." in t else str(int(t) + 1)
        yield tex[: m.start()] + new + tex[m.end():]
    for m in re.finditer(r"(?<![\\A-Za-z])-(?=\s*[\dA-Za-z\\(])", tex):
        if re.match(r"\s*0(?![\d.])", tex[m.end():]):
            continue  # -0 -> 0 is an equivalent mutant
        yield tex[: m.start()] + tex[m.end():]
    for m in re.finditer(r" \+ ", tex):
        if re.match(r"0(?![\d.])", tex[m.end():]):
            continue  # +0 -> -0 is an equivalent mutant
        yield tex[: m.start()] + " - " + tex[m.end():]


def test_single_mutations_are_detected():
    total, missed = 0, []
    for ex in RECORDS:
        for i, s in enumerate(ex["solutionSteps"]):
            for new in mutations(s.get("tex", "")):
                m = copy.deepcopy(ex)
                m["solutionSteps"][i]["tex"] = new
                total += 1
                if not V.verify_exercise(m)[0]:
                    missed.append((ex["id"], i + 1, s["k"], new[:120]))
    assert total > 5000
    assert not missed, missed[:10]


def test_determinant_equation_must_show_its_expansion():
    # R-008: before the linear form "det = ax + b", the solution writes out ad - bc with x (2×2) or the cofactor
    # expansion along a row/column through x (3×3). Records without it failed until the corpus was rebuilt.
    eqs = [e for e in RECORDS if e["data"].get("kind") == "equation"]
    assert {(e["category"], e["difficulty"]) for e in eqs} == {("C01-A", 4), ("C01-A", 5), ("C01-B", 5)}
    for ex in eqs:
        assert not V.verify_exercise(ex)[0]
        m = copy.deepcopy(ex)
        k = [s["k"] for s in m["solutionSteps"]].index("deteq.expand")
        assert k >= 3
        m["solutionSteps"] = m["solutionSteps"][k:]
        fails = V.verify_exercise(m)[0]
        assert any("expansion of the determinant" in f["error"] for f in fails), fails


def test_three_by_three_expansion_line_must_contain_x():
    ex = next(e for e in RECORDS if e["category"] == "C01-B" and e["data"].get("kind") == "equation")
    A = ex["data"]["A"]
    r = next(i for i, row in enumerate(A) if all(not isinstance(v, list) for v in row))  # a row without x
    m = copy.deepcopy(ex)
    m["data"]["line"] = {"type": "row", "index": r}
    m["solutionSteps"][0] = {"k": "det3.expandRow", "p": {"n": r + 1}}
    fails = V.verify_exercise(m)[0]
    assert any("does not contain x" in f["error"] for f in fails), fails


def test_unknown_step_kind_fails():
    ex = copy.deepcopy(RECORDS[0])
    ex["solutionSteps"].append({"k": "made.up", "tex": "1"})
    fails, _, _ = V.verify_exercise(ex)
    assert any("no checker" in f["error"] for f in fails)


def test_answer_disagreeing_with_data_fails_setup():
    ex = copy.deepcopy(next(e for e in RECORDS if e["category"] == "C13"))
    ex["answer"]["value"]["X"][0][0] += 1
    fails, _, _ = V.verify_exercise(ex)
    assert fails and fails[0]["kind"] == "setup"
