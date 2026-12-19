"""pytest for the Computer Science dataset 1.0.0 verifiers (Algevia 3.0 Release D, D-66): CS01–CS09.

1. One published record of every subcategory passes the step checker (steps_cs.py via verify_steps.py) and the
   answer check of verify_corpus_sympy.py (SymPy logic, permutations and matrix powers where they apply).
2. Mutation test: changing any single number, dropping a minus sign or turning '+' into '-' in any step is reported.
3. A wrong answer (value or sequence), a question that does not match its data and a missing step fail.
4. SQL isolation: queries run only against a throw-away in-memory SQLite database built from the record; a query
   that writes, attaches a database or holds a second statement is refused before it runs.
"""
import copy
import glob
import json
import os
import sys

import pytest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts", "verify"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import steps_cs as C  # noqa: E402
import verify_corpus_sympy as S  # noqa: E402
import verify_steps as V  # noqa: E402
from test_verify_steps import mutations  # noqa: E402

CS = os.path.join(ROOT, "app", "frontend", "public", "data", "cs")


def one_per_subcategory():
    seen, out = set(), []
    for f in sorted(glob.glob(os.path.join(CS, "*", "level-*", "part-*.json"))):
        for ex in json.load(open(f, encoding="utf-8"))["exercises"]:
            key = (ex["category"], ex["subcategory"])
            if key not in seen:
                seen.add(key)
                out.append(ex)
    return out


RECORDS = one_per_subcategory()
SQL = [ex for ex in RECORDS if ex["category"] == "CS03"]


def test_every_cs_subcategory_verifies():
    assert {ex["category"] for ex in RECORDS} == {f"CS0{i}" for i in range(1, 10)}
    assert len(RECORDS) >= 45
    for ex in RECORDS:
        fails, n, _ = V.verify_exercise(ex)
        assert not fails, fails
        assert n == len(ex["solutionSteps"])
        S.CHECKS[ex["category"]](ex)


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
    assert total > 500
    assert not missed, missed[:10]


def wrong(ex):
    m = copy.deepcopy(ex)
    v = m["answer"]["value"]
    if "sequence" in v:
        v["sequence"][-1] += 1
    else:
        v["value"] += 1
    return m


@pytest.mark.parametrize("i", range(45))
def test_wrong_answer_fails_both_verifiers(i):
    m = wrong(RECORDS[i])
    assert V.verify_exercise(m)[0]
    with pytest.raises(AssertionError):
        S.CHECKS[m["category"]](m)


def test_question_must_match_data_and_steps_must_be_complete():
    for ex in (RECORDS[0], SQL[0], RECORDS[-1]):
        q = copy.deepcopy(ex)
        q["question"]["latex"] += "1"
        assert V.verify_exercise(q)[0]
        short = copy.deepcopy(ex)
        short["solutionSteps"] = short["solutionSteps"][:-1]
        assert V.verify_exercise(short)[0]


@pytest.mark.parametrize(
    "bad",
    [
        ["SELECT COUNT(*)", "FROM emp", "WHERE age > 30; DROP TABLE emp"],
        ["DELETE FROM emp"],
        ["SELECT COUNT(*)", "FROM emp", "WHERE age > (SELECT 1); ATTACH DATABASE 'x' AS y"],
        ["PRAGMA writable_schema = 1"],
        ["UPDATE emp SET age = 1"],
    ],
)
def test_sql_that_is_not_one_read_only_select_is_refused_before_it_runs(bad):
    m = copy.deepcopy(SQL[0])
    m["data"]["sql"] = bad
    with pytest.raises(C.CsFail):
        C.expect_cs03(m)


def test_sql_runs_only_in_a_private_in_memory_database():
    db = C.sqlite_db(SQL[0]["data"]["rows"])
    try:
        assert db.execute("PRAGMA database_list").fetchall()[0][2] == ""  # in memory: no file behind it
        assert db.execute("SELECT COUNT(*) FROM emp").fetchone()[0] == len(SQL[0]["data"]["rows"])
    finally:
        db.close()
