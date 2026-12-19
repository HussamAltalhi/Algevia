"""Helpers of the CS26 checker: a small regular-expression engine over {a, b} (concatenation, |, *, +, ?, parentheses)
that matches by sets of end positions, the textbook grammars, and the languages of the Chomsky-hierarchy questions
with their own membership tests, written independently of app/frontend/src/engines/cs/p/languages.ts."""
import re

# ---------------------------------------------------------------- regular expressions
def parse_re(s):
    """alt := cat ('|' cat)*; cat := post+; post := atom ('*' | '+' | '?')*; atom := a | b | (alt).
    Nodes: ("sym", c), ("cat", x, y), ("alt", x, y), ("star" | "plus" | "opt", x)."""
    pos = [0]

    def peek():
        return s[pos[0]] if pos[0] < len(s) else None

    def alt():
        r = cat()
        while peek() == "|":
            pos[0] += 1
            r = ("alt", r, cat())
        return r

    def cat():
        r = post()
        while peek() is not None and peek() not in "|)":
            r = ("cat", r, post())
        return r

    def post():
        r = atom()
        while peek() is not None and peek() in "*+?":
            r = ({"*": "star", "+": "plus", "?": "opt"}[peek()], r)
            pos[0] += 1
        return r

    def atom():
        c = peek()
        pos[0] += 1
        if c in ("a", "b"):
            return ("sym", c)
        if c == "(":
            r = alt()
            if peek() != ")":
                raise ValueError("missing )")
            pos[0] += 1
            return r
        raise ValueError(f"unexpected {c!r}")

    r = alt()
    if pos[0] != len(s):
        raise ValueError("trailing input")
    return r


def ends(r, w, i):
    t = r[0]
    if t == "sym":
        return {i + 1} if i < len(w) and w[i] == r[1] else set()
    if t == "cat":
        return {k for j in ends(r[1], w, i) for k in ends(r[2], w, j)}
    if t == "alt":
        return ends(r[1], w, i) | ends(r[2], w, i)
    if t == "opt":
        return {i} | ends(r[1], w, i)
    out = {i} if t == "star" else set()
    todo = list(ends(r[1], w, i))
    while todo:
        j = todo.pop()
        if j in out:
            continue
        out.add(j)
        todo.extend(ends(r[1], w, j))
    return out


def matches(r, w):
    return len(w) in ends(r, w, 0)


def factors(r):
    return factors(r[1]) + factors(r[2]) if r[0] == "cat" else [r]


def split(r, w):
    fs = factors(r)

    def go(f, i):
        if f == len(fs):
            return [] if i == len(w) else None
        for j in sorted(ends(fs[f], w, i)):
            rest = go(f + 1, j)
            if rest is not None:
                return [w[i:j]] + rest
        return None

    return go(0, 0)


def re_tex(s):
    m = {"|": r"\mid ", "*": "^{*}", "+": "^{+}", "?": "^{?}"}
    return "".join(rf"\mathtt{{{c}}}" if c in "ab" else m.get(c, c) for c in s)


def all_words(lo, hi):
    out = []
    for n in range(lo, hi + 1):
        for m in range(1 << n):
            out.append("".join("b" if m >> (n - 1 - i) & 1 else "a" for i in range(n)))
    return out


# ---------------------------------------------------------------- grammars
GRAMMARS = {
    "G1": [("S", "aSb"), ("S", "ab")],
    "G2": [("S", "aSa"), ("S", "bSb"), ("S", "aa"), ("S", "bb"), ("S", "a"), ("S", "b")],
    "G3": [("S", "TS"), ("S", "T"), ("T", "aSb"), ("T", "ab")],
    "G4": [("E", "E+T"), ("E", "T"), ("T", "T*F"), ("T", "F"), ("F", "(E)"), ("F", "x")],
    "G5": [("S", "aSc"), ("S", "aTc"), ("T", "bT"), ("T", "b")],
    "G6": [("S", "aSbb"), ("S", "abb")],
    "G7": [("S", "aS"), ("S", "T"), ("T", "aTb"), ("T", "ab")],
    "G8": [("S", "TU"), ("T", "aT"), ("T", "a"), ("U", "bU"), ("U", "b")],
    "G9": [("S", "aS"), ("S", "bS"), ("S", "a")],
}


