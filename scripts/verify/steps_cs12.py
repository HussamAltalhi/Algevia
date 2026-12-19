"""Step checkers for the Computer Science dataset 1.2.0 (Algevia 3.5 Release P, D-78): CS17 onwards.

Every value a step shows is re-derived from the record's structured `data` with the Python standard library only
(sqlite3 in memory for SQL) — never from the TypeScript engines — and the question, the whole answer value and every
step's kind, `p` values and TeX must equal that derivation exactly (whitespace normalised). The per-category
derivations live in scripts/verify/cs12/csNN.py (`expect`).
"""
import cs12
from steps_ext import need, norm

EXPECT = {m.CID: m.expect for m in cs12.modules()}
KINDS = {m.CID: m.KINDS for m in cs12.modules()}


def cs12_setup(c):
    q, v, steps = EXPECT[c.ex["category"]](c.ex)
    need(norm(c.ex["question"]["latex"]) == norm(q), f"question shows {c.ex['question']['latex']!r}, data gives {q!r}")
    need(c.ex["answer"]["value"] == v, f"answer {c.ex['answer']['value']} ≠ re-derived {v}")
    need(len(c.ex["solutionSteps"]) == len(steps), f"{len(c.ex['solutionSteps'])} steps, expected {len(steps)}")
    c.state["expected"] = steps
    c.state["i"] = 0


def cs12_step(c, s):
    i = c.state["i"]
    c.state["i"] = i + 1
    e = c.state["expected"][i]
    need(s["k"] == e["k"], f"kind {s['k']}, expected {e['k']}")
    need((s.get("p") or None) == e["p"], f"p {s.get('p')} ≠ {e['p']}")
    need(norm(s.get("tex")) == norm(e["tex"]), f"tex {s.get('tex')!r} ≠ {e['tex']!r}")


def families():
    return {cat: (cs12_setup, {k: cs12_step for k in kinds}, None) for cat, kinds in KINDS.items()}
