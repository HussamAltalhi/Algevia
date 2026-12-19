"""Shared helpers for the CS 1.2.0 checkers: TeX that mirrors app/frontend/src/engines/cs/forms.ts and cs/common.ts
exactly (so a record's question, answer and steps can be compared as text), and the answer forms of Release P."""
from steps_ext import ExtFail, need, norm, result, step  # noqa: F401

LETTERS = "ABCDEFGH"


def letter(i):
    return rf"\mathrm{{({LETTERS[i]})}}"


def opt(tex, text):
    return {"tex": tex, "text": text}


def tt_escape(s):
    """cs/common.ts ttEscape: escape for \\texttt{…}; a space becomes a control space."""
    out = []
    for ch in s:
        if ch == " ":
            out.append("\\ ")
        elif ch == "\\":
            out.append(r"\textbackslash{}")
        elif ch in "{}_%#&$^~":
            out.append("\\" + ch)
        else:
            out.append(ch)
    return "".join(out)


def tt(s):
    return rf"\texttt{{{tt_escape(s)}}}"


def code_tex(lines):
    return r"\begin{array}{l}" + r"\\".join(tt(x) for x in lines) + r"\end{array}"


def _esc(s):
    """forms.ts ttEsc (no control spaces): used inside the answer forms' TeX."""
    return "".join("\\" + c if c in "\\{}_%#&$^~" else c for c in s)


def list_tex(opts):
    return r"\begin{array}{l}" + r" \\ ".join(rf"{letter(i)}\; {o['tex']}" for i, o in enumerate(opts)) + r"\end{array}"


def value(v):
    return {"value": v}


def sequence(xs):
    return {"sequence": list(xs)}


def multi(options, ks):
    return {"form": {"t": "multi", "options": options, "ks": list(ks)}}


def multi_tex(options, ks):
    return r",\quad ".join(rf"{letter(k)}\; {options[k]['tex']}" for k in ks)


def match(left, right, m):
    return {"form": {"t": "match", "left": left, "right": right, "map": list(m)}}


def match_tex(left, right, m):
    rows = [rf"{l['tex']} & \to\ {letter(m[i])}\; {right[m[i]]['tex']}" for i, l in enumerate(left)]
    return r"\begin{array}{ll}" + r" \\ ".join(rows) + r"\end{array}"


def order(items, o):
    return {"form": {"t": "order", "items": items, "order": list(o)}}


def order_tex(items, o):
    return r" \to ".join(items[i]["tex"] for i in o)


def tok(v, alts=None):
    f = {"t": "tok", "v": v}
    if alts:
        f["alts"] = list(alts)
    return {"form": f}


def tok_tex(v):
    return rf"\texttt{{{_esc(v)}}}"


def num(n):
    """An integer cell of a table: the exact-number form of D-72."""
    return {"t": "num", "d": 1, "c": [str(n), "0", "0", "0"]}


def table(cols, rows, cells):
    return {"form": {"t": "table", "cols": list(cols), "rows": list(rows), "cells": cells}}


def table_tex(cols, rows, cells, cell_text):
    head = ([""] + list(cols)) if rows else list(cols)
    j = 0
    body = []
    for r, row in enumerate(cells):
        tex = []
        for c in row:
            if "g" in c:
                tex.append(c["g"])
            else:
                tex.append(rf"\boxed{{{_esc(cell_text[j])}}}")
                j += 1
        body.append(" & ".join(([rows[r]] + tex) if rows else tex))
    return r"\begin{array}{" + "c" * len(head) + "}" + r" \\ ".join([" & ".join(head)] + body) + r"\end{array}"


def _sql_cell(v):
    if v is None:
        return r"\mathrm{NULL}"
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return _js_num(v)
    return rf"\text{{{_esc(v)}}}"


def _js_num(v):
    """String(v) in JavaScript for the numbers the engines use (integers, and floats with a short decimal form)."""
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def rows(tables, columns, rs, ordered):
    return {"form": {"t": "rows", "tables": tables, "cols": len(columns), "rows": rs, "ordered": ordered}}


def rows_tex(columns, rs):
    head = " & ".join(rf"\texttt{{{_esc(c)}}}" for c in columns)
    body = [" & ".join(_sql_cell(v) for v in r) for r in rs]
    return r"\begin{array}{" + "l" * len(columns) + "}" + r" \\ ".join([head] + body) + r"\end{array}"
