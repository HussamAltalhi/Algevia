"""CS28 software design principles: SOLID, design patterns, coupling and cohesion, class-diagram facts, refactoring.

expect() rebuilds the question from the sketches stored in `data` and the answer from its own table (template family
→ concept), with every step. chk() checks the stored answer by another route: each sketch is classified from the
structure of its code (`_sedesign.py` feature rules; exactly one rule must fire), the options must be distinct, the
answer must be the only acceptable option (refactorings that could also be argued are never offered); orders are
checked by counting the items below each one on the standard scale; class-diagram facts by an independent closure."""
import re

from . import _sedesign as D
from .common import (code_tex, letter, list_tex, match, match_tex, multi, multi_tex, need, opt, order, order_tex,
                     result, step, tt)

CID = "CS28"
SOLID = {"srp": "Single Responsibility", "ocp": "Open/Closed", "lsp": "Liskov Substitution",
         "isp": "Interface Segregation", "dip": "Dependency Inversion"}
PATTERNS = {"strategy": "Strategy", "observer": "Observer", "factoryMethod": "Factory Method", "adapter": "Adapter",
            "decorator": "Decorator", "singleton": "Singleton", "composite": "Composite", "command": "Command"}
COUPLING_T = {"cData": "data", "cStamp": "stamp", "cControl": "control", "cCommon": "common", "cContent": "content"}
REFACTOR = {"rExtractMethod": "Extract Method", "rMagicNumber": "Replace Magic Number with Symbolic Constant",
            "rPolymorphism": "Replace Conditional with Polymorphism", "rMoveMethod": "Move Method",
            "rHideDelegate": "Hide Delegate", "rParameterObject": "Introduce Parameter Object",
            "rPullUp": "Pull Up Method", "rMiddleMan": "Remove Middle Man", "rRemoveParameter": "Remove Parameter",
            "rExtractClass": "Extract Class", "rGuardClauses": "Replace Nested Conditional with Guard Clauses",
            "rConsolidate": "Consolidate Duplicate Conditional Fragments", "rEncapsulate": "Encapsulate Field"}
COUPLING = ["data", "stamp", "control", "external", "common", "content"]
COHESION = ["coincidental", "logical", "temporal", "procedural", "communicational", "sequential", "functional"]
KINDS = ([f"design.{k}" for k in SOLID] + [f"design.{k}" for k in PATTERNS]
         + [f"design.coupling.{v}" for v in COUPLING_T.values()] + [f"design.{k}" for k in REFACTOR]
         + ["design.couplingScale", "design.cohesionScale", "design.fact.isA", "design.fact.owns", "design.fact.min",
            "design.fact.max", "result"])
LEVEL = {"solidMatch": 1, "solidChoice": 1, "patternMatch": 2, "patternChoice": 2, "couplingOrder": 3,
         "cohesionOrder": 3, "couplingMatch": 3, "classFacts": 4, "refactorMatch": 5, "refactorChoice": 5}
FAMILY = {"solidMatch": "solid", "solidChoice": "solid", "patternMatch": "pattern", "patternChoice": "pattern",
          "couplingMatch": "coupling", "refactorMatch": "refactor", "refactorChoice": "refactor"}


def concept(t):
    return re.sub(r"\d+$", "", t)


def label_of(t):
    c = concept(t)
    return COUPLING_T.get(c, c)


def name(label):
    return SOLID.get(label) or PATTERNS.get(label) or REFACTOR.get(label) or label


def step_kind(label):
    return f"design.coupling.{label}" if label in COUPLING else f"design.{label}"


