"""The lesson verifier (scripts/verify/verify_lessons.py) accepts right content and reports each kind of wrong content."""
import copy
import os
import shutil
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts", "verify"))
import verify_lessons as L  # noqa: E402


def bi(s):
    return {"en": s, "ar": s}


def example(**over):
    e = {
        "id": "ex-a",
        "title": bi("t"),
        "problem": [{"p": bi(r"Take $\begin{bmatrix} 6 & 4 \\ 3 & 2 \end{bmatrix}$ and $\frac{1}{2}$.")}],
        "given": {"A": [[6, 4], [3, 2]], "x": "1/2"},
        "steps": [{"text": bi("s"), "math": r"6 \cdot 2 - 4 \cdot 3 = 12 - 12 = 0"}],
        "result": bi("It is $0$."),
        "answer": 0,
        "check": {"by": "claims", "claims": ["Matrix(given.A).det() == answer"]},
    }
    e.update(over)
    return e


def content(*examples, theory=()):
    return {
        "formulas": [],
        "lessons": [{"id": "les-a", "examples": list(examples), "checks": [], "theory": [{"body": list(theory)}]}],
    }


def failures(c, scripts=None):
    return "\n".join(L.verify(c, scripts or {}, jobs=2)["failures"])


def test_right_example_passes_and_is_counted():
    r = L.verify(content(example()), {})
    assert r["failures"] == [] and r["verified"]["claims"] == 1 and r["calculations"] == 1


def test_wrong_answer_is_reported():
    assert "false claim" in failures(content(example(answer=1, result=bi("It is $1$."))))


def test_wrong_displayed_calculation_is_reported():
    assert "shown calculation is wrong" in failures(content(example(steps=[{"text": bi("s"), "math": r"6 \cdot 2 = 13"}])))


@pytest.mark.parametrize(
    "claim,message",
    [
        ("1 + 1 == 2", "no claim uses `given`"),
        ("answer == 0", "no claim uses `given`"),
        ("given.x == given.x", "also accept a wrong answer"),
        ("len(given.A) == 2 or answer == 0", "also accept a wrong answer"),
        ("Matrix(given.A)", "not a yes/no statement"),
        ("given.__class__ == answer", "private attributes"),
        ("__import__('os').getcwd() == given.x", "NameError"),
        ("(lambda: given.x)() == 0", "Lambda is not allowed"),
    ],
)
def test_empty_or_unsafe_claims_are_reported(claim, message):
    assert message in failures(content(example(check={"by": "claims", "claims": [claim]})))


def test_the_result_text_must_state_the_answer():
    assert "does not state" in failures(content(example(result=bi("It is small."))))
    assert L.shows(r"Thus $x = \frac{3}{4}$", L.exact("3/4")) and L.shows("x = -5", L.exact(-5))
    assert not L.shows("x = 15", L.exact(5)) and not L.shows("x = 0.5", L.exact(5))


@pytest.mark.parametrize(
    "text,value,expected",
    [
        ("$x = -5$", 5, False),
        ("$x = 5$", -5, False),
        ("$3$ \u0648$-1$", -1, True),  # "and" in Arabic is written directly before the formula
        ("$3$ \u0648$-1$", 1, False),
        ("$7 - 5$", 5, True),
        ("$7 - 5$", -5, False),
        ("is $-5$", -5, True),
        (r"$-\frac{3}{4}$", "-3/4", True),
        (r"$\frac{-3}{4}$", "-3/4", True),
        (r"$-\frac{3}{4}$", "3/4", False),
        ("about 0.75", "3/4", True),
        ("1,250 rows", 1250, True),
        ("1{,}250", 1250, True),
        ("Yes, it does", "yes", True),
    ],
)
def test_signs_fractions_and_separators_in_the_result(text, value, expected):
    assert L.shows(text, L.exact(value)) is expected


PAIR = {
    "given": {"tp": 3, "fp": 1, "fn": 2},
    "problem": [{"p": bi("Here $TP = 3$, $FP = 1$ and $FN = 2$.")}],
    "steps": [{"text": bi("s"), "math": r"P = \frac{3}{3 + 1} = \frac{3}{4}, \quad R = \frac{3}{3 + 2} = \frac{3}{5}"}],
    "result": bi(r"Precision $\frac{3}{4}$, recall $\frac{3}{5}$."),
    "answer": ["3/4", "3/5"],
    "check": {"by": "claims", "claims": ["given.tp / (given.tp + given.fp) == answer[0]", "given.tp / (given.tp + given.fn) == answer[1]"]},
}


