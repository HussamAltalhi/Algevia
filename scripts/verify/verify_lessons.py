"""Independent verification of the worked examples and knowledge checks of the educational content (D-81).

Every example says how it is checked (docs/EDUCATIONAL_CONTENT_SPEC.md):
  claims  Python/SymPy statements over `given` and `answer`, evaluated here with exact arithmetic
  script  a function in scripts/verify/learn/*.py that recomputes the answer from `given`
  code    the shown program is run (time limit, empty folder) and its output compared with the shown output
  review  not mechanically verifiable: counted apart, never reported as verified
Besides:
  - the numbers of `given` must stand in the shown problem (otherwise another problem is verified than the learner reads),
    except keys listed in `stated`, which the text says in another way;
  - the shown result must state the checked answer, in the same order, with its sign;
  - the numbers in the result of a program example must stand in the program's output or in the problem;
  - a quantity named in `values` (an expression over `given`) must have that value wherever a step or the result says
    `name = … = number`;
  - every calculation this module can read (a = b = c without unknowns), displayed or inline, must be true;
  - every code block that shows an output is run, wherever it stands in a lesson.
What it cannot see: a plain statement (TP = 3) whose name is not in `values`, a value written as a word, a wrong symbolic formula, a wrong sentence.
--unread lists the formulas it could not read, for the reader who reviews the lesson.

This is development-time tooling for text written in this repository. Nothing of it runs in the app or the Worker.

Usage: python -I -B scripts/verify/verify_lessons.py [--content compiled.json] [--source folder] [--json report.json] [--unread]
Without --content the YAML source is compiled first with app/frontend/scripts/validate-content.ts (needs Node).
Exit code 0 = everything that can be verified is verified; 1 = at least one failure.
"""
import argparse
import ast
import concurrent.futures as cf
import importlib.util
import itertools
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from collections import Counter
from decimal import Decimal

import sympy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import texmath  # noqa: E402

CODE_TIMEOUT = 20
SYMPY_NAMES = """Matrix Rational Integer Symbol symbols sqrt root exp log ln sin cos tan asin acos atan pi E I oo
simplify expand factor diff integrate limit summation product series solve solveset linsolve roots Eq S Poly gcd lcm
binomial factorial isprime factorint divisors totient mod_inverse Abs re im conjugate arg floor ceiling Min Max
FiniteSet Interval Union Intersection Function Sum erf And Or Not Xor Implies Equivalent true false""".split()
NAMESPACE = {n: getattr(sympy, n) for n in SYMPY_NAMES}
NAMESPACE.update(
    {f.__name__: f for f in (abs, all, any, dict, enumerate, len, list, max, min, range, round, set, sorted, str, sum, tuple, zip)}
)
NAMESPACE.update({"int": int, "True": True, "False": False, "None": None})


def eq(a, b):
    """Exact mathematical equality of numbers, expressions, matrices or (nested) lists."""
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(eq(x, y) for x, y in zip(a, b))
    a, b = (sympy.Matrix(x) if isinstance(x, (list, tuple)) else sympy.sympify(x) for x in (a, b))
    if isinstance(a, sympy.MatrixBase) or isinstance(b, sympy.MatrixBase):
        return a.shape == b.shape and all(sympy.simplify(x - y) == 0 for x, y in zip(a, b))
    return bool(sympy.simplify(a - b) == 0)


NAMESPACE["eq"] = eq
FORBIDDEN = (ast.Import, ast.ImportFrom, ast.Lambda, ast.Await, ast.Yield, ast.YieldFrom, ast.NamedExpr)


class Env(dict):
    """`given` as attributes: given.A in a claim."""

    __getattr__ = dict.__getitem__


def exact(v):
    """JSON to exact values: "3/4" and "0.25" become rationals, other strings stay text, lists stay lists."""
    if isinstance(v, bool) or v is None:
        return v
    if isinstance(v, (int, float)):
        return sympy.Rational(str(v))
    if isinstance(v, str):
        return sympy.Rational(v) if re.fullmatch(r"-?\d+(/\d+|\.\d+)?", v) else v
    if isinstance(v, list):
        return [exact(x) for x in v]
    return Env({k: exact(x) for k, x in v.items()})


