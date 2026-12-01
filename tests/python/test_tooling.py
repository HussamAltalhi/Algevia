"""pytest for the offline Python tooling: SymPy verifier checks and the SQLite→JSON migration exporter."""
import json
import os
import sqlite3
import sys

import pytest
from hypothesis import given, settings, strategies as st

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts", "verify"))
sys.path.insert(0, os.path.join(ROOT, "scripts", "migrate"))
import verify_corpus_sympy as V  # noqa: E402
import export_sqlite as E  # noqa: E402


def det_ex(A, det):
    return {"category": "C01-B", "data": {"kind": "evaluate", "A": A}, "answer": {"value": {"det": det}}}


def test_det_check_accepts_correct_and_rejects_wrong():
    V.chk_det(det_ex([[2, 5, 4], [-2, 3, 4], [-3, -5, 4]], 120))
    with pytest.raises(AssertionError):
        V.chk_det(det_ex([[2, 5, 4], [-2, 3, 4], [-3, -5, 4]], 121))


def test_system_check_requires_unique_integer_solution():
    ex = {"category": "C03", "data": {"A": [[1, 1], [1, -1]], "b": [5, 1], "vars": ["x", "y"]}, "answer": {"value": {"x": 3, "y": 2}}}
    V.chk_sys(ex)
    ex["data"]["A"] = [[1, 1], [2, 2]]
    ex["data"]["b"] = [5, 10]
    with pytest.raises(AssertionError):
        V.chk_sys(ex)


def test_linear_equation_ast():
    t = lambda c, x: {"t": "term", "c": str(c), "x": x}  # noqa: E731
    eq = {"t": "eq", "L": {"t": "sum", "items": [{"t": "frac", "k": "1", "den": 3, "in": {"t": "sum", "items": [t(2, True), t(-1, False)]}}]}, "R": {"t": "sum", "items": [t(3, False)]}}
    V.chk_lin({"data": {"eq": eq}, "answer": {"value": {"x": 5}}})
    with pytest.raises(AssertionError):
        V.chk_lin({"data": {"eq": eq}, "answer": {"value": {"x": 4}}})


@settings(max_examples=40, deadline=None)
@given(st.lists(st.integers(-5, 5), min_size=9, max_size=9))
def test_cofactor_check_matches_sympy(vals):
    import sympy as sp
    A = [vals[0:3], vals[3:6], vals[6:9]]
    C = sp.Matrix(A).cofactor_matrix().tolist()
    V.chk_cof({"data": {"A": A}, "answer": {"value": {"C": [[int(v) for v in r] for r in C]}}})


def test_sqlite_export_roundtrip(tmp_path):
    db = tmp_path / "t.sqlite"
    c = sqlite3.connect(db)
    c.execute("create table clues(id text primary key, answer text, n integer)")
    c.executemany("insert into clues values (?,?,?)", [("a", "الرياض", 6), ("b", "مكة", 3)])
    c.commit()
    c.close()
    before = E.sha256_file(str(db))
    assert E.main(str(db), str(tmp_path / "out")) == 0
    man = json.load(open(tmp_path / "out" / "manifest.json", encoding="utf-8"))
    assert man["verified"] and man["tables"][0]["records"] == 2
    rows = [json.loads(l) for l in open(tmp_path / "out" / "clues.jsonl", encoding="utf-8")]
    assert rows[0]["answer"] == "الرياض"
    assert E.sha256_file(str(db)) == before  # source untouched (read-only)


def test_published_corpus_report_passed():
    rep = json.load(open(os.path.join(ROOT, "reports", "data", "sympy-verification.json"), encoding="utf-8"))
    assert rep["passed"] and rep["totals"]["records"] == 51000 and rep["totals"]["checked"] == 51000


def test_only_full_stamped_or_requested_runs_replace_the_tracked_report():
    # AUD-018: before, every run wrote the tracked report — a `--only C04` run replaced the 51,000-record report with
    # a 5,000-record one and test_published_corpus_report_passed failed.
    tracked = os.path.join(ROOT, "reports", "data")
    run = os.path.join(ROOT, "reports", "local", "latest", "data")
    assert V.report_dir(stamp=False, partial=False, env={}) == run
    assert V.report_dir(stamp=False, partial=False, env={"ALGEVIA_EVIDENCE": "true"}) == run
    assert V.report_dir(stamp=True, partial=False, env={}) == tracked
    assert V.report_dir(stamp=False, partial=False, env={"ALGEVIA_EVIDENCE": "1"}) == tracked
    assert V.report_dir(stamp=True, partial=True, env={"ALGEVIA_EVIDENCE": "1"}) == run
