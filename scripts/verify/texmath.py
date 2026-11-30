"""Exact evaluator for the restricted LaTeX that Algevia's worked solutions use.

Independent of the TypeScript engines and of SymPy: standard library only, exact `Fraction` arithmetic.
Values are scalars/linear forms (`Lin`), matrices (`Mat`) and 3-vectors (`Vec`). Used by verify_steps.py to
re-derive every number shown in a solution step.

Supported: integers, decimals, \\frac/\\dfrac/\\tfrac, + - \\cdot \\times and implicit multiplication,
\\left( \\right) [ ] { } grouping, ^{T} ^{-1} ^{k}, subscripted names (R_{2}, D_{x}, C_{11}),
bmatrix/pmatrix/array literals (matrices), vmatrix literals (determinants; with i,j,k first row: cross product),
\\det, |x|, \\langle a, b, c \\rangle, \\mathbf{a}, \\operatorname{adj}(M), and named values from a context.
"""
import re
from fractions import Fraction


class TexError(Exception):
    """Raised when a step cannot be parsed or evaluated."""


# ------------------------------------------------------------------ exact linear algebra
def identity(n):
    return tuple(tuple(Fraction(int(i == j)) for j in range(n)) for i in range(n))


def det(m):
    """Determinant by fraction-exact Gaussian elimination."""
    a = [list(map(Fraction, r)) for r in m]
    n = len(a)
    if any(len(r) != n for r in a):
        raise TexError("det of non-square matrix")
    sign, d = 1, Fraction(1)
    for c in range(n):
        p = next((r for r in range(c, n) if a[r][c] != 0), None)
        if p is None:
            return Fraction(0)
        if p != c:
            a[c], a[p] = a[p], a[c]
            sign = -sign
        d *= a[c][c]
        for r in range(c + 1, n):
            f = a[r][c] / a[c][c]
            if f:
                a[r] = [x - f * y for x, y in zip(a[r], a[c])]
    return sign * d


def minor(m, i, j):
    return tuple(tuple(v for cj, v in enumerate(r) if cj != j) for ri, r in enumerate(m) if ri != i)


def cofactor_matrix(m):
    n = len(m)
    if n == 1:
        return ((Fraction(1),),)
    return tuple(tuple((-1) ** (i + j) * det(minor(m, i, j)) for j in range(n)) for i in range(n))


def transpose(m):
    return tuple(zip(*m))


def matmul(a, b):
    if len(a[0]) != len(b):
        raise TexError("matrix product shape mismatch")
    return tuple(tuple(sum((a[i][k] * b[k][j] for k in range(len(b))), Fraction(0)) for j in range(len(b[0]))) for i in range(len(a)))


def inverse(m):
    d = det(m)
    if d == 0:
        raise TexError("inverse of singular matrix")
    adj = transpose(cofactor_matrix(m))
    return tuple(tuple(v / d for v in r) for r in adj)


def solve_linear(a, b):
    """Unique solution of a square system a x = b (Fractions), else None."""
    n = len(a)
    m = [list(map(Fraction, r)) + [Fraction(v)] for r, v in zip(a, b)]
    for c in range(n):
        p = next((r for r in range(c, n) if m[r][c] != 0), None)
        if p is None:
            return None
        m[c], m[p] = m[p], m[c]
        piv = m[c][c]
        m[c] = [x / piv for x in m[c]]
        for r in range(n):
            if r != c and m[r][c] != 0:
                f = m[r][c]
                m[r] = [x - f * y for x, y in zip(m[r], m[c])]
    return [m[r][n] for r in range(n)]


def cross(u, v):
    return (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])


def dot(u, v):
    return sum((x * y for x, y in zip(u, v)), Fraction(0))


def as_mat(rows):
    return Mat(tuple(tuple(Fraction(v) for v in r) for r in rows))


