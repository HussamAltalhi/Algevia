"""Checks of the lessons on automata, pushdown automata, Turing machines and formal languages.

Machines come from `given` as shown to the learner. Every check compares the machine or the pattern with an independent
description of its language, or takes another route than the text: transition maps are composed from the end of the word,
nondeterministic machines are searched run by run, languages are listed word by word. Standard library only.
"""
import itertools


def words(alphabet, longest, shortest=0):
    for n in range(shortest, longest + 1):
        for w in itertools.product(alphabet, repeat=n):
            yield "".join(w)


def blocks(w, order):
    """The lengths of the blocks when w has the form a…ab…b(c…c), else None."""
    counts = [w.count(c) for c in order]
    return counts if w == "".join(c * k for c, k in zip(order, counts)) else None


# ------------------------------------------------------------------ deterministic automata: {state: [on a, on b]}
def dfa_end(table, word, alphabet="ab", start="q0"):
    """The final state, by composing the maps of the symbols from the last one to the first."""
    follow = {s: s for s in table}
    for c in reversed(word):
        follow = {s: follow[table[s][alphabet.index(c)]] for s in table}
    return follow[start]


def number(state):
    return int(str(state)[1:])


def dfa_run(g, answer):
    return number(dfa_end(g["table"], g["word"])) == answer


def dfa_run_example(g, answer):
    meaning = all((dfa_end(g["table"], w) in g["accept"]) == w.endswith("ab") for w in words("ab", 8))
    return meaning and dfa_run(g, answer) and f"q{answer}" in g["accept"]


def dfa_prefixes(g, answer):
    hits = [i for i in range(1, len(g["word"]) + 1) if dfa_end(g["table"], g["word"][:i]) in g["accept"]]
    # what the machine is said to recognise: an even number of a and an even number of b
    meaning = all(
        (dfa_end(g["table"], w) in g["accept"]) == (w.count("a") % 2 == 0 and w.count("b") % 2 == 0) for w in words("ab", 8))
    return meaning and hits == [2, 4] and len(hits) == answer


def classes(member, alphabet, n):
    """Number of prefixes of length <= n that some continuation of length <= n tells apart (Myhill–Nerode)."""
    ends = list(words(alphabet, n))
    return len({tuple(member(u + v) for v in ends) for u in words(alphabet, n)})


def dfa_no_aa(g, answer):
    member = lambda w: g["forbidden"] not in w  # noqa: E731
    table = {"q0": ["q1", "q0"], "q1": ["q2", "q0"], "q2": ["q2", "q2"]}  # the table of the steps
    right = all((dfa_end(table, w) in ("q0", "q1")) == member(w) for w in words("ab", 9))
    return right and classes(member, "ab", 4) == answer == len(table)


def dfa_limit(g, answer):
    first = {}
    n = 0
    while (s := dfa_end(g["table"], "a" * n)) not in first:
        first[s] = n
        n += 1
    i, j = answer
    ok = lambda w: dfa_end(g["table"], w) in g["accept"]  # noqa: E731
    fooled = ok("a" * int(i) + "b" * int(i)) and ok("a" * int(j) + "b" * int(i))
    return [first[s], n] == [i, j] and fooled and all(ok("a" * k + "b" * k) for k in range(3))


def dfa_select(g, answer):
    good = [i for i, w in enumerate(g["words"]) if dfa_end(g["table"], w) in g["accept"]]
    return good == list(answer) and all(
        (dfa_end(g["table"], w) in g["accept"]) == (w.count("b") % 2 == 0) for w in words("ab", 8))


def dfa_count(g, answer):
    n = int(g["n"])
    listed = [w for w in words("ab", n, n) if dfa_end(g["table"], w) in g["accept"]]
    return len(listed) == answer == sum(1 for w in words("ab", n, n) if w.count("a") % 3 == 0)