def test_every_value_of_a_list_answer_is_checked():
    assert failures(content(example(**PAIR))) == ""
    half = {**PAIR, "check": {"by": "claims", "claims": PAIR["check"]["claims"][:1]}}
    assert "also accept a wrong answer" in failures(content(example(**half)))


def test_swapped_values_in_the_result_are_reported():
    swapped = {**PAIR, "result": bi(r"Precision $\frac{3}{5}$, recall $\frac{3}{4}$.")}
    assert "in another order" in failures(content(example(**swapped)))


def test_both_calculations_of_one_line_are_read():
    wrong = {**PAIR, "steps": [{"text": bi("s"), "math": PAIR["steps"][0]["math"].replace("3 + 2", "3 + 3")}]}
    assert "calculation is wrong" in failures(content(example(**wrong)))


def test_named_intermediate_values_are_recomputed():
    values = {"P": "given.tp / (given.tp + given.fp)", "FN": "given.fn"}
    steps = [{"text": bi("Here $FN = 2$."), "math": r"P = \frac{3}{3 + 1} = \frac{3}{4}, \quad R = \frac{3}{5}"}]
    good = {**PAIR, "values": values, "steps": steps}
    assert failures(content(example(**good))) == ""
    # right arithmetic, wrong numbers
    wrong = [{**steps[0], "math": r"P = \frac{3}{3 + 2} = \frac{3}{5}"}]
    assert "but P is 3/4" in failures(content(example(**{**good, "steps": wrong})))
    count = [{**steps[0], "text": bi("Here $FN = 4$.")}]
    assert "but FN is 2" in failures(content(example(**{**good, "steps": count})))
    assert "stated in no step" in failures(content(example(**{**good, "values": {**values, "Q": "given.tp"}})))


def test_the_shown_problem_must_hold_the_checked_data():
    other = {**PAIR, "problem": [{"p": bi("Here $TP = 3$, $FP = 1$ and $FN = 4$.")}]}
    assert "`given` holds 2" in failures(content(example(**other)))
    words = {**PAIR, "problem": [{"p": bi("Here $TP = 3$, $FP = 1$ and two were missed.")}]}
    assert "`given` holds 2" in failures(content(example(**words)))
    assert failures(content(example(**words, stated=["fn"]))) == ""
    table = {"table": {"head": [bi("Row")], "rows": [["1 1 0"], ["1 0 0"]]}}
    rows = {"problem": [table], "given": {"a": [1, 1, 0], "p": [1, 0, 0]}, "check": {"by": "claims", "claims": ["given.a[2] == answer"]}}
    assert failures(content(example(**rows))) == ""
    rows["problem"] = [{"table": {"head": [bi("Row")], "rows": [["1 1 0"], ["1 1 0"]]}}]
    assert "which the shown problem does not" in failures(content(example(**rows)))


def test_each_option_shows_its_own_data():
    check = {
        "id": "chk-a",
        "ask": [{"p": bi("Which is larger?")}],
        "options": [bi("$3$"), bi("$8$")],
        "correct": [1],
        "given": {"options": [3, 8]},
        "explain": bi("$8 = 3 + 5$"),
        "check": {"by": "claims", "claims": ["given.options[int(answer)] == max(given.options)"]},
    }
    c = content()
    c["lessons"][0]["checks"] = [check]
    assert failures(c) == ""
    check["options"] = [bi("$8$"), bi("$3$")]
    assert "option 0 does not show 3" in failures(c)
    check["options"] = [bi("$3$"), bi("$8$")]
    check["explain"] = bi("$8 = 3 + 6$")
    assert "calculation is wrong" in failures(c)


def test_a_common_mistake_may_show_a_wrong_calculation():
    c = content(example())
    c["lessons"][0]["mistakes"] = [{"wrong": bi("$2 + 2 = 5$"), "right": bi("$2 + 2 = 4$")}]
    assert failures(c) == ""
    c["lessons"][0]["mistakes"][0]["right"] = bi("$2 + 2 = 5$")
    assert "calculation is wrong" in failures(c)