def compute(claim, given, answer):
    """The value of a restricted Python/SymPy expression over given and answer (text of this repository)."""
    tree = ast.parse(claim, mode="eval")
    names = set()
    for n in ast.walk(tree):
        if isinstance(n, FORBIDDEN):
            raise ValueError(f"{type(n).__name__} is not allowed in a claim")
        if isinstance(n, ast.Attribute) and n.attr.startswith("_"):
            raise ValueError("private attributes are not allowed in a claim")
        if isinstance(n, ast.Name):
            names.add(n.id)
    if not names & {"given", "answer"}:
        raise ValueError("the claim uses neither given nor answer, so it says nothing about the example")
    env = dict(NAMESPACE, given=given, answer=answer, __builtins__={})
    return eval(compile(tree, "<claim>", "eval"), env)  # noqa: S307 - text of this repository


def evaluate(claim, given, answer):
    r = compute(claim, given, answer)
    if r is True or r is sympy.true:
        return True
    if r is False or r is sympy.false:
        return False
    raise ValueError(f"the claim is not a yes/no statement (got {str(r)[:60]})")


def wrong_versions(v):
    """The same answer, slightly wrong in one place at a time: a check that accepts one of them does not verify it."""
    if isinstance(v, bool):
        yield not v
    elif isinstance(v, list):
        if not v:
            yield ["?"]
        for i, x in enumerate(v):
            for w in wrong_versions(x):
                yield [*v[:i], w, *v[i + 1:]]
    elif isinstance(v, dict):
        for k, x in v.items():
            for w in wrong_versions(x):
                yield Env({**v, k: w})
    elif isinstance(v, str):
        yield v + "?"
    elif v is not None:
        yield v + 1


def leaves(v):
    if isinstance(v, list):
        for x in v:
            yield from leaves(x)
    elif isinstance(v, dict):
        for x in v.values():
            yield from leaves(x)
    elif not isinstance(v, bool) and v is not None:
        yield v


def decimal(n, d):
    """n/d with a denominator 2^a 5^b as a decimal: 3/4 -> 0.75."""
    return format((Decimal(n) / Decimal(d)).normalize(), "f")


NOTHING_BEFORE = "approx|langle|cdot|times|le|leq|ge|geq|ne|neq|equiv|in|to|Rightarrow|implies|iff|quad|qquad|left"


def find(text, v, start=0):
    """Position after the first place where the value v is written (number, fraction in either notation, word), or -1."""
    s = str(v)
    if not re.fullmatch(r"-?\d+(/\d+|\.\d+)?", s):
        i = text.lower().find(s.lower(), start)
        return i + len(s) if i >= 0 else -1
    digits = s.lstrip("-")
    if "/" in s:
        n, d = digits.split("/")
        minus = r"-?\s*"
        pattern = rf"\\[dt]?frac\{{{minus}{n}\}}\{{{d}\}}|(?<![\d.]){n}/{d}(?![\d.]*\d)"
        if set(sympy.factorint(int(d))) <= {2, 5}:
            pattern += rf"|(?<![\d.]){re.escape(decimal(n, d))}(?!\d|\.\d)"
    else:
        pattern = rf"(?<![\d.]){re.escape(digits)}(?!\d|\.\d)"
    for m in re.finditer(pattern, text[start:]):
        before = text[: start + m.start()].rstrip()
        inside = m.group().count("-")
        # a minus sign belongs to the number unless something to subtract from stands before it: 7 - 5 shows 5
        # (the Arabic "and", written directly before a formula, is not something to subtract from)
        left = re.sub(r"(?<!\w)\u0648\$$", "", before[:-1].rstrip())
        # nor is a relation, an operator, an opening bracket or the start of a matrix: \\approx -4, \\langle -4, 1 \\rangle
        left = re.sub(rf"(\\({NOTHING_BEFORE})|\\begin\{{\w+\}}(\{{[^}}]*\}})?)$", "", left)
        sign = before.endswith("-") and not re.search(r"[\w)}\]]$", left.removesuffix("$"))
        if (sign + inside) % 2 == s.startswith("-"):
            return start + m.end()
    return -1


def shows(text, v):
    return find(plain(text), v) >= 0


def plain(text):
    return re.sub(r"(?<=\d)(\{,\}|,(?=\d{3}(?!\d)))", "", text).replace("\u2212", "-")


def in_order(text, values):
    pos = 0
    for v in values:
        pos = find(text, v, pos)
        if pos < 0:
            return False
    return True