LANGUAGES = {
    "anbn-to-3": ("ab", lambda w: bool(b := blocks(w, "ab")) and b[0] == b[1] <= 3),
    "a-count-mod-7": ("ab", lambda w: w.count("a") % 7 == 0),
    "contains-bab": ("ab", lambda w: "bab" in w),
    "anbn": ("ab", lambda w: bool(b := blocks(w, "ab")) and b[0] == b[1]),
    "anbm": ("ab", lambda w: blocks(w, "ab") is not None),
    "anbm-n-le-m": ("ab", lambda w: bool(b := blocks(w, "ab")) and b[0] <= b[1]),
    "anbm-n-lt-m": ("ab", lambda w: bool(b := blocks(w, "ab")) and b[0] < b[1]),
    "anbncn": ("abc", lambda w: bool(b := blocks(w, "abc")) and b[0] == b[1] == b[2]),
}


def grows(name):
    """A regular language has finitely many classes of prefixes; prefixes a^i are enough to see growth here."""
    alphabet, member = LANGUAGES[name]
    tails = [t for t in words(alphabet, 9 if alphabet == "ab" else 6)] + ["b" * i + "c" * i for i in range(20)] + ["b" * i for i in range(20)]
    count = lambda n: len({tuple(member("a" * i + t) for t in tails) for i in range(n)})  # noqa: E731
    return count(16) > count(12)


def no_dfa(g, answer):
    return [i for i, x in enumerate(g["options"]) if grows(x)] == [answer]


# ------------------------------------------------------------------ nondeterministic automata: [[from, symbol or "eps", to], …]
def nfa_ends(moves, word, start="q0"):
    """Every state in which a run that has read the whole word can stand: runs are followed one by one."""
    seen, todo, ends = set(), [(start, 0)], set()
    while todo:
        s, i = todo.pop()
        if (s, i) in seen:
            continue
        seen.add((s, i))
        if i == len(word):
            ends.add(s)
        for p, c, q in moves:
            if p == s and c == "eps":
                todo.append((q, i))
            elif p == s and i < len(word) and c == word[i]:
                todo.append((q, i + 1))
    return ends


def nfa_run(g, answer):
    meaning = all(("q2" in nfa_ends(g["moves"], w)) == (len(w) >= 2 and w[-2] == "a") for w in words("ab", 8))
    return meaning and g["accept"] == ["q2"] and sorted(map(number, nfa_ends(g["moves"], g["word"]))) == list(answer)


def nfa_eps(g, answer):
    def member(w):  # ba repeated, then only a
        while w.startswith("ba"):
            w = w[2:]
        return "b" not in w
    accept = set(g["accept"])
    meaning = all(bool(accept & nfa_ends(g["moves"], w)) == member(w) for w in words("ab", 9))
    return meaning and accept == {"q1"} and nfa_ends(g["moves"], "bab") == {"q3"} and sorted(map(number, nfa_ends(g["moves"], g["word"]))) == list(answer)


def reachable_subsets(moves, n=8):
    """The reachable states of the subset construction are the sets nfa_ends takes over all words (length <= n is enough here)."""
    return {frozenset(nfa_ends(moves, w)) for w in words("ab", n)}


def subset_example(g, answer):
    sets = reachable_subsets(g["moves"])
    return [len(sets), sum(1 for s in sets if s & set(g["accept"]))] == list(answer)


def subset_count(g, answer):
    return len(reachable_subsets(g["moves"])) == answer


def nfa_verdict(g, answer):
    accepted = bool(nfa_ends(g["moves"], g["word"]) & set(g["accept"]))
    return accepted and answer == 0


# ------------------------------------------------------------------ pushdown automata: [[from, symbol or "eps", top, to, push], …]
def pda_configs(moves, word, start="q0", limit=200):
    """All reachable configurations (state, position, stack), any applicable move allowed."""
    seen, todo = [], [("q0" if start is None else start, 0, "Z")]
    while todo:
        c = todo.pop(0)
        if c in seen:
            continue
        seen.append(c)
        if len(seen) > limit:
            raise RuntimeError("too many configurations")
        s, i, st = c
        for p, x, top, q, push in moves:
            if p != s or st[:1] != top:
                continue
            push = "" if push == "eps" else push
            if x == "eps":
                todo.append((q, i, push + st[1:]))
            elif i < len(word) and word[i] == x:
                todo.append((q, i + 1, push + st[1:]))
    return seen


