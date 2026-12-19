"""CS26 formal languages: which strings a regular expression matches, how many strings of length n it matches,
leftmost derivations in unambiguous grammars, membership for grammars in Chomsky normal form (CYK), the class of
textbook languages in the Chomsky hierarchy and the type of a grammar by the form of its productions.

expect() rebuilds the question, the answer and every step from `data` with our own regular-expression engine (sets
of end positions), a search for leftmost derivations, CYK and per-production classification. chk() checks the
answer by another route: Python's re.fullmatch, counting parse trees over spans, enumerating every leftmost
derivation up to the longest option, a regular witness tested with re.fullmatch against each language's membership
test or Myhill-Nerode signatures for the non-regular ones, and a second classifier for grammar types."""
import re

from .common import (list_tex, match, match_tex, multi, multi_tex, need, order, order_tex, result, step, tok, tok_tex)
from ._thy_lang import GRAMMARS, LANGS, all_words, ends, is_nt, matches, nerode_classes, parse_re, re_tex, split

CID = "CS26"
KINDS = ["flang.split", "flang.noMatch", "flang.list", "flang.derive", "flang.cyk", "flang.regular",
         "flang.contextFree", "flang.notContextFree", "flang.ruleType", "result"]
LEVEL = {"regexMatch": 1, "regexCount": 2, "derivation": 3, "derivationOrder": 3, "cfgMember": 4,
         "languageClass": 5, "grammarType": 5}
NTS = ["S", "T", "U"]
CLASS_OPTS = [{"tex": r"\mathsf{REG}", "text": "REG"},
              {"tex": r"\mathsf{CFL} \setminus \mathsf{REG}", "text": "CFL \\ REG"},
              {"tex": r"\overline{\mathsf{CFL}}", "text": "not CFL"}]
CLASS_KIND = ["flang.regular", "flang.contextFree", "flang.notContextFree"]
TYPE_OPTS = [{"tex": str(t), "text": str(t)} for t in range(4)]
CHOICE_LETTERS = "ABCDEF"


def arr(lines):
    return r"\begin{array}{l}" + r" \\ ".join(lines) + r"\end{array}"


def word_tex(w):
    return rf"\mathtt{{{w}}}" if w else r"\varepsilon"


def word_text(w):
    return w or "ε"


def rule_tex(l, r):
    return rf"\mathtt{{{l}}} \to {word_tex(r)}"


def grammar_tex(rules, numbered):
    ts = [(f"({i + 1})\\ " if numbered else "") + rule_tex(l, r) for i, (l, r) in enumerate(rules)]
    return r"\begin{array}{ll}" + r" \\ ".join(" & ".join(ts[i:i + 2]) for i in range(0, len(ts), 2)) + r"\end{array}"


def choice(options, k):
    return {"form": {"t": "choice", "options": options, "k": k}}


def choice_tex(options, k):
    return rf"\mathrm{{({CHOICE_LETTERS[k]})}}\; {options[k]['tex']}"


def len_lex(w):
    return (len(w), w)


def leftmost_search(rules, w):
    found = []

    def go(form, forms, used):
        if len(found) > 1 or len(form) > len(w):
            return
        i = next((k for k, c in enumerate(form) if is_nt(c)), None)
        if i is None:
            if form == w:
                found.append((forms, used))
            return
        if form[:i] != w[:i]:
            return
        for k, (l, r) in enumerate(rules):
            if l == form[i]:
                nxt = form[:i] + r + form[i + 1:]
                go(nxt, forms + [nxt], used + [k])

    go(rules[0][0], [rules[0][0]], [])
    return found


def cyk(rules, w):
    n = len(w)
    V = {}
    for i in range(n):
        V[i, i + 1] = [x for x in NTS if (x, w[i]) in rules]
    for ln in range(2, n + 1):
        for i in range(n - ln + 1):
            j = i + ln
            V[i, j] = [x for x in NTS if any(l == x and len(r) == 2 and any(
                r[0] in V[i, m] and r[1] in V[m, j] for m in range(i + 1, j)) for l, r in rules)]
    return V[0, n]


def nt_set_tex(xs):
    return r"\{" + ",".join(rf"\mathtt{{{x}}}" for x in xs) + r"\}" if xs else r"\varnothing"


def cnf_tex(rules):
    lines = [rf"\mathtt{{{x}}} \to " + r" \mid ".join(rf"\mathtt{{{r}}}" for l, r in rules if l == x)
             for x in NTS if any(l == x for l, _ in rules)]
    return r"\begin{array}{l}" + r" \\ ".join(lines) + r"\end{array}"


