"""CS29 software testing: equivalence partitioning, two-value boundary value analysis, statement and branch coverage
(exact percentages; the least number of tests for full branch coverage on inputs 0..9), decision tables and mutation
testing (killing tests; the mutation score with equivalent mutants excluded).

expect() rebuilds every question, answer and step from `data` (partitions from the ranges, the program run as a syntax
tree). chk() takes other routes: partitions and boundaries by scanning every integer of a window around the ranges;
coverage by reading the numbered listing back as text (`_setest.py`) and running it, with the least test count by a
layered search over unions of outcome sets; decision tables and mutants by running the code as shown with the CS27
line interpreter (`_seprog.interpret`) on every rule / every input."""
import copy
from fractions import Fraction
from itertools import combinations

from . import _seprog as L
from . import _setest as T
from .common import code_tex, list_tex, multi, multi_tex, need, num, opt, result, sequence, step, table, table_tex, tt, value

CID = "CS29"
KINDS = ["test.validParts", "test.invalidParts", "test.partitions", "test.same", "test.different", "test.boundary",
         "test.allOutcomes", "test.witness", "test.noFewer", "test.lines", "test.outcomes", "test.coveredLines",
         "test.coveredOutcomes", "test.rule", "test.matching", "test.kills", "test.survives", "test.equivalent",
         "test.killed", "test.survived", "result"]
LEVEL = {"partitionCount": 1, "samePartition": 1, "boundaryValues": 2, "boundaryPick": 2, "statementCoverage": 3,
         "branchCoverage": 3, "minBranchTests": 3, "decisionTable": 4, "ruleCount": 4, "killingTests": 5,
         "mutationScore": 5}
DOMAIN = [(x, y) for x in range(10) for y in range(10)]


def mt(s):
    return rf"\mathtt{{{s}}}"


def TF(b):
    return r"\mathrm{T}" if b else r"\mathrm{F}"


def LETTER(i):
    return f"({'ABCDEFGH'[i]})"


def percent(k, n):
    f = Fraction(100 * k, n)
    s = str(f.numerator) if f.denominator == 1 else f"{f.numerator}/{f.denominator}"
    tex = str(f.numerator) if f.denominator == 1 else rf"\frac{{{f.numerator}}}{{{f.denominator}}}"
    return tex, {"form": {"t": "num", "d": 1, "c": [s, "0", "0", "0"]}}


# ------------------------------------------------------------------ levels 1–2
def partitions(ranges):
    out = [(None, ranges[0][0] - 1, False)]
    for i, (lo, hi, _) in enumerate(ranges):
        out.append((lo, hi, True))
        if i + 1 < len(ranges) and ranges[i + 1][0] > hi + 1:
            out.append((hi + 1, ranges[i + 1][0] - 1, False))
    out.append((ranges[-1][1] + 1, None, False))
    return out


def part_tex(p):
    lo, hi, _ = p
    if lo is None:
        return rf"(-\infty, {hi}]"
    if hi is None:
        return rf"[{lo}, \infty)"
    return f"[{lo}, {hi}]"


def parts_tex(ps):
    return r",\; ".join(f"P_{{{i + 1}}} = {part_tex(p)}" for i, p in enumerate(ps))


def part_of(ps, x):
    return next(i for i, (lo, hi, _) in enumerate(ps) if (lo is None or lo <= x) and (hi is None or x <= hi))


def spec_tex(fn, v, ranges):
    V = mt(v)
    bad = []
    for lo, hi, ok in partitions(ranges):
        if ok:
            continue
        if lo is None:
            bad.append(f"{V} < {hi + 1}")
        elif hi is None:
            bad.append(f"{V} > {lo - 1}")
        elif lo == hi:
            bad.append(f"{V} = {lo}")
        else:
            bad.append(rf"{lo} \le {V} \le {hi}")
    rows = [rf"{o}, & {lo} \le {V} \le {hi}" for lo, hi, o in ranges]
    body = r" \\ ".join(rows)
    cases = r" \;\lor\; ".join(bad)
    return rf"{mt(fn)}({V}) = \begin{{cases}} {body} \\ \mathtt{{error}}, & {cases} \end{{cases}}"


def framed(*parts, gap="8pt"):
    return r"\begin{array}{c}" + rf"\\[{gap}]".join(parts) + r"\end{array}"