def text_opt(s):
    return opt(rf"\text{{{s}}}", s)


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL[kind] == ex["difficulty"] and ex["subcategory"] == kind, "level and kind")
    need(ex["question"]["instructionKey"] == f"q.design.{kind}", "instruction key")
    if kind in ("couplingOrder", "cohesionOrder"):
        scale = COUPLING if kind == "couplingOrder" else COHESION
        items = d["items"]
        need(len(set(items)) == len(items) and all(x in scale for x in items), "items on the scale")
        opts = [text_opt(x) for x in items]
        o = sorted(range(len(items)), key=lambda i: scale.index(items[i]))
        sk = "design.couplingScale" if kind == "couplingOrder" else "design.cohesionScale"
        return list_tex(opts), order(opts, o), [step(sk, " < ".join(rf"\text{{{c}}}" for c in scale)),
                                               result(order_tex(opts, o))]
    if kind == "classFacts":
        return expect_facts(d)
    sk = d["sketches"]
    labels = d["options"]
    shown = [text_opt(name(x)) for x in labels]
    want = [labels.index(label_of(s["t"])) for s in sk]
    steps = [step(step_kind(label_of(s["t"])), shown[want[i]]["tex"], {"i": i + 1}) for i, s in enumerate(sk)]
    if kind.endswith("Choice"):
        need(len(sk) == 1, "one sketch")
        q = rf"\begin{{array}}{{l}}{code_tex(sk[0]['code'])}\\[8pt]{list_tex(shown)}\end{{array}}"
        k = want[0]
        steps.append(result(rf"{letter(k)}\; {shown[k]['tex']}"))
        return q, {"form": {"t": "choice", "options": shown, "k": k}}, steps
    left = [opt(str(i + 1), str(i + 1)) for i in range(len(sk))]
    numbered = r"\begin{array}{l}" + r" \\[6pt] ".join(
        rf"{i + 1}.\\ {code_tex(s['code'])}" for i, s in enumerate(sk)) + r"\end{array}"
    q = rf"\begin{{array}}{{l}}{numbered}\\[8pt]{list_tex(shown)}\end{{array}}"
    steps.append(result(match_tex(left, shown, want)))
    return q, match(left, shown, want), steps


# ------------------------------------------------------------------ class diagrams
CONNECT = {"assoc": r"\overline{\qquad\quad}", "comp": r"\blacklozenge\!\overline{\qquad\quad}",
           "aggr": r"\lozenge\!\overline{\qquad\quad}", "inherit": r"\overline{\qquad\quad}\!\vartriangleright"}


def mt(c):
    return rf"\mathtt{{{c}}}"


def rel_tex(r):
    return f"{mt(r[1])} & {r[2]} & {CONNECT[r[0]]} & {r[4]} & {mt(r[3])}"


def stmt_text(s):
    return f"{s[0]}({s[1]}, {s[2]})" + ("" if s[0] in ("isA", "owns") else f" = {s[3]}")


def chain(rels, c):
    out = [c]
    while True:
        up = [r for r in rels if r[0] == "inherit" and r[1] == out[-1]]
        if not up:
            return out
        out.append(up[0][3])


def link(rels, x, y):
    for c in chain(rels, x):
        for r in rels:
            if r[0] == "inherit":
                continue
            if r[1] == c and r[3] == y:
                return r, c, r[4]
            if r[3] == c and r[1] == y:
                return r, c, r[2]
    return None


def lo(m):
    return m.split("..")[0]


def hi(m):
    return m.split("..")[-1]


def truth(rels, s):
    if s[0] == "isA":
        return s[1] != s[2] and s[2] in chain(rels, s[1])
    if s[0] == "owns":
        return any(r[0] == "comp" and r[1] == s[1] and r[3] == s[2] for r in rels)
    lk = link(rels, s[1], s[2])
    return lk is not None and (lo(lk[2]) if s[0] == "min" else hi(lk[2])) == s[3]


def evidence(rels, s, t):
    ch = chain(rels, s[1])
    if s[0] == "isA":
        return r" \to ".join(mt(c) for c in ch[:ch.index(s[2]) + 1]) if t else r"\nexists"
    if s[0] == "owns":
        r = next(q for q in rels if q[0] != "inherit" and {q[1], q[3]} == {s[1], s[2]})
        return r"\begin{array}{ccccc}" + rel_tex(r) + r"\end{array}"
    r, via, mult = link(rels, s[1], s[2])
    pre = "" if via == s[1] else r" \to ".join(mt(c) for c in ch[:ch.index(via) + 1]) + r":\ "
    return pre + mult


