"""Checks of the lessons on programming and software engineering (part `software`): the shown programs are run or analysed."""
import ast
import io
import itertools
import re
import shutil
import subprocess
import sys
from contextlib import redirect_stdout
from functools import lru_cache

from sympy import Rational


# ------------------------------------------------------------------ running the shown source
@lru_cache(maxsize=None)
def node(src):
    r = subprocess.run([shutil.which("node"), "--input-type=module", "-"], input=src, capture_output=True, text=True, encoding="utf-8", timeout=20)
    if r.returncode:
        raise RuntimeError(r.stderr[-300:])
    return r.stdout.strip()


def load(src):
    env = {}
    with redirect_stdout(io.StringIO()):
        exec(compile(src, "<shown>", "exec"), env)  # noqa: S102 - programs of this repository
    return env


def option_printed(given, answer):
    """The chosen option is what the shown JavaScript program prints."""
    return str(given.options[int(answer)]) == node(given.src)


# ------------------------------------------------------------------ types: the rules of the exercises (CS27)
NUM = ("int", "real")


def type_of(e, types):
    if isinstance(e, ast.Name):
        return types[e.id]
    if isinstance(e, ast.Constant):
        return {bool: "bool", int: "int", float: "real", str: "string"}[type(e.value)]
    if isinstance(e, ast.Call):
        return {"int": "int", "str": "string"}[e.func.id] if type_of(e.args[0], types) in NUM else "error"
    if isinstance(e, ast.UnaryOp):
        return "bool" if type_of(e.operand, types) == "bool" else "error"
    if isinstance(e, ast.BoolOp):
        return "bool" if all(type_of(v, types) == "bool" for v in e.values) else "error"
    if isinstance(e, ast.Compare):
        a, b = type_of(e.left, types), type_of(e.comparators[0], types)
        return "bool" if (a in NUM and b in NUM) or a == b == "string" else "error"
    a, b = type_of(e.left, types), type_of(e.right, types)
    if isinstance(e.op, ast.Mod):
        return "int" if a == b == "int" else "error"
    if isinstance(e.op, ast.Add) and a == b == "string":
        return "string"
    if a not in NUM or b not in NUM:
        return "error"
    return "real" if isinstance(e.op, ast.Div) or "real" in (a, b) else "int"


def types_in(given, exprs):
    return [type_of(ast.parse(re.sub(r"\bmod\b", "%", x), mode="eval").body, given.types) for x in exprs]


# ------------------------------------------------------------------ single checks
def short_circuit(given, answer):
    """(A and B) or C with a counter, written out as nested decisions."""
    (a, na), (b, nb), (_, nc) = given.calls
    count = na
    left = a
    if a:
        count += nb
        left = b
    if not left:
        count += nc
    return count == answer


def endless(given, answer):
    """The loops that repeat a state-free step for 1000 passes: x moves by a constant, so they never end."""
    out = []
    for i, text in enumerate(given.options):
        cond, step = re.fullmatch(r"while (.+) do x ← (.+)", text).groups()
        x, passes = int(given.x), 0
        while eval(cond.replace("≠", "!="), {"x": x}) and passes < 1000:  # noqa: S307 - text of this repository
            x, passes = eval(step, {"x": x}), passes + 1  # noqa: S307
        if passes == 1000:
            out.append(i)
    return out == [answer]


