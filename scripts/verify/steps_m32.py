"""Step checkers for the mathematics extension dataset 3.2.0 (Algevia 3.5 Release O, D-77): C24 onwards.

As in steps_ext.py, every number a step shows is re-derived from the record's structured `data` with the Python
standard library only — never from the TypeScript engines — and the question, the answer form and every step's kind,
`p` values and TeX must equal that derivation exactly (whitespace normalised). The per-category derivations live in
scripts/verify/m32/cNN.py (`expect`).
"""
import m32
from steps_ext import need, norm

EXPECT = {m.CID: m.expect for m in m32.modules()}
KINDS = {m.CID: m.KINDS for m in m32.modules()}


def m32_setup(c):
    q, v, steps = EXPECT[c.ex["category"]](c.ex)
    need(norm(c.ex["question"]["latex"]) == norm(q), f"question shows {c.ex['question']['latex']!r}, data gives {q!r}")
    need(c.ans.get("form") == v, f"answer {c.ans.get('form')} ≠ re-derived {v}")
    need(len(c.ex["solutionSteps"]) == len(steps), f"{len(c.ex['solutionSteps'])} steps, expected {len(steps)}")
    c.state["expected"] = steps
    c.state["i"] = 0


def m32_step(c, s):
    i = c.state["i"]
    c.state["i"] = i + 1
    e = c.state["expected"][i]
    need(s["k"] == e["k"], f"kind {s['k']}, expected {e['k']}")
    need((s.get("p") or None) == e["p"], f"p {s.get('p')} ≠ {e['p']}")
    need(norm(s.get("tex")) == norm(e["tex"]), f"tex {s.get('tex')!r} ≠ {e['tex']!r}")


def families():
    return {cat: (m32_setup, {k: m32_step for k in kinds}, None) for cat, kinds in KINDS.items()}