def is_nt(c):
    return "A" <= c <= "Z"


# ---------------------------------------------------------------- languages for the Chomsky hierarchy
AB = r"\{\mathtt{a},\mathtt{b}\}^{*}"


def _blocks(w, letters):
    m = re.fullmatch("".join(f"({c}*)" for c in letters), w)
    return [len(g) for g in m.groups()] if m else None


def _is_square(n):
    r = int(n ** 0.5)
    return any(k * k == n for k in (r - 1, r, r + 1))


def _pal(w):
    return w == w[::-1]


# id: (tex, text, class, witness tex, alphabet, membership, regular witness for Python's re or None)
# class 0 regular, 1 context-free and not regular, 2 not context-free
LANGS = {
    "R1": (r"\{\mathtt{a}^{n}\mathtt{b}^{m} \mid n, m \ge 0\}", "{a^n b^m | n, m ≥ 0}", 0,
           r"\mathtt{a}^{*}\mathtt{b}^{*}", "ab", lambda w: _blocks(w, "ab") is not None, "a*b*"),
    "R2": (rf"\{{w \in {AB} \mid |w|_{{\mathtt{{a}}}} \equiv 0 \pmod{{2}}\}}", "{w ∈ {a,b}* | #a(w) even}", 0,
           r"(\mathtt{b}^{*}\mathtt{a}\mathtt{b}^{*}\mathtt{a})^{*}\mathtt{b}^{*}", "ab",
           lambda w: w.count("a") % 2 == 0, "(b*ab*a)*b*"),
    "R3": (r"\{(\mathtt{ab})^{n} \mid n \ge 0\}", "{(ab)^n | n ≥ 0}", 0, r"(\mathtt{ab})^{*}", "ab",
           lambda w: w == "ab" * (len(w) // 2), "(ab)*"),
    "R4": (rf"\{{w\mathtt{{ab}} \mid w \in {AB}\}}", "{wab | w ∈ {a,b}*}", 0,
           r"(\mathtt{a} \mid \mathtt{b})^{*}\mathtt{ab}", "ab", lambda w: w[-2:] == "ab", "[ab]*ab"),
    "R5": (r"\{\mathtt{a}^{3n} \mid n \ge 0\}", "{a^(3n) | n ≥ 0}", 0, r"(\mathtt{aaa})^{*}", "a",
           lambda w: set(w) <= {"a"} and len(w) % 3 == 0, "(?:aaa)*"),
    "R6": (r"\{\mathtt{a}^{n}\mathtt{b}^{n} \mid 0 \le n \le 3\}", "{a^n b^n | 0 ≤ n ≤ 3}", 0,
           r"\varepsilon \mid \mathtt{ab} \mid \mathtt{aabb} \mid \mathtt{aaabbb}", "ab",
           lambda w: w in ("", "ab", "aabb", "aaabbb"), "|ab|aabb|aaabbb"),
    "R7": (r"\{\mathtt{a}^{n}\mathtt{b}^{m} \mid n + m \equiv 0 \pmod{2}\}", "{a^n b^m | n + m even}", 0,
           r"(\mathtt{aa})^{*}(\mathtt{bb})^{*} \mid \mathtt{a}(\mathtt{aa})^{*}\mathtt{b}(\mathtt{bb})^{*}", "ab",
           lambda w: _blocks(w, "ab") is not None and len(w) % 2 == 0, "(?:aa)*(?:bb)*|a(?:aa)*b(?:bb)*"),
    "R8": (r"\{\mathtt{a}^{2n}\mathtt{b}^{3m} \mid n, m \ge 0\}", "{a^(2n) b^(3m) | n, m ≥ 0}", 0,
           r"(\mathtt{aa})^{*}(\mathtt{bbb})^{*}", "ab",
           lambda w: (b := _blocks(w, "ab")) is not None and b[0] % 2 == 0 and b[1] % 3 == 0, "(?:aa)*(?:bbb)*"),
    "R9": (rf"\{{u\mathtt{{aba}}v \mid u, v \in {AB}\}}", "{u aba v | u, v ∈ {a,b}*}", 0,
           r"(\mathtt{a} \mid \mathtt{b})^{*}\mathtt{aba}(\mathtt{a} \mid \mathtt{b})^{*}", "ab",
           lambda w: "aba" in w, "[ab]*aba[ab]*"),
    "C1": (r"\{\mathtt{a}^{n}\mathtt{b}^{n} \mid n \ge 0\}", "{a^n b^n | n ≥ 0}", 1,
           r"S \to \mathtt{a}S\mathtt{b} \mid \varepsilon", "ab",
           lambda w: (b := _blocks(w, "ab")) is not None and b[0] == b[1], None),
    "C2": (r"\{\mathtt{a}^{n}\mathtt{b}^{2n} \mid n \ge 0\}", "{a^n b^(2n) | n ≥ 0}", 1,
           r"S \to \mathtt{a}S\mathtt{bb} \mid \varepsilon", "ab",
           lambda w: (b := _blocks(w, "ab")) is not None and 2 * b[0] == b[1], None),
    "C3": (rf"\{{ww^{{R}} \mid w \in {AB}\}}", "{w w^R | w ∈ {a,b}*}", 1,
           r"S \to \mathtt{a}S\mathtt{a} \mid \mathtt{b}S\mathtt{b} \mid \varepsilon", "ab",
           lambda w: len(w) % 2 == 0 and _pal(w), None),
    "C4": (rf"\{{w \in {AB} \mid |w|_{{\mathtt{{a}}}} = |w|_{{\mathtt{{b}}}}\}}", "{w ∈ {a,b}* | #a(w) = #b(w)}", 1,
           r"S \to \mathtt{a}S\mathtt{b}S \mid \mathtt{b}S\mathtt{a}S \mid \varepsilon", "ab",
           lambda w: w.count("a") == w.count("b"), None),
    "C5": (r"\{\mathtt{a}^{n}\mathtt{b}^{m} \mid n \le m\}", "{a^n b^m | n ≤ m}", 1,
           r"S \to \mathtt{a}S\mathtt{b} \mid S\mathtt{b} \mid \varepsilon", "ab",
           lambda w: (b := _blocks(w, "ab")) is not None and b[0] <= b[1], None),
    "C6": (r"\{\mathtt{a}^{n}\mathtt{b}^{m}\mathtt{c}^{n} \mid n, m \ge 0\}", "{a^n b^m c^n | n, m ≥ 0}", 1,
           r"S \to \mathtt{a}S\mathtt{c} \mid T,\ T \to \mathtt{b}T \mid \varepsilon", "abc",
           lambda w: (b := _blocks(w, "abc")) is not None and b[0] == b[2], None),
    "C7": (r"\{\mathtt{a}^{n}\mathtt{b}^{m}\mathtt{c}^{m}\mathtt{d}^{n} \mid n, m \ge 0\}",
           "{a^n b^m c^m d^n | n, m ≥ 0}", 1,
           r"S \to \mathtt{a}S\mathtt{d} \mid T,\ T \to \mathtt{b}T\mathtt{c} \mid \varepsilon", "abcd",
           lambda w: (b := _blocks(w, "abcd")) is not None and b[0] == b[3] and b[1] == b[2], None),
    "C8": (rf"\{{w\mathtt{{c}}w^{{R}} \mid w \in {AB}\}}", "{w c w^R | w ∈ {a,b}*}", 1,
           r"S \to \mathtt{a}S\mathtt{a} \mid \mathtt{b}S\mathtt{b} \mid \mathtt{c}", "abc",
           lambda w: w.count("c") == 1 and _pal(w) and len(w) % 2 == 1 and w[len(w) // 2] == "c", None),
    "C9": (r"\{\mathtt{a}^{n}\mathtt{b}^{m} \mid n \ne m\}", "{a^n b^m | n ≠ m}", 1,
           r"S \to \mathtt{a}S\mathtt{b} \mid A \mid B,\ A \to \mathtt{a}A \mid \mathtt{a},\ B \to \mathtt{b}B \mid \mathtt{b}",
           "ab", lambda w: (b := _blocks(w, "ab")) is not None and b[0] != b[1], None),
    "N1": (r"\{\mathtt{a}^{n}\mathtt{b}^{n}\mathtt{c}^{n} \mid n \ge 0\}", "{a^n b^n c^n | n ≥ 0}", 2,
           r"\mathtt{a}^{p}\mathtt{b}^{p}\mathtt{c}^{p}", "abc",
           lambda w: (b := _blocks(w, "abc")) is not None and b[0] == b[1] == b[2], None),
    "N2": (rf"\{{ww \mid w \in {AB}\}}", "{w w | w ∈ {a,b}*}", 2,
           r"\mathtt{a}^{p}\mathtt{b}^{p}\mathtt{a}^{p}\mathtt{b}^{p}", "ab",
           lambda w: len(w) % 2 == 0 and w[:len(w) // 2] == w[len(w) // 2:], None),
    "N3": (r"\{\mathtt{a}^{n^{2}} \mid n \ge 0\}", "{a^(n²) | n ≥ 0}", 2, r"\mathtt{a}^{p^{2}}", "a",
           lambda w: set(w) <= {"a"} and _is_square(len(w)), None),
    "N5": (r"\{\mathtt{a}^{2^{n}} \mid n \ge 0\}", "{a^(2^n) | n ≥ 0}", 2, r"\mathtt{a}^{2^{p}}", "a",
           lambda w: set(w) <= {"a"} and len(w) > 0 and len(w) & (len(w) - 1) == 0, None),
    "N6": (r"\{\mathtt{a}^{n}\mathtt{b}^{m}\mathtt{c}^{n}\mathtt{d}^{m} \mid n, m \ge 0\}",
           "{a^n b^m c^n d^m | n, m ≥ 0}", 2, r"\mathtt{a}^{p}\mathtt{b}^{p}\mathtt{c}^{p}\mathtt{d}^{p}", "abcd",
           lambda w: (b := _blocks(w, "abcd")) is not None and b[0] == b[2] and b[1] == b[3], None),
    "N7": (r"\{\mathtt{a}^{i}\mathtt{b}^{j}\mathtt{c}^{k} \mid i \le j \le k\}", "{a^i b^j c^k | i ≤ j ≤ k}", 2,
           r"\mathtt{a}^{p}\mathtt{b}^{p}\mathtt{c}^{p}", "abc",
           lambda w: (b := _blocks(w, "abc")) is not None and b[0] <= b[1] <= b[2], None),
}

_NERODE = {}


def nerode_classes(lid):
    """Distinct residual signatures of the prefixes a^i and a^i b (i <= 4) over every suffix of length <= 6."""
    if lid not in _NERODE:
        alpha, member = LANGS[lid][4], LANGS[lid][5]
        sufs = [""]
        for n in range(1, 7):
            sufs += [s + c for s in sufs if len(s) == n - 1 for c in alpha]
        prefixes = [p for i in range(5) for p in ("a" * i, "a" * i + "b")]
        _NERODE[lid] = len({tuple(member(p + s) for s in sufs) for p in prefixes})
    return _NERODE[lid]
