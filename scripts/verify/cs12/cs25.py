"""CS25 automata II: NFA runs, epsilon-closures, the subset construction, deterministic pushdown automata and Turing
machines (alphabet {a, b}, some pushdown automata also c; states q0, q1, ...).

expect() re-runs every machine on `data` (subset simulation, breadth-first epsilon-closure, the subset construction
from {q0}, the deterministic pushdown run with epsilon-moves first, the Turing machine on a list tape) and rebuilds
the question, the answer and every step. The pushdown automata and Turing machines are transcribed here separately
(_thy_machines.py) from the engine's tables. chk() checks the answer by another route: a search over
(state, position) for NFAs, a DFA over all subsets, a reflexive-transitive closure for epsilon-moves, layer-by-layer
images for the subset construction, the language's own membership test and a search over all pushdown
configurations, and what each Turing machine computes plus a second simulator on a dictionary tape."""
from collections import deque

from .common import list_tex, multi, multi_tex, need, num, result, step, table, table_tex, tok, tok_tex
from ._thy_machines import PDAS, TMS, pda_member, tm_meaning

CID = "CS25"
KINDS = ["aut.start", "aut.read", "aut.final", "aut.eps", "aut.readEps", "aut.subset", "aut.newState", "aut.config",
         "aut.tm", "result"]
LEVEL = {"nfaStates": 1, "nfaAccept": 1, "epsClosure": 2, "epsRun": 2, "subsetTable": 3, "subsetCount": 3,
         "pdaAccept": 4, "pdaStack": 4, "tmConfig": 5, "tmHalt": 5}
SYMS = ["a", "b", "e"]
ACCEPT_OPTS = [{"tex": r"w \in L", "text": "w ∈ L"}, {"tex": r"w \notin L", "text": "w ∉ L"}]
CHOICE_LETTERS = "ABCDEF"


def q(i):
    return f"q_{{{i}}}"


def arr(lines):
    return r"\begin{array}{l}" + r" \\ ".join(lines) + r"\end{array}"


def sym_tex(c):
    return r"\varepsilon" if c in ("e", "") else rf"\mathtt{{{c}}}"


def word_tex(w):
    return rf"\mathtt{{{w}}}" if w else r"\varepsilon"


def set_tex(xs):
    return r"\{" + ",".join(q(i) for i in xs) + r"\}" if xs else r"\varnothing"


def set_tok(xs):
    return "{" + ",".join(f"q{i}" for i in xs) + "}" if xs else "{}"


def set_alts(xs):
    return [",".join(f"q{i}" for i in xs)] if xs else ["∅"]


def state_items(n):
    return [{"tex": q(i), "text": f"q{i}"} for i in range(n)]


def choice(options, k):
    return {"form": {"t": "choice", "options": options, "k": k}}


def choice_tex(options, k):
    return rf"\mathrm{{({CHOICE_LETTERS[k]})}}\; {options[k]['tex']}"


# ---------------------------------------------------------------- NFAs
def nfa_table(n, accept, trans):
    syms = SYMS if any(t[1] == "e" for t in trans) else SYMS[:2]

    def tgt(s, c):
        return [t[2] for t in trans if t[0] == s and t[1] == c]

    rows = [("\\to " if s == 0 else "") + q(s) + ("^{*}" if s in accept else "") + " & "
            + " & ".join(set_tex(tgt(s, c)) for c in syms) for s in range(n)]
    return (r"\begin{array}{c|" + "c" * len(syms) + "} & " + " & ".join(sym_tex(c) for c in syms)
            + r" \\ \hline " + r" \\ ".join(rows) + r"\end{array}")


def fsm_diagram(n, accept, trans):
    edges = []
    for s in range(n):
        for t in range(n):
            cs = [c for c in SYMS if [s, c, t] in trans]
            if cs:
                edges.append([s, t, ",".join("ε" if c == "e" else c for c in cs)])
    return {"kind": "fsm", "states": [f"q{i}" for i in range(n)], "start": 0, "accept": list(accept), "edges": edges}


def move(trans, xs, c):
    return sorted({t[2] for t in trans if t[1] == c and t[0] in xs})


def eps_bfs(trans, start):
    seen, qu, added = set(start), deque(start), []
    while qu:
        u = qu.popleft()
        for v in sorted(t[2] for t in trans if t[0] == u and t[1] == "e"):
            if v not in seen:
                seen.add(v)
                qu.append(v)
                added.append((u, v))
    return sorted(seen), added


