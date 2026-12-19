"""CS22 synchronisation and deadlock: semaphore traces, critical-section protocols (properties and step traces),
deadlock in resource-allocation graphs with single-instance resources, and the Banker's algorithm (Need, safety,
the lowest-numbered safe sequence, requests).

expect() rebuilds question, answer and steps from `data` (a non-negative semaphore with a FIFO queue, a line-by-line
run of the protocol, graph reduction, the safety algorithm taking the lowest-numbered process that can finish).
chk() checks the stored answer another way: a semaphore whose value counts waiting processes negatively, a second
interpreter that also checks mutual exclusion, cycles of the wait-for graph, and every order of the processes."""
from itertools import permutations

from ._sys import P, grid, num_cell, stack, tok_cell
from .common import (code_tex, letter, list_tex, multi, multi_tex, need, opt, order, order_tex, result, step,
                     table, table_tex, value)

CID = "CS22"
PROTOCOLS = ["alternation", "peterson", "tas", "cas", "tasArray"]
PROP_KEY = ["Me", "Progress", "Bounded"]
KINDS = (["sync.wait", "sync.block", "sync.signal", "sync.wake"]
         + [f"sync.{p}{k}" for p in PROTOCOLS for k in PROP_KEY]
         + ["sync.run", "sync.spin", "sync.pass", "sync.reduce", "sync.cycle", "sync.need", "sync.needAll",
            "sync.work", "sync.finish", "sync.stuck", "sync.reqNeed", "sync.reqAvail", "sync.pretend", "result"])
LEVEL = {"semaphore": [1], "properties": [2], "trace": [2], "rag": [3], "need": [4], "safe": [4],
         "sequence": [5], "request": [5]}


def R(i):
    return f"R_{{{i}}}"


def set_tex(xs):
    return r"\{" + ", ".join(xs) + r"\}" if xs else r"\varnothing"


def choice(options, k):
    return {"form": {"t": "choice", "options": options, "k": k}}


def choice_tex(options, k):
    return rf"{letter(k)}\; {options[k]['tex']}"


# ------------------------------------------------------------------ L1 semaphore
def queue_tex(q):
    return f"Q = [{', '.join(P(x) for x in q)}]" if q else r"Q = [\,]"


def op_tex(p, o):
    return rf"{P(p)}{{:}}\ \mathtt{{{'wait' if o == 'w' else 'signal'}}}(S)"


def expect_semaphore(d):
    s0, n, ops, ask = d["s0"], d["n"], d["ops"], d["ask"]
    need(0 <= s0 <= 2 and 3 <= n <= 4 and 6 <= len(ops) <= 9, "sizes")
    s, q, steps, blocks, wakes = s0, [], [], 0, 0
    for p, o in ops:
        need(1 <= p <= n and p not in q, "only processes that are not blocked act")
        if o == "w":
            if s > 0:
                steps.append(step("sync.wait", f"S = {s} - 1 = {s - 1}", {"p": p}))
                s -= 1
            else:
                q.append(p)
                blocks += 1
                steps.append(step("sync.block", rf"S = 0,\; {queue_tex(q)}", {"p": p}))
        elif q:
            w = q.pop(0)
            wakes += 1
            steps.append(step("sync.wake", rf"S = {s},\; {queue_tex(q)}", {"p": p, "q": w}))
        else:
            steps.append(step("sync.signal", f"S = {s} + 1 = {s + 1}", {"p": p}))
            s += 1
    need(blocks and wakes, "a process blocks and one is woken")
    head = [f"S = {s0}", grid([rf"{i + 1}.\; {op_tex(p, o)}" for i, (p, o) in enumerate(ops)], 3)]
    if ask == "value":
        steps.append(result(f"S = {s}"))
        return stack(head), value(s), steps
    opts = [opt(P(k), f"P{k}") for k in range(1, n + 1)]
    ks = sorted(k - 1 for k in q)
    need(0 < len(ks) < n, "some blocked, not all")
    head.append(list_tex(opts))
    steps.append(result(multi_tex(opts, ks)))
    return stack(head), multi(opts, ks), steps