def pda_final(moves, accept, word):
    """The convention of the lesson: all input is read and the machine has stopped (no move applies) in an accepting state."""
    def stopped(s, i, st):
        return not any(p == s and st[:1] == top and (x == "eps" or word[i:i + 1] == x) for p, x, top, _, _ in moves)
    return any(i == len(word) and s in accept and stopped(s, i, st) for s, i, st in pda_configs(moves, word))


def pda_empty(moves, word):
    return any(i == len(word) and st == "" for _, i, st in pda_configs(moves, word))


def pda_run(g, answer):
    meaning = all(pda_final(g["moves"], g["accept"], w) == (LANGUAGES["anbn"][1](w) and w != "") for w in words("ab", 8))
    return meaning and ["accepted" if pda_final(g["moves"], g["accept"], w) else "rejected" for w in g["words"]] == list(answer)


def pda_conventions(g, answer):
    n = int(g["n"])
    final = [w for w in words("ab", n) if pda_final(g["moves"], g["accept"], w)]
    empty = [w for w in words("ab", n) if pda_empty(g["moves"], w)]
    pairs = [(i, j) for i in range(n + 1) for j in range(1, i + 1) if i + j <= n]
    said = sorted(final) == sorted("a" * i + "b" * j for i, j in pairs) and sorted(empty) == sorted("a" * i + "b" * i for i, j in pairs if i == j)
    return said and [len(final), len(empty)] == list(answer)


def pda_stack(g, answer):
    c = pda_configs(g["moves"], g["word"])  # deterministic: one configuration per number of moves
    return c[int(g["k"])][2] == answer


# ------------------------------------------------------------------ Turing machines: {state: {symbol: [write, move, next]}}, "_" is the blank
def tm_run(table, word, halt, start="q0", limit=5000):
    """(state, head, tape without outer blanks, moves, halted); a missing entry stops the machine."""
    tape = {i: c for i, c in enumerate(word)}
    s, head, n = start, 0, 0
    while s not in halt and n < limit:
        entry = table[s].get(tape.get(head, "_"))
        if entry is None:
            break
        write, move, s = map(str, entry)  # 0 and 1 arrive as numbers
        tape[head] = write
        head += 1 if move == "R" else -1
        n += 1
    used = [i for i, c in tape.items() if c != "_"]
    text = "".join(tape.get(i, "_") for i in range(min(used), max(used) + 1)) if used else ""
    return s, head, text, n, n < limit


def adds_one(table):
    return all(int(tm_run(table, format(k, "b"), ["qh"])[2], 2) == k + 1 for k in range(200))


def tm_add_one(g, answer):
    w = str(g["word"])
    _, head, tape, n, halted = tm_run(g["table"], w, ["qh"])
    return halted and adds_one(g["table"]) and int(tape, 2) == int(w, 2) + 1 and [head, int(tape), n] == list(answer)


def tm_head(g, answer):
    return adds_one(g["table"]) and tm_run(g["table"], str(g["word"]), ["qh"])[1] == answer


def tm_three_blocks(g, answer):
    member = lambda w: bool(b := blocks(w, "abc")) and b[0] == b[1] == b[2]  # noqa: E731
    right = all((tm_run(g["table"], w, ["qa"])[0] == "qa") == member(w) for w in words("abc", 8))
    right = right and all(tm_run(g["table"], "a" * k + "b" * k + "c" * k, ["qa"])[0] == "qa" for k in range(8))
    s, _, tape, n, halted = tm_run(g["table"], g["word"], ["qa"])
    return right and halted and s == "qa" and [tape, n] == list(answer)


def tm_halts(g, answer):
    """The machine only moves right, so after the input it meets blanks only: the same state on a blank twice = no end."""
    out = []
    for w in g["options"]:
        s, head, seen, loop = "q0", 0, set(), False
        while s != "qh" and not loop:
            c = w.strip("[]")[head] if head < len(w.strip("[]")) else "_"
            if c == "_":
                loop = s in seen
                seen.add(s)
            _, move, s = g["table"][s][c]
            assert move == "R"
            head += 1
        out.append(loop)
    return [i for i, x in enumerate(out) if x] == [answer]