def check_nfa(d, eps):
    n, trans = d["n"], d["trans"]
    need(all(0 <= a < n and 0 <= b < n and c in (SYMS if eps else SYMS[:2]) for a, c, b in trans), "transitions")
    key = [(a, SYMS.index(c), b) for a, c, b in trans]
    need(key == sorted(set(key)), "transitions sorted, no repeats")
    need(all(not (c == "e" and a == b) for a, c, b in trans), "no epsilon loop on a state")
    need(d["accept"] == sorted(set(d["accept"])) and 1 <= len(d["accept"]) < n, "accepting states")
    need(d["diagram"] == fsm_diagram(n, d["accept"], trans), "diagram equals the transitions")


# ---------------------------------------------------------------- pushdown automata
def pda_trans_tex(t):
    return rf"\delta({q(t[0])}, {sym_tex(t[1])}, \mathtt{{{t[2]}}}) = ({q(t[3])}, {word_tex(t[4])})"


def pda_lines(p):
    ts = [pda_trans_tex(t) for t in p["trans"]]
    rows = [" & ".join(ts[i:i + 2]) for i in range(0, len(ts), 2)]
    return [r"\begin{array}{ll}" + r" \\ ".join(rows) + r"\end{array}", f"F = {set_tex(p['accept'])}"]


def pda_diagram(p):
    edges = []
    for s in range(p["states"]):
        for t in range(p["states"]):
            ts = [x for x in p["trans"] if x[0] == s and x[3] == t]
            if not ts:
                continue
            full = "; ".join(f"{x[1] or 'ε'},{x[2]}/{x[4] or 'ε'}" for x in ts)
            short = ",".join(dict.fromkeys(x[1] or "ε" for x in ts))
            edges.append([s, t, full if len(full) <= 20 else short])
    return {"kind": "fsm", "states": [f"q{i}" for i in range(p["states"])], "start": 0, "accept": list(p["accept"]),
            "edges": edges}


def pda_run(p, w, limit=60):
    confs = [(0, 0, "Z")]
    for _ in range(limit):
        s, i, st = confs[-1]
        if not st:
            break
        top = st[0]
        t = next((x for x in p["trans"] if x[0] == s and x[1] == "" and x[2] == top), None)
        if t is None and i < len(w):
            t = next((x for x in p["trans"] if x[0] == s and x[1] == w[i] and x[2] == top), None)
        if t is None:
            break
        confs.append((t[3], i + (1 if t[1] else 0), t[4] + st[1:]))
    return confs


def conf_tex(w, c):
    return rf"({q(c[0])},\ {word_tex(w[c[1]:])},\ {word_tex(c[2])})"


# ---------------------------------------------------------------- Turing machines
def st_tex(s):
    return f"q_{{{s[1:]}}}"


def cell_tex(c):
    return r"\sqcup" if c == "_" else rf"\mathtt{{{c}}}"


def tm_trans_tex(t):
    return rf"\delta({st_tex(t[0])}, {cell_tex(t[1])}) = ({st_tex(t[2])}, {cell_tex(t[3])}, {t[4]})"


def tm_lines(m):
    ts = [tm_trans_tex(t) for t in m["trans"]]
    rows = [" & ".join(ts[i:i + 2]) for i in range(0, len(ts), 2)]
    return [r"\begin{array}{ll}" + r" \\ ".join(rows) + r"\end{array}"]


def tm_diagram(m):
    edges = []
    for a, s in enumerate(m["states"]):
        for b, t in enumerate(m["states"]):
            ts = [x for x in m["trans"] if x[0] == s and x[2] == t]
            if ts:
                edges.append([a, b, ",".join(f"{x[1]}/{x[3]}{x[4]}" for x in ts)])
    acc = [m["states"].index(h) for h in m["halt"] if h != "qr"]
    return {"kind": "fsm", "states": list(m["states"]), "start": 0, "accept": acc, "edges": edges}