def chk_semaphore(ex):
    d = ex["data"]
    v, q = d["s0"], []
    for p, o in d["ops"]:
        if o == "w":
            v -= 1
            if v < 0:
                q.append(p)
        else:
            v += 1
            if v <= 0:
                q.pop(0)
    a = ex["answer"]["value"]
    if d["ask"] == "value":
        need(a["value"] == max(v, 0), "negative-count semaphore value")
    else:
        need(a["form"]["ks"] == sorted(k - 1 for k in q), "negative-count semaphore queue")


# ------------------------------------------------------------------ L2 protocols
PROTOCOL_CODE = {
    "alternation": ["while (true) {", "    while (turn != i) ;", "    /* critical section */", "    turn = j;",
                    "    /* remainder section */", "}"],
    "peterson": ["while (true) {", "    flag[i] = true;", "    turn = j;", "    while (flag[j] && turn == j) ;",
                 "    /* critical section */", "    flag[i] = false;", "    /* remainder section */", "}"],
    "tas": ["while (true) {", "    while (test_and_set(&lock)) ;", "    /* critical section */", "    lock = false;",
            "    /* remainder section */", "}"],
    "cas": ["while (true) {", "    while (compare_and_swap(&lock, 0, 1) != 0) ;", "    /* critical section */",
            "    lock = 0;", "    /* remainder section */", "}"],
    "tasArray": ["while (true) {", "    waiting[i] = true;", "    key = true;", "    while (waiting[i] && key)",
                   "        key = test_and_set(&lock);", "    waiting[i] = false;", "    /* critical section */",
                   "    j = (i + 1) % n;", "    while ((j != i) && !waiting[j])", "        j = (j + 1) % n;",
                   "    if (j == i)", "        lock = false;", "    else", "        waiting[j] = false;",
                   "    /* remainder section */", "}"],
}
PROPS = [opt(r"\text{mutual exclusion}", "mutual exclusion"), opt(r"\text{progress}", "progress"),
         opt(r"\text{bounded waiting}", "bounded waiting")]
HOLDS = {"alternation": (1, 0, 1), "peterson": (1, 1, 1), "tas": (1, 1, 0), "cas": (1, 1, 0),
         "tasArray": (1, 1, 1)}


def expect_properties(d):
    p = d["protocol"]
    h = HOLDS[p]
    ks = [i for i in range(3) if h[i]]
    steps = [step(f"sync.{p}{PROP_KEY[i]}", rf"\mathrm{{({'ABC'[i]})}}\; {r'\checkmark' if h[i] else r'\times'}")
             for i in range(3)]
    steps.append(result(multi_tex(PROPS, ks)))
    return stack([code_tex(PROTOCOL_CODE[p]), list_tex(PROPS)]), multi(PROPS, ks), steps


# the textbook results by name (Silberschatz, Tanenbaum): which requirement each protocol fails
FAILS = {"alternation": {"progress"}, "peterson": set(), "tas": {"bounded waiting"},
         "cas": {"bounded waiting"}, "tasArray": set()}


def chk_properties(ex):
    f = ex["answer"]["value"]["form"]
    got = {f["options"][k]["text"] for k in f["ks"]}
    need(got == {"mutual exclusion", "progress", "bounded waiting"} - FAILS[ex["data"]["protocol"]], "textbook")


TRACE_CODE = {
    "peterson": ["flag[i] = true;", "turn = j;", "while (flag[j] && turn == j) ;", "critical_section();",
                 "flag[i] = false;", "remainder_section();"],
    "alternation": ["while (turn != i) ;", "critical_section();", "turn = j;", "remainder_section();"],
}


def js_bool(b):
    return "true" if b else "false"