# ------------------------------------------------------------------ regular expressions as nested lists
def matched(r, n):
    """All words of length <= n of an expression: a symbol, "", ["|", …], [".", …] or ["*", r]."""
    if isinstance(r, str):
        return {r} if len(r) <= n else set()
    op, *parts = r
    if op == "|":
        return set().union(*(matched(p, n) for p in parts))
    if op == ".":
        out = {""}
        for p in parts:
            out = {u + v for u in out for v in matched(p, n) if len(u + v) <= n}
        return out
    base, out, new = matched(parts[0], n) - {""}, {""}, {""}
    while new:
        new = {u + v for u in new for v in base if len(u + v) <= n} - out
        out |= new
    return out


def regex_match(g, answer):
    lang = matched(g["r"], 8)
    meaning = lang == {w for w in words("ab", 8) if "aa" not in w}
    return meaning and [w for w in g["words"] if w in lang] == list(answer)


def regex_count(g, answer):
    n = int(g["n"])
    lang = matched(g["r"], n)
    return sum(1 for w in lang if len(w) == n) == answer


def regex_select(g, answer):
    lang = matched(g["r"], 6)
    return [i for i, w in enumerate(g["words"]) if ("" if w == "eps" else w) in lang] == list(answer)


def regex_tiles(g, answer):
    n = int(g["n"])
    # every a stands in a pair: the blocks of a have even length
    by_blocks = [w for w in words("ab", n, n) if all(len(b) % 2 == 0 for b in w.split("b"))]
    lang = {w for w in matched(g["r"], n) if len(w) == n}
    return set(by_blocks) == lang and len(lang) == answer


# ------------------------------------------------------------------ grammars: [[left, right], …], upper-case letters are nonterminals
def leftmost(rules, word, start):
    """Every leftmost derivation of the word (rules never shorten a form)."""
    done, todo = [], [[start]]
    while todo:
        d = todo.pop()
        form = d[-1]
        i = next((k for k, c in enumerate(form) if c.isupper()), None)
        if i is None:
            if form == word:
                done.append(d)
            continue
        if form[:i] != word[:i]:
            continue
        for left, right in rules:
            new = form[:i] + right + form[i + 1:]
            if left == form[i] and len(new) <= len(word):
                todo.append([*d, new])
    return done


def generated(rules, start, longest):
    """All words up to a length, by rewriting any occurrence of any left side (any type of grammar without shortening)."""
    seen, todo = {start}, [start]
    while todo:
        f = todo.pop()
        for left, right in rules:
            i = f.find(left)
            while i >= 0:
                new = f[:i] + right + f[i + len(left):]
                if len(new) <= longest and new not in seen:
                    seen.add(new)
                    todo.append(new)
                i = f.find(left, i + 1)
    return {f for f in seen if f == f.lower()}


def derivation(g, answer):
    d = leftmost(g["rules"], g["word"], "E")
    return len(d) == 1 and [d[0][5], len(d[0]) - 1] == list(answer)


def ambiguity(g, answer):
    rules = [["E", "E-E"], *(["E", str(n)] for n in g["numbers"])]
    word = "-".join(str(n) for n in g["numbers"])

    def values(lo, hi):  # the value of every tree over numbers[lo:hi]
        if hi - lo == 1:
            return [g["numbers"][lo]]
        return [x - y for m in range(lo + 1, hi) for x in values(lo, m) for y in values(m, hi)]
    return len(leftmost(rules, word, "E")) == 2 and sorted(values(0, len(g["numbers"]))) == list(answer)


def cyk(g, answer):
    language = generated(g["rules"], "S", 6)
    return ["generated" if w in language else "rejected" for w in g["words"]] == list(answer)


def rule_type(left, right):
    if len(left) == 1 and left.isupper():
        linear = (len(right) == 1 and right.islower()) or (len(right) == 2 and right[0].islower() and right[1].isupper())
        return 3 if linear else 2
    return 1 if len(left) <= len(right) else 0


def grammar_type_example(g, answer):
    second = [["S", "aT"], ["S", "a"], ["T", "aS"]]  # the grammar of the steps
    same = generated(g["rules"], "S", 9) == generated(second, "S", 9) == {"a" * k for k in range(1, 10, 2)}
    return same and [min(rule_type(*r) for r in g["rules"]), min(rule_type(*r) for r in second)] == list(answer)