def expect_facts(d):
    rels, stmts = d["rels"], d["stmts"]
    classes = d["diagram"]["nodes"]
    need(all(r[1] in classes and r[3] in classes for r in rels), "every class drawn")
    sym = {"comp": "◆", "aggr": "◇", "assoc": "—"}
    need(d["diagram"] == {"kind": "graph", "directed": True, "nodes": classes,
                          "edges": [[classes.index(r[1]), classes.index(r[3]),
                                     "▷" if r[0] == "inherit" else f"{r[2]}{sym[r[0]]}{r[4]}"] for r in rels]},
         "diagram matches the relations")
    opts = [opt(tt(stmt_text(s)), stmt_text(s)) for s in stmts]
    truths = [truth(rels, s) for s in stmts]
    ks = [i for i, t in enumerate(truths) if t]
    q = (r"\begin{array}{c}\begin{array}{ccccc}" + r" \\ ".join(rel_tex(r) for r in rels) + r"\end{array}\\[8pt]"
         + list_tex(opts) + r"\end{array}")
    steps = [step(f"design.fact.{s[0]}",
                  f"{evidence(rels, s, truths[i])} \\Rightarrow {'\\mathrm{true}' if truths[i] else '\\mathrm{false}'}",
                  {"s": f"({'ABCDEFGH'[i]})"}) for i, s in enumerate(stmts)]
    steps.append(result(multi_tex(opts, ks)))
    return q, multi(opts, ks), steps


def facts_by_sets(rels, s):
    """Ancestors as a set grown to a fixed point; multiplicities from every relation ending at Y."""
    anc = {s[1]}
    while True:
        more = {r[3] for r in rels if r[0] == "inherit" and r[1] in anc} - anc
        if not more:
            break
        anc |= more
    if s[0] == "isA":
        return s[2] in anc and s[2] != s[1]
    if s[0] == "owns":
        return [s[1], s[2]] in [[r[1], r[3]] for r in rels if r[0] == "comp"]
    ends = [r[4] for r in rels if r[0] != "inherit" and r[1] in anc and r[3] == s[2]]
    ends += [r[2] for r in rels if r[0] != "inherit" and r[3] in anc and r[1] == s[2]]
    need(len(ends) == 1, "one relation between the classes")
    bounds = ends[0].split("..")
    return (bounds[0] if s[0] == "min" else bounds[-1]) == s[3]


SCALE_POS = {**{c: i for i, c in enumerate(["data", "stamp", "control", "external", "common", "content"])},
             **{c: i for i, c in enumerate(["coincidental", "logical", "temporal", "procedural", "communicational",
                                            "sequential", "functional"])}}


def chk(ex):
    d = ex["data"]
    kind = d["kind"]
    f = ex["answer"]["value"]["form"]
    if kind in ("couplingOrder", "cohesionOrder"):
        seq = [f["items"][k]["text"] for k in f["order"]]
        for i, x in enumerate(seq):
            need(sum(1 for y in seq if SCALE_POS[y] < SCALE_POS[x]) == i, f"{x} has {i} items before it")
        need(f["order"] != list(range(len(seq))), "not already in order")
        return
    if kind == "classFacts":
        rels, stmts = d["rels"], d["stmts"]
        got = [i for i, s in enumerate(stmts) if facts_by_sets(rels, s)]
        need(got == f["ks"] and 0 < len(got) < len(stmts), "true statements (closure)")
        need(len({o["text"] for o in f["options"]}) == len(stmts), "statements distinct")
        return
    family = FAMILY[kind]
    shown = f["right"] if f["t"] == "match" else f["options"]
    texts = [o["text"] for o in shown]
    need(len(set(texts)) == len(texts), "options distinct")
    chosen = [shown[k]["text"] for k in f["map"]] if f["t"] == "match" else [shown[f["k"]]["text"]]
    for s, c in zip(d["sketches"], chosen):
        found = D.classify(family, s["code"])
        need(found == [c], f"sketch classified as {found}, answer {c}")
        need(texts.count(c) == 1 and not (D.ALSO.get(c, set()) & set(texts)), "no other option fits")