def expect_trace(d):
    proto, turn, sched = d["protocol"], d["turn0"], d["sched"]
    need(8 <= len(sched) <= 12 and set(sched) == {0, 1} and turn in (0, 1), "sizes")
    pet = proto == "peterson"
    line, flag = [1, 1], [False, False]
    steps, spins, entries = [], 0, 0
    for idx, i in enumerate(sched):
        j, ln, k = 1 - i, line[i], "sync.run"
        if pet:
            if ln == 1:
                flag[i] = True
            elif ln == 2:
                turn = j
            elif ln == 5:
                flag[i] = False
            if ln == 3:
                if flag[j] and turn == j:
                    k, spins = "sync.spin", spins + 1
                else:
                    k, entries, line[i] = "sync.pass", entries + 1, 4
            else:
                line[i] = 1 if ln == 6 else ln + 1
        else:
            if ln == 3:
                turn = j
            if ln == 1:
                if turn != i:
                    k, spins = "sync.spin", spins + 1
                else:
                    k, entries, line[i] = "sync.pass", entries + 1, 2
            else:
                line[i] = 1 if ln == 4 else ln + 1
        flags = rf",\ \mathtt{{flag}} = (\mathtt{{{js_bool(flag[0])}}}, \mathtt{{{js_bool(flag[1])}}})" if pet else ""
        steps.append(step(k, rf"({line[0]}, {line[1]}),\ \mathtt{{turn}} = {turn}{flags}",
                          {"i": idx + 1, "p": i, "line": ln}))
    need(spins and entries, "a process spins and one enters")
    rows = [r"\mathrm{line}(P_{0})", r"\mathrm{line}(P_{1})", r"\mathtt{turn}"]
    cells = [[num_cell(line[0])], [num_cell(line[1])], [num_cell(turn)]]
    text = [str(line[0]), str(line[1]), str(turn)]
    if pet:
        for k in (0, 1):
            rows.append(rf"\mathtt{{flag[{k}]}}")
            cells.append([tok_cell(js_bool(flag[k]), ["1" if flag[k] else "0"])])
            text.append(js_bool(flag[k]))
    cols = [r"\mathrm{value}"]
    steps.append(result(table_tex(cols, rows, cells, text)))
    code = [f"{i + 1}  {l}" for i, l in enumerate(TRACE_CODE[proto])]
    q = stack([code_tex(code), rf"\mathtt{{turn}} = {d['turn0']};\quad \sigma = ({', '.join(P(x) for x in sched)})"])
    return q, table(cols, rows, cells), steps


def chk_trace(ex):
    """A second interpreter: each line as (guard, effect, next line); mutual exclusion checked after every step."""
    d = ex["data"]
    pet = d["protocol"] == "peterson"
    S = {"turn": d["turn0"], "flag": [False, False], "pc": [1, 1]}
    if pet:
        prog = {1: lambda i: (S["flag"].__setitem__(i, True), 2)[1],
                2: lambda i: (S.__setitem__("turn", 1 - i), 3)[1],
                3: lambda i: 3 if S["flag"][1 - i] and S["turn"] == 1 - i else 4,
                4: lambda i: 5,
                5: lambda i: (S["flag"].__setitem__(i, False), 6)[1],
                6: lambda i: 1}
        cs = 4
    else:
        prog = {1: lambda i: 2 if S["turn"] == i else 1, 2: lambda i: 3,
                3: lambda i: (S.__setitem__("turn", 1 - i), 4)[1], 4: lambda i: 1}
        cs = 2
    for i in d["sched"]:
        S["pc"][i] = prog[S["pc"][i]](i)
        need(not (S["pc"][0] == cs and S["pc"][1] == cs), "mutual exclusion")
    want = [S["pc"][0], S["pc"][1], S["turn"]] + ([js_bool(S["flag"][0]), js_bool(S["flag"][1])] if pet else [])
    got = []
    for row in ex["answer"]["value"]["form"]["cells"]:
        a = row[0]["a"]
        got.append(int(a["c"][0]) if a["t"] == "num" else a["v"])
    need(got == want, "second interpreter")