def tm_run(m, w, limit=40):
    """Configurations (state, head, cells list, offset of cell 0)."""
    c = ("q0", 0, list(w) or ["_"], 0)
    out = [c]
    for _ in range(limit):
        s, head, tape, off = c
        if s in m["halt"]:
            break
        tape = list(tape)
        read = tape[head + off] if 0 <= head + off < len(tape) else "_"
        t = next((x for x in m["trans"] if x[0] == s and x[1] == read), None)
        if t is None:
            break
        tape[head + off] = t[3]
        head += 1 if t[4] == "R" else -1
        if head + off < 0:
            tape.insert(0, "_")
            off += 1
        if head + off >= len(tape):
            tape.append("_")
        c = (t[2], head, tape, off)
        out.append(c)
    return out


def tape_tok(c):
    return "".join(c[2]).strip("_")


def tm_conf_tex(c):
    s, head, tape, off = c
    nb = [i - off for i, x in enumerate(tape) if x != "_"]
    lo, hi = min([head] + nb), max([head] + nb)
    cells = []
    for pos in range(lo, hi + 1):
        x = tape[pos + off] if 0 <= pos + off < len(tape) else "_"
        t = cell_tex(x)
        cells.append(rf"\underline{{{t}}}" if pos == head else t)
    return rf"{st_tex(s)}:\ " + "".join(cells)


def num_cell(x):
    return {"a": num(x)}


def tok_cell(v, alts=None):
    return {"a": {"t": "tok", "v": v, "alts": alts} if alts else {"t": "tok", "v": v}}


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(ex["subcategory"] == kind and ex["difficulty"] == LEVEL[kind], "level")
    L = LEVEL[kind]
    lines, steps = [], []
    if L <= 3:
        check_nfa(d, L == 2)
        n, accept, trans = d["n"], d["accept"], d["trans"]
        lines.append(nfa_table(n, accept, trans))
        if kind in ("nfaStates", "nfaAccept"):
            w = d["w"]
            need(3 <= len(w) <= 5 and set(w) <= set("ab"), "word")
            lines.append(f"w = {word_tex(w)}")
            sets = [[0]]
            for c in w:
                sets.append(move(trans, sets[-1], c))
            steps.append(step("aut.start", rf"S_{{0}} = {set_tex([0])}"))
            for i, c in enumerate(w):
                steps.append(step("aut.read", rf"S_{{{i + 1}}} = \delta(S_{{{i}}}, {sym_tex(c)}) = {set_tex(sets[i + 1])}",
                                  {"i": i + 1, "c": c}))
            last = sets[-1]
            if kind == "nfaStates":
                need(last and len(last) < n, "a proper non-empty set")
                value, tex = multi(state_items(n), last), multi_tex(state_items(n), last)
                lines.append(list_tex(state_items(n)))
            else:
                inter = [s for s in last if s in accept]
                steps.append(step("aut.final", rf"S_{{{len(w)}}} \cap F = {set_tex(inter)}"))
                k = 0 if inter else 1
                value, tex = choice(ACCEPT_OPTS, k), choice_tex(ACCEPT_OPTS, k)
                lines.append(list_tex(ACCEPT_OPTS))
        elif kind == "epsClosure":
            frm = d["from"]
            lines.append(f"E({set_tex(frm)})")
            got, added = eps_bfs(trans, frm)
            steps = [step("aut.eps", rf"{q(u)} \xrightarrow{{\varepsilon}} {q(v)}") for u, v in added]
            value, tex = multi(state_items(n), got), multi_tex(state_items(n), got)
            lines.append(list_tex(state_items(n)))
        elif kind == "epsRun":
            w = d["w"]
            lines.append(f"w = {word_tex(w)}")
            cur = eps_bfs(trans, [0])[0]
            steps.append(step("aut.start", rf"S_{{0}} = E({set_tex([0])}) = {set_tex(cur)}"))
            for i, c in enumerate(w):
                mv = move(trans, cur, c)
                nx = eps_bfs(trans, mv)[0]
                steps.append(step("aut.readEps", rf"S_{{{i + 1}}} = E(\delta(S_{{{i}}}, {sym_tex(c)})) = "
                                  rf"E({set_tex(mv)}) = {set_tex(nx)}", {"i": i + 1, "c": c}))
                cur = nx
            value, tex = multi(state_items(n), cur), multi_tex(state_items(n), cur)
            lines.append(list_tex(state_items(n)))
        else:
            order_ = [[0]]
            i = 0
            while i < len(order_):
                for c in "ab":
                    t = move(trans, order_[i], c)
                    if t not in order_:
                        order_.append(t)
                i += 1
            if kind == "subsetTable":
                for xs in order_:
                    steps.append(step("aut.subset", rf"{set_tex(xs)}:\ \mathtt{{a}} \mapsto {set_tex(move(trans, xs, 'a'))},"
                                      rf"\ \mathtt{{b}} \mapsto {set_tex(move(trans, xs, 'b'))}"))
                tg = [[move(trans, xs, c) for c in "ab"] for xs in order_]
                cols, rows_ = [r"\mathtt{a}", r"\mathtt{b}"], [set_tex(xs) for xs in order_]
                cells = [[tok_cell(set_tok(ys), set_alts(ys)) for ys in row] for row in tg]
                text = [set_tok(ys) for row in tg for ys in row]
                value, tex = table(cols, rows_, cells), table_tex(cols, rows_, cells, text)
            else:
                steps = [step("aut.newState", set_tex(xs), {"i": i + 1}) for i, xs in enumerate(order_)]
                value, tex = {"value": len(order_)}, str(len(order_))
    elif L == 4:
        p = PDAS[d["machine"]]
        w = d["w"]
        need(d["diagram"] == pda_diagram(p), "diagram equals the machine")
        lines += pda_lines(p) + [f"w = {word_tex(w)}"]
        run = pda_run(p, w)
        if kind == "pdaAccept":
            steps = [step("aut.config", conf_tex(w, c), {"i": i}) for i, c in enumerate(run)]
            last = run[-1]
            k = 0 if last[1] == len(w) and last[0] in p["accept"] else 1
            value, tex = choice(ACCEPT_OPTS, k), choice_tex(ACCEPT_OPTS, k)
            lines.append(list_tex(ACCEPT_OPTS))
        else:
            k = d["k"]
            need(2 <= k < len(run), "k within the run")
            lines.append(f"k = {k}")
            steps = [step("aut.config", conf_tex(w, c), {"i": i}) for i, c in enumerate(run[:k + 1])]
            value, tex = tok(run[k][2]), tok_tex(run[k][2])
    else:
        m = TMS[d["machine"]]
        w = d["w"]
        need(d["diagram"] == tm_diagram(m), "diagram equals the machine")
        lines += tm_lines(m) + [f"w = {word_tex(w)}"]
        run = tm_run(m, w)
        need(run[-1][0] in m["halt"], "halts")
        upto = len(run) - 1
        if kind == "tmConfig":
            upto = d["k"]
            need(3 <= upto < len(run) - 1, "k before halting")
            lines.append(f"k = {upto}")
        steps = [step("aut.tm", tm_conf_tex(c), {"i": i}) for i, c in enumerate(run[:upto + 1])]
        c = run[upto]
        cols = ["q", "p", "T"] + (["n"] if kind == "tmHalt" else [])
        cells = [tok_cell(c[0], [f"q_{c[0][1:]}"]), num_cell(c[1]), tok_cell(tape_tok(c))]
        text = [c[0], str(c[1]), tape_tok(c)]
        if kind == "tmHalt":
            cells.append(num_cell(upto))
            text.append(str(upto))
        value, tex = table(cols, [], [cells]), table_tex(cols, [], [cells], text)
    steps.append(result(tex))
    return arr(lines), value, steps