def expect_spec(d, kind):
    ranges = d["ranges"]
    ps = partitions(ranges)
    spec = spec_tex(d["fn"], d["v"], ranges)
    if kind == "partitionCount":
        n, k = len(ps), len(ranges)
        return spec, value(n), [
            step("test.validParts", r",\; ".join(part_tex(p) for p in ps if p[2]), {"n": k}),
            step("test.invalidParts", r",\; ".join(part_tex(p) for p in ps if not p[2]), {"n": n - k}),
            result(f"{k} + {n - k} = {n}")]
    if kind == "samePartition":
        pairs = d["pairs"]
        options = [opt(f"({a}, {b})", f"({a}, {b})") for a, b in pairs]
        same = [part_of(ps, a) == part_of(ps, b) for a, b in pairs]
        ks = [i for i, s in enumerate(same) if s]
        steps = [step("test.partitions", parts_tex(ps))]
        steps += [step("test.same" if same[i] else "test.different",
                       rf"{a} \in P_{{{part_of(ps, a) + 1}}},\; {b} \in P_{{{part_of(ps, b) + 1}}}", {"s": LETTER(i)})
                  for i, (a, b) in enumerate(pairs)]
        steps.append(result(multi_tex(options, ks)))
        return framed(spec, list_tex(options)), multi(options, ks), steps
    bs = [(ps[i][1], ps[i + 1][0]) for i in range(len(ps) - 1)]
    allb = sorted({x for b in bs for x in b})
    steps = [step("test.partitions", parts_tex(ps))]
    steps += [step("test.boundary", rf"{a} \mid {b}", {"i": i + 1, "j": i + 2}) for i, (a, b) in enumerate(bs)]
    if kind == "boundaryValues":
        return spec, sequence(allb), steps + [result(r",\; ".join(str(x) for x in allb))]
    values = d["values"]
    options = [opt(str(x), str(x)) for x in values]
    ks = [i for i, x in enumerate(values) if x in allb]
    return framed(spec, list_tex(options)), multi(options, ks), steps + [result(multi_tex(options, ks))]


# ------------------------------------------------------------------ level 3
def cov_lines(body):
    text, n = ["    function f(x, y):"], [0]

    def walk(sts, ind):
        for s in sts:
            n[0] += 1
            pre = f"{n[0]:>2}  {ind}"
            if s[0] == "var":
                text.append(f"{pre}var {s[1]} = {L.rx(s[2])}")
            elif s[0] == "set":
                text.append(f"{pre}{s[1]} = {L.rx(s[2])}")
            elif s[0] == "ret":
                text.append(f"{pre}return {L.rx(s[1])}")
            elif s[0] == "while":
                text.append(f"{pre}while {L.rx(s[1])}:")
                walk(s[2], ind + "    ")
            else:
                text.append(f"{pre}if {L.rx(s[1])}:")
                walk(s[2], ind + "    ")
                if s[3]:
                    text.append(f"    {ind}else:")
                    walk(s[3], ind + "    ")

    walk(body, "    ")
    return text


def ev(e, env):
    if isinstance(e, int):
        return e
    if isinstance(e, str):
        return env[e]
    op = e[0]
    if op == "not":
        return not ev(e[1], env)
    if op == "and":
        return ev(e[1], env) and ev(e[2], env)
    if op == "or":
        return ev(e[1], env) or ev(e[2], env)
    a, b = ev(e[1], env), ev(e[2], env)
    return {"+": lambda: a + b, "-": lambda: a - b, "*": lambda: a * b, "mod": lambda: a % b, "<": lambda: a < b,
            "<=": lambda: a <= b, ">": lambda: a > b, ">=": lambda: a >= b, "==": lambda: a == b,
            "!=": lambda: a != b}[op]()


def cover(body, x, y):
    """Tree run: statement numbers executed, outcomes 'nT'/'nF', the result and the number of statements."""
    num, n = {}, [0]

    def number(sts):
        for s in sts:
            n[0] += 1
            num[id(s)] = n[0]
            if s[0] == "if":
                number(s[2])
                number(s[3])
            elif s[0] == "while":
                number(s[2])

    number(body)
    env = {"x": x, "y": y}
    lines, outs = set(), set()

    def ex(sts):
        for s in sts:
            k = num[id(s)]
            lines.add(k)
            if s[0] in ("var", "set"):
                env[s[1]] = ev(s[2], env)
            elif s[0] == "ret":
                return ("r", ev(s[1], env))
            elif s[0] == "if":
                c = ev(s[1], env)
                outs.add(f"{k}{'T' if c else 'F'}")
                r = ex(s[2] if c else s[3])
                if r:
                    return r
            else:
                while True:
                    c = ev(s[1], env)
                    outs.add(f"{k}{'T' if c else 'F'}")
                    if not c:
                        break
                    r = ex(s[2])
                    if r:
                        return r
        return None

    r = ex(body)
    return lines, outs, r[1], n[0]