# ------------------------------------------------------------------ L3 resource-allocation graph
def expect_rag(d):
    n, m, hold, req = d["n"], d["m"], d["hold"], d["req"]
    need(3 <= n <= 5 and 3 <= m <= 5 and n + m <= 9 and len(hold) == m and len(req) == n, "sizes")
    need(all(-1 <= h < n for h in hold), "holders")
    need(all(rs == sorted(set(rs)) and all(hold[r] >= 0 and hold[r] != p for r in rs) for p, rs in enumerate(req)),
         "requests for resources held by another process")
    diagram = {"kind": "graph", "directed": True,
               "nodes": [f"P{i + 1}" for i in range(n)] + [f"R{r + 1}" for r in range(m)],
               "edges": [[p, n + r] for p, rs in enumerate(req) for r in rs]
               + [[n + r, h] for r, h in enumerate(hold) if h >= 0]}
    need(d["diagram"] == diagram, "diagram matches the edges")
    holder, done, steps = list(hold), [], []
    while True:
        p = next((i for i in range(n) if i not in done and all(holder[r] < 0 for r in req[i])), None)
        if p is None:
            break
        done.append(p)
        holder = [-1 if h == p else h for h in holder]
        steps.append(step("sync.reduce", rf"\mathrm{{free}} = {set_tex([R(r + 1) for r, h in enumerate(holder) if h < 0])}",
                          {"p": p + 1}))
    left = [i for i in range(n) if i not in done]
    if left:
        waits = dict.fromkeys(rf"{P(i + 1)} \to {P(holder[r] + 1)}" for i in left for r in req[i])
        steps.append(step("sync.cycle", r",\; ".join(waits)))
    opts = [opt(P(i + 1), f"P{i + 1}") for i in range(n)] + [opt(r"\varnothing", "none")]
    ks = left or [n]
    steps.append(result(multi_tex(opts, ks)))
    V = [P(i + 1) for i in range(n)] + [R(r + 1) for r in range(m)]
    q = stack([f"V = {set_tex(V)}",
               rf"E_{{\mathrm{{request}}}} = {set_tex([rf'{P(p + 1)} \to {R(r + 1)}' for p, rs in enumerate(req) for r in rs])}",
               rf"E_{{\mathrm{{assign}}}} = {set_tex([rf'{R(r + 1)} \to {P(h + 1)}' for r, h in enumerate(hold) if h >= 0])}",
               list_tex(opts)])
    return q, multi(opts, ks), steps


def chk_rag(ex):
    """Wait-for graph: Pi → Pj when Pi requests a resource Pj holds; the deadlocked processes lie on cycles, and no
    other process can reach a cycle (so 'deadlocked' and 'waits forever' agree)."""
    d = ex["data"]
    n, hold, req = d["n"], d["hold"], d["req"]
    adj = {i: {hold[r] for r in req[i]} for i in range(n)}

    def reach(i):
        seen, todo = set(), list(adj[i])
        while todo:
            x = todo.pop()
            if x not in seen:
                seen.add(x)
                todo += adj[x]
        return seen

    R_ = {i: reach(i) for i in range(n)}
    cyc = [i for i in range(n) if i in R_[i]]
    stuck = [i for i in range(n) if any(c == i or c in R_[i] for c in cyc)]
    need(cyc == stuck, "only processes on a cycle wait forever")
    need(ex["answer"]["value"]["form"]["ks"] == (cyc or [n]), "cycles of the wait-for graph")


# ------------------------------------------------------------------ L4/L5 Banker's algorithm
RES = ["A", "B", "C"]
SAFE = [opt(r"\text{safe}", "safe"), opt(r"\text{unsafe}", "unsafe")]
OUTCOME = [opt(r"\text{grant it now}", "grant it now"),
           opt(r"\text{error: it exceeds its Need}", "error: it exceeds its Need"),
           opt(r"\text{wait: it exceeds Available}", "wait: it exceeds Available"),
           opt(r"\text{wait: the new state would be unsafe}", "wait: the new state would be unsafe")]
SUB = {"need": "bankersNeed", "safe": "bankersSafety", "sequence": "bankersSequence", "request": "bankersRequest"}


def vec(v):
    return f"({', '.join(map(str, v))})"