# ---------------------------------------------------------------- independent checks
def nfa_search(trans, w, start):
    seen, out, stack = set(), set(), [(s, 0) for s in start]
    while stack:
        s, i = stack.pop()
        if (s, i) in seen:
            continue
        seen.add((s, i))
        if i == len(w):
            out.add(s)
        for a, c, b in trans:
            if a == s and (c == "e" or (i < len(w) and c == w[i])):
                stack.append((b, i if c == "e" else i + 1))
    return sorted(out)


def dfa_accepts(n, trans, accept, w):
    delta = {}
    for m in range(1 << n):
        xs = frozenset(i for i in range(n) if m >> i & 1)
        delta[xs] = {c: frozenset(t[2] for t in trans if t[1] == c and t[0] in xs) for c in "ab"}
    cur = frozenset([0])
    for c in w:
        cur = delta[cur][c]
    return bool(cur & set(accept))


def eps_closure_matrix(n, trans, frm):
    R = [[i == j for j in range(n)] for i in range(n)]
    for a, c, b in trans:
        if c == "e":
            R[a][b] = True
    for k in range(n):
        for i in range(n):
            for j in range(n):
                R[i][j] = R[i][j] or (R[i][k] and R[k][j])
    return [j for j in range(n) if any(R[i][j] for i in frm)]


