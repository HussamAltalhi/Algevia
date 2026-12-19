"""CS28 helpers: an independent classifier that reads a code sketch and names the concept it shows from structural
features of the code (rule tables per family), and the table of refactorings that could also be argued for a smell."""
import re


def _groups(text):
    pats = [r"\b(compute|calculate|validate)\w*\(", r"\b(render|print|write)\w*\(", r"\b(save|load)\w*\(",
            r"\b(email|send)\w*\("]
    return sum(1 for p in pats if re.search(p, text))


def _consolidate(lines):
    if "else:" not in [x.strip() for x in lines]:
        return False
    k = [x.strip() for x in lines].index("else:")
    return k >= 2 and lines[k - 1].strip() == lines[-1].strip()


def _unused_param(text):
    m = re.search(r"function \w+\(([^)]*)\):\n(.*)", text, re.S)
    if not m or m.group(2).strip() == "...":
        return False
    params = [p.strip() for p in m.group(1).split(",")]
    return sum(1 for p in params if not re.search(rf"\b{p}\b", m.group(2))) == 1


def _pull_up(lines):
    bases = [re.match(r"class \w+ extends (\w+):", x) for x in lines]
    bases = [b.group(1) for b in bases if b]
    methods = [x.strip() for x in lines if x.startswith("    ")]
    return len(bases) == 2 and bases[0] == bases[1] and len(methods) != len(set(methods))


def _guards(lines):
    depths = [(len(x) - len(x.lstrip())) // 4 for x in lines if x.strip().startswith("if ")]
    return len(depths) >= 3 and max(depths) >= 3


def _decorator(text):
    m = re.search(r"implements (\w+)", text)
    return bool(m) and f"inner: {m.group(1)}" in text and "inner." in text


def _adapter(text):
    m = re.search(r"(\w+): (?:Legacy|Old)\w+", text)
    return bool(m) and re.search(rf"return [^\n]*\b{m.group(1)}\.\w+\(", text) is not None


def _composite(text):
    m = re.search(r"(\w+) = \[\]", text)
    if not m or not re.search(rf"add\(\w+\b[^)]*\): {m.group(1)}\.add", text):
        return False
    return re.search(rf"(\w+)\(\): [^\n]*for (\w) in {m.group(1)}", text) is not None and re.search(
        rf"(\w+)\(\): [^\n]*\b\w\.\1\(\)", text) is not None


def _content(text):
    m = re.search(r"private (\w+)", text)
    return bool(m) and re.search(rf"\w\.{m.group(1)}\b", text) is not None


def _data(text):
    m = re.search(r"\w+\(([\w, ]+)\): return ([^\n]*)", text)
    return bool(m) and "." not in m.group(2)


RULES = {
    "solid": {
        "Single Responsibility": lambda t, ls: (t.count("class ") == 1 and not re.search(r"extends|implements|new ", t)
                                                and _groups(t) >= 3),
        "Open/Closed": lambda t, ls: len(re.findall(r'(==|case) "', t)) >= 3,
        "Liskov Substitution": lambda t, ls: "extends" in t and (
            "throw" in t or len(re.findall(r"requires \w+ > \d+", t)) == 2 or "height = w" in t),
        "Interface Segregation": lambda t, ls: "interface" in t and "implements" in t and t.count(": pass") >= 2,
        "Dependency Inversion": lambda t, ls: re.search(r"= new [A-Z]", t) is not None and "extends" not in t,
    },
    "pattern": {
        "Singleton": lambda t, ls: "static" in t and "private constructor" in t,
        "Observer": lambda t, ls: re.search(r"(subscribe|attach)\(", t) is not None and re.search(
            r"for (\w) in \w+: \1\.(update|notify)\(", t) is not None,
        "Strategy": lambda t, ls: "interface" in t and re.search(r"(set\w+|constructor)\((\w)\): \w+ = \2", t)
        is not None,
        "Factory Method": lambda t, ls: re.search(r"abstract (?!class)\w+\(\)", t) is not None and "return new" in t,
        "Adapter": lambda t, ls: _adapter(t),
        "Decorator": lambda t, ls: _decorator(t),
        "Composite": lambda t, ls: _composite(t),
        "Command": lambda t, ls: ("execute()" in t and "undo()" in t) or ("run()" in t and "revert()" in t),
    },
    "coupling": {
        "content": lambda t, ls: _content(t),
        "common": lambda t, ls: any(x.startswith("global ") for x in ls),
        "control": lambda t, ls: re.search(r"if (mode|strict)\b", t) is not None,
        "stamp": lambda t, ls: re.search(r"\w+\((\w+)\): return [^\n]*\b\1\.\w+", t) is not None,
        "data": lambda t, ls: _data(t),
    },
    "refactor": {
        "Extract Method": lambda t, ls: sum(1 for x in ls if x.strip().startswith("# ")) >= 3,
        "Replace Magic Number with Symbolic Constant": lambda t, ls: (re.search(r"> \d{2}\b", t) is not None
                                                                       and re.search(r"\* 0\.\d+", t) is not None),
        "Replace Conditional with Polymorphism": lambda t, ls: len(re.findall(r'case "|\.kind == "', t)) >= 3,
        "Move Method": lambda t, ls: re.search(r"(\w+)\((\w+)\): return (?:[^\n]*\b\2\.\w+){3}", t) is not None,
        "Hide Delegate": lambda t, ls: re.search(r"\.get\w+\(\)\.get\w+\(\)\.get\w+\(\)", t) is not None,
        "Introduce Parameter Object": lambda t, ls: re.search(r"\((\w+, ){5,}\w+\)", t) is not None,
        "Pull Up Method": lambda t, ls: _pull_up(ls),
        "Remove Middle Man": lambda t, ls: len(re.findall(r"(\w+)\(x\): return \w+\.\1\(x\)", t)) >= 3,
        "Remove Parameter": lambda t, ls: _unused_param(t),
        "Extract Class": lambda t, ls: re.search(r"\b(home|work)\w+, \1\w+, \1\w+", t) is not None,
        "Replace Nested Conditional with Guard Clauses": lambda t, ls: _guards(ls),
        "Consolidate Duplicate Conditional Fragments": lambda t, ls: _consolidate(ls),
        "Encapsulate Field": lambda t, ls: (bool(re.search(r"public (\w+)", t))
                                            and re.search(rf"\.{re.search(r'public (\w+)', t).group(1)} = ", t)
                                            is not None),
    },
}

# refactorings that could also be argued for a smell (name → names): never offered beside it
ALSO = {
    "Move Method": {"Extract Method"},
    "Introduce Parameter Object": {"Extract Class"},
    "Pull Up Method": {"Extract Method"},
    "Extract Class": {"Introduce Parameter Object"},
    "Replace Nested Conditional with Guard Clauses": {"Extract Method"},
}


def classify(family, code):
    """The concepts whose rule the sketch meets (exactly one expected)."""
    text = "\n".join(code)
    return [name for name, rule in RULES[family].items() if rule(text, code)]