def le(a, b):
    return all(x <= y for x, y in zip(a, b))


def add(a, b):
    return [x + y for x, y in zip(a, b)]


def sub(a, b):
    return [x - y for x, y in zip(a, b)]


def banker_table(alloc, mx, avail):
    row = lambda v: r"\;".join(map(str, v))  # noqa: E731
    rows = r" \\ ".join(f"{P(i)} & {row(a)} & {row(mx[i])}" for i, a in enumerate(alloc))
    h = r"\;".join(RES)
    return (rf"\begin{{array}}{{c|c|c}} & \mathrm{{Allocation}} & \mathrm{{Max}} \\ & {h} & {h} \\ \hline {rows}"
            rf"\end{{array}} \qquad \mathrm{{Available}} = {vec(avail)}")


def safety(alloc, nd, avail):
    work, done = list(avail), []
    steps = [step("sync.work", rf"\mathrm{{Work}} = {vec(work)}")]
    while True:
        i = next((k for k in range(len(nd)) if k not in done and le(nd[k], work)), None)
        if i is None:
            break
        nxt = add(work, alloc[i])
        steps.append(step("sync.finish", rf"{vec(nd[i])} \le {vec(work)} \Rightarrow \mathrm{{Work}} = {vec(work)} + "
                                         rf"{vec(alloc[i])} = {vec(nxt)}", {"p": i}))
        work = nxt
        done.append(i)
    left = [k for k in range(len(nd)) if k not in done]
    if left:
        steps.append(step("sync.stuck", r",\; ".join(rf"{P(k)}{{:}}\ {vec(nd[k])} \not\le {vec(work)}" for k in left)))
    return done, not left, steps


def need_all(nd):
    return r",\; ".join(rf"{P(i)}{{:}}\ {vec(v)}" for i, v in enumerate(nd))


def expect_banker(d):
    alloc, mx, avail, ask = d["alloc"], d["max"], d["avail"], d["ask"]
    need(len(alloc) == len(mx) == 5 and all(len(r) == 3 for r in alloc + mx) and len(avail) == 3, "5 × 3")
    nd = [sub(m, a) for m, a in zip(mx, alloc)]
    need(all(0 <= x <= 9 for r in alloc + mx for x in r) and all(x >= 0 for r in nd for x in r), "ranges")
    need(all(any(r) for r in alloc) and all(any(r) for r in nd), "every process holds and needs something")
    need(("req" in d) == (ask == "request"), "a request only when asked")
    head = [banker_table(alloc, mx, avail)]
    seq, safe, ssteps = safety(alloc, nd, avail)
    if ask == "need":
        rows = [P(i) for i in range(5)]
        cells = [[num_cell(x) for x in r] for r in nd]
        text = [str(x) for r in nd for x in r]
        steps = [step("sync.need", f"{vec(mx[i])} - {vec(alloc[i])} = {vec(v)}", {"p": i}) for i, v in enumerate(nd)]
        steps.append(result(table_tex(RES, rows, cells, text)))
        return stack(head), table(RES, rows, cells), steps
    if ask == "safe":
        k = 0 if safe else 1
        head.append(list_tex(SAFE))
        return stack(head), choice(SAFE, k), [step("sync.needAll", need_all(nd))] + ssteps + [
            result(choice_tex(SAFE, k))]
    if ask == "sequence":
        need(safe and seq != list(range(5)), "safe, not in the shown order")
        items = [opt(P(i), f"P{i}") for i in range(5)]
        head.append(list_tex(items))
        return stack(head), order(items, seq), [step("sync.needAll", need_all(nd))] + ssteps + [
            result(order_tex(items, seq))]
    need(safe, "safe before the request")
    p, v = d["req"]
    need(0 <= p < 5 and len(v) == 3 and any(v) and all(x >= 0 for x in v), "request")
    out = 1 if not le(v, nd[p]) else 2 if not le(v, avail) else None
    steps = [step("sync.needAll", need_all(nd)),
             step("sync.reqNeed", rf"{vec(v)} {r'\not\le' if out == 1 else r'\le'} {vec(nd[p])}", {"p": p})]
    if out != 1:
        steps.append(step("sync.reqAvail", rf"{vec(v)} {r'\not\le' if out == 2 else r'\le'} {vec(avail)}"))
    if out is None:
        a2 = [add(a, v) if i == p else a for i, a in enumerate(alloc)]
        n2 = [sub(a, v) if i == p else a for i, a in enumerate(nd)]
        av2 = sub(avail, v)
        steps.append(step("sync.pretend", rf"\mathrm{{Available}} = {vec(av2)},\ \mathrm{{Allocation}}_{{{p}}} = "
                                          rf"{vec(a2[p])},\ \mathrm{{Need}}_{{{p}}} = {vec(n2[p])}", {"p": p}))
        _, safe2, s2 = safety(a2, n2, av2)
        steps += s2
        out = 0 if safe2 else 3
    steps.append(result(choice_tex(OUTCOME, out)))
    head += [rf"\mathrm{{Request}}_{{{p}}} = {vec(v)}", list_tex(OUTCOME)]
    return stack(head), choice(OUTCOME, out), steps