def rule_type(l, r):
    if len(l) == 1 and is_nt(l):
        return 3 if (len(r) in (1, 2) and r[0] in "ab" and (len(r) == 1 or r[1] in "STU")) else 2
    return 1 if len(l) <= len(r) else 0


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(ex["subcategory"] == kind and ex["difficulty"] == LEVEL[kind], "level")
    lines, steps = [], []
    if kind in ("regexMatch", "regexCount"):
        src = d["regex"]
        need(4 <= len(src) <= 14 and set(src) <= set("ab|*+?()") and "a" in src and "b" in src, "expression")
        r = parse_re(src)
        lines.append(f"r = {re_tex(src)}")
        if kind == "regexMatch":
            words = d["words"]
            need(len(words) == 6 and words == sorted(set(words), key=len_lex), "six distinct words in order")
            opts = [{"tex": word_tex(w), "text": word_text(w)} for w in words]
            for w in words:
                parts = split(r, w)
                if parts is not None:
                    steps.append(step("flang.split", r" \cdot ".join(word_tex(p) for p in parts) + r" \in L(r)",
                                      {"w": word_text(w)}))
                else:
                    steps.append(step("flang.noMatch", rf"{word_tex(w)} \notin L(r)", {"w": word_text(w)}))
            ks = [i for i, w in enumerate(words) if matches(r, w)]
            value, tex = multi(opts, ks), multi_tex(opts, ks)
            lines.append(list_tex(opts))
        else:
            n = d["len"]
            lines.append(f"n = {n}")
            hit = [w for w in all_words(n, n) if matches(r, w)]
            need(2 <= len(hit) <= 12, "count in range")
            items = [word_tex(w) for w in hit]
            body = r" \\ ".join(r",\ ".join(items[i:i + 4]) for i in range(0, len(items), 4))
            steps.append(step("flang.list", r"\begin{array}{l}" + body + r"\end{array}", {"n": n}))
            value, tex = {"value": len(hit)}, str(len(hit))
    elif kind in ("derivation", "derivationOrder"):
        rules, w = GRAMMARS[d["grammar"]], d["w"]
        found = leftmost_search(rules, w)
        need(len(found) == 1, "exactly one leftmost derivation")
        forms, used = found[0]
        lines += [grammar_tex(rules, True), f"w = {word_tex(w)}"]
        steps = [step("flang.derive", rf"\overset{{({r + 1})}}{{\Rightarrow}}\ {word_tex(forms[i + 1])}",
                      {"i": i + 1, "r": r + 1}) for i, r in enumerate(used)]
        if kind == "derivation":
            k = d["k"]
            need(2 <= k < len(used), "k inside the derivation")
            lines.append(f"k = {k}")
            value, tex = tok(forms[k]), tok_tex(forms[k])
        else:
            shown = d["shown"]
            need(sorted(shown) == sorted(forms) and shown != forms and len(shown) <= 8, "the forms, shuffled")
            items = [{"tex": word_tex(f), "text": f} for f in shown]
            o = [shown.index(f) for f in forms]
            value, tex = order(items, o), order_tex(items, o)
            lines.append(list_tex(items))
    elif kind == "cfgMember":
        rules = [tuple(x) for x in d["rules"]]
        need(all((len(r) == 2 and all(c in NTS for c in r)) or r in ("a", "b") for l, r in rules), "CNF")
        need(rules == sorted(set(rules), key=lambda x: (NTS.index(x[0]), -len(x[1]), x[1])), "rules in order")
        words = d["words"]
        need(len(words) == 6 and words == sorted(set(words), key=len_lex), "six distinct words in order")
        lines.append(cnf_tex(rules))
        opts = [{"tex": word_tex(w), "text": w} for w in words]
        steps = [step("flang.cyk", rf"{word_tex(w)}:\ {nt_set_tex(cyk(rules, w))}", {"w": w}) for w in words]
        ks = [i for i, w in enumerate(words) if "S" in cyk(rules, w)]
        value, tex = multi(opts, ks), multi_tex(opts, ks)
        lines.append(list_tex(opts))
    elif kind == "languageClass":
        ids = d["langs"]
        need(len(ids) == 4 and len(set(ids)) == 4 and len({LANGS[x][2] for x in ids}) >= 2, "four languages")
        left = [{"tex": LANGS[x][0], "text": LANGS[x][1]} for x in ids]
        lines += [f"{i + 1}.\\ {LANGS[x][0]}" for i, x in enumerate(ids)] + [list_tex(CLASS_OPTS)]
        steps = [step(CLASS_KIND[LANGS[x][2]], LANGS[x][3], {"i": i + 1}) for i, x in enumerate(ids)]
        m = [LANGS[x][2] for x in ids]
        value, tex = match(left, CLASS_OPTS, m), match_tex(left, CLASS_OPTS, m)
    else:
        rules = [tuple(x) for x in d["rules"]]
        need(3 <= len(rules) <= 6 and len(set(rules)) == len(rules), "rules")
        lines += [grammar_tex(rules, False), list_tex(TYPE_OPTS)]
        types = [rule_type(l, r) for l, r in rules]
        steps = [step("flang.ruleType", rule_tex(l, r), {"t": t}) for (l, r), t in zip(rules, types)]
        value, tex = choice(TYPE_OPTS, min(types)), choice_tex(TYPE_OPTS, min(types))
    steps.append(result(tex))
    return arr(lines), value, steps


