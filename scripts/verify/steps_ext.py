"""Step checkers for the extension datasets 3.0.0 (Algevia 3.0 Release C, D-65): C15–C20, and 3.1.0 (Algevia 3.1
Release J, D-72): C21–C23, whose answers are exact numbers in Q(i, √d) (answer forms).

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


# ------------------------------------------------------------------ extension dataset 3.1.0 (Release J, D-72)
# Exact numbers in Q(i, √d) are built here as (d, a, b, c, e) = a + b√d + (c + e√d)i with Fractions, written in
# canonical JSON and TeX by this module's own code; roots and values are re-derived with integer arithmetic only.
def sqfree(n):
    """n = k²·m with m squarefree (trial division)."""
    k, m, p = 1, n, 2
    while p * p <= m:
        while m % (p * p) == 0:
            m //= p * p
            k *= p
        p += 1
    return k, m


def rat_s(q):
    return str(q.numerator) if q.denominator == 1 else f"{q.numerator}/{q.denominator}"


def rat_tex(q):
    if q.denominator == 1:
        return str(q.numerator)
    return rf"{'-' if q < 0 else ''}\frac{{{abs(q.numerator)}}}{{{q.denominator}}}"


def qn(a, b=0, d=1, c=0, e=0):
    a, b, c, e = (Fraction(x) for x in (a, b, c, e))
    if d == 1:
        return (1, a + b, Fraction(0), c + e, Fraction(0))
    if b == 0 and e == 0:
        return (1, a, b, c, e)
    return (d, a, b, c, e)


def qn_json(x):
    d, a, b, c, e = x
    return {"t": "num", "d": d, "c": [rat_s(a), rat_s(b), rat_s(c), rat_s(e)]}


def surd_tex(x, y, d):
    if y == 0:
        return rat_tex(x)
    L = math.lcm(x.denominator, y.denominator)
    X, Y = x.numerator * (L // x.denominator), y.numerator * (L // y.denominator)
    rad = rf"{'' if abs(Y) == 1 else abs(Y)}\sqrt{{{d}}}"
    sg = "-" if Y < 0 else "+"
    if L == 1:
        return (f"-{rad}" if Y < 0 else rad) if X == 0 else f"{X} {sg} {rad}"
    if X == 0:
        return rf"{'-' if Y < 0 else ''}\frac{{{rad}}}{{{L}}}"
    return rf"\frac{{{X} {sg} {rad}}}{{{L}}}"


def qn_tex(x):
    d, a, b, c, e = x
    re_, im = surd_tex(a, b, d), surd_tex(c, e, d)
    if im == "0":
        return re_
    if im in ("1", "-1"):
        ip = "i" if im == "1" else "-i"
    elif im.lstrip("-").isdigit():
        ip = f"{im}i"
    elif " + " not in im and " - " not in im:
        ip = rf"{im}\,i"
    else:
        ip = rf"\left({im}\right)i"
    if re_ == "0":
        return ip
    return f"{re_} - {ip[1:]}" if ip.startswith("-") else f"{re_} + {ip}"


def poly_tex(terms):
    s = ""
    for k, v in terms:
        if k == 0:
            continue
        body = (v if abs(k) == 1 else f"{abs(k)}{v}") if v else str(abs(k))
        s += (f" {'-' if k < 0 else '+'} {body}" if s else (f"-{body}" if k < 0 else body))
    return s or "0"


def quad_tex(a, b, c):
    return poly_tex([(a, "x^{2}"), (b, "x"), (c, "")])


def quad_formula_steps(a, b, c):
    D = b * b - 4 * a * c
    out = [step("qe.coeffs", rf"a = {a},\; b = {b},\; c = {c}", {"a": a, "b": b, "c": c}),
           step("qe.discriminant", rf"\Delta = b^{{2}} - 4ac = {paren(b)}^{{2}} - 4\cdot {paren(a)}\cdot {paren(c)} = {D}",
                {"D": D})]
    if D == 0:
        return out + [step("qe.double", rf"x = \frac{{-b}}{{2a}} = \frac{{{-b}}}{{{2 * a}}}")]
    k, m = sqfree(abs(D))
    kk = "" if k == 1 else str(k)
    if D > 0:
        S = str(k) if m == 1 else rf"{kk}\sqrt{{{m}}}"
    else:
        S = f"{kk}i" if m == 1 else rf"{kk}\sqrt{{{m}}}\,i"
    shown = rf"\sqrt{{\Delta}} = \sqrt{{{D}}}" + ("" if D > 0 and k == 1 and m != 1 else f" = {S}")
    out.append(step("qe.sqrt" if D > 0 else "qe.sqrtNegative", shown, {"k": k, "m": m}))
    out.append(step("qe.formula", rf"x = \frac{{-b \pm \sqrt{{\Delta}}}}{{2a}} = \frac{{{-b} \pm {S}}}{{{2 * a}}}"))
    return out


def quad_roots(a, b, c):
    """(−b ∓ √Δ)/2a as numbers in Q(i, √m), checked by substitution: a·x² + b·x + c = 0 exactly."""
    D = b * b - 4 * a * c
    if D == 0:
        return [qn(Fraction(-b, 2 * a))]
    k, m = sqfree(abs(D))
    need(k * k * m == abs(D), "√|Δ| = k√m")
    h, t = Fraction(-b, 2 * a), Fraction(k, 2 * a)
    if D > 0:
        roots = [qn(h - t), qn(h + t)] if m == 1 else [qn(h, -t, m), qn(h, t, m)]
    else:
        roots = [qn(h, 0, 1, -t), qn(h, 0, 1, t)] if m == 1 else [qn(h, 0, m, 0, -t), qn(h, 0, m, 0, t)]
    for (dd, ra, rb, rc, re_) in roots:
        # x = u + v√m with u = ra + rc·i, v = rb + re·i: x² = u² + m v² + 2uv√m, so
        # a x² + b x + c = (a(u² + m v²) + b u + c) + (2a u v + b v)√m, both parts zero
        u, v = complex_frac(ra, rc), complex_frac(rb, re_)
        p0 = cadd(cadd(cmul((a, 0), cadd(cmul(u, u), cmul((dd, 0), cmul(v, v)))), cmul((b, 0), u)), (c, 0))
        p1 = cadd(cmul((2 * a, 0), cmul(u, v)), cmul((b, 0), v))
        need(p0 == (0, 0) and p1 == (0, 0), "root satisfies a·x² + b·x + c = 0")
    return roots


def complex_frac(x, y):
    return (Fraction(x), Fraction(y))


def cadd(p, q):
    return (Fraction(p[0]) + q[0], Fraction(p[1]) + q[1])


def cmul(p, q):
    return (Fraction(p[0]) * q[0] - Fraction(p[1]) * q[1], Fraction(p[0]) * q[1] + Fraction(p[1]) * q[0])


def roots_tex(xs):
    if len(xs) == 1:
        return f"x = {qn_tex(xs[0])}"
    return r",\; ".join(f"x_{{{i + 1}}} = {qn_tex(x)}" for i, x in enumerate(xs))


def expect_c21(ex):
    d = ex["data"]
    a, b, c, kind = d["a"], d["b"], d["c"], d["kind"]
    need(isinstance(a, int) and a > 0, "a > 0")
    out = []
    if kind == "factor":
        need(a == 1, "monic")
        D = b * b - 4 * c
        s = math.isqrt(D) if D >= 0 else -1
        need(s >= 0 and s * s == D and (b + s) % 2 == 0, "integer roots")
        p, q = (-b - s) // 2, (-b + s) // 2
        need(p != 0 and q != 0 and p + q == -b and p * q == c, "x² + bx + c = (x − p)(x − q)")

        def fac(r):
            return rf"\left(x {'-' if r > 0 else '+'} {abs(r)}\right)"

        out.append(step("qe.factor", f"{quad_tex(a, b, c)} = {fac(p)}{fac(q)}"))
        q_tex = f"{quad_tex(a, b, c)} = 0"
    elif kind == "formula":
        need(math.gcd(math.gcd(a, b), c) == 1, "no common factor")
        q_tex = f"{quad_tex(a, b, c)} = 0"
        out += quad_formula_steps(a, b, c)
    else:
        need(kind == "rearrange", "kind")
        p, q, r, s_, t = d["shown"]
        need((a, b, c) == (p, q - s_, r - t), "p x² + q x + r = s x + t reduces to a x² + b x + c = 0")
        q_tex = f"{quad_tex(p, q, r)} = {poly_tex([(s_, 'x'), (t, '')])}"
        out.append(step("qe.rearrange", f"{quad_tex(a, b, c)} = 0", {"a": a, "b": b, "c": c}))
        out += quad_formula_steps(a, b, c)
    roots = quad_roots(a, b, c)
    out.append(result(roots_tex(roots)))
    return q_tex, {"t": "set", "items": [qn_json(x) for x in roots]}, out


def cx_tex(z):
    return qn_tex(qn(z[0], 0, 1, z[1]))


def pz(z):
    return rf"\left({cx_tex(z)}\right)"


def cx_mul_steps(z, w):
    (a, b), (c, e) = z, w
    return [step("cx.expand", rf"= {paren(a)}\cdot {paren(c)} + {paren(a)}\cdot {paren(e)}i + {paren(b)}\cdot {paren(c)}i + {paren(b)}\cdot {paren(e)}i^{{2}}"),
            step("cx.iSquared", rf"= \left({a * c} - {paren(b * e)}\right) + \left({a * e} + {paren(b * c)}\right)i",
                 {"re": a * c - b * e, "im": a * e + b * c})]


def expect_c22(ex):
    d = ex["data"]
    k, z = d["kind"], d["z"]
    (a, b) = z
    need(a != 0 and b != 0, "both parts of z")
    w = d.get("w")
    if w is not None:
        need(w[0] != 0 and w[1] != 0, "both parts of w")
    if k in ("add", "sub"):
        sg = "+" if k == "add" else "-"
        v = qn(a + w[0] if k == "add" else a - w[0], 0, 1, b + w[1] if k == "add" else b - w[1])
        q = f"{pz(z)} {sg} {pz(w)}"
        steps = [step("cx.group", rf"= \left({a} {sg} {paren(w[0])}\right) + \left({b} {sg} {paren(w[1])}\right)i")]
    elif k == "mul":
        re_, im = a * w[0] - b * w[1], a * w[1] + b * w[0]
        v = qn(re_, 0, 1, im)
        q = f"{pz(z)}{pz(w)}"
        steps = cx_mul_steps(z, w)
    elif k == "div":
        c, e = w
        n = c * c + e * e
        num = (a * c + b * e, b * c - a * e)  # (a + bi)(c − ei)
        v = qn(Fraction(num[0], n), 0, 1, Fraction(num[1], n))
        q = rf"\frac{{{cx_tex(z)}}}{{{cx_tex(w)}}}"
        conj = (c, -e)
        steps = [step("cx.conjugate", rf"= \frac{{{pz(z)}{pz(conj)}}}{{{pz(w)}{pz(conj)}}}"),
                 step("cx.numerator", f"{pz(z)}{pz(conj)} = {cx_tex(num)}"),
                 step("cx.denominator", rf"{paren(c)}^{{2}} + {paren(e)}^{{2}} = {n}", {"n": n})]
        # w · v = z exactly
        need(cmul((c, e), (v[1], v[3])) == (a, b), "w · (z / w) = z")
        steps.append(result(rf"= \frac{{{cx_tex(num)}}}{{{n}}} = {qn_tex(v)}"))
        return q, qn_json(v), steps
    elif k == "pow":
        n = d["n"]
        need(n in (2, 3), "n")
        sq = (a * a - b * b, 2 * a * b)
        p = (1, 0)
        for _ in range(n):
            p = cmul(p, (a, b))
        v = qn(p[0], 0, 1, p[1])
        q = f"{pz(z)}^{{{n}}}"
        steps = [step("cx.square", rf"{pz(z)}^{{2}} = {paren(a)}^{{2}} + 2\cdot {paren(a)}\cdot {paren(b)}i + {paren(b)}^{{2}}i^{{2}}"),
                 step("cx.iSquared", rf"= \left({a * a} - {b * b}\right) + {paren(sq[1])}i", {"re": sq[0], "im": sq[1]})]
        if n == 3:
            steps += [step("cx.cube", f"{pz(z)}^{{3}} = {pz(sq)}{pz(z)}")] + cx_mul_steps(sq, z)
    else:
        need(k == "modQuot", "kind")
        c, e = w
        N1, N2 = a * a + b * b, c * c + e * e
        need(N1 != N2, "|z/w| ≠ 1")
        f = Fraction(N1, N2)
        kk, m = sqfree(f.numerator * f.denominator)  # √(p/q) = √(pq)/q
        v = qn(0, Fraction(kk, f.denominator), m) if m != 1 else qn(Fraction(kk, f.denominator))
        need(Fraction(kk, f.denominator) ** 2 * m == f, "|z/w|² = |z|²/|w|²")
        q = rf"\left|\frac{{{cx_tex(z)}}}{{{cx_tex(w)}}}\right|"
        steps = [step("cx.modQuotient", r"\left|\frac{z}{w}\right| = \frac{|z|}{|w|}"),
                 step("cx.modulus", rf"\left|{cx_tex(z)}\right| = \sqrt{{{paren(a)}^{{2}} + {paren(b)}^{{2}}}} = \sqrt{{{N1}}}", {"n": N1}),
                 step("cx.modulus", rf"\left|{cx_tex(w)}\right| = \sqrt{{{paren(c)}^{{2}} + {paren(e)}^{{2}}}} = \sqrt{{{N2}}}", {"n": N2}),
                 result(rf"= \frac{{\sqrt{{{N1}}}}}{{\sqrt{{{N2}}}}} = \sqrt{{{rat_tex(f)}}} = {qn_tex(v)}")]
        return q, qn_json(v), steps
    return q, qn_json(v), steps + [result(f"= {qn_tex(v)}")]


COLOUR = "RGB"
EVENT_TEX = {"sumEq": "X_{1} + X_{2} =", "sumAtLeast": r"X_{1} + X_{2} \ge", "sumAtMost": r"X_{1} + X_{2} \le",
             "diffEq": r"\left|X_{1} - X_{2}\right| ="}


def frac_result(num, den):
    v = Fraction(num, den)
    raw = rf"\frac{{{num}}}{{{den}}}"
    return f"= {raw}" if v.denominator == den else f"= {raw} = {rat_tex(v)}"


def expect_c23(ex):
    d = ex["data"]
    k = d["kind"]

    def bag():
        return r",\; ".join(f"{COLOUR[i]} = {n}" for i, n in enumerate(d["bag"]))

    if k == "single":
        r, g, b = d["bag"]
        N, a = r + g + b, d["bag"][d["colour"]]
        v = Fraction(a, N)
        q = rf"{bag()};\quad P({COLOUR[d['colour']]})"
        steps = [step("prob.total", f"n = {r} + {g} + {b} = {N}", {"n": N}),
                 result(f"P({COLOUR[d['colour']]}) {frac_result(a, N)}")]
    elif k == "dice":
        m, n = d["faces"]
        ev = {"sumEq": lambda x, y: x + y == d["value"], "sumAtLeast": lambda x, y: x + y >= d["value"],
              "sumAtMost": lambda x, y: x + y <= d["value"], "diffEq": lambda x, y: abs(x - y) == d["value"]}[d["event"]]
        fav = sum(1 for x in range(1, m + 1) for y in range(1, n + 1) if ev(x, y))
        v = Fraction(fav, m * n)
        q = rf"X_{{1}} \in \{{1, \dots, {m}\}},\; X_{{2}} \in \{{1, \dots, {n}\}};\quad P({EVENT_TEX[d['event']]} {d['value']})"
        steps = [step("prob.outcomes", rf"|\Omega| = {m}\cdot {n} = {m * n}", {"n": m * n}),
                 step("prob.favourable", f"|A| = {fav}", {"k": fav}),
                 result(rf"P(A) = \frac{{|A|}}{{|\Omega|}} {frac_result(fav, m * n)}")]
    elif k == "twoDraws":
        N = sum(d["bag"])
        A, a = COLOUR[d["colour"]], d["bag"][d["colour"]]
        if "other" not in d:
            v = Fraction(a * (a - 1), N * (N - 1))
            q = rf"{bag()};\quad P(\{{{A}{A}\}})"
            steps = [step("prob.first", rf"P({A}_{{1}}) = \frac{{{a}}}{{{N}}}"),
                     step("prob.second", rf"P({A}_{{2}} \mid {A}_{{1}}) = \frac{{{a - 1}}}{{{N - 1}}}"),
                     result(rf"P = \frac{{{a}}}{{{N}}}\cdot \frac{{{a - 1}}}{{{N - 1}}} {frac_result(a * (a - 1), N * (N - 1))}")]
        else:
            need(d["colour"] < d["other"], "colours in order")
            B, b = COLOUR[d["other"]], d["bag"][d["other"]]
            v = Fraction(2 * a * b, N * (N - 1))
            q = rf"{bag()};\quad P(\{{{A}{B}\}})"
            steps = [step("prob.twoOrders", f"P = P({A}_{{1}}{B}_{{2}}) + P({B}_{{1}}{A}_{{2}})"),
                     step("prob.substitute", rf"= \frac{{{a}}}{{{N}}}\cdot \frac{{{b}}}{{{N - 1}}} + \frac{{{b}}}{{{N}}}\cdot \frac{{{a}}}{{{N - 1}}}"),
                     result(frac_result(2 * a * b, N * (N - 1)))]
    else:
        p = Fraction(d["p"])
        need(str(p) == d["p"] and 0 < p < 1, "p in lowest terms, 0 < p < 1")
        if k == "atLeastOne":
            n = d["n"]
            qq = 1 - p
            v = 1 - qq ** n
            q = rf"p = {rat_tex(p)},\; n = {n};\quad P(X \ge 1)"
            steps = [step("prob.complement", rf"P(X \ge 1) = 1 - P(X = 0) = 1 - (1 - p)^{{{n}}}"),
                     step("prob.substitute", rf"= 1 - \left({rat_tex(qq)}\right)^{{{n}}} = 1 - \frac{{{qq.numerator ** n}}}{{{qq.denominator ** n}}}"),
                     result(f"= {rat_tex(v)}")]
        elif k == "eitherOf":
            r = Fraction(d["q"])
            need(str(r) == d["q"] and 0 < r < 1, "q in lowest terms")
            v = p + r - p * r
            q = rf"P(A) = {rat_tex(p)},\; P(B) = {rat_tex(r)};\quad P(A \cup B)"
            steps = [step("prob.unionIndependent", r"P(A \cup B) = P(A) + P(B) - P(A)P(B)"),
                     step("prob.substitute", rf"= {rat_tex(p)} + {rat_tex(r)} - {rat_tex(p)}\cdot {rat_tex(r)}"),
                     result(f"= {rat_tex(v)}")]
        else:
            need(k == "binomial", "kind")
            n, kk = d["n"], d["k"]
            need(0 <= kk <= n, "0 ≤ k ≤ n")
            qq = 1 - p
            C = math.comb(n, kk)
            v = C * p ** kk * qq ** (n - kk)
            num, den = C * p.numerator ** kk * qq.numerator ** (n - kk), p.denominator ** n
            need(Fraction(num, den) == v, "binomial probability")
            q = rf"X \sim B\left({n}, {rat_tex(p)}\right);\quad P(X = {kk})"
            steps = [step("prob.binomialFormula", rf"P(X = {kk}) = \binom{{{n}}}{{{kk}}}\left({rat_tex(p)}\right)^{{{kk}}}\left({rat_tex(qq)}\right)^{{{n - kk}}}"),
                     step("prob.binomialCoefficient", rf"\binom{{{n}}}{{{kk}}} = {C}", {"C": C}),
                     result(frac_result(num, den))]
    need(0 < v < 1, "0 < P < 1")
    return q, qn_json(qn(v)), steps


EXPECT = {"C15": expect_c15, "C16": expect_c16, "C17": expect_c17, "C18": expect_c18, "C19": expect_c19,
          "C20": expect_c20, "C21": expect_c21, "C22": expect_c22, "C23": expect_c23}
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
    "C21": ["qe.factor", "qe.rearrange", "qe.coeffs", "qe.discriminant", "qe.double", "qe.sqrt", "qe.sqrtNegative",
            "qe.formula", "result"],
    "C22": ["cx.group", "cx.expand", "cx.iSquared", "cx.conjugate", "cx.numerator", "cx.denominator", "cx.square",
            "cx.cube", "cx.modQuotient", "cx.modulus", "result"],
    "C23": ["prob.total", "prob.outcomes", "prob.favourable", "prob.first", "prob.second", "prob.twoOrders",
            "prob.substitute", "prob.complement", "prob.unionIndependent", "prob.binomialFormula",
            "prob.binomialCoefficient", "result"],
}
FORM_CATS = {"C21", "C22", "C23"}


def ext_setup(c):
    q, v, steps = EXPECT[c.ex["category"]](c.ex)
    need(norm(c.ex["question"]["latex"]) == norm(q), f"question shows {c.ex['question']['latex']!r}, data gives {q!r}")
    cat = c.ex["category"]
    ans = c.ans.get("values") if cat == "C19" else c.ans.get("form") if cat in FORM_CATS else c.ans.get("value")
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