# ------------------------------------------------------------------ value types
class Lin:
    """Scalar linear form: sum(c[v] * v) + k with Fraction coefficients (k alone = a constant)."""

    __slots__ = ("c", "k")

    def __init__(self, c=None, k=0):
        self.c = {v: Fraction(x) for v, x in (c or {}).items() if x != 0}
        self.k = Fraction(k)

    def is_const(self):
        return not self.c

    def __add__(self, o):
        c = dict(self.c)
        for v, x in o.c.items():
            c[v] = c.get(v, 0) + x
        return Lin(c, self.k + o.k)

    def __neg__(self):
        return Lin({v: -x for v, x in self.c.items()}, -self.k)

    def __sub__(self, o):
        return self + (-o)

    def scale(self, f):
        return Lin({v: x * f for v, x in self.c.items()}, self.k * f)

    def mul(self, o):
        if self.is_const():
            return o.scale(self.k)
        if o.is_const():
            return self.scale(o.k)
        raise TexError("non-linear product")

    def __eq__(self, o):
        return isinstance(o, Lin) and self.c == o.c and self.k == o.k

    def __hash__(self):
        return hash((tuple(sorted(self.c.items())), self.k))

    def at(self, env):
        return self.k + sum((x * Fraction(env[v]) for v, x in self.c.items()), Fraction(0))

    def proportional_to(self, o):
        """True if self == t * o for some non-zero t (o non-zero)."""
        keys = set(self.c) | set(o.c) | {"1"}
        a = {**self.c, "1": self.k}
        b = {**o.c, "1": o.k}
        t = None
        for kk in keys:
            x, y = a.get(kk, Fraction(0)), b.get(kk, Fraction(0))
            if y == 0:
                if x != 0:
                    return False
                continue
            if t is None:
                t = x / y
            elif x != t * y:
                return False
        return t is not None and t != 0

    def __repr__(self):
        return " + ".join([f"{x}{v}" for v, x in sorted(self.c.items())] + [str(self.k)])


class Mat:
    __slots__ = ("r",)

    def __init__(self, rows):
        self.r = tuple(tuple(Fraction(v) for v in row) for row in rows)

    def shape(self):
        return (len(self.r), len(self.r[0]) if self.r else 0)

    def __eq__(self, o):
        return isinstance(o, Mat) and self.r == o.r

    def __hash__(self):
        return hash(self.r)

    def __repr__(self):
        return "[" + "; ".join(" ".join(str(v) for v in row) for row in self.r) + "]"


class Vec:
    __slots__ = ("v",)

    def __init__(self, v):
        self.v = tuple(Fraction(x) for x in v)

    def __eq__(self, o):
        return isinstance(o, Vec) and self.v == o.v

    def __hash__(self):
        return hash(self.v)

    def __repr__(self):
        return "<" + ", ".join(map(str, self.v)) + ">"


def const(x):
    return Lin(None, x)


def to_scalar(v):
    if isinstance(v, Lin) and v.is_const():
        return v.k
    raise TexError(f"expected a number, got {v!r}")


# ------------------------------------------------------------------ arithmetic dispatch
def add(a, b):
    if isinstance(a, Lin) and isinstance(b, Lin):
        return a + b
    if isinstance(a, Mat) and isinstance(b, Mat):
        if a.shape() != b.shape():
            raise TexError("matrix sum shape mismatch")
        return Mat(tuple(tuple(x + y for x, y in zip(ra, rb)) for ra, rb in zip(a.r, b.r)))
    if isinstance(a, Vec) and isinstance(b, Vec):
        return Vec(tuple(x + y for x, y in zip(a.v, b.v)))
    raise TexError(f"cannot add {type(a).__name__} and {type(b).__name__}")


def scale(v, f):
    if isinstance(v, Lin):
        return v.scale(f)
    if isinstance(v, Mat):
        return Mat(tuple(tuple(x * f for x in r) for r in v.r))
    if isinstance(v, Vec):
        return Vec(tuple(x * f for x in v.v))
    raise TexError("cannot scale")


def neg(v):
    return scale(v, Fraction(-1))


def mul(a, b, op="impl"):
    if op == "times":
        if isinstance(a, Vec) and isinstance(b, Vec):
            return Vec(cross(a.v, b.v))
    if isinstance(a, Lin) and isinstance(b, Lin):
        return a.mul(b)
    if isinstance(a, Lin):
        return scale(b, to_scalar(a))
    if isinstance(b, Lin):
        return scale(a, to_scalar(b))
    if isinstance(a, Mat) and isinstance(b, Mat):
        return Mat(matmul(a.r, b.r))
    if isinstance(a, Vec) and isinstance(b, Vec) and op == "cdot":
        return const(dot(a.v, b.v))
    raise TexError(f"cannot multiply {type(a).__name__} by {type(b).__name__} ({op})")


def div(a, b):
    d = to_scalar(b)
    if d == 0:
        raise TexError("division by zero")
    return scale(a, 1 / d)


