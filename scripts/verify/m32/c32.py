"""C32 propositional logic: truth value, true rows, tautology/contradiction/contingency, equivalence, satisfying count.

Formulas are ASTs in `data` ({"v": "p"} / {"op": "not", "a": …} / {"op": "and"|"or"|"imp"|"iff", "a": …, "b": …});
the TeX rule mirrors proplogic.ts: an operand is parenthesised exactly when it is itself a binary connective.
"""
from sympy import Symbol
from sympy.logic.boolalg import And, Equivalent, Implies, Not, Or, Xor, truth_table
from sympy.logic.inference import satisfiable

from .common import answer_form, need, num, one_value, result, step

CID = "C32"
KINDS = ["prop.eval", "prop.table", "prop.tautology", "prop.contradiction", "prop.contingency", "prop.differRows",
         "prop.equivalent", "result"]
LEVEL_KIND = {1: "value", 2: "trueRows", 3: "classify", 4: "equivalence", 5: "satCount"}
OP_TEX = {"and": r"\land", "or": r"\lor", "imp": r"\to", "iff": r"\leftrightarrow"}
OPTIONS = [{"tex": r"\varphi \equiv \top", "text": "φ ≡ ⊤"},
           {"tex": r"\varphi \equiv \bot", "text": "φ ≡ ⊥"},
           {"tex": r"\varphi \not\equiv \top,\; \varphi \not\equiv \bot", "text": "φ ≢ ⊤, φ ≢ ⊥"}]
LETTERS = "ABC"
ROWSEP = r" \\ "


def is_var(f):
    return "v" in f


def is_bin(f):
    return not is_var(f) and f["op"] != "not"


def tex(f):
    def side(c):
        return f"({tex(c)})" if is_bin(c) else tex(c)
    if is_var(f):
        return f["v"]
    if f["op"] == "not":
        return rf"\lnot {side(f['a'])}"
    return f"{side(f['a'])} {OP_TEX[f['op']]} {side(f['b'])}"


def val(f, env):
    if is_var(f):
        return env[f["v"]]
    if f["op"] == "not":
        return 1 - val(f["a"], env)
    a, b = val(f["a"], env), val(f["b"], env)
    return {"and": a & b, "or": a | b, "imp": 0 if (a, b) == (1, 0) else 1, "iff": int(a == b)}[f["op"]]


def node_val_tex(f, env):
    if f["op"] == "not":
        return rf"\lnot {val(f['a'], env)}"
    return f"{val(f['a'], env)} {OP_TEX[f['op']]} {val(f['b'], env)}"


def subformulas(f, neg_vars):
    out, seen = [], set()

    def walk(g, root):
        if is_var(g):
            return
        walk(g["a"], False)
        if is_bin(g):
            walk(g["b"], False)
        t = tex(g)
        if root or t in seen or (not neg_vars and g["op"] == "not" and is_var(g["a"])):
            return
        seen.add(t)
        out.append(g)
    walk(f, True)
    return out


def vars_of(f, acc=None):
    acc = set() if acc is None else acc
    if is_var(f):
        acc.add(f["v"])
    else:
        vars_of(f["a"], acc)
        if is_bin(f):
            vars_of(f["b"], acc)
    return acc


def rows_of(vs):
    n = len(vs)
    return [{v: ((2 ** n - 1 - i) >> (n - 1 - j)) & 1 for j, v in enumerate(vs)} for i in range(2 ** n)]


def table_tex(vs, groups):
    cols = [c for g in groups for c in g]
    spec = "|".join("c" * k for k in [len(vs)] + [len(g) for g in groups])
    head = " & ".join(list(vs) + [h for h, _ in cols])
    rows = [" & ".join(str(x) for x in [env[v] for v in vs] + [val(f, env) for _, f in cols]) for env in rows_of(vs)]
    return rf"\begin{{array}}{{{spec}}} {head} \\ \hline {ROWSEP.join(rows)} \end{{array}}"


def full_table(vs, f):
    subs = [(tex(g), g) for g in subformulas(f, False)]
    return table_tex(vs, ([subs] if subs else []) + [[(r"\varphi", f)]])


def option_line(k):
    return rf"\mathrm{{({LETTERS[k]})}}\; {OPTIONS[k]['tex']}"


def tidy(f):
    if is_var(f):
        return True
    if f["op"] == "not":
        return tidy(f["a"])
    return tex(f["a"]) != tex(f["b"]) and tidy(f["a"]) and tidy(f["b"])


