"""The planted-error trial of Release R (docs/CONTENT_ERROR_TRIAL.md), repeatable: 29 mistakes are put one at a time into a
right lesson, and the two tools must report exactly the ones listed here. `reader` marks a mistake that no tool reports;
when a tool learns to report one, this test fails until the table and the document are corrected."""
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FRONTEND = os.path.join(ROOT, "app", "frontend")
TRIAL = os.path.join(FRONTEND, "tests", "fixtures", "learn-trial")
LESSON, FORMULAS, GLOSSARY = "lessons/dom-math/les-precision-recall.yaml", "formulas/dom-math.yaml", "glossary/dom-math.yaml"

# id, mistake, who reports it, part of the message, file, replacements
PLANTED = [
    ("P01", 'a count in a worked step is wrong, the chain no longer adds up', 'verifier', 'but P is 3/4', LESSON, [('P = \\frac{3}{3 + 1} = \\frac{3}{4}', 'P = \\frac{3}{4 + 1} = \\frac{3}{4}')]),
    ("P02", 'a stated count is wrong, no calculation around it (FP = 2)', 'verifier', 'but FP is 1', LESSON, [('TP = 3, \\quad FP = 1', 'TP = 3, \\quad FP = 2')]),
    ("P03", 'a worked step is consistent in itself but gives another value', 'verifier', 'but P is 3/4', LESSON, [('P = \\frac{3}{3 + 1} = \\frac{3}{4}', 'P = \\frac{3}{4 + 1} = \\frac{3}{5}')]),
    ("P04", 'a subtraction is wrong (10 - 2 = 7)', 'verifier', 'the shown calculation is wrong', LESSON, [('FN = 10 - 2 = 8', 'FN = 10 - 2 = 7')]),
    ("P05", 'a numerator is wrong in a chain of fractions', 'verifier', 'the shown calculation is wrong', LESSON, [('\\frac{1000 - 8}{1000}', '\\frac{1000 - 9}{1000}')]),
    ("P06", 'the stored answer is wrong, the texts are right', 'verifier', 'false claim', LESSON, [("answer: '1/5'", "answer: '2/5'")]),
    ("P07", 'the result sentence is wrong in both languages', 'verifier', 'the shown result does not state 1/5', LESSON, [("en: 'Recall is only $\\frac{1}{5}$.', ar: 'الاستدعاء $\\frac{1}{5}$ فقط.'", "en: 'Recall is only $\\frac{2}{5}$.', ar: 'الاستدعاء $\\frac{2}{5}$ فقط.'")]),
    ("P08", 'two results are swapped in the result sentence', 'verifier', 'in another order', LESSON, [("result: { en: 'Precision is $\\frac{3}{4}$ and recall is $\\frac{3}{5}$.', ar: 'الدقة الإيجابية $\\frac{3}{4}$ والاستدعاء $\\frac{3}{5}$.' }", "result: { en: 'Precision is $\\frac{3}{5}$ and recall is $\\frac{3}{4}$.', ar: 'الدقة الإيجابية $\\frac{3}{5}$ والاستدعاء $\\frac{3}{4}$.' }")]),
    ("P09", 'the second value of a list answer is wrong', 'verifier', 'false claim', LESSON, [("answer: ['3/4', '3/5']", "answer: ['3/4', '2/5']")]),
    ("P10", 'the shown program output is wrong', 'verifier', 'python prints', LESSON, [('80 1 1/2', '80 1 1/3')]),
    ("P11", 'the conclusion contradicts the program output', 'verifier', 'which neither the program prints', LESSON, [("to $\\frac{1}{2}$.'", "to $\\frac{1}{3}$.'"), ("إلى $\\frac{1}{2}$.'", "إلى $\\frac{1}{3}$.'")]),
    ("P12", 'a number between $ signs differs in Arabic', 'validator', 'the two languages show different formulas', LESSON, [('من بين $16$ حالة', 'من بين $18$ حالة')]),
    ("P13", 'a number written as an Arabic word differs', 'reader', '', LESSON, [('عشر رسائل مصطنعة', 'تسع رسائل مصطنعة')]),
    ("P14", 'a digit was added to the Arabic text only', 'validator', 'the two languages show different numbers', LESSON, [('لأن الحالة الفائتة هي الخطأ', 'لأن 3 من الحالات الفائتة هي الخطأ')]),
    ("P15", 'an answer option differs in Arabic', 'validator', 'the two languages show different formulas', LESSON, [("ar: '$TP = 15$، $FP = 1$، $FN = 5$'", "ar: '$TP = 15$، $FP = 1$، $FN = 6$'")]),
    ("P16", 'the shown table differs from the checked data', 'verifier', 'which the shown problem does not', LESSON, [("'1 1 1 0 0 1 0 0 0 0'", "'1 1 1 1 0 1 0 0 0 0'")]),
    ("P17", 'the shown problem states another number than the checked data', 'verifier', 'which the shown problem does not', LESSON, [('$10$ are faulty', '$20$ are faulty'), ('توجد $10$ قطع', 'توجد $20$ قطع')]),
    ("P18", 'an option shows other numbers than the checked options', 'verifier', 'of given.options', LESSON, [("- { en: '$TP = 9$, $FP = 0$, $FN = 11$', ar: '$TP = 9$، $FP = 0$، $FN = 11$' }", "- { en: '$TP = 9$, $FP = 0$, $FN = 0$', ar: '$TP = 9$، $FP = 0$، $FN = 0$' }")]),
    ("P19", 'the wrong option is marked correct', 'verifier', 'false claim', LESSON, [('correct: [1]', 'correct: [2]')]),
    ("P20", 'the accepted answer form is wrong', 'verifier', 'false claim', LESSON, [("c: ['3/4', '0', '0', '0']", "c: ['3/5', '0', '0', '0']")]),
    ("P21", 'a calculation inside an explanation is wrong', 'verifier', 'the shown calculation is wrong', LESSON, [('$\\frac{12}{16} = \\frac{3}{4}$.', '$\\frac{12}{16} = \\frac{3}{5}$.'), ('$\\frac{12}{16} = \\frac{3}{4}$.', '$\\frac{12}{16} = \\frac{3}{5}$.')]),
    ("P22", 'a single value inside a sentence is wrong (18/20 for 19/20)', 'reader', '', LESSON, [('\\frac{19}{20}', '\\frac{18}{20}'), ('\\frac{19}{20}', '\\frac{18}{20}')]),
    ("P23", 'the formula entry shows FN where FP belongs', 'reader', '', FORMULAS, [('P = \\frac{TP}{TP + FP}, \\qquad', 'P = \\frac{TP}{TP + FN}, \\qquad')]),
    ("P24", 'the theory section shows FN where FP belongs', 'reader', '', LESSON, [('- math: P = \\frac{TP}{TP + FP}', '- math: P = \\frac{TP}{TP + FN}')]),
    ("P25", 'a step of the formula example is wrong', 'verifier', 'the shown calculation is wrong', FORMULAS, [('\\frac{6}{6 + 2} = \\frac{6}{8}', '\\frac{6}{6 + 2} = \\frac{6}{9}')]),
    ("P26", 'an Arabic definition has the opposite meaning', 'reader', '', GLOSSARY, [('ar: حالة تنبأ المصنِّف بأنها سلبية وهي إيجابية.', 'ar: حالة تنبأ المصنِّف بأنها إيجابية وهي سلبية.')]),
    ("P27", 'the check never looks at the answer', 'verifier', 'also accept a wrong answer', LESSON, [("claims: ['1 - answer == (given.faulty - given.reportedFaulty) / given.faulty']", "claims: ['given.faulty == 10']")]),
    ("P28", 'the check compares the answer with a constant only', 'verifier', 'no claim uses `given`', LESSON, [("claims: ['1 - answer == (given.faulty - given.reportedFaulty) / given.faulty']", "claims: ['answer == Rational(1, 5)']")]),
    ("P29", 'two fields break the schema in one file', 'validator', '[schema]', LESSON, [('minutes: 20', 'minutes: 200'), ('level: beginner', 'level: easy')]),
]
# These two are reported only because the lesson declares `values` (names of intermediate results and how to compute them).
NEED_VALUES = {"P02", "P03"}