def test_the_conclusion_of_a_program_example_comes_from_its_output():
    e = {
        "problem": [{"p": bi("Print the half of $3$.")}],
        "steps": [{"text": bi("s"), "code": {"lang": "python", "src": "from fractions import Fraction\nprint(Fraction(3, 2))", "out": "3/2"}}],
        "result": bi(r"The half of $3$ is $\frac{3}{2}$."),
        "check": {"by": "code"},
    }
    base = example(**e)
    del base["given"], base["answer"]
    assert failures(content(base)) == ""
    assert "neither the program prints" in failures(content({**base, "result": bi(r"It is $\frac{3}{4}$.")}))
    assert "does not print the answer" in failures(content({**base, "answer": "3/4"}))


def test_script_checks_run_and_must_notice_a_wrong_answer():
    e = example(check={"by": "script"})
    assert "no check in scripts/verify/learn" in failures(content(e))
    good = {"ex-a": lambda g, a: g.A[0][0] * g.A[1][1] - g.A[0][1] * g.A[1][0] == a or "wrong determinant"}
    assert failures(content(e), good) == ""
    assert "also accepts a wrong answer" in failures(content(e), {"ex-a": lambda g, a: True})
    assert "belongs to no example" in failures(content(example()), {"ex-zzz": lambda g, a: True})


def test_review_is_counted_apart():
    r = L.verify(content(example(check={"by": "review", "why": "A definition; there is nothing to compute."})), {})
    assert r["reviewOnly"] == 1 and sum(r["verified"].values()) == 0


def test_python_and_sql_output_is_compared():
    py = {"code": {"lang": "python", "src": "print(sum(range(5)))", "out": "10"}}
    sql = {"code": {"lang": "sql", "setup": "CREATE TABLE t(a);INSERT INTO t VALUES (1),(NULL);", "src": "SELECT a FROM t ORDER BY a;", "out": "a\nNULL\n1"}}
    assert failures(content(example(), theory=[py, sql])) == ""
    bad = copy.deepcopy(py)
    bad["code"]["out"] = "11"
    assert "but the text shows" in failures(content(example(), theory=[bad]))


def test_a_program_that_does_not_end_is_stopped(monkeypatch):
    monkeypatch.setattr(L, "CODE_TIMEOUT", 1)
    loop = {"code": {"lang": "python", "src": "while True: pass", "out": ""}}
    assert "TimeoutExpired" in failures(content(example(), theory=[loop]))


@pytest.mark.skipif(not shutil.which("node"), reason="Node is not installed")
def test_typescript_output_is_compared():
    ts = {"code": {"lang": "typescript", "src": "const n: number = 2;\nconsole.log(n ** 10);", "out": "1024"}}
    assert failures(content(example(), theory=[ts])) == ""


def test_a_check_works_on_the_board_the_learner_sees():
    puzzle = example(
        problem=[{"p": bi("Fill the empty cell.")}, {"board": {"rows": ["12", "2."]}}],
        steps=[{"text": bi("s"), "board": {"rows": ["12", "21"], "mark": "r2c2"}}],
        result=bi("It is $1$."),
        answer=1,
        check={"by": "script"},
    )
    del puzzle["given"]

    def check(given, answer):
        full = [r[:] for r in given.board.rows]
        full[1][1] = str(answer)
        return (sorted(full[1]) == ["1", "2"] and full == given.stepBoards[0].rows) or "not a Latin square"

    assert failures(content(puzzle), {"ex-a": check}) == ""
    puzzle["problem"][1]["board"]["rows"] = ["12", "1."]
    assert "not a Latin square" in failures(content(puzzle), {"ex-a": check})


def test_numbers_of_a_board_do_not_stand_for_the_numbers_of_the_text():
    e = example(problem=[{"p": bi("Which one?")}, {"board": {"rows": ["7 8"]}}], given={"x": 7})
    assert "`given` holds 7" in failures(content(e))