def expect(ex):
    d = ex["data"]
    kind, vs, f = d["kind"], d["vars"], d["f"]
    n = len(vs)
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    need(vs in (["p", "q"], ["p", "q", "r"], ["p", "q", "r", "s"]), "variables")
    need(vars_of(f) == set(vs) and tidy(f) and not is_var(f), "a compound formula in every variable")
    phi = rf"\varphi = {tex(f)}"
    if kind == "value":
        vals = d["values"]
        need(len(vals) == n and all(x in (0, 1) for x in vals), "values")
        env = dict(zip(vs, vals))
        steps = [step("prop.eval", f"{tex(g)} = {node_val_tex(g, env)} = {val(g, env)}") for g in subformulas(f, True)]
        v = val(f, env)
        steps.append(result(rf"\varphi = {node_val_tex(f, env)} = {v}"))
        q = phi + r";\quad " + r",\; ".join(f"{x} = {y}" for x, y in zip(vs, vals))
        return q, num(v), steps
    if kind == "equivalence":
        g = d["g"]
        need(vars_of(g) <= set(vs) and tex(g) != tex(f), "a different second formula")
        table = table_tex(vs, [[(r"\varphi", f), (r"\psi", g)]])
        diff = [env for env in rows_of(vs) if val(f, env) != val(g, env)]
        if diff:
            rows = ", ".join("(" + ", ".join(str(env[x]) for x in vs) + ")" for env in diff)
            second = step("prop.differRows", rf"({', '.join(vs)}) \in \{{{rows}\}}", {"n": len(diff)})
        else:
            second = step("prop.equivalent", r"\varphi \equiv \psi")
        q = phi + rf";\quad \psi = {tex(g)}"
        return q, num(len(diff)), [step("prop.table", table), second,
                                   result(rf"\#\{{\varphi \neq \psi\}} = {len(diff)}")]
    t = sum(val(f, env) for env in rows_of(vs))
    table = step("prop.table", full_table(vs, f))
    if kind == "classify":
        k = 0 if t == 2 ** n else 1 if t == 0 else 2
        cls = [step("prop.tautology", rf"\#\{{\varphi = 1\}} = {t} = 2^{{{n}}}"),
               step("prop.contradiction", r"\#\{\varphi = 1\} = 0"),
               step("prop.contingency", rf"0 < \#\{{\varphi = 1\}} = {t} < 2^{{{n}}}", {"t": t, "n": 2 ** n})][k]
        q = rf"\begin{{array}}{{l}} {phi} \\[6pt] {ROWSEP.join(option_line(i) for i in range(3))} \end{{array}}"
        return q, {"t": "choice", "options": OPTIONS, "k": k}, [table, cls, result(option_line(k))]
    need(kind in ("trueRows", "satCount") and 0 < t < 2 ** n, "a contingent formula")
    need(n == (3 if kind == "trueRows" else 4), "number of variables")
    return phi, num(t), [table, result(rf"\#\{{\varphi = 1\}} = {t}")]


def to_sympy(f, sym):
    if is_var(f):
        return sym[f["v"]]
    if f["op"] == "not":
        return Not(to_sympy(f["a"], sym))
    a, b = to_sympy(f["a"], sym), to_sympy(f["b"], sym)
    return {"and": And, "or": Or, "imp": Implies, "iff": Equivalent}[f["op"]](a, b)


def models(expr, syms):
    """Number of rows of SymPy's truth table where expr is true."""
    return sum(1 for _, value in truth_table(expr, syms) if bool(value))


def chk(ex):
    """SymPy's propositional logic: substitution, truth_table and satisfiable (not the steps' evaluator)."""
    d = ex["data"]
    syms = [Symbol(v) for v in d["vars"]]
    sym = dict(zip(d["vars"], syms))
    F = to_sympy(d["f"], sym)
    kind = d["kind"]
    if kind == "classify":
        f = answer_form(ex)
        assert f["t"] == "choice" and f["options"] == OPTIONS
        taut = satisfiable(Not(F)) is False
        contra = satisfiable(F) is False
        exp = 0 if taut else 1 if contra else 2
        assert f["k"] == exp, f"class {f['k']} != {exp}"
        return
    got = one_value(ex)
    if kind == "value":
        v = F.subs({s: bool(x) for s, x in zip(syms, d["values"])})
        exp = 1 if bool(v) else 0
    elif kind == "equivalence":
        exp = models(Xor(F, to_sympy(d["g"], sym)), syms)
    else:
        exp = models(F, syms)
    assert got.is_Integer and int(got) == exp, f"{got} != {exp}"