def tools(source):
    def run(cmd, cwd):
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", timeout=120)
        return r.returncode, r.stdout + r.stderr

    return {
        "validator": run(["node", "scripts/validate-content.ts", "--source", source], FRONTEND),
        "verifier": run([sys.executable, "-I", "-B", os.path.join(ROOT, "scripts", "verify", "verify_lessons.py"), "--source", source], ROOT),
    }


def edited(folder, edits=(), file=LESSON, drop_values=False):
    shutil.copytree(TRIAL, folder)
    path = os.path.join(folder, *file.split("/"))
    with open(path, encoding="utf-8") as f:
        text = f.read()
    for old, new in edits:
        assert old in text, old
        text = text.replace(old, new, 1)
    if drop_values:
        lines, kept, skip = text.split("\n"), [], None
        for line in lines:
            indent = len(line) - len(line.lstrip())
            if skip is not None and line.strip() and indent > skip:
                continue
            skip = indent if line.strip() == "values:" else None
            if skip is None:
                kept.append(line)
        assert len(kept) < len(lines)
        text = "\n".join(kept)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    return tools(folder)


@pytest.fixture(scope="module")
def results(tmp_path_factory):
    base = str(tmp_path_factory.mktemp("planted"))
    jobs = {p[0]: ((os.path.join(base, p[0]), p[5], p[4]), {}) for p in PLANTED}
    jobs["right"] = ((os.path.join(base, "right"),), {})
    for p in PLANTED:
        if p[0] in NEED_VALUES:
            jobs[p[0] + "-undeclared"] = ((os.path.join(base, p[0] + "u"), p[5], p[4]), {"drop_values": True})
    with ThreadPoolExecutor(6) as pool:
        futures = {k: pool.submit(edited, *a, **kw) for k, (a, kw) in jobs.items()}
        return {k: f.result() for k, f in futures.items()}


def test_the_right_lesson_passes(results):
    assert {k: v[0] for k, v in results["right"].items()} == {"validator": 0, "verifier": 0}, results["right"]


@pytest.mark.parametrize("pid,what,by,message,file,edits", PLANTED, ids=[p[0] for p in PLANTED])
def test_planted_error(results, pid, what, by, message, file, edits):
    got = results[pid]
    if by == "reader":
        assert [k for k, v in got.items() if v[0]] == [], f"now reported by a tool: {what}"
    else:
        assert got[by][0] != 0 and message in got[by][1], (what, got[by][1][-600:])


@pytest.mark.parametrize("pid", sorted(NEED_VALUES))
def test_undeclared_intermediate_values_are_not_checked(results, pid):
    assert all(v[0] == 0 for v in results[pid + "-undeclared"].values())


def test_the_totals_in_the_document():
    assert (len(PLANTED), sum(p[2] != "reader" for p in PLANTED), sum(p[2] == "reader" for p in PLANTED)) == (29, 24, 5)
