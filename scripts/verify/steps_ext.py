"""Step checkers for the extension dataset 3.0.0 (Algevia 3.0 Release C, D-65): C15–C20.

Every number a step shows is re-derived here from the record's structured `data` with the Python standard library
only (int(s, b), divmod, pow(a, -1, n), math.gcd/lcm/comb/perm/factorial, math.isqrt, brute force) — never from
the TypeScript engines — and the step's `p` values and TeX must equal that derivation exactly (whitespace
normalised). Mathematical validity is asserted separately (a = q·b + r with 0 ≤ r < b, s·a + t·n = 1,
det(A − λI) = 0, …), so a step that merely matches a wrong rendering would still fail.

Each category has an `expect_*` function returning the full expected step list; the shared handler compares the
record's steps with it in order. Unknown step kinds fail (verify_steps.py reports a missing checker).
"""
import math
from fractions import Fraction

DIG = "0123456789ABCDEFGHIJ"


class ExtFail(Exception):
    pass


def need(cond, msg):
    if not cond:
        raise ExtFail(msg)


def norm(t):
    return " ".join((t or "").split())


def paren(x):
    return rf"\left({x}\right)" if x < 0 else str(x)


def pmod(n):
    return rf"\pmod{{{n}}}"


def tex_matrix(m):
    rows = r" \\ ".join(" & ".join(str(x) for x in r) for r in m)
    return rf"\begin{{bmatrix}} {rows} \end{{bmatrix}}"


def step(k, tex, p=None):
    return {"k": k, "tex": tex, "p": p}


def result(tex):
    return step("result", tex)


# ------------------------------------------------------------------ C15 number bases
def expect_c15(ex):
    d = ex["data"]
    b, digits = d["base"], d["digits"]
    need(2 <= b <= 20 and digits and digits[0] != "0", "bad numeral")
    vals = [DIG.index(ch) for ch in digits]
    need(all(0 <= v < b for v in vals), "digit not below the base")
    v = int(digits, b)
    L = len(vals)
    terms = [x * b ** (L - 1 - i) for i, x in enumerate(vals)]
    need(sum(terms) == v, "positional expansion")
    q = rf"\left(\mathtt{{{digits}}}\right)_{{{b}}}"
    return q, v, [
        step("base.values", r",\; ".join(map(str, vals)), {"base": b, "digits": digits}),
        step("base.expand", " + ".join(rf"{x}\cdot {b}^{{{L - 1 - i}}}" for i, x in enumerate(vals)), {"base": b}),
        step("base.terms", "= " + " + ".join(map(str, terms))),
        result(f"= {v}"),
    ]


# ------------------------------------------------------------------ Euclid (C16, C17)
def euclid(a, b, stop=0):
    out = []
    while True:
        q, r = divmod(a, b)
        need(a == q * b + r and 0 <= r < b, "division")
        out.append({"a": a, "b": b, "q": q, "r": r})
        if r == stop or r == 0:
            return out
        a, b = b, r


def division_steps(ds):
    return [step("euclid.divide", rf"{d['a']} = {d['q']}\cdot {d['b']} + {d['r']}", dict(d)) for d in ds]


# ------------------------------------------------------------------ C16 modular arithmetic
def inverse_steps(a, n, rec_steps, at):
    """Divisions of n by a down to remainder 1, the Bézout line (s, t read from the record and checked), and a⁻¹."""
    ds = euclid(n, a, 1)
    need(ds[-1]["r"] == 1, "gcd(a, n) must be 1")
    bez = rec_steps[at + len(ds)] if at + len(ds) < len(rec_steps) else {}
    p = bez.get("p") or {}
    s, t = p.get("s"), p.get("t")
    need(isinstance(s, int) and isinstance(t, int) and s * a + t * n == 1, "Bézout identity s·a + t·n = 1")
    need(abs(s) < n and abs(t) <= a, "Bézout coefficients not reduced")
    inv = s % n
    need(inv == pow(a, -1, n), "inverse")
    out = division_steps(ds)
    out.append(step("mod.bezout", rf"1 = {paren(s)}\cdot {a} + {paren(t)}\cdot {n}", {"s": s, "t": t}))
    tex = rf"{a}^{{-1}} \equiv {inv} {pmod(n)}" if s == inv else rf"{a}^{{-1}} \equiv {s} \equiv {inv} {pmod(n)}"
    out.append(step("mod.inverse", tex, {"inv": inv}))
    return out, inv