def outs_tex(s):
    xs = sorted(s, key=lambda o: (int(o[:-1]), o[-1]))
    return r",\; ".join(rf"{int(o[:-1])}\!:{TF(o.endswith('T'))}" for o in xs)


def expect_cov(d, kind):
    body = d["body"]
    text = cov_lines(body)
    code = code_tex(text)
    runs = [cover(body, x, y) for x, y in DOMAIN]
    total = runs[0][3]
    all_outs = set().union(*(r[1] for r in runs))
    if kind == "minBranchTests":
        reps = []
        for i, r in enumerate(runs):
            if not any(p[0] == r[1] for p in reps):
                reps.append((r[1], DOMAIN[i]))
        best = None
        for k in range(1, 5):
            for c in combinations(range(len(reps)), k):
                if set().union(*(reps[i][0] for i in c)) == all_outs:
                    best = c
                    break
            if best:
                break
        k = len(best)
        steps = [step("test.allOutcomes", outs_tex(all_outs), {"n": len(all_outs)})]
        steps += [step("test.witness", rf"\mathtt{{f}}({reps[i][1][0]}, {reps[i][1][1]}):\; {outs_tex(reps[i][0])}")
                  for i in best]
        steps += [step("test.noFewer", str(k - 1), {"m": k - 1}), result(str(k))]
        return code, value(k), steps
    tests = d["tests"]
    stmt = kind == "statementCoverage"
    rs = [cover(body, x, y) for x, y in tests]
    got = set().union(*((r[0] if stmt else r[1]) for r in rs))
    n = total if stmt else len(all_outs)

    def show(s):
        return ", ".join(str(v) for v in sorted(s)) if stmt else outs_tex(s)

    tex, form = percent(len(got), n)
    tests_tex = r",\; ".join(rf"\mathtt{{f}}({x}, {y})" for x, y in tests)
    steps = [step("test.lines" if stmt else "test.outcomes",
                  rf"\mathtt{{f}}({tests[i][0]}, {tests[i][1]}):\; {show(r[0] if stmt else r[1])}", {"t": i + 1})
             for i, r in enumerate(rs)]
    steps.append(step("test.coveredLines" if stmt else "test.coveredOutcomes",
                      rf"\{{{show(got)}\}}" if stmt else show(got), {"k": len(got), "n": n}))
    steps.append(result(rf"\frac{{{len(got)}}}{{{n}}} \cdot 100 = {tex}"))
    return framed(code, tests_tex, gap="6pt"), form, steps


# ------------------------------------------------------------------ level 4
def cond_var(c):
    return c if isinstance(c, str) else c[1]


def cond_tex(c):
    if isinstance(c, str):
        return mt(c)
    return f"{mt(c[1])} {({'>': '>', '>=': r'\ge', '<': '<'})[c[0]]} {c[2]}"


def rule_cols(n):
    return [[((j >> (n - 1 - i)) & 1) == 0 for i in range(n)] for j in range(2 ** n)]


def witness(c, t):
    op, k = c[0], c[2]
    if op == "<":
        return k - 1 if t else k
    if op == ">":
        return k + 1 if t else k
    return k if t else k - 1


def run_decision(code, conds, col):
    env = {cond_var(c): (col[i] if isinstance(c, str) else witness(c, col[i])) for i, c in enumerate(conds)}

    def ex(sts):
        for s in sts:
            if s[0] in ("var", "set"):
                env[s[1]] = ev(s[2], env)
            else:
                ex(s[2] if ev(s[1], env) else s[3])

    ex(code)
    return env["d"], env["free"]