def shown_text(x):
    """Everything the learner reads in a problem, question or option (English side; the validator compares the two)."""
    if isinstance(x, dict):
        if set(x) == {"en", "ar"}:
            return x["en"]
        return " \n ".join(shown_text(v) for k, v in x.items() if k != "board")
    if isinstance(x, list):
        return " \n ".join(shown_text(v) for v in x)
    return str(x)


def read_board(src):
    """A shown puzzle board (format: docs/EDUCATIONAL_CONTENT_SPEC.md §4), cells as text, `.` for an empty one."""
    words = any(re.search(r"\s", r.strip()) for r in src["rows"])
    split = lambda r: r.split() if words else list(r.strip())  # noqa: E731
    out = Env({k: v for k, v in src.items()}, rows=[split(r) for r in src["rows"]])
    if "regions" in src:
        spaced = any(re.search(r"\s", r.strip()) for r in src["regions"])
        out["regions"] = [r.split() if spaced else list(r.strip()) for r in src["regions"]]
    return out


def with_boards(given, item):
    """given.board / given.boards: the boards of the problem; given.stepBoards: those of the steps. Never written twice."""
    shown = [read_board(b) for b in walk(item.get("problem", item.get("ask")), "board")]
    steps = [read_board(b) for b in walk(item.get("steps", []), "board")]
    if not shown and not steps:
        return given
    given = Env(given)
    given["boards"], given["stepBoards"] = shown, steps
    if shown:
        given["board"] = shown[0]
    return given


def numbers(text):
    text = plain(text)
    return Counter(sympy.Rational(n) for n in re.findall(r"\d+(?:\.\d+)?", text))


def not_shown(data, text):
    """The numbers of the data that the text does not show often enough."""
    want = Counter()
    for v in leaves(data):
        if isinstance(v, (int, float)) or re.fullmatch(r"-?\d+(/\d+|\.\d+)?", str(v)):
            want += numbers(str(v))
    return sorted((want - numbers(text)).elements())


def check_shown(name, item):
    """`given` is the shown problem."""
    given = {k: v for k, v in (item.get("given") or {}).items() if k not in item.get("stated", [])}
    out = []
    options = item.get("options")
    if options and isinstance(given.get("options"), list) and len(given["options"]) == len(options):
        for i, (o, g) in enumerate(zip(options, given.pop("options"))):
            if missing := not_shown(g, shown_text(o)):
                out.append(f"{name}: option {i} does not show {', '.join(map(str, missing[:4]))} of given.options")
    text = shown_text([item.get("problem", item.get("ask")), options or []])
    if missing := not_shown(given, text):
        out.append(
            f"{name}: `given` holds {', '.join(map(str, missing[:4]))}, which the shown problem does not"
            " (correct one of them; a key the text states in words goes into `stated`)"
        )
    return out


def check_values(name, item, given, answer):
    """The intermediate results the steps state: `TP = 3` is compared with the expression given for TP."""
    out, seen = [], set()
    values = {}
    for k, e in (item.get("values") or {}).items():
        try:
            values[k.replace(" ", "")] = compute(e, given, answer)
        except Exception as x:  # noqa: BLE001
            out.append(f"{name}: values.{k}: {type(x).__name__} {x}")
    for tex in [*walk(item.get("steps", []), "math"), *inline_math([item.get("steps", []), item.get("result")])]:
        for parts in statements(tex):
            key = parts[0].replace(" ", "")
            if key not in values:
                continue
            for p in parts[1:]:
                try:
                    v = texmath.evaluate(p, {})
                    v = texmath.to_scalar(v)
                except Exception:  # noqa: BLE001 - a symbolic part
                    continue
                seen.add(key)
                if not eq(sympy.Rational(str(v)), values[key]):
                    out.append(f"{name}: the text says {' = '.join(parts)}, but {key} is {values[key]}")
                    break
    out += [f"{name}: values.{k} is stated in no step or result" for k in values if k not in seen]
    return out