# ---------------------------------------------------------------- independent checks
def parse_trees(rules, w):
    """The number of parse trees of w (no epsilon-rules, no unit cycles) and the unique tree's leftmost forms."""
    memo = {}

    def count(x, i, j):
        if (x, i, j) not in memo:
            memo[x, i, j] = sum(seq(r, 0, i, j) for l, r in rules if l == x)
        return memo[x, i, j]

    def seq(r, p, i, j):
        if p == len(r):
            return 1 if i == j else 0
        c = r[p]
        if not is_nt(c):
            return seq(r, p + 1, i + 1, j) if i < j and w[i] == c else 0
        return sum(count(c, i, m) * seq(r, p + 1, m, j) for m in range(i + 1, j - (len(r) - p - 1) + 1))

    def tree(x, i, j):
        for k, (l, r) in enumerate(rules):
            if l == x and seq(r, 0, i, j):
                kids, a = [], i
                for p, c in enumerate(r):
                    if not is_nt(c):
                        a += 1
                        continue
                    m = next(m for m in range(a + 1, j + 1) if count(c, a, m) and seq(r, p + 1, m, j))
                    kids.append(tree(c, a, m))
                    a = m
                return (k, kids)
        raise AssertionError("no tree")

    n = count(rules[0][0], 0, len(w))
    if n != 1:
        return n, None
    form = [tree(rules[0][0], 0, len(w))]
    show = lambda f: "".join(s if isinstance(s, str) else rules[s[0]][0] for s in f)  # noqa: E731
    forms = [show(form)]
    while any(not isinstance(s, str) for s in form):
        i = next(k for k, s in enumerate(form) if not isinstance(s, str))
        k, kids = form[i]
        it = iter(kids)
        form = form[:i] + [next(it) if is_nt(c) else c for c in rules[k][1]] + form[i + 1:]
        forms.append(show(form))
    return 1, forms


def enumerate_cnf(rules, mx):
    out, seen, todo = set(), set(), ["S"]
    while todo:
        f = todo.pop()
        if f in seen or len(f) > mx:
            continue
        seen.add(f)
        i = next((k for k, c in enumerate(f) if is_nt(c)), None)
        if i is None:
            out.add(f)
            continue
        todo += [f[:i] + r + f[i + 1:] for l, r in rules if l == f[i]]
    return out


def chk(ex):
    d = ex["data"]
    kind = d["kind"]
    v = ex["answer"]["value"]
    f = v.get("form")
    if kind == "regexMatch":
        need(f["ks"] == [i for i, w in enumerate(d["words"]) if re.fullmatch(d["regex"], w)], "re.fullmatch")
    elif kind == "regexCount":
        need(v["value"] == sum(1 for w in all_words(d["len"], d["len"]) if re.fullmatch(d["regex"], w)),
             "count by re.fullmatch")
    elif kind in ("derivation", "derivationOrder"):
        n, forms = parse_trees(GRAMMARS[d["grammar"]], d["w"])
        need(n == 1, "one parse tree")
        if kind == "derivation":
            need(f["v"] == forms[d["k"]], "form after k steps")
        else:
            need([f["items"][i]["text"] for i in f["order"]] == forms, "forms in order")
    elif kind == "cfgMember":
        gen = enumerate_cnf([tuple(x) for x in d["rules"]], max(len(w) for w in d["words"]))
        need(f["ks"] == [i for i, w in enumerate(d["words"]) if w in gen], "enumeration")
    elif kind == "languageClass":
        for i, lid in enumerate(d["langs"]):
            _, text, cls, _, alpha, member, rx = LANGS[lid]
            need(f["map"][i] == cls and f["left"][i]["text"] == text, f"class of {lid}")
            if cls == 0:
                words = [""]
                for n in range(1, 9):
                    words += [w + c for w in words if len(w) == n - 1 for c in "ab"]
                need(all(bool(re.fullmatch(rx, w)) == member(w) for w in words), f"regular witness of {lid}")
            else:
                need(nerode_classes(lid) >= 5, f"Nerode signatures of {lid}")
    else:
        def by_text(l, r):
            if re.fullmatch(r"[STU]", l):
                return 3 if re.fullmatch(r"[ab][STU]?", r) else 2
            return 1 if len(l) <= len(r) else 0

        need(f["k"] == min(by_text(l, r) for l, r in d["rules"]), "type by a second classifier")
