"""Private helpers of the cs-systems checkers CS21 (processes and threads) and CS22 (synchronisation and deadlock):
TeX layouts that mirror app/frontend/src/engines/cs/p/processes.ts and synchronisation.ts exactly."""
from .common import tt


def P(i):
    return f"P_{{{i}}}"


def stack(parts):
    return r"\begin{array}{l}" + r" \\[6pt] ".join(parts) + r"\end{array}"


def numbered(opts):
    return r"\begin{array}{l}" + r" \\ ".join(rf"{i + 1}.\; {o['tex']}" for i, o in enumerate(opts)) + r"\end{array}"


def grid(cells, per):
    rows = [" & ".join(cells[i:i + per]) for i in range(0, len(cells), per)]
    return r"\begin{array}{" + "l" * per + "}" + r" \\ ".join(rows) + r"\end{array}"


def num_cell(n):
    return {"a": {"t": "num", "d": 1, "c": [str(n), "0", "0", "0"]}}


def tok_cell(v, alts=None):
    a = {"t": "tok", "v": v}
    if alts:
        a["alts"] = list(alts)
    return {"a": a}


def columns(cols):
    """Side-by-side code columns: a header row of names, then one row per line (empty cells padded)."""
    h = max(len(c) for _, c in cols)
    rows = [" & ".join(tt(name) for name, _ in cols)]
    for r in range(h):
        rows.append(" & ".join(tt(c[r]) if r < len(c) else "" for _, c in cols))
    return r"\begin{array}{" + "l" * len(cols) + "}" + r" \\ ".join(rows) + r"\end{array}"