# ------------------------------------------------------------------ tokenizer
_PRE = [
    (re.compile(r"\\def\\arraystretch\{[\d.]+\}"), ""),
    (re.compile(r"\\left\s*\("), "("), (re.compile(r"\\right\s*\)"), ")"),
    (re.compile(r"\\left\s*\["), "["), (re.compile(r"\\right\s*\]"), "]"),
    (re.compile(r"\\left\s*\|"), "|"), (re.compile(r"\\right\s*\|"), "|"),
    (re.compile(r"\\right\s*\."), ""),
    (re.compile(r"\\left\s*\\\{"), "("), (re.compile(r"\\right\s*\\\}"), ")"),
    (re.compile(r"\\(dfrac|tfrac)\b"), r"\\frac"),
    (re.compile(r"(?<!\\)\\(?:[,;:!]|(?:quad|qquad|checkmark)(?![a-zA-Z]))|(?<!\\)\\ "), " "),
    (re.compile(r"\\big[lr]?\b"), ""),
]


def clean(s):
    for rx, rep in _PRE:
        s = rx.sub(rep, s)
    return s


_TOK = re.compile(
    r"(?P<num>\d+(?:\.\d+)?)|(?P<begin>\\begin\{(?P<env>[a-zA-Z*]+)\})|(?P<cmd>\\[a-zA-Z]+)"
    r"|(?P<sym>[-+*/()\[\]{}^_|,=<>&])|(?P<id>[A-Za-z])|(?P<ws>\s+)|(?P<nl>\\\\)"
)


def tokenize(s):
    out, i = [], 0
    while i < len(s):
        m = _TOK.match(s, i)
        if not m:
            raise TexError(f"unexpected character {s[i]!r} in {s!r}")
        if m.group("ws"):
            i = m.end()
            continue
        if m.group("begin"):
            env = m.group("env")
            end = s.find("\\end{" + env + "}", m.end())
            if end < 0:
                raise TexError(f"unterminated {env}")
            inner = s[m.end():end]
            if env == "array":  # drop the column spec
                if not inner.startswith("{"):
                    raise TexError("array without column spec")
                inner = inner[inner.index("}") + 1:]
            out.append(("mat", (env, inner)))
            i = end + len("\\end{" + env + "}")
            continue
        for kind in ("num", "cmd", "sym", "id", "nl"):
            if m.group(kind):
                out.append((kind, m.group(kind)))
                break
        i = m.end()
    return out


def split_matrix_cells(inner):
    rows = [r for r in re.split(r"\\\\", inner)]
    rows = [r for r in rows if r.strip() != ""]
    return [[c.strip() for c in r.split("&")] for r in rows]


# ------------------------------------------------------------------ parser / evaluator
_STARTS = {"num", "id", "mat"}
_START_SYMS = {"(", "[", "{"}
_START_CMDS = {"\\frac", "\\det", "\\langle", "\\mathbf", "\\operatorname"}