def expect_decision(d, kind):
    code, conds = d["body"], d["conds"]
    ls = L.lines(code)
    cols = rule_cols(len(conds))
    res = [run_decision(code, conds, col) for col in cols]
    steps = [step("test.rule", rf"{r',\, '.join(TF(b) for b in col)} \Rightarrow {mt('d')} = {res[j][0]},\; "
                               rf"{mt('free')} = {r'\mathrm{true}' if res[j][1] else r'\mathrm{false}'}", {"r": j + 1})
             for j, col in enumerate(cols)]
    if kind == "decisionTable":
        head = [f"R_{{{j + 1}}}" for j in range(len(cols))]
        rows = [cond_tex(c) for c in conds] + [mt("d"), mt("free")]
        cells = [[{"g": TF(col[i])} for col in cols] for i in range(len(conds))]
        cells.append([{"a": num(r[0])} for r in res])
        cells.append([{"a": {"t": "tok", "v": "X" if r[1] else "-"}} for r in res])
        text = [str(r[0]) for r in res] + ["X" if r[1] else "-" for r in res]
        return code_tex(ls), table(head, rows, cells), steps + [result(table_tex(head, rows, cells, text))]
    what, v = d["target"]
    hits = [j for j, r in enumerate(res) if (r[0] == v if what == "d" else r[1])]
    ttex = f"{mt('d')} = {v}" if what == "d" else rf"{mt('free')} = \mathrm{{true}}"
    steps.append(step("test.matching", r",\; ".join(f"R_{{{j + 1}}}" for j in hits)))
    return framed(code_tex(ls), ttex, gap="6pt"), value(len(hits)), steps + [result(str(len(hits)))]


# ------------------------------------------------------------------ level 5
def fn_of(body):
    return ["fn", "f", [["x", 0], ["y", 0]], body]


def apply_mut(body, m):
    b = copy.deepcopy(body)
    node = b
    for i in m["path"][:-1]:
        node = node[i]
    node[m["path"][-1]] = m["to"]
    return b


def mut_line(body, m):
    src = L.lines([fn_of(body)])
    ml = L.lines([fn_of(apply_mut(body, m))])
    k = next(i for i in range(len(src)) if src[i] != ml[i])
    return src[k].strip(), ml[k].strip()


def m_tex(body, m, i):
    a, b = mut_line(body, m)
    return rf"M_{{{i + 1}}}:\; {tt(a)} \;\to\; {tt(b)}"


def f_val(body, x, y):
    return cover(body, x, y)[2]


def call(t):
    return f"f({t[0]}, {t[1]})"


def expect_mut(d, kind):
    body, tests = d["body"], [tuple(t) for t in d["tests"]]
    src = L.lines([fn_of(body)])
    if kind == "killingTests":
        m = d["mutants"][0]
        mb = apply_mut(body, m)
        options = [opt(tt(call(t)), call(t)) for t in tests]
        ks = [j for j, t in enumerate(tests) if f_val(body, *t) != f_val(mb, *t)]
        steps = []
        for j, t in enumerate(tests):
            a, b = f_val(body, *t), f_val(mb, *t)
            steps.append(step("test.kills" if a != b else "test.survives", rf"{mt('f')} = {a},\; M_{{1}} = {b}",
                              {"s": LETTER(j)}))
        steps.append(result(multi_tex(options, ks)))
        return framed(code_tex(src), m_tex(body, m, 0), list_tex(options), gap="6pt"), multi(options, ks), steps
    ms = d["mutants"]
    orig = [f_val(body, x, y) for x, y in DOMAIN]
    killed = eq = 0
    steps = []
    for i, m in enumerate(ms):
        mb = apply_mut(body, m)
        if all(f_val(mb, x, y) == orig[k] for k, (x, y) in enumerate(DOMAIN)):
            eq += 1
            steps.append(step("test.equivalent", rf"{mt('f')}(x, y) = M_{{{i + 1}}}(x, y)", {"m": i + 1}))
            continue
        t = next((t for t in tests if f_val(mb, *t) != f_val(body, *t)), None)
        if t:
            killed += 1
            steps.append(step("test.killed", rf"{tt(call(t))}:\; {f_val(body, *t)} \ne {f_val(mb, *t)}", {"m": i + 1}))
        else:
            steps.append(step("test.survived", r",\; ".join(
                rf"{tt(call(t))}:\; {f_val(body, *t)} = {f_val(mb, *t)}" for t in tests), {"m": i + 1}))
    tex, form = percent(killed, len(ms) - eq)
    steps.append(result(rf"\frac{{{killed}}}{{{len(ms)} - {eq}}} \cdot 100 = {tex}"))
    mlist = r"\begin{array}{l}" + r" \\ ".join(m_tex(body, m, i) for i, m in enumerate(ms)) + r"\end{array}"
    return framed(code_tex(src), mlist, r",\; ".join(tt(call(t)) for t in tests), gap="6pt"), form, steps


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL[kind] == ex["difficulty"] and ex["subcategory"] == kind, "level and kind")
    need(ex["question"]["instructionKey"] == f"q.test.{kind}", "instruction key")
    if LEVEL[kind] <= 2:
        return expect_spec(d, kind)
    if LEVEL[kind] == 3:
        return expect_cov(d, kind)
    if LEVEL[kind] == 4:
        return expect_decision(d, kind)
    return expect_mut(d, kind)