def expect_c16(ex):
    d = ex["data"]
    kind, n, a = d["kind"], d["n"], d["a"]
    need(n >= 2, "modulus")
    steps = ex["solutionSteps"]
    if kind == "reduce":
        q, r = divmod(a, n)
        return rf"{a} \bmod {n}", r, [
            step("mod.divide", rf"{a} = {q}\cdot {n} + {r}", {"a": a, "n": n, "q": q, "r": r}),
            result(rf"{a} \bmod {n} = {r}"),
        ]
    if kind == "product":
        b = d["b"]
        ra, rb = a % n, b % n
        P = ra * rb
        q, r = divmod(P, n)
        need(r == (a * b) % n, "product")
        return rf"\left({a}\cdot {b}\right) \bmod {n}", r, [
            step("mod.reduceEach", rf"{a} \equiv {ra},\quad {b} \equiv {rb} {pmod(n)}", {"ra": ra, "rb": rb}),
            step("mod.multiply", rf"{ra}\cdot {rb} = {P}", {"P": P}),
            step("mod.divide", rf"{P} = {q}\cdot {n} + {r}", {"a": P, "n": n, "q": q, "r": r}),
            result(rf"\left({a}\cdot {b}\right) \bmod {n} = {r}"),
        ]
    if kind == "power":
        k = d["k"]
        exps = [e for e in range(k.bit_length() - 1, -1, -1) if (k >> e) & 1]
        res = [a % n]
        out = [
            step("mod.powBits", f"{k} = " + " + ".join(rf"2^{{{e}}}" for e in exps), {"k": k}),
            step("mod.powBase", rf"{a}^{{1}} \equiv {res[0]} {pmod(n)}", {"r": res[0]}),
        ]
        for i in range(1, exps[0] + 1):
            prev = res[-1]
            sq = prev * prev
            res.append(sq % n)
            need(res[i] == pow(a, 2 ** i, n), "square")
            out.append(step("mod.square", rf"{a}^{{{2 ** i}}} \equiv {prev}^{{2}} = {sq} \equiv {res[i]} {pmod(n)}",
                            {"i": i, "prev": prev, "sq": sq, "r": res[i]}))
        factors = [res[e] for e in exps]
        prod = math.prod(factors)
        v = prod % n
        need(v == pow(a, k, n), "a^k mod n")
        tex = (rf"{a}^{{{k}}} \equiv {v} {pmod(n)}" if len(factors) == 1
               else rf"{a}^{{{k}}} \equiv {r'\cdot '.join(map(str, factors))} = {prod} \equiv {v} {pmod(n)}")
        out += [step("mod.combine", tex, {"prod": prod}), result(rf"{a}^{{{k}}} \bmod {n} = {v}")]
        return rf"{a}^{{{k}}} \bmod {n}", v, out
    out, inv = inverse_steps(a, n, steps, 0)
    if kind == "inverse":
        P = a * inv
        q, r = divmod(P, n)
        need(r == 1, "a·a⁻¹ ≡ 1")
        out += [step("mod.check", rf"{a}\cdot {inv} = {P} = {q}\cdot {n} + 1", {"P": P, "q": q}),
                result(rf"{a}^{{-1}} \bmod {n} = {inv}")]
        return rf"{a}^{{-1}} \bmod {n}", inv, out
    need(kind == "congruence", f"unknown kind {kind}")
    b = d["b"]
    P = inv * b
    v = P % n
    sols = [x for x in range(n) if (a * x - b) % n == 0]
    need(sols == [v], "unique solution")
    P2 = a * v
    q, r = divmod(P2, n)
    need(r == b, "check")
    out += [step("mod.solveX", rf"x \equiv {inv}\cdot {b} = {P} \equiv {v} {pmod(n)}", {"P": P}),
            step("mod.check", rf"{a}\cdot {v} = {P2} = {q}\cdot {n} + {b}", {"P": P2, "q": q}),
            result(f"x = {v}")]
    return rf"{a}x \equiv {b} {pmod(n)}", v, out


