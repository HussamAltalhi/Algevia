"""pytest for the extension dataset 3.0.0 verifiers (Algevia 3.0 Release C, D-65): C15–C20.

1. One published record of every subcategory passes the step checker (steps_ext.py via verify_steps.py) and the
   SymPy answer check (verify_corpus_sympy.py).
2. Mutation test: changing any single number, dropping a minus sign or turning '+' into '-' in any step is reported.
3. A wrong answer, a question that does not match its data, an extra or missing step and an invalid Bézout line fail.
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
import verify_corpus_sympy as S  # noqa: E402
import verify_steps as V  # noqa: E402
from test_verify_steps import mutations  # noqa: E402

EXT = os.path.join(ROOT, "app", "frontend", "public", "data", "mathematics-ext")


def one_per_subcategory():
    seen, out = set(), []
    for f in sorted(glob.glob(os.path.join(EXT, "*", "level-*", "part-*.json"))):
        for ex in json.load(open(f, encoding="utf-8"))["exercises"]:
            key = (ex["category"], ex["subcategory"])
            if key not in seen:
                seen.add(key)
                out.append(ex)
    return out


RECORDS = one_per_subcategory()


def test_every_extension_subcategory_verifies():
    assert {ex["category"] for ex in RECORDS} == {"C15", "C16", "C17", "C18", "C19", "C20"}
    assert len(RECORDS) == 30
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
    if "values" in v:
        v["values"][0] -= 1
    else:
        v["value"] += 1
    return m


@pytest.mark.parametrize("i", range(30))
def test_wrong_answer_fails_both_verifiers(i):
    m = wrong(RECORDS[i])
    assert V.verify_exercise(m)[0]
    with pytest.raises(AssertionError):
        S.CHECKS[m["category"]](m)


def test_question_must_match_data_and_steps_must_be_complete():
    ex = RECORDS[0]
    q = copy.deepcopy(ex)
    q["question"]["latex"] += " "  + "1"
    assert V.verify_exercise(q)[0]
    short = copy.deepcopy(ex)
    short["solutionSteps"] = short["solutionSteps"][:-1]
    assert V.verify_exercise(short)[0]
    extra = copy.deepcopy(ex)
    extra["solutionSteps"].insert(1, copy.deepcopy(extra["solutionSteps"][1]))
    assert V.verify_exercise(extra)[0]


def test_bezout_line_must_be_a_valid_identity():
    ex = next(e for e in RECORDS if e["category"] == "C16" and e["data"]["kind"] == "inverse")
    m = copy.deepcopy(ex)
    k = [s["k"] for s in m["solutionSteps"]].index("mod.bezout")
    m["solutionSteps"][k]["p"]["s"] += m["data"]["n"]  # still ≡ the inverse, but s·a + t·n ≠ 1
    fails = V.verify_exercise(m)[0]
    assert any("Bézout" in f["error"] for f in fails), fails