@pytest.mark.parametrize(
    "tex, given, expected",
    [
        (r"\begin{bmatrix} 1 & 2 \\ 3 & 4 \end{bmatrix} + \begin{bmatrix} 1 & 0 \\ 0 & 1 \end{bmatrix} = \begin{bmatrix} 2 & 2 \\ 3 & 5 \end{bmatrix}", {}, True),
        (r"\begin{bmatrix} 1 & 2 \\ 3 & 4 \end{bmatrix} + \begin{bmatrix} 1 & 0 \\ 0 & 1 \end{bmatrix} = \begin{bmatrix} 2 & 2 \\ 3 & 4 \end{bmatrix}", {}, False),
        (r"A^{-1} = \begin{bmatrix} 1 & -2 \\ 0 & 1 \end{bmatrix}", {"A": [[1, 2], [0, 1]]}, True),
        (r"A^{-1} = \begin{bmatrix} 1 & 2 \\ 0 & 1 \end{bmatrix}", {"A": [[1, 2], [0, 1]]}, False),
        (r"A^{-1} = \begin{bmatrix} 1 & 2 \\ 0 & 1 \end{bmatrix}", {}, None),
        (r"A - A = 0", {"A": [[1, 2], [0, 1]]}, True),
        (r"A - I = 0", {"A": [[1, 2], [0, 1]]}, False),
        (r"F = 1", {"F": [[0, 1], [1, 1]]}, None),
        (r"F = 0", {"F": [[0, 1], [1, 1]]}, None),
        (r"\langle 1, 2 \rangle \cdot \langle 3, -4 \rangle = 3 - 8 = -5", {}, True),
        (r"\langle 1, 2 \rangle \cdot \langle 3, -4 \rangle = 3 + 8 = 11", {}, False),
        (r"\mathbf{u} \times \mathbf{v} = \langle 0, 0, 1 \rangle", {"u": [1, 0, 0], "v": [0, 1, 0]}, True),
        (r"\mathbf{u} \times \mathbf{v} = \langle 0, 0, -1 \rangle", {"u": [1, 0, 0], "v": [0, 1, 0]}, False),
        (r"\begin{aligned} x &= 2 + 3 \\ &= 5 \\ y &= 2 \cdot 2 = 5 \end{aligned}", {}, False),
        (r"\begin{aligned} x &= 2 + 3 \\ &= 6 \end{aligned}", {}, False),
        (r"2 + 2 = 4 \Rightarrow 3 \cdot 3 = 8", {}, False),
        (r"2 + 2 = 4 < 3 \cdot 3 = 9", {}, True),
        (r"\frac{1}{3} = \frac{2}{6} \approx 0.33", {}, True),
        (r"1{,}000 + 1 = 1{,}001", {}, True),
        (r"364 \div 7 = 350 \div 7 + 14 \div 7 = 52", {}, True),
        (r"36 \div 4 = 8", {}, False),
        (r"2 \times 12 \div 4 = 6", {}, True),
        (r"2^3 \div 4 = 5", {}, None),
        (r"8 \div 2^2 = 5", {}, None),
        (r"A \cap B = \{1, 2\}, \; 2 \cdot 2 = 5", {}, False),
        (r"\left\{ x \in \mathbb{R} \right\} = S", {}, None),
        (r"x \leftarrow 3 = 3", {}, None),
    ],
)
def test_displayed_matrices_vectors_and_blocks_are_read(tex, given, expected):
    assert L.chain(tex, L.matrices_of(given)) is expected


@pytest.mark.parametrize(
    "text, value, expected",
    [(r"$x \approx -4$", -4, True), (r"$x \approx -4$", 4, False), (r"$\langle -4, 1 \rangle$", -4, True), (r"$\begin{bmatrix} -4 & 1 \end{bmatrix}$", -4, True), (r"$\pi - 4$", 4, True), (r"$7 - 4$", -4, False)],
)
def test_a_minus_after_a_relation_or_bracket_is_a_sign(text, value, expected):
    assert L.shows(text, L.exact(value)) is expected


def test_a_claim_can_use_a_loop_inside_a_loop():
    claim = "sum(1 for a in range(1, 5) for b in range(1, 5) if a * b == len(given.A)) - 2 == answer"
    assert failures(content(example(check={"by": "claims", "claims": [claim]}))) == ""