# ------------------------------------------------------------------ C17 GCD and LCM
def gcd_tex(xs):
    return rf"\gcd({', '.join(map(str, xs))})"


def lcm_tex(xs):
    return rf"\operatorname{{lcm}}({', '.join(map(str, xs))})"


def gcd_steps(x, y):
    a, b = (x, y) if x >= y else (y, x)
    ds = euclid(a, b)
    g = ds[-1]["b"]
    need(g == math.gcd(x, y), "Euclid gcd")
    return division_steps(ds) + [step("euclid.gcd", f"{gcd_tex([x, y])} = {g}", {"g": g})], g


def lcm_steps(x, y):
    out, g = gcd_steps(x, y)
    P = x * y
    l = P // g
    need(l == math.lcm(x, y), "lcm")
    out.append(step("lcm.formula", rf"{lcm_tex([x, y])} = \frac{{{x}\cdot {y}}}{{{g}}} = \frac{{{P}}}{{{g}}} = {l}",
                     {"P": P, "l": l}))
    return out, l


def expect_c17(ex):
    d = ex["data"]
    kind, nums = d["kind"], d["nums"]
    need(all(isinstance(x, int) and x > 0 for x in nums) and len(nums) in (2, 3), "numbers")
    if kind == "gcd":
        out, v = gcd_steps(nums[0], nums[1])
        if len(nums) == 3:
            out.append(step("euclid.three", f"{gcd_tex(nums)} = {gcd_tex([v, nums[2]])}", {"g": v}))
            more, v = gcd_steps(v, nums[2])
            out += more
        need(v == math.gcd(*nums), "gcd")
        return gcd_tex(nums), v, out + [result(f"{gcd_tex(nums)} = {v}")]
    out, v = lcm_steps(nums[0], nums[1])
    if len(nums) == 3:
        out.append(step("lcm.three", f"{lcm_tex(nums)} = {lcm_tex([v, nums[2]])}", {"l": v}))
        more, v = lcm_steps(v, nums[2])
        out += more
    need(v == math.lcm(*nums), "lcm")
    return lcm_tex(nums), v, out + [result(f"{lcm_tex(nums)} = {v}")]


# ------------------------------------------------------------------ C18 combinatorics
PERM = r"P(n, r) = \frac{n!}{(n-r)!}"
COMB = r"\binom{n}{r} = \frac{n!}{r!\,(n-r)!}"
AT_LEAST_ONE = r"\binom{m + w}{r} - \binom{m}{r}"
LETTERS = "ABCDE"