# ------------------------------------------------------------------ control flow: the graph is built, not counted
def cfg(src):
    """Nodes and edges of the first function; every part of an and/or is a node of its own; return leads to the exit."""
    fn = next(x for x in ast.parse(src).body if isinstance(x, ast.FunctionDef))
    edges, names, exits = [], [], []

    def add(preds, label):
        names.append(label)
        edges.extend((p, len(names) - 1) for p in preds)
        return len(names) - 1

    def cond(e, preds):
        """The first node of a condition, and the nodes left when it is true / false."""
        if not isinstance(e, ast.BoolOp):
            k = add(preds, "?")
            return k, [k], [k]
        first, on, off = None, [], []
        for v in e.values:
            k, t, f = cond(v, preds)
            first = k if first is None else first
            if isinstance(e.op, ast.And):
                preds, off, on = t, off + f, t
            else:
                preds, on, off = f, on + t, f
        return first, on, off

    def seq(body, preds):
        for st in body:
            if isinstance(st, ast.If):
                _, t, f = cond(st.test, preds)
                preds = seq(st.body, t) + (seq(st.orelse, f) if st.orelse else f)
            elif isinstance(st, ast.While):
                first, t, f = cond(st.test, preds)
                edges.extend((p, first) for p in seq(st.body, t))
                preds = f
            elif isinstance(st, ast.For):
                k = add(preds, "for")
                edges.extend((p, k) for p in seq(st.body, [k]))
                preds = [k]
            else:
                k = add(preds, "stmt")
                preds = [k]
                if isinstance(st, ast.Return):
                    exits.append(k)
                    preds = []
        return preds

    rest = seq(fn.body, [])
    if len(exits) + len(rest) > 1 or rest:
        add(exits + rest, "exit")
    return names, edges


def complexity(src):
    names, edges = cfg(src)
    return len(edges) - len(names) + 2


def graph_paths(src):
    names, edges = cfg(src)
    def count(k):
        after = [b for a, b in edges if a == k]
        return sum(count(b) for b in after) if after else 1
    return count(0)


def executed_paths(src, inputs):
    """How many different sequences of lines the function really runs through."""
    f = load(src)["f"]
    seen = set()
    for x in inputs:
        lines = []
        def tracer(frame, event, arg):
            if frame.f_code is not f.__code__:
                return None
            if event == "line":
                lines.append(frame.f_lineno)
            return tracer
        old = sys.gettrace()
        sys.settrace(tracer)
        try:
            f(x)
        finally:
            sys.settrace(old)
        seen.add(tuple(lines))
    return len(seen)


def graph_numbers(given, answer):
    names, edges = cfg(given.src)
    return [len(edges), len(names), len(edges) - len(names) + 2] == answer


def first_bad(given, answer):
    """The searched version, and the depth of the halving tree for it."""
    def depth(lo, hi):
        if hi - lo == 1:
            return 0
        m = (lo + hi) // 2
        return 1 + (depth(m, hi) if m < given.first else depth(lo, m))
    return answer == [given.first, depth(int(given.good), int(given.bad))]


def exposing(given, answer):
    f = load(given.src)["f"]
    return [i for i, a in enumerate(given.options) if f(a) != min(a)] == [answer]


def same_function(given, answer):
    f = load(given.src)["f"]
    bodies = [load("def f(n): " + str(o))["f"] for o in given.options]
    return [i for i, g in enumerate(bodies) if all(g(n) == f(n) for n in range(-50, 51))] == [answer]


def depends_on_global(given, answer):
    """The functions whose result for the same arguments changes with the global variable."""
    out = []
    for i, src in enumerate(given.options):
        env = load(str(src))
        results = set()
        for rate in (3, 5):
            env["rate"] = rate
            results.add(env["f"](10, 2))
        if len(results) > 1:
            out.append(i)
    return out == [answer]


# ------------------------------------------------------------------ coverage and mutants
class Probe(ast.NodeTransformer):
    """Reports every statement and every outcome of an if or while of a function."""

    def __init__(self):
        self.count = 0
        self.decisions = 0

    def body(self, sts):
        out = []
        for st in sts:
            self.count += 1
            out.append(ast.parse(f"_seen.add('s{self.count}')").body[0])
            if isinstance(st, (ast.If, ast.While)):
                self.decisions += 1
                st.test = ast.parse(f"_out({self.decisions}, 0)", mode="eval").body
                st.test.args[1] = self.tests.pop(0)
                st.body = self.body(st.body)
                st.orelse = self.body(st.orelse)
            out.append(st)
        return out