class Parser:
    def __init__(self, tokens, ctx):
        self.t, self.i, self.ctx = tokens, 0, ctx

    def peek(self, k=0):
        j = self.i + k
        return self.t[j] if j < len(self.t) else (None, None)

    def take(self, kind=None, val=None):
        tok = self.peek()
        if tok[0] is None or (kind and tok[0] != kind) or (val is not None and tok[1] != val):
            raise TexError(f"expected {val or kind}, got {tok}")
        self.i += 1
        return tok

    def done(self):
        return self.i >= len(self.t)

    # expr := term (('+'|'-') term)*   with leading signs
    def expr(self):
        sign = 1
        while self.peek() in (("sym", "+"), ("sym", "-")):
            sign = -sign if self.take()[1] == "-" else sign
        v = self.term()
        if sign < 0:
            v = neg(v)
        while self.peek() in (("sym", "+"), ("sym", "-")):
            op = self.take()[1]
            s2 = 1 if op == "+" else -1
            while self.peek() in (("sym", "+"), ("sym", "-")):  # e.g. "+ -3"
                s2 = -s2 if self.take()[1] == "-" else s2
            w = self.term()
            v = add(v, w if s2 > 0 else neg(w))
        return v

    def starts_factor(self):
        kind, val = self.peek()
        return kind in _STARTS or (kind == "sym" and val in _START_SYMS) or (kind == "cmd" and val in _START_CMDS)

    def term(self):
        v = self.factor()
        while True:
            kind, val = self.peek()
            if kind == "cmd" and val in ("\\cdot", "\\times"):
                self.take()
                v = mul(v, self.factor(), "cdot" if val == "\\cdot" else "times")
            elif self.starts_factor():
                if kind == "num" and self.t[self.i - 1][0] in ("num",):
                    raise TexError("two numbers juxtaposed without an operator")
                v = mul(v, self.factor())
            else:
                return v

    def group(self):
        """Contents of {...} as raw tokens (for exponents/subscripts)."""
        if self.peek() == ("sym", "{"):
            self.take()
            depth, toks = 1, []
            while True:
                tok = self.take()
                if tok == ("sym", "{"):
                    depth += 1
                elif tok == ("sym", "}"):
                    depth -= 1
                    if depth == 0:
                        return toks
                toks.append(tok)
        return [self.take()]

    def factor(self):
        v = self.primary()
        while self.peek() == ("sym", "^"):
            self.take()
            g = "".join(str(t[1]) for t in self.group())
            if g == "T":
                if not isinstance(v, Mat):
                    raise TexError("transpose of non-matrix")
                v = Mat(transpose(v.r))
            elif g == "-1":
                if isinstance(v, Mat):
                    v = Mat(inverse(v.r))
                else:
                    v = div(const(1), v)
            elif re.fullmatch(r"\d+", g):
                k = int(g)
                if isinstance(v, Mat):
                    r = identity(len(v.r))
                    for _ in range(k):
                        r = matmul(r, v.r)
                    v = Mat(r)
                else:
                    s = to_scalar(v)
                    v = const(s ** k)
            else:
                raise TexError(f"unsupported exponent {g}")
        return v

    def name(self):
        kind, val = self.take("id")
        if self.peek() == ("sym", "_"):
            self.take()
            val += "_" + "".join(str(t[1]) for t in self.group())
        return val

    def primary(self):
        kind, val = self.peek()
        if kind == "num":
            self.take()
            return const(Fraction(val))
        if kind == "sym" and val in ("(", "[", "{"):
            close = {"(": ")", "[": "]", "{": "}"}[val]
            self.take()
            v = self.expr()
            self.take("sym", close)
            return v
        if kind == "sym" and val == "|":
            self.take()
            v = self.expr()
            self.take("sym", "|")
            return const(abs(to_scalar(v)))
        if kind == "mat":
            self.take()
            env, inner = val
            return self.matrix(env, inner)
        if kind == "cmd":
            self.take()
            if val == "\\frac":
                num = self.braced()
                den = self.braced()
                return div(num, den)
            if val == "\\det":
                m = self.factor()
                if not isinstance(m, Mat):
                    raise TexError("det of non-matrix")
                return const(det(m.r))
            if val == "\\langle":
                items = [self.expr()]
                while self.peek() == ("sym", ","):
                    self.take()
                    items.append(self.expr())
                self.take("cmd", "\\rangle")
                return Vec([to_scalar(x) for x in items])
            if val == "\\mathbf":
                g = "".join(str(t[1]) for t in self.group())
                return self.lookup("bf:" + g)
            if val == "\\operatorname":
                g = "".join(str(t[1]) for t in self.group())
                if g != "adj":
                    raise TexError(f"unknown operator {g}")
                if not self.starts_factor():
                    raise TexError("bare adj")
                m = self.factor()
                return Mat(transpose(cofactor_matrix(m.r)))
            raise TexError(f"unsupported command {val}")
        if kind == "id":
            nm = self.name()
            if self.peek() == ("sym", "(") and callable(self.ctx.get(nm)):
                self.take()
                arg = self.expr()
                self.take("sym", ")")
                return self.ctx[nm](arg)
            return self.lookup(nm)
        raise TexError(f"unexpected token {self.peek()}")

    def braced(self):
        self.take("sym", "{")
        v = self.expr()
        self.take("sym", "}")
        return v

    def lookup(self, nm):
        if nm in self.ctx and not callable(self.ctx[nm]):
            return self.ctx[nm]
        if nm == "I" and "n" in self.ctx:
            return Mat(identity(self.ctx["n"]))
        if nm in self.ctx.get("vars", ()):
            return Lin({nm: 1})
        raise TexError(f"unknown symbol {nm}")

    def matrix(self, env, inner):
        cells = split_matrix_cells(inner)
        if env == "vmatrix" and cells and cells[0] and cells[0][0].replace(" ", "") == "\\mathbf{i}":
            rows = [[to_scalar(evaluate(c, self.ctx)) for c in r] for r in cells[1:]]
            return Vec(cross(rows[0], rows[1]))
        rows = tuple(tuple(to_scalar(evaluate(c, self.ctx)) for c in r) for r in cells)
        if len({len(r) for r in rows}) != 1:
            raise TexError("ragged matrix")
        if env == "vmatrix":
            return const(det(rows))
        return Mat(rows)