def expect_c18(ex):
    d = ex["data"]
    kind, n = d["kind"], d["n"]
    if kind == "factorialQuotient":
        m = d["m"]
        v = math.factorial(n) // math.factorial(m)
        return rf"\frac{{{n}!}}{{{m}!}}", v, [
            step("comb.cancel", r"\cdot ".join(map(str, range(n, m, -1))), {"n": n, "m": m}), result(f"= {v}")]
    if kind == "permutations":
        r = d["r"]
        v = math.perm(n, r)
        return f"P({n}, {r})", v, [
            step("comb.permFormula", PERM),
            step("comb.cancel", r"\cdot ".join(map(str, range(n, n - r, -1))), {"n": n, "m": n - r}),
            result(f"= {v}")]
    if kind == "combinations":
        r = d["r"]
        num, den = list(range(n, n - r, -1)), list(range(r, 0, -1))
        N, D = math.prod(num), math.prod(den)
        v = math.comb(n, r)
        need(Fraction(N, D) == v, "quotient")
        return rf"\binom{{{n}}}{{{r}}}", v, [
            step("comb.combFormula", COMB),
            step("comb.fraction", rf"\frac{{{r'\cdot '.join(map(str, num))}}}{{{r'\cdot '.join(map(str, den))}}}",
                 {"n": n, "r": r}),
            step("comb.evaluate", rf"= \frac{{{N}}}{{{D}}}", {"N": N, "D": D}),
            result(f"= {v}")]
    if kind == "arrangements":
        counts, word = d["counts"], d["word"]
        need(sum(counts) == n == len(word), "letter total")
        need(all(word.count(LETTERS[i]) == c for i, c in enumerate(counts)) and set(word) <= set(LETTERS[:len(counts)]),
             "word matches counts")
        facts = [math.factorial(c) for c in counts]
        v = math.factorial(n) // math.prod(facts)
        # independent: count distinct orderings as a product of binomials
        left, alt = n, 1
        for c in counts:
            alt *= math.comb(left, c)
            left -= c
        need(alt == v, "multinomial")
        return rf"\mathtt{{{word}}}", v, [
            step("comb.counts", rf"n = {n};\; " + r",\; ".join(rf"\mathtt{{{LETTERS[i]}}}: {c}" for i, c in enumerate(counts)),
                 {"n": n}),
            step("comb.multiFormula", rf"\frac{{{n}!}}{{{r'\,'.join(f'{c}!' for c in counts)}}}"),
            step("comb.factorials", rf"= \frac{{{math.factorial(n)}}}{{{r'\cdot '.join(map(str, facts))}}}"),
            result(f"= {v}")]
    need(kind == "atLeastOne", f"unknown kind {kind}")
    m, w, r = d["m"], d["w"], d["r"]
    need(n == m + w, "group size")
    total, none = math.comb(m + w, r), math.comb(m, r)
    v = total - none
    need(v == sum(math.comb(w, k) * math.comb(m, r - k) for k in range(1, r + 1)), "complement count")
    return rf"m = {m},\; w = {w},\; r = {r}", v, [
        step("comb.complement", AT_LEAST_ONE),
        step("comb.substitute", rf"\binom{{{m + w}}}{{{r}}} - \binom{{{m}}}{{{r}}}"),
        step("comb.values", f"= {total} - {none}", {"total": total, "none": none}),
        result(f"= {v}")]


# ------------------------------------------------------------------ C19 eigenvalues
def char_poly(T, D):
    s = r"\lambda^{2}"
    if T:
        s += f" {'-' if T > 0 else '+'} {'' if abs(T) == 1 else abs(T)}\\lambda"
    if D:
        s += f" {'+' if D > 0 else '-'} {abs(D)}"
    return s + " = 0"