def safe_orders(alloc, nd, avail):
    """Every order of the processes in which each one can finish in turn."""
    out = []
    for perm in permutations(range(len(alloc))):
        work, ok = list(avail), True
        for i in perm:
            if not le(nd[i], work):
                ok = False
                break
            work = add(work, alloc[i])
        if ok:
            out.append(list(perm))
    return out


def chk_banker(ex):
    d = ex["data"]
    alloc, mx, avail, ask = d["alloc"], d["max"], d["avail"], d["ask"]
    f = ex["answer"]["value"]["form"]
    if ask == "need":
        for i, row in enumerate(f["cells"]):
            for k, c in enumerate(row):
                need(alloc[i][k] + int(c["a"]["c"][0]) == mx[i][k], "Allocation + Need = Max")
        return
    nd = [sub(m, a) for m, a in zip(mx, alloc)]
    orders = safe_orders(alloc, nd, avail)
    if ask == "safe":
        need(f["k"] == (0 if orders else 1), "every order tried")
    elif ask == "sequence":
        need(orders and f["order"] == min(orders), "smallest safe order")
    else:
        p, v = d["req"]
        if any(x > y for x, y in zip(v, nd[p])):
            want = 1
        elif any(x > y for x, y in zip(v, avail)):
            want = 2
        else:
            a2 = [add(a, v) if i == p else a for i, a in enumerate(alloc)]
            n2 = [sub(a, v) if i == p else a for i, a in enumerate(nd)]
            want = 0 if safe_orders(a2, n2, sub(avail, v)) else 3
        need(orders and f["k"] == want, "request outcome")


# ------------------------------------------------------------------
def sub_of(d):
    k = d["kind"]
    if k == "semaphore":
        return "semaphoreValue" if d["ask"] == "value" else "semaphoreBlocked"
    if k == "properties":
        return "criticalSection"
    if k == "trace":
        return "protocolTrace"
    if k == "rag":
        return "deadlockDetection"
    return SUB[d["ask"]]


def expect(ex):
    d = ex["data"]
    lv = LEVEL[d["ask"] if d["kind"] == "banker" else d["kind"]]
    need(ex["difficulty"] in lv, "level and kind agree")
    sub_ = sub_of(d)
    need(ex["subcategory"] == sub_ and ex["question"]["instructionKey"] == f"q.sync.{sub_}", "subcategory and key")
    k = d["kind"]
    if k == "semaphore":
        return expect_semaphore(d)
    if k == "properties":
        return expect_properties(d)
    if k == "trace":
        return expect_trace(d)
    if k == "rag":
        return expect_rag(d)
    return expect_banker(d)


def chk(ex):
    {"semaphore": chk_semaphore, "properties": chk_properties, "trace": chk_trace, "rag": chk_rag,
     "banker": chk_banker}[ex["data"]["kind"]](ex)