def evaluate(s, ctx=None):
    """Evaluate one LaTeX expression (no '=' at top level)."""
    ctx = ctx or {}
    p = Parser(tokenize(clean(s)), ctx)
    v = p.expr()
    if not p.done():
        raise TexError(f"trailing tokens {p.t[p.i:p.i + 4]} in {s!r}")
    return v


def matrix_literal(s, ctx=None):
    """Parse a single matrix literal (bmatrix/vmatrix/array) into a tuple of Fraction rows, without evaluating it."""
    toks = tokenize(clean(s))
    mats = [t for t in toks if t[0] == "mat"]
    if len(mats) != 1:
        raise TexError(f"expected one matrix literal, found {len(mats)}")
    cells = split_matrix_cells(mats[0][1][1])
    return tuple(tuple(to_scalar(evaluate(c, ctx)) for c in r) for r in cells)


def split_top(s, sep):
    """Split s at top-level occurrences of regex `sep` (outside {}, (), [] and begin/end environments)."""
    rx = re.compile(sep)
    parts, depth, last, i = [], 0, 0, 0
    while i < len(s):
        if s.startswith("\\begin{", i):
            depth += 1
            i = s.index("}", i) + 1
            continue
        if s.startswith("\\end{", i):
            depth -= 1
            i = s.index("}", i) + 1
            continue
        ch = s[i]
        if ch == "\\" and i + 1 < len(s) and s[i + 1] in "{}[]()":
            i += 2
            continue
        if ch in "{([":
            depth += 1
        elif ch in "})]":
            depth -= 1
        elif depth == 0:
            m = rx.match(s, i)
            if m and m.end() > i:
                parts.append(s[last:i])
                last = i = m.end()
                continue
        i += 1
    parts.append(s[last:])
    return [p.strip() for p in parts]


def term_factors(s, ctx=None):
    """Top-level structure of a sum of products: [(sign, [factor values...]), ...].

    '+'/'-' at depth 0 separate terms (a sign directly after '\\cdot', '=' or at the start is unary);
    '\\cdot' at depth 0 separates factors inside a term."""
    s = clean(s).strip()
    terms, depth, start, sign, i = [], 0, 0, 1, 0
    in_abs = False
    prev = ""  # last significant character/command at depth 0

    def flush(end):
        chunk = s[start:end].strip()
        if chunk:
            factors = [evaluate(f, ctx) for f in split_top(chunk, r"\\cdot")]
            terms.append((sign, factors))

    while i < len(s):
        if s.startswith("\\begin{", i) or s.startswith("\\end{", i):
            depth += 1 if s.startswith("\\begin{", i) else -1
            i = s.index("}", i) + 1
            prev = "x"
            continue
        if s.startswith("\\cdot", i):
            prev = "op"
            i += 5
            continue
        ch = s[i]
        if ch == "|":
            in_abs = not in_abs
            depth += 1 if in_abs else -1
        elif ch in "{([":
            depth += 1
        elif ch in "})]":
            depth -= 1
        elif depth == 0 and ch in "+-" and prev not in ("", "op"):
            flush(i)
            sign, start, prev = (1 if ch == "+" else -1), i + 1, "op"
            i += 1
            continue
        if not ch.isspace():
            prev = "op" if (depth == 0 and ch in "+-") else "x"
        i += 1
    flush(len(s))
    return terms


def chain(s, ctx=None):
    """Evaluate every part of an equality chain 'a = b = c' and return the values."""
    return [evaluate(p, ctx) for p in split_top(clean(s), r"=")]


def same(a, b):
    if isinstance(a, Lin) and isinstance(b, Lin):
        return a == b
    return type(a) is type(b) and a == b


def linear_system_rows(s, variables):
    """Parse a {array} system or augmented matrix into rows of Fractions [a_1..a_n | b]."""
    toks = tokenize(clean(s))
    mats = [t for t in toks if t[0] == "mat"]
    if len(mats) != 1:
        raise TexError("expected one array")
    env, inner = mats[0][1]
    rows = split_matrix_cells(inner)
    if "=" in inner:  # equation system written with '=' column(s)
        out = []
        for r in rows:
            text = " ".join(r)
            lhs, rhs = split_top(text, r"=")
            ctx = {"vars": variables}
            d = evaluate(lhs, ctx) - evaluate(rhs, ctx)
            out.append([d.c.get(v, Fraction(0)) for v in variables] + [-d.k])
        return out
    return [[to_scalar(evaluate(c)) for c in r] for r in rows]