def quad_steps(B, name):
    (a, b), (c, d) = B
    T, D = a + d, a * d - b * c
    disc = T * T - 4 * D
    s = math.isqrt(disc) if disc >= 0 else -1
    need(s >= 0 and s * s == disc and (T + s) % 2 == 0, "integer roots")
    roots = [(T - s) // 2, (T + s) // 2]
    for l in roots:
        need((a - l) * (d - l) - b * c == 0, "det(B − λI) = 0")
    return [
        step("eig.trace", rf"\operatorname{{tr}} {name} = {a} + {paren(d)} = {T}", {"T": T}),
        step("eig.det", rf"\det {name} = {paren(a)}\cdot {paren(d)} - {paren(b)}\cdot {paren(c)} = {D}", {"D": D}),
        step("eig.charPoly", char_poly(T, D), {"T": T, "D": D}),
        step("eig.discriminant", rf"\Delta = {paren(T)}^{{2}} - 4\cdot {paren(D)} = {disc}", {"disc": disc}),
        step("eig.roots", rf"\lambda = \frac{{{T} \pm {s}}}{{2}}", {"s": s}),
    ], roots


def det_int(m):
    if len(m) == 1:
        return m[0][0]
    return sum((-1) ** j * m[0][j] * det_int([r[:j] + r[j + 1:] for r in m[1:]]) for j in range(len(m)))


def lam(x):
    return rf"\left({x} - \lambda\right)"


def expect_c19(ex):
    A, kind = ex["data"]["A"], ex["data"]["kind"]
    out = [step("eig.charEq", r"\det(A - \lambda I) = 0")]
    if kind == "triangular":
        need(len(A) == 2 and (A[0][1] == 0 or A[1][0] == 0), "triangular")
        vals = sorted([A[0][0], A[1][1]])
        out.append(step("eig.triangular", rf"\det(A - \lambda I) = {lam(A[0][0])}{lam(A[1][1])}"))
    elif kind == "general":
        need(len(A) == 2, "2×2")
        more, vals = quad_steps(A, "A")
        out += more
    else:
        need(kind == "block" and len(A) == 3 and A[1][0] == 0 and A[2][0] == 0, "block upper-triangular")
        B = [A[1][1:], A[2][1:]]
        out.append(step("eig.expandCol",
                        rf"\det(A - \lambda I) = {lam(A[0][0])}\cdot \det(B - \lambda I),\quad B = {tex_matrix(B)}",
                        {"a": A[0][0]}))
        more, roots = quad_steps(B, "B")
        out += more
        vals = sorted([A[0][0], *roots])
    n = len(A)
    for l in vals:
        need(det_int([[x - (l if i == j else 0) for j, x in enumerate(r)] for i, r in enumerate(A)]) == 0, "det(A − λI) = 0")
    need(sum(vals) == sum(A[i][i] for i in range(n)) and math.prod(vals) == det_int(A), "trace and determinant")
    res = r",\; ".join(rf"\lambda_{{{i + 1}}} = {x}" for i, x in enumerate(vals))
    return f"A = {tex_matrix(A)}", vals, out + [result(res)]


# ------------------------------------------------------------------ C20 inclusion–exclusion
F_UNION2 = r"|A \cup B| = |A| + |B| - |A \cap B|"
F_INTER2 = r"|A \cap B| = |A| + |B| - |A \cup B|"
F_UNION3 = r"|A \cup B \cup C| = |A| + |B| + |C| - |A \cap B| - |A \cap C| - |B \cap C| + |A \cap B \cap C|"
F_DIV = r"|A_1 \cup A_2 \cup A_3| = \sum |A_i| - \sum |A_i \cap A_j| + |A_1 \cap A_2 \cap A_3|"
NAME = {"A": "|A|", "B": "|B|", "C": "|C|", "AB": r"|A \cap B|", "AC": r"|A \cap C|", "BC": r"|B \cap C|",
        "ABC": r"|A \cap B \cap C|", "AuB": r"|A \cup B|", "U": "|U|"}


def given_tex(g, keys):
    return r",\; ".join(f"{NAME[k]} = {g[k]}" for k in keys)


def expect_c20(ex):
    d = ex["data"]
    kind, g = d["kind"], d["given"]
    if kind == "divisible":
        N, ds0 = g["N"], g["divisors"]
        need(len(ds0) == 3 and all(math.gcd(x, y) == 1 for i, x in enumerate(ds0) for y in ds0[i + 1:]), "coprime divisors")
        p, q, r = ds0
        ds = [p, q, r, p * q, p * r, q * r, p * q * r]
        ks = [N // x for x in ds]
        v = ks[0] + ks[1] + ks[2] - ks[3] - ks[4] - ks[5] + ks[6]
        need(v == sum(1 for x in range(1, N + 1) if any(x % y == 0 for y in ds0)), "brute-force count")
        out = [step("sets.formula", F_DIV)]
        out += [step("sets.floor", rf"\left\lfloor \frac{{{N}}}{{{x}}} \right\rfloor = {k}", {"N": N, "d": x, "k": k})
                for x, k in zip(ds, ks)]
        out += [step("sets.substitute", f"= {ks[0]} + {ks[1]} + {ks[2]} - {ks[3]} - {ks[4]} - {ks[5]} + {ks[6]}"),
                result(f"= {v}")]
        return rf"N = {N};\quad {r',\; '.join(map(str, ds0))}", v, out
    if kind == "union3":
        keys = ["A", "B", "C", "AB", "AC", "BC", "ABC"]
        regions = [g["ABC"], g["AB"] - g["ABC"], g["AC"] - g["ABC"], g["BC"] - g["ABC"],
                   g["A"] - g["AB"] - g["AC"] + g["ABC"], g["B"] - g["AB"] - g["BC"] + g["ABC"],
                   g["C"] - g["AC"] - g["BC"] + g["ABC"]]
        need(all(x >= 0 for x in regions), "consistent Venn regions")
        v = g["A"] + g["B"] + g["C"] - g["AB"] - g["AC"] - g["BC"] + g["ABC"]
        need(v == sum(regions), "union of three")
        return given_tex(g, keys), v, [
            step("sets.formula", F_UNION3),
            step("sets.substitute", f"= {g['A']} + {g['B']} + {g['C']} - {g['AB']} - {g['AC']} - {g['BC']} + {g['ABC']}"),
            result(f"= {v}")]
    A, B = g["A"], g["B"]
    if kind == "union2":
        need(0 <= g["AB"] <= min(A, B), "intersection size")
        v = A + B - g["AB"]
        return given_tex(g, ["A", "B", "AB"]), v, [
            step("sets.formula", F_UNION2), step("sets.substitute", f"= {A} + {B} - {g['AB']}"), result(f"= {v}")]
    if kind == "intersection2":
        v = A + B - g["AuB"]
        need(0 <= v <= min(A, B) and g["AuB"] >= max(A, B), "consistent sizes")
        return given_tex(g, ["A", "B", "AuB"]), v, [
            step("sets.formula", F_INTER2), step("sets.substitute", f"= {A} + {B} - {g['AuB']}"), result(f"= {v}")]
    need(kind == "neither", f"unknown kind {kind}")
    AuB = A + B - g["AB"]
    v = g["U"] - AuB
    need(0 <= g["AB"] <= min(A, B) and v >= 0, "consistent sizes")
    return given_tex(g, ["U", "A", "B", "AB"]), v, [
        step("sets.formula", F_UNION2), step("sets.substitute", f"= {A} + {B} - {g['AB']} = {AuB}"),
        step("sets.complement", rf"|U| - |A \cup B| = {g['U']} - {AuB}", {"AuB": AuB}), result(f"= {v}")]


EXPECT = {"C15": expect_c15, "C16": expect_c16, "C17": expect_c17, "C18": expect_c18, "C19": expect_c19,
          "C20": expect_c20}
KINDS = {
    "C15": ["base.values", "base.expand", "base.terms", "result"],
    "C16": ["mod.divide", "mod.reduceEach", "mod.multiply", "mod.powBits", "mod.powBase", "mod.square", "mod.combine",
            "euclid.divide", "mod.bezout", "mod.inverse", "mod.check", "mod.solveX", "result"],
    "C17": ["euclid.divide", "euclid.gcd", "euclid.three", "lcm.formula", "lcm.three", "result"],
    "C18": ["comb.cancel", "comb.permFormula", "comb.combFormula", "comb.fraction", "comb.evaluate", "comb.counts",
            "comb.multiFormula", "comb.factorials", "comb.complement", "comb.substitute", "comb.values", "result"],
    "C19": ["eig.charEq", "eig.triangular", "eig.expandCol", "eig.trace", "eig.det", "eig.charPoly",
            "eig.discriminant", "eig.roots", "result"],
    "C20": ["sets.formula", "sets.floor", "sets.substitute", "sets.complement", "result"],
}


def ext_setup(c):
    q, v, steps = EXPECT[c.ex["category"]](c.ex)
    need(norm(c.ex["question"]["latex"]) == norm(q), f"question shows {c.ex['question']['latex']!r}, data gives {q!r}")
    ans = c.ans.get("values") if c.ex["category"] == "C19" else c.ans.get("value")
    need(ans == v, f"answer {ans} ≠ re-derived {v}")
    need(len(c.ex["solutionSteps"]) == len(steps), f"{len(c.ex['solutionSteps'])} steps, expected {len(steps)}")
    c.state["expected"] = steps
    c.state["i"] = 0


def ext_step(c, s):
    i = c.state["i"]
    c.state["i"] = i + 1
    e = c.state["expected"][i]
    need(s["k"] == e["k"], f"kind {s['k']}, expected {e['k']}")
    need((s.get("p") or None) == e["p"], f"p {s.get('p')} ≠ {e['p']}")
    need(norm(s.get("tex")) == norm(e["tex"]), f"tex {s.get('tex')!r} ≠ {e['tex']!r}")


def families():
    return {cat: (ext_setup, {k: ext_step for k in kinds}, None) for cat, kinds in KINDS.items()}