def check_program_result(name, item):
    """The numbers of the conclusion come from the program's output or from the problem."""
    out = "\n".join(c.get("out", "") for c in walk([item["problem"], item["steps"]], "code"))
    if (answer := item.get("answer")) is not None:
        missing = [str(v) for v in leaves(exact(answer)) if not shows(out, v)]
        if missing:
            return [f"{name}: the program does not print the answer {', '.join(missing[:3])}"]
    source = plain(out + " \n " + shown_text(item["problem"]))
    text = re.sub(r"\^\{?\d+\}?", "", plain(item["result"]["en"]))
    fractions = re.findall(r"\\[dt]?frac\{(-?\d+)\}\{(\d+)\}|(?<![\d.])(\d+)/(\d+)", text)
    values = [sympy.Rational(int(a or c), int(b or d)) for a, b, c, d in fractions]
    rest = re.sub(r"\\[dt]?frac\{-?\d+\}\{\d+\}|(?<![\d.])\d+/\d+", " ", text)
    values += [exact(n) for n in re.findall(r"\d+(?:\.\d+)?", rest)]
    missing = [str(v) for v in values if find(source, v) < 0 and find(source, -v) < 0]
    return [f"{name}: the result says {', '.join(missing[:3])}, which neither the program prints nor the problem states"] if missing else []


# ------------------------------------------------------------------ displayed calculations
OPEN = re.compile(r"\\left(?![a-z])\\?.|\\langle(?![a-z])|\\\{|\\begin\{\w+\*?\}|[{(\[]")
CLOSE = re.compile(r"\\right(?![a-z])\\?.|\\rangle(?![a-z])|\\\}|\\end\{\w+\*?\}|[})\]]")
STATEMENT = re.compile(r"\\q?quad(?![a-zA-Z])|\\(?:Rightarrow|Leftrightarrow|implies|iff|to|mapsto)(?![a-zA-Z])|\\\\|[,;]")
RELATION = re.compile(r"\\(?:approx|neq?|leq?|geq?|equiv|sim|in|notin|mid|subseteq|subset|text)(?![a-zA-Z])|[<>]")
EQUALS = re.compile("=")
# a quotient of two plain numbers becomes a fraction; the rest of the formula keeps its order: 2 times 12 div 4 is 2 times 12/4
QUOTIENT = re.compile(r"(?<![\d.^}])(\d+(?:\.\d+)?)\s*\\div\s*(\d+(?:\.\d+)?)(?![\d.]|\s*\^)")


def split_outside(tex, sep):
    """Parts of a formula between the separators that stand outside every bracket, set, vector and matrix."""
    parts, depth, last, i = [], 0, 0, 0
    while i < len(tex):
        m = sep.match(tex, i) if depth == 0 else None
        if m:
            parts.append(tex[last:i])
            last = i = m.end()
            continue
        up, down = OPEN.match(tex, i), CLOSE.match(tex, i)
        depth += bool(up) - bool(down)
        # other commands are passed over whole, so that \left in \leftarrow or the brace of \} is not read twice
        i = (up or down or re.compile(r"\\[a-zA-Z]+|\\?.", re.S).match(tex, i)).end()
    parts.append(tex[last:])
    return [p.strip() for p in parts]


def statements(tex):
    """The equality chains of a formula, each a list of its parts: lines of an aligned block, statements between commas and
    arrows, the pieces between other relations (a = b < c = d says a = b and c = d)."""
    tex = re.sub(r"(?<=\d)\{,\}(?=\d{3}(?!\d))", "", tex.strip())
    tex = QUOTIENT.sub(r"\\frac{\1}{\2}", tex)
    block = re.fullmatch(r"\\begin\{(aligned|gathered|align\*?)\}(.*)\\end\{\1\}", tex, re.S)
    if block:
        # a line that starts with a relation continues the one before it
        tex = re.sub(r"\\\\(\[[^\]]*\])?\s*&?\s*(?==)", " ", block[2])
        tex = " ".join(split_outside(tex, re.compile("&")))
    for s in split_outside(tex, STATEMENT):
        for piece in split_outside(s, RELATION):
            parts = split_outside(piece, EQUALS)
            if len(parts) > 1:
                yield [p for p in parts if p]


def matrices_of(given):
    """The matrices (one capital letter) and vectors (one small letter) of an example, to read A^{-1} or \\mathbf{u} in its steps."""
    def number_list(v):
        return isinstance(v, list) and v and all(isinstance(x, (int, str)) and re.fullmatch(r"-?\d+(/\d+)?", str(x)) for x in v)

    ctx = {}
    for k, v in (given if isinstance(given, dict) else {}).items():
        if re.fullmatch("[A-Z]", k) and isinstance(v, list) and v and all(number_list(r) and len(r) == len(v[0]) for r in v):
            ctx[k] = texmath.as_mat(v)
        elif re.fullmatch("[a-z]", k) and number_list(v) and 2 <= len(v) <= 4:
            ctx[f"bf:{k}"] = texmath.Vec(v)
    sizes = {n for m in ctx.values() if isinstance(m, texmath.Mat) for n in m.shape()}
    if len(sizes) == 1:
        ctx["n"] = sizes.pop()
    return ctx