def probed(src):
    """run(args) -> the statements ('s1') and outcomes ((1, True)) of one call; the number of both."""
    tree = ast.parse(src)
    fn = tree.body[0]
    p = Probe()
    order = []
    def collect(sts):
        for st in sts:
            if isinstance(st, (ast.If, ast.While)):
                order.append(st.test)
                collect(st.body)
                collect(st.orelse)
    collect(fn.body)
    p.tests = order
    fn.body = p.body(fn.body)
    ast.fix_missing_locations(tree)
    seen = set()
    def out(k, v):
        seen.add((k, bool(v)))
        return v
    env = {"_seen": seen, "_out": out}
    exec(compile(tree, "<probed>", "exec"), env)  # noqa: S102 - programs of this repository
    def run(args):
        seen.clear()
        env["f"](*args)
        return set(seen)
    return run, p.count, 2 * p.decisions, fn.args.args


def least_tests(src):
    run, _, outcomes, args = probed(src)
    found = {frozenset(x for x in run(a) if isinstance(x, tuple)) for a in itertools.product(range(10), repeat=len(args))}
    return next(k for k in range(1, 9) for c in itertools.combinations(found, k) if len(set().union(*c)) == outcomes)


def coverage(given, answer):
    run, statements, outcomes, _ = probed(given.src)
    got = set().union(*(run([int(v) for v in t]) for t in given.tests))
    s = sum(1 for x in got if isinstance(x, str))
    return [Rational(100 * s, statements), Rational(100 * (len(got) - s), outcomes), least_tests(given.src)] == answer


def killing(given, answer):
    f = load(given.src)["f"]
    m = load(given.src.replace(">", ">="))["f"]
    return [i for i, t in enumerate(given.options) if f(*t) != m(*t)] == [answer]


def larger_of_two(given, answer):
    """The five mutants as tables of values; the third test must kill the survivor."""
    pairs = [(x, y) for x in range(10) for y in range(10)]
    f = {p: max(p) for p in pairs}
    ms = [f, {p: min(p) for p in pairs}, {p: p[0] for p in pairs}, {p: max(p) + (p[0] > p[1]) for p in pairs}, {p: max(p) - (p[0] <= p[1]) for p in pairs}]
    real = [m for m in ms if m != f]
    def score(tests):
        return Rational(100 * sum(any(m[tuple(t)] != f[tuple(t)] for t in tests) for m in real), len(real))
    return score(given.tests) == answer and score([*given.tests, given.extra]) == 100


CHECKS = {
    "ex-prog-type-rules": lambda g, a: types_in(g, g.exprs) == a,
    "ex-prog-short-circuit": short_circuit,
    "chk-prog-static-scope": option_printed,
    "chk-prog-array-parameter": option_printed,
    "chk-prog-type-errors": lambda g, a: [i for i, t in enumerate(types_in(g, g.options)) if t == "error"] == a,
    "chk-trace-after-loop": lambda g, a: load(g.src)["i"] == g.options[int(a)],
    "chk-trace-termination": endless,
    "ex-debug-bisect": first_bad,
    "ex-cyc-graph": graph_numbers,
    "ex-cyc-operators": lambda g, a: complexity(g.src) == a,
    "ex-cyc-paths": lambda g, a: [complexity(g.src), graph_paths(g.src), executed_paths(g.src, range(-20, 30))] == a,
    "chk-debug-output": lambda g, a: load(g.src)["f"](g.a) == a,
    "chk-debug-exposing": exposing,
    "chk-cyc-count": lambda g, a: complexity(g.src) == a,
    "chk-design-refactoring": same_function,
    "chk-design-shared-data": depends_on_global,
    "ex-test-percentages": coverage,
    "ex-test-mutants": larger_of_two,
    "chk-test-least": lambda g, a: least_tests(g.src) == g.options[int(a)],
    "chk-test-killing": killing,
}
