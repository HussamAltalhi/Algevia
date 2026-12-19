"""CS29 helper: a second route for the coverage levels. The numbered listing as shown is read back line by line
(statement number, indentation, text), rebuilt into blocks by indentation, its expressions parsed by the CS27 line
parser (`_seprog.parse_expr`) and run here, recording the statement numbers executed and the decision outcomes."""
import re

from . import _seprog as L

LINE = re.compile(r"^( ?\d+|  )  ( *)(.*)$")


def read_listing(text):
    """[(number or None, indent, statement text)] from the numbered lines (the header line is skipped)."""
    need_header = text[0].strip()
    if not re.fullmatch(r"function f\(x, y\):", need_header):
        raise ValueError("header")
    out = []
    for ln in text[1:]:
        m = LINE.match(ln)
        if not m:
            raise ValueError("line " + ln)
        num = m.group(1).strip()
        out.append((int(num) if num else None, len(m.group(2)), m.group(3)))
    return out


def blocks(rows, i, ind):
    """Statements at indentation `ind` from row i: (list, next row)."""
    out = []
    while i < len(rows) and rows[i][1] == ind:
        num, _, t = rows[i]
        if t == "else:":
            break
        m = re.fullmatch(r"(if|while) (.+):", t)
        if m:
            body, i = blocks(rows, i + 1, ind + 4)
            other = []
            if m.group(1) == "if" and i < len(rows) and rows[i][1] == ind and rows[i][2] == "else:":
                if rows[i][0] is not None:
                    raise ValueError("numbered else")
                other, i = blocks(rows, i + 1, ind + 4)
            out.append((m.group(1), num, L.parse_expr(m.group(2)), body, other))
            continue
        m = re.fullmatch(r"(?:var )?(\w+) = (.+)", t)
        if m:
            out.append(("set", num, m.group(1), L.parse_expr(m.group(2))))
        elif t.startswith("return "):
            out.append(("ret", num, L.parse_expr(t[7:])))
        else:
            raise ValueError("statement " + t)
        i += 1
    return out, i


def evaluate(e, env):
    t = e[0]
    if t == "num":
        return e[1]
    if t == "name":
        return env[e[1]]
    if t == "not":
        return not evaluate(e[1], env)
    op, a, b = e[1], e[2], e[3]
    if op == "and":
        return evaluate(a, env) and evaluate(b, env)
    if op == "or":
        return evaluate(a, env) or evaluate(b, env)
    x, y = evaluate(a, env), evaluate(b, env)
    if op == "mod":
        while x >= y:  # repeated subtraction (x, y > 0 here)
            x -= y
        return x
    return {"+": x + y, "-": x - y, "*": x * y, "<": x < y, "<=": x <= y, ">": x > y, ">=": x >= y, "==": x == y,
            "!=": x != y}[op]


class Program:
    def __init__(self, text):
        rows = read_listing(text)
        self.nums = [r[0] for r in rows if r[0] is not None]
        if self.nums != list(range(1, len(self.nums) + 1)):
            raise ValueError("numbering")
        self.decisions = [r[0] for r in rows if re.match(r"(if|while) ", r[2])]
        self.body, end = blocks(rows, 0, 4)
        if end != len(rows):
            raise ValueError("indentation")

    def run(self, x, y):
        env = {"x": x, "y": y}
        hit, outs = set(), set()
        fuel = [2000]

        def ex(sts):
            for s in sts:
                fuel[0] -= 1
                if fuel[0] < 0:
                    raise RuntimeError("loop")
                hit.add(s[1])
                if s[0] == "set":
                    env[s[2]] = evaluate(s[3], env)
                elif s[0] == "ret":
                    return ("ret", evaluate(s[2], env))
                elif s[0] == "if":
                    c = evaluate(s[2], env)
                    outs.add((s[1], c))
                    r = ex(s[3] if c else s[4])
                    if r:
                        return r
                else:
                    while True:
                        c = evaluate(s[2], env)
                        outs.add((s[1], c))
                        if not c:
                            break
                        r = ex(s[3])
                        if r:
                            return r
                        fuel[0] -= 1
                        if fuel[0] < 0:
                            raise RuntimeError("loop")
            return None

        r = ex(self.body)
        if not r:
            raise ValueError("no return")
        return hit, outs, r[1]