def chain(tex, ctx=None):
    """True/False for a formula with readable equalities, None when it has none (unknowns, unsupported notation)."""
    found = None
    for parts in statements(tex):
        values = []
        for p in parts:
            try:
                v = texmath.evaluate(p, ctx or {})
            except Exception:  # noqa: BLE001 - not a calculation this reader supports
                continue
            if isinstance(v, texmath.Lin) and not v.is_const():
                continue
            values.append(v)
        # 0 may stand for a zero matrix or vector; a matrix beside another number is a letter with a second meaning
        zero = texmath.const(0)
        shape = next((v for v in values if not isinstance(v, texmath.Lin)), None)
        if shape is not None and not any(re.fullmatch("[A-Za-z]", p) for p in parts):
            values = [texmath.scale(shape, 0) if v == zero else v for v in values]
        if len(values) >= 2 and len({type(v) for v in values}) == 1:
            if any(v != values[0] for v in values):
                return False
            found = True
    return found


def inline_math(x, key=""):
    """Formulas inside sentences that state something: not questions, options or the wrong side of a common mistake."""
    if isinstance(x, dict):
        if set(x) == {"en", "ar"}:
            yield from re.findall(r"(?<!\\)\$([^$]+)(?<!\\)\$", x["en"])
        else:
            for k, v in x.items():
                if k not in ("given", "answer", "form", "problem", "ask", "options", "wrong", "code"):
                    yield from inline_math(v, k)
    elif isinstance(x, list):
        for v in x:
            yield from inline_math(v, key)


# ------------------------------------------------------------------ programs
def norm(s):
    return "\n".join(x.rstrip() for x in s.replace("\r\n", "\n").strip("\n").split("\n"))


def run_sql(code):
    con = sqlite3.connect(":memory:")
    con.executescript(code.get("setup") or "")
    start = time.monotonic()
    con.set_progress_handler(lambda: int(time.monotonic() - start > CODE_TIMEOUT), 10000)
    statements = [s for s in code["src"].split(";") if s.strip()]
    rows, head = [], None
    for s in statements:
        cur = con.execute(s)
        if cur.description:
            head, rows = [d[0] for d in cur.description], cur.fetchall()
    con.close()
    cell = lambda v: "NULL" if v is None else str(v)  # noqa: E731
    return "\n".join([" | ".join(head or [])] + [" | ".join(map(cell, r)) for r in rows])