def grammar_type(g, answer):
    return min(rule_type(*r) for r in g["rules"]) == answer


def form_after(g, answer):
    d = leftmost(g["rules"], g["word"], "S")
    return len(d) == 1 and d[0][int(g["k"])] == answer


def pumps(member, w, p):
    """Can some part vxy of w (|vxy| <= p, vy not empty) be left out and doubled inside the language?"""
    n = len(w)
    for i in range(n + 1):
        for m in range(i + 1, min(i + p, n) + 1):
            for j in range(i, m + 1):
                for k in range(j, m + 1):
                    v, x, y = w[i:j], w[j:k], w[k:m]
                    if v + y and all(member(w[:i] + v * t + x + y * t + w[m:]) for t in (0, 2)):
                        return True
    return False


def language_class(g, answer):
    out = []
    for i, name in enumerate(g["options"]):
        member = LANGUAGES[name][1]
        fails = name == "anbncn" and not any(pumps(member, "a" * p + "b" * p + "c" * p, p) for p in range(1, 6))
        if grows(name) and not fails:
            out.append(i)
    witness = {w for w in words("ab", 8) if LANGUAGES["anbm-n-le-m"][1](w) and w}
    # S -> aSb | Sb | b | ab  (the same language without the empty word)
    return generated([["S", "aSb"], ["S", "Sb"], ["S", "b"], ["S", "ab"]], "S", 8) == witness and out == [answer]


def pumping_lemma(g, answer):
    """For every p up to a bound and every split allowed by the lemma: which powers of y leave the language?"""
    word = lambda p: "a" * p + "b" * (p + 1)  # noqa: E731
    splits = lambda w, p: [(w[:s], w[s:e], w[e:]) for e in range(1, p + 1) for s in range(e)]  # noqa: E731

    def leaving(name, p):  # the powers i that leave the language in every split
        member = LANGUAGES[name][1]
        assert member(word(p)) and len(word(p)) >= p
        return [i for i in range(5) if all(not member(x + y * i + z) for x, y, z in splits(word(p), p))]
    count, power = answer
    refuted = all(leaving("anbm-n-lt-m", p)[:1] == [power] for p in range(1, 10))
    # the same method must not refute a regular language
    sound = all(leaving("anbm", p) == [] for p in range(1, 10))
    return refuted and sound and g["word"] == word(int(g["p"])) and len(splits(g["word"], int(g["p"]))) == count


CHECKS = {
    "ex-dfa-run": dfa_run_example,
    "ex-dfa-prefixes": dfa_prefixes,
    "ex-dfa-no-aa": dfa_no_aa,
    "ex-dfa-limit": dfa_limit,
    "chk-dfa-run": dfa_run,
    "chk-dfa-select": dfa_select,
    "chk-dfa-count": dfa_count,
    "chk-dfa-impossible": no_dfa,
    "ex-nfa-run": nfa_run,
    "ex-nfa-epsilon": nfa_eps,
    "ex-subset-construction": subset_example,
    "ex-pda-run": pda_run,
    "ex-pda-conventions": pda_conventions,
    "ex-tm-add-one": tm_add_one,
    "ex-tm-three-blocks": tm_three_blocks,
    "chk-nfa-one-run": nfa_verdict,
    "chk-subset-count": subset_count,
    "chk-pda-stack": pda_stack,
    "chk-tm-head": tm_head,
    "chk-tm-endless": tm_halts,
    "ex-regex-match": regex_match,
    "ex-regex-count": regex_count,
    "ex-derivation-leftmost": derivation,
    "ex-grammar-ambiguous": ambiguity,
    "ex-grammar-cyk": cyk,
    "ex-grammar-type": grammar_type_example,
    "ex-pumping-lemma": pumping_lemma,
    "chk-regex-select": regex_select,
    "chk-regex-count": regex_tiles,
    "chk-derivation-form": form_after,
    "chk-language-class": language_class,
    "chk-grammar-type": grammar_type,
}