# ================================================================== chk: other routes
def scan(ranges):
    lo, hi = ranges[0][0] - 50, ranges[-1][1] + 50

    def out(x):
        for a, b, o in ranges:
            if a <= x <= b:
                return o
        return "error"

    label, part = {}, 0
    for x in range(lo, hi + 1):
        if x > lo and out(x) != out(x - 1):
            part += 1
        label[x] = part
    bv = sorted({v for x in range(lo + 1, hi + 1) if label[x] != label[x - 1] for v in (x - 1, x)})
    return part + 1, label, bv


def ints(src, inputs, mutant=None, body=None):
    lines = L.lines([fn_of(apply_mut(body, mutant) if mutant else body)])
    return L.interpret(lines + [f"print(f({x}, {y}))" for x, y in inputs])["printed"]


def chk(ex):
    d = ex["data"]
    kind = d["kind"]
    f = ex["answer"]["value"]
    if LEVEL[kind] <= 2:
        n, label, bv = scan(d["ranges"])
        if kind == "partitionCount":
            need(f == {"value": n}, "partitions (scan)")
        elif kind == "boundaryValues":
            need(f == {"sequence": bv}, "boundary values (scan)")
        else:
            ks = ([i for i, (a, b) in enumerate(d["pairs"]) if label[a] == label[b]] if kind == "samePartition"
                  else [i for i, x in enumerate(d["values"]) if x in bv])
            m = len(d["pairs"] if kind == "samePartition" else d["values"])
            need(f["form"]["ks"] == ks and 0 < len(ks) < m <= 8, "selection (scan)")
        return
    if LEVEL[kind] == 3:
        P = T.Program(cov_lines(d["body"]))
        if kind == "minBranchTests":
            sets = {frozenset(P.run(x, y)[1]) for x, y in DOMAIN}
            every = frozenset().union(*sets)
            need(len(every) == 2 * len(P.decisions), "every outcome reachable")
            layer = {frozenset()}
            for k in range(1, 6):
                layer = {u | s for u in layer for s in sets}
                if every in layer:
                    need(f == {"value": k}, "least number of tests (layered unions)")
                    need(k >= 2, "more than one test")
                    return
            need(False, "no cover found")
        stmt = kind == "statementCoverage"
        got = set()
        for x, y in d["tests"]:
            hit, outs, _ = P.run(x, y)
            got |= hit if stmt else outs
        n = len(P.nums) if stmt else 2 * len(P.decisions)
        need(len(got) < n, "not full coverage")
        need(f == percent(len(got), n)[1], "coverage (listing run)")
        return
    if LEVEL[kind] == 4:
        conds = d["conds"]
        src = L.lines(d["body"])
        res = []
        for col in rule_cols(len(conds)):
            decl = [f"var {c} = {'1 == 1' if col[i] else '1 == 0'}" if isinstance(c, str)
                    else f"var {c[1]} = {witness(c, col[i])}" for i, c in enumerate(conds)]
            out = L.interpret(decl + src + ["print(d)", "if free:", "    print(1)", "else:", "    print(0)"])["printed"]
            res.append((out[0], out[1] == 1))
        if kind == "ruleCount":
            what, v = d["target"]
            k = sum(1 for r in res if (r[0] == v if what == "d" else r[1]))
            need(f == {"value": k} and 0 < k < len(res), "rule count (line interpreter)")
        else:
            cells = f["form"]["cells"][len(conds):]
            need(len(cells) == 2 and all(cells[0][j]["a"]["c"][0] == str(r[0]) and
                                         cells[1][j]["a"]["v"] == ("X" if r[1] else "-") for j, r in enumerate(res)),
                 "actions (line interpreter)")
        return
    body, tests = d["body"], d["tests"]
    want = ints(None, tests, body=body)
    if kind == "killingTests":
        got = ints(None, tests, d["mutants"][0], body)
        ks = [i for i in range(len(tests)) if got[i] != want[i]]
        need(f["form"]["ks"] == ks and 0 < len(ks) < len(tests) <= 8, "killing tests (line interpreter)")
        return
    orig = ints(None, DOMAIN, body=body)
    killed = eq = 0
    for m in d["mutants"]:
        if ints(None, DOMAIN, m, body) == orig:
            eq += 1
        elif ints(None, tests, m, body) != want:
            killed += 1
    need(0 < killed < len(d["mutants"]) - eq, "some but not all non-equivalent mutants killed")
    need(f == percent(killed, len(d["mutants"]) - eq)[1], "mutation score (line interpreter)")