def run_program(code):
    lang = code["lang"]
    if lang == "sql":
        return run_sql(code)
    env = {k: v for k, v in os.environ.items() if k.upper() in (
        "PATH", "SYSTEMROOT", "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "PROGRAMFILES", "PROGRAMDATA", "DOTNET_ROOT")}
    env.update(PYTHONIOENCODING="utf-8", DOTNET_CLI_TELEMETRY_OPTOUT="1", DOTNET_NOLOGO="1", NO_COLOR="1")
    with tempfile.TemporaryDirectory(prefix="algevia-lesson-") as d:
        def run(cmd, limit=CODE_TIMEOUT):
            r = subprocess.run(cmd, cwd=d, env=env, capture_output=True, text=True, encoding="utf-8", timeout=limit, stdin=subprocess.DEVNULL)
            if r.returncode:
                raise RuntimeError((r.stderr or r.stdout).strip()[-300:])
            return r.stdout
        def write(name, text):
            with open(os.path.join(d, name), "w", encoding="utf-8", newline="\n") as f:
                f.write(text)
        def tool(name):
            p = shutil.which(name)
            if not p:
                raise RuntimeError(f"{name} is not installed, so this example cannot be verified here")
            return p
        if lang == "python":
            write("main.py", code["src"])
            return run([sys.executable, "-I", "-B", "main.py"])
        if lang in ("javascript", "typescript"):
            name = "main.mts" if lang == "typescript" else "main.mjs"
            write(name, code["src"])
            return run([tool("node"), "--no-warnings", "--experimental-strip-types", name])
        if lang == "csharp":
            dotnet = tool("dotnet")
            major = run([dotnet, "--version"]).split(".")[0]
            write("main.csproj", f'<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net{major}.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>enable</ImplicitUsings><InvariantGlobalization>true</InvariantGlobalization></PropertyGroup></Project>')
            write("Program.cs", code["src"])
            run([dotnet, "build", "-v", "q", "-o", "out"], 180)
            return run([dotnet, os.path.join("out", "main.dll")])
    raise RuntimeError(f"{lang} cannot be run")


# ------------------------------------------------------------------ the content
def walk(x, key):
    if isinstance(x, list):
        for v in x:
            yield from walk(v, key)
    elif isinstance(x, dict):
        for k, v in x.items():
            if k == key:
                yield v
            elif k not in ("given", "answer", "form"):
                yield from walk(v, key)


def load_scripts(folder):
    checks = {}
    for f in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if f.endswith(".py") and f != "__init__.py":
            spec = importlib.util.spec_from_file_location(f"learn_{f[:-3]}", os.path.join(folder, f))
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            for k, fn in mod.CHECKS.items():
                if k in checks:
                    raise SystemExit(f"{f}: {k} already has a check")
                checks[k] = fn
    return checks


def answer_of(item):
    """The machine-readable answer: of an example, or of a knowledge check (its form, or the correct option indices)."""
    if "answer" in item:
        return item["answer"]
    form = item.get("form")
    if form:
        if form.get("t") == "num" and form["c"][1:] == ["0", "0", "0"]:
            return form["c"][0]
        return form.get("v", form)
    if "correct" in item:
        return item["correct"][0] if len(item["correct"]) == 1 else item["correct"]
    return None


def check_item(where, item, scripts, tested):
    """Problems of one example or knowledge check. `tested` collects the way each one was verified."""
    out = []
    name = f"{where} {item['id']}"
    by = item["check"]["by"]
    given, answer = with_boards(exact(item.get("given") or {}), item), exact(answer_of(item))
    if by == "review":
        tested["review"] += 1
        return out
    if by == "claims":
        if not given:
            return [f"{name}: claims need `given`, the data of the shown problem"]
        if not any(re.search(r"\bgiven\b", c) for c in item["check"]["claims"]):
            return [f"{name}: no claim uses `given`, so the answer is only compared with a constant"]
        for c in item["check"]["claims"]:
            try:
                if not evaluate(c, given, answer):
                    out.append(f"{name}: false claim {c}")
            except Exception as e:  # noqa: BLE001
                out.append(f"{name}: claim {c}: {type(e).__name__} {e}")
        if not out and answer is not None:
            def survives(wrong):
                for c in item["check"]["claims"]:
                    try:
                        if not evaluate(c, given, wrong):
                            return False
                    except Exception:  # noqa: BLE001 - a wrong answer that cannot even be computed is noticed
                        return False
                return True
            accepted = next((w for w in itertools.islice(wrong_versions(answer), 60) if survives(w)), None)
            if accepted is not None:
                out.append(f"{name}: the claims also accept a wrong answer ({str(accepted)[:60]})")
    elif by == "script":
        fn = scripts.get(item["id"])
        if not fn:
            return [f"{name}: no check in scripts/verify/learn"]
        try:
            r = fn(given, answer)
            if r is not True:
                out.append(f"{name}: {r or 'the script check failed'}")
            elif answer is not None:
                for w in itertools.islice(wrong_versions(answer), 60):
                    try:
                        if fn(given, w) is True:
                            out.append(f"{name}: the script check also accepts a wrong answer ({str(w)[:60]})")
                            break
                    except Exception:  # noqa: BLE001
                        pass
        except Exception as e:  # noqa: BLE001
            out.append(f"{name}: script check: {type(e).__name__} {e}")
    elif by == "code" and "result" in item:
        out += check_program_result(name, item)
    if "result" in item and answer is not None:
        values = list(leaves(answer))
        text = plain(item["result"]["en"])
        missing = [v for v in values if find(text, v) < 0]
        if missing:
            out.append(f"{name}: the shown result does not state {', '.join(map(str, missing[:3]))}")
        else:
            for lang in ("en", "ar"):
                same = [v for v in values if lang == "en" or not isinstance(v, str)]
                if not in_order(plain(item["result"][lang]), same):
                    out.append(f"{name}: the result ({lang}) states the values of `answer` in another order")
    out += check_shown(name, item) + check_values(name, item, given, answer)
    if not out:
        tested[by] += 1
    return out


def formulas_of(owner):
    """Every formula that states something, with the matrices of its example."""
    examples = [*owner.get("examples", []), *owner.get("checks", []), *([owner["example"]] if "example" in owner else [])]
    rest = {k: v for k, v in owner.items() if k not in ("examples", "checks", "example")}
    for x in [rest, *examples]:
        ctx = matrices_of(x.get("given"))
        for tex in [*walk(x, "math"), *walk(x, "tex"), *inline_math(x)]:
            yield tex, ctx


def verify(content, scripts=None, jobs=None, all_scripts=True):
    """all_scripts: every check function must belong to an example; not asked of another content than the repository's own."""
    scripts = load_scripts(os.path.join(HERE, "learn")) if scripts is None else scripts
    tested = {"claims": 0, "script": 0, "code": 0, "review": 0}
    failures = []
    items = [(lesson["id"], x) for lesson in content["lessons"] for x in [*lesson["examples"], *lesson["checks"]]]
    items += [(f["id"], f["example"]) for f in content["formulas"]]
    known = {x["id"] for _, x in items}
    failures += [f"scripts/verify/learn: {k} belongs to no example" for k in scripts if all_scripts and k not in known]
    for where, x in items:
        failures += check_item(where, x, scripts, tested)

    chains, unread = 0, []
    for owner in [*content["lessons"], *content["formulas"]]:
        for tex, ctx in formulas_of(owner):
            r = chain(tex, ctx)
            if r is None:
                if "=" in tex:
                    unread.append(f"{owner['id']}: {tex}")
            else:
                chains += 1
                if not r:
                    failures.append(f"{owner['id']}: the shown calculation is wrong: {tex}")

    programs = [(o["id"], c) for o in [*content["lessons"], *content["formulas"]] for c in walk(o, "code") if "out" in c]
    def one(p):
        where, c = p
        try:
            got = run_program(c)
            if norm(got) != norm(c["out"]):
                return f"{where}: {c['lang']} prints\n{norm(got)[:400]}\nbut the text shows\n{norm(c['out'])[:400]}"
        except Exception as e:  # noqa: BLE001
            return f"{where}: {c['lang']}: {type(e).__name__} {str(e)[:300]}"
        return None
    with cf.ThreadPoolExecutor(jobs or min(6, os.cpu_count() or 2)) as pool:
        failures += [r for r in pool.map(one, programs) if r]
    return {
        "items": len(items),
        "verified": {k: v for k, v in tested.items() if k != "review"},
        "reviewOnly": tested["review"],
        "calculations": chains,
        "formulasNotRead": len(unread),
        "unread": unread,
        "programs": len(programs),
        "failures": failures,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--content")
    ap.add_argument("--source", default=os.path.join(ROOT, "data", "source", "learn"))
    ap.add_argument("--scripts", help="folder of the check modules (default: scripts/verify/learn)")
    ap.add_argument("--json")
    ap.add_argument("--unread", action="store_true", help="list the formulas that were not read")
    a = ap.parse_args()
    t0 = time.time()
    if a.content:
        with open(a.content, encoding="utf-8") as f:
            content = json.load(f)
    elif not os.path.isdir(a.source):
        print("No educational content yet: nothing to verify.")
        return 0
    else:
        with tempfile.TemporaryDirectory(prefix="algevia-learn-") as d:
            out = os.path.join(d, "content.json")
            script = os.path.join(ROOT, "app", "frontend", "scripts", "validate-content.ts")
            r = subprocess.run([shutil.which("node") or "node", script, "--source", os.path.abspath(a.source), "--compile", out])
            if r.returncode or not os.path.exists(out):
                print("FAILED: the content is not valid (see above)")
                return 1
            with open(out, encoding="utf-8") as f:
                content = json.load(f)
    own = os.path.abspath(a.source) == os.path.join(ROOT, "data", "source", "learn")
    rep = verify(content, load_scripts(a.scripts) if a.scripts else None, all_scripts=own or bool(a.scripts))
    for f in rep["failures"][:60]:
        print("FAIL", f)
    if a.unread:
        for u in rep["unread"]:
            print("NOT READ", u)
    if a.json:
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump(rep, f, ensure_ascii=False, indent=1)
    print(json.dumps({**{k: v for k, v in rep.items() if k != "unread"}, "failures": len(rep["failures"]), "seconds": round(time.time() - t0, 1)}))
    return 1 if rep["failures"] else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