def reachable_subsets(trans):
    allsets, layer = {(0,)}, [(0,)]
    while layer:
        nxt = []
        for xs in layer:
            for c in "ab":
                ys = tuple(sorted({t[2] for t in trans if t[1] == c and t[0] in xs}))
                if ys not in allsets:
                    allsets.add(ys)
                    nxt.append(ys)
        layer = nxt
    return allsets


def pda_search(p, w, k):
    cur = [(0, 0, "Z")]
    for _ in range(k):
        cur = [(t[3], i + (1 if t[1] else 0), t[4] + st[1:]) for s, i, st in cur for t in p["trans"]
               if st and t[0] == s and t[2] == st[0] and (t[1] == "" or (i < len(w) and w[i] == t[1]))]
    return cur


def tm_dict(m, w, k):
    tape = {i: c for i, c in enumerate(w)}
    s, head, n = "q0", 0, 0
    while n < k and s not in m["halt"]:
        t = next((x for x in m["trans"] if x[0] == s and x[1] == tape.get(head, "_")), None)
        if t is None:
            break
        if t[3] == "_":
            tape.pop(head, None)
        else:
            tape[head] = t[3]
        head += 1 if t[4] == "R" else -1
        s, n = t[2], n + 1
    if not tape:
        return s, head, "", n
    lo, hi = min(tape), max(tape)
    return s, head, "".join(tape.get(i, "_") for i in range(lo, hi + 1)), n


def asked(f):
    return [int(c["a"]["c"][0]) if c["a"]["t"] == "num" else c["a"]["v"] for row in f["cells"] for c in row if "a" in c]


def chk(ex):
    d = ex["data"]
    kind = d["kind"]
    v = ex["answer"]["value"]
    f = v.get("form")
    if kind in ("nfaStates", "epsRun"):
        need(f["ks"] == nfa_search(d["trans"], d["w"], [0]), "states by search over (state, position)")
    elif kind == "nfaAccept":
        acc = dfa_accepts(d["n"], d["trans"], d["accept"], d["w"])
        need(acc == bool(set(nfa_search(d["trans"], d["w"], [0])) & set(d["accept"])), "DFA run = search")
        need(f["k"] == (0 if acc else 1), "accepted by the subset DFA")
    elif kind == "epsClosure":
        need(f["ks"] == eps_closure_matrix(d["n"], d["trans"], d["from"]), "closure by matrix")
    elif kind == "subsetTable":
        reach = reachable_subsets(d["trans"])
        need(len(f["rows"]) == len(reach) and {set_tex(list(x)) for x in reach} == set(f["rows"]), "rows = reachable")
        for r, row in enumerate(f["cells"]):
            xs = next(list(x) for x in reach if set_tex(list(x)) == f["rows"][r])
            for c, cell in zip("ab", row):
                ys = sorted({t[2] for t in d["trans"] if t[1] == c and t[0] in xs})
                need(cell["a"]["v"] == set_tok(ys), "cell = union of moves")
    elif kind == "subsetCount":
        need(v["value"] == len(reachable_subsets(d["trans"])), "count by layers")
    elif kind == "pdaAccept":
        p, w = PDAS[d["machine"]], d["w"]
        mem = pda_member(d["machine"], w)
        found = any(any(c[1] == len(w) and c[0] in p["accept"] for c in pda_search(p, w, k)) for k in range(41))
        need(mem == found, "search agrees with the language")
        need(f["k"] == (0 if mem else 1), "membership")
    elif kind == "pdaStack":
        confs = pda_search(PDAS[d["machine"]], d["w"], d["k"])
        need(len(confs) == 1 and f["v"] == confs[0][2], "stack by search")
    elif kind == "tmConfig":
        m = TMS[d["machine"]]
        s, head, tape, n = tm_dict(m, d["w"], d["k"])
        need(n == d["k"] and s not in m["halt"] and asked(f) == [s, head, tape], "configuration by dict tape")
    else:
        m = TMS[d["machine"]]
        s, head, tape, n = tm_dict(m, d["w"], 100)
        need((s, tape) == tm_meaning(d["machine"], d["w"]), "what the machine computes")
        need(asked(f) == [s, head, tape, n], "halting configuration by dict tape")
