"""CS21 processes and threads: state transitions of the five-state model, fork() counting, thread interleavings,
races on a shared counter, and a process state table under a FIFO scheduler.

expect() rebuilds question, answer and steps from `data` (the transition table, multiplication per line, a
step-by-step run of the threads, every schedule in lexicographic order, a FIFO queue). chk() checks the stored
answer another way: a rule per state pair, a process-by-process simulation of the flattened program, the transitive
closure of happens-before, a memoised state-space search, and a replay that dispatches the oldest ready process."""
from functools import lru_cache
from math import comb

from ._sys import P, columns, grid, num_cell, numbered, stack, tok_cell
from .common import (code_tex, list_tex, match, match_tex, multi, multi_tex, need, opt, result, step, table,
                     table_tex, tt, value)

CID = "CS21"
KINDS = ["proc.admitted", "proc.dispatched", "proc.preempted", "proc.yields", "proc.blocks", "proc.wakes",
         "proc.exits", "proc.fork", "proc.loop", "proc.and", "proc.or", "proc.print", "proc.child", "proc.parent",
         "proc.exit", "proc.join", "proc.rules", "proc.possible", "proc.violates", "proc.serial", "proc.reach",
         "proc.all", "proc.event", "result"]
LEVEL = {"transitions": 1, "fork": 2, "interleave": 3, "race": 4, "stateTable": 5}

# ------------------------------------------------------------------ L1
STATES = ["New", "Ready", "Running", "Blocked", "Terminated"]
TRANS = [(0, 1), (1, 2), (2, 1), (2, 3), (3, 1), (2, 4), (3, 2), (1, 3)]
EVENTS = {"admit": (0, "admitted"), "dispatch": (1, "dispatched"), "timer_interrupt": (2, "preempted"),
          "preempt": (2, "preempted"), "yield()": (2, "yields"), "read()": (3, "blocks"), "sleep(5)": (3, "blocks"),
          "waitpid(child)": (3, "blocks"), "recv(socket)": (3, "blocks"), "io_done": (4, "wakes"),
          "sleep_over": (4, "wakes"), "data_arrived": (4, "wakes"), "exit(0)": (5, "exits"),
          "abort()": (5, "exits")}


def trans_opt(t):
    a, b = TRANS[t]
    return opt(rf"\mathrm{{{STATES[a]}}} \to \mathrm{{{STATES[b]}}}", f"{STATES[a]} → {STATES[b]}")


def expect_transitions(d):
    ev, right = d["events"], d["right"]
    need(len(ev) == 5 and len(set(ev)) == 5 and sorted(right) == list(range(8)), "five events, eight transitions")
    need(len({EVENTS[e][0] for e in ev}) >= 4, "at least four different transitions")
    left = [opt(tt(e), e) for e in ev]
    ropts = [trans_opt(t) for t in right]
    m = [right.index(EVENTS[e][0]) for e in ev]
    steps = [step(f"proc.{EVENTS[e][1]}", rf"{tt(e)}:\; {trans_opt(EVENTS[e][0])['tex']}") for e in ev]
    steps.append(result(match_tex(left, ropts, m)))
    return rf"{numbered(left)} \qquad {list_tex(ropts)}", match(left, ropts, m), steps


# where an event can happen and the state it leads to, by what the event does
CAN = {"admit": ("New", "Ready"), "dispatch": ("Ready", "Running")}
for _e in ("timer_interrupt", "preempt", "yield()"):
    CAN[_e] = ("Running", "Ready")
for _e in ("read()", "sleep(5)", "waitpid(child)", "recv(socket)"):
    CAN[_e] = ("Running", "Blocked")
for _e in ("io_done", "sleep_over", "data_arrived"):
    CAN[_e] = ("Blocked", "Ready")
for _e in ("exit(0)", "abort()"):
    CAN[_e] = ("Running", "Terminated")


def chk_transitions(ex):
    f = ex["answer"]["value"]["form"]
    for i, e in enumerate(ex["data"]["events"]):
        a, b = f["right"][f["map"][i]]["text"].split(" → ")
        need((a, b) == CAN[e], f"{e}: {a} → {b}")


# ------------------------------------------------------------------ L2
def simple_line(st):
    s = st["s"]
    if s == "fork":
        return "fork();"
    if s == "and":
        return "fork() && fork();"
    if s == "or":
        return "fork() || fork();"
    if s == "print":
        return 'printf("hi\\n");'
    need(s == "loop" and st["k"] in (2, 3), "loop of 2 or 3")
    return f"for (int i = 0; i < {st['k']}; i++) fork();"


def fork_code(prog):
    raw = []
    for st in prog:
        if st["s"] in ("child", "parent"):
            raw.append("if (fork() == 0) {" if st["s"] == "child" else "if (fork() > 0) {")
            raw += ["    " + simple_line(b) for b in st["body"]]
            if st.get("exit"):
                raw.append("    exit(0);")
            raw.append("}")
        else:
            raw.append(simple_line(st))
    return [f"{str(i + 1).rjust(2)}  {l}" for i, l in enumerate(raw)]


def expect_fork(d):
    prog, ask = d["prog"], d["ask"]
    steps, prints = [], []
    state = {"line": 1}

    def simple(st, n):
        line = state["line"]
        state["line"] += 1
        if st["s"] == "print":
            prints.append(n)
            steps.append(step("proc.print", f"{n}", {"line": line}))
            return n
        f = {"fork": 2, "and": 3, "or": 3}.get(st["s"]) or 2 ** st["k"]
        if st["s"] == "loop":
            steps.append(step("proc.loop", rf"{n} \cdot 2^{{{st['k']}}} = {n * f}", {"line": line, "k": st["k"]}))
        else:
            steps.append(step(f"proc.{st['s']}", rf"{n} \cdot {f} = {n * f}", {"line": line}))
        return n * f

    c = 1
    for st in prog:
        if st["s"] in ("child", "parent"):
            steps.append(step(f"proc.{st['s']}", f"{c} + {c} = {2 * c}", {"line": state["line"], "n": c}))
            state["line"] += 1
            m = c
            for b in st["body"]:
                need(b["s"] not in ("child", "parent"), "no nested blocks")
                m = simple(b, m)
            if st.get("exit"):
                steps.append(step("proc.exit", f"{c + m} - {m} = {c}", {"line": state["line"]}))
                state["line"] += 2
            else:
                steps.append(step("proc.join", f"{c} + {m} = {c + m}", {"line": state["line"]}))
                state["line"] += 1
                c += m
        else:
            c = simple(st, c)
    total = sum(prints)
    ans = total if ask == "prints" else c
    need(3 <= ans <= 48, "answer in range")
    need(ask == "prints" or not prints, "no prints when counting processes")
    steps.append(result(f"{' + '.join(map(str, prints))} = {total}" if ask == "prints" and len(prints) > 1
                        else f"{ans}"))
    return code_tex(fork_code(prog)), value(ans), steps


def fork_simulate(prog):
    """Every process separately: a process is a list of the statements still to run."""
    procs, prints = 1, 0

    def expand(stmts):
        out = []
        for st in stmts:
            if st["s"] == "loop":
                out += [{"s": "fork"}] * st["k"]
            else:
                out.append(st)
        return out

    fork = {"s": "fork"}
    todo = [expand(prog)]
    while todo:
        rest = todo.pop()
        while rest:
            st, rest = rest[0], rest[1:]
            s = st["s"]
            if s == "print":
                prints += 1
            elif s == "exit":
                break
            elif s == "fork":
                procs += 1
                todo.append(list(rest))
            elif s == "and":  # fork() && fork(): the child sees 0 and stops; the parent calls fork() again
                procs += 1
                todo.append(list(rest))
                rest = [fork] + rest
            elif s == "or":  # fork() || fork(): the parent sees > 0 and stops; the child calls fork() again
                procs += 1
                todo.append([fork] + rest)
            else:  # a block: fork, then the side that matches runs the body
                procs += 1
                body = expand(st["body"]) + ([{"s": "exit"}] if st.get("exit") else [])
                if s == "child":
                    todo.append(body + rest)
                else:
                    todo.append(list(rest))
                    rest = body + rest
    return procs, prints


def chk_fork(ex):
    procs, prints = fork_simulate(ex["data"]["prog"])
    need(ex["answer"]["value"]["value"] == (prints if ex["data"]["ask"] == "prints" else procs), "simulation")


# ------------------------------------------------------------------ L3
LET = "ABCDEFGH"
OPNAME = {"s1": "start(T1)", "s2": "start(T2)", "j1": "join(T1)", "j2": "join(T2)"}


def il_letters(d):
    mp = d["main"].count("p")
    return LET[:mp], LET[mp:mp + d["t1"]], LET[mp + d["t1"]:mp + d["t1"] + d["t2"]]


def il_columns(d):
    lm, l1, l2 = il_letters(d)
    k, main = 0, []
    for o in d["main"]:
        if o == "p":
            main.append(f'print("{lm[k]}")')
            k += 1
        else:
            main.append(OPNAME[o])
    return [("main", main), ("T1", [f'print("{c}")' for c in l1]), ("T2", [f'print("{c}")' for c in l2])]


def il_outputs(d):
    """Run main, T1 and T2 step by step; every choice of the next thread."""
    lm, l1, l2 = il_letters(d)
    main = d["main"]

    @lru_cache(maxsize=None)
    def go(pm, mk, p1, p2, s1, s2):
        res = set()
        if pm == len(main) and p1 == len(l1) and p2 == len(l2):
            return frozenset([""])
        if pm < len(main):
            o = main[pm]
            if o == "p":
                res |= {lm[mk] + s for s in go(pm + 1, mk + 1, p1, p2, s1, s2)}
            elif o == "s1":
                res |= go(pm + 1, mk, p1, p2, True, s2)
            elif o == "s2":
                res |= go(pm + 1, mk, p1, p2, s1, True)
            elif (p1 == len(l1)) if o == "j1" else (p2 == len(l2)):
                res |= go(pm + 1, mk, p1, p2, s1, s2)
        if s1 and p1 < len(l1):
            res |= {l1[p1] + s for s in go(pm, mk, p1 + 1, p2, s1, s2)}
        if s2 and p2 < len(l2):
            res |= {l2[p2] + s for s in go(pm, mk, p1, p2 + 1, s1, s2)}
        return frozenset(res)

    out = go(0, 0, 0, 0, False, False)
    return sorted(out)


def il_before(d):
    """Happens-before on every operation, transitively closed; the pairs of printed letters."""
    lm, l1, l2 = il_letters(d)
    labels, k = [], 0
    for o in d["main"]:
        labels.append(lm[k] if o == "p" else None)
        k += o == "p"
    main_ids = list(range(len(d["main"])))
    t1_ids = list(range(len(labels), len(labels) + len(l1)))
    labels += list(l1)
    t2_ids = list(range(len(labels), len(labels) + len(l2)))
    labels += list(l2)
    R = set()
    for ids in (main_ids, t1_ids, t2_ids):
        R |= {(ids[i - 1], ids[i]) for i in range(1, len(ids))}
    for i, o in enumerate(d["main"]):
        if o == "p":
            continue
        t = t1_ids if o[1] == "1" else t2_ids
        R.add((i, t[0]) if o[0] == "s" else (t[-1], i))
    changed = True
    while changed:
        new = {(a, d2) for a, b in R for c, d2 in R if b == c} - R
        changed = bool(new)
        R |= new
    return sorted((labels[a], labels[b]) for a, b in R if labels[a] and labels[b])


def cover(pairs):
    has = set(pairs)
    letters = {x for p in pairs for x in p}
    return sorted((a, b) for a, b in pairs if not any((a, c) in has and (c, b) in has for c in letters))


def prec(p):
    return rf"\mathtt{{{p[0]}}} \prec \mathtt{{{p[1]}}}"


def expect_interleave(d):
    main, options = d["main"], d["options"]
    need(1 <= d["t1"] <= 3 and 1 <= d["t2"] <= 3 and 4 <= len(main) <= 6, "sizes")
    need(sorted(o for o in main if o != "p") == ["j1", "j2", "s1", "s2"], "each thread started and joined once")
    need(main.index("s1") < main.index("j1") and main.index("s2") < main.index("j2"), "start before join")
    need(options == sorted(set(options)), "options sorted and distinct")
    ext = set(il_outputs(d))
    rules = cover(il_before(d))
    need(rules and len(ext) >= 2, "something to decide")
    opts = [opt(tt(o), o) for o in options]
    ks = [i for i, o in enumerate(options) if o in ext]
    need(ks and len(ks) < len(options), "some possible, some not")
    steps = [step("proc.rules", r",\; ".join(prec(r) for r in rules))]
    for i, o in enumerate(options):
        if o in ext:
            steps.append(step("proc.possible", tt(o), {"o": LET[i]}))
        else:
            bad = next(r for r in rules if o.index(r[0]) > o.index(r[1]))
            steps.append(step("proc.violates", prec(bad), {"o": LET[i]}))
    steps.append(result(multi_tex(opts, ks)))
    return stack([columns(il_columns(d)), list_tex(opts)]), multi(opts, ks), steps


def chk_interleave(ex):
    d = ex["data"]
    lm, l1, l2 = il_letters(d)
    letters = sorted(lm + l1 + l2)
    before = il_before(d)
    ok = [i for i, o in enumerate(d["options"])
          if sorted(o) == letters and all(o.index(a) < o.index(b) for a, b in before)]
    need(ex["answer"]["value"]["form"]["ks"] == ok, "happens-before closure")


# ------------------------------------------------------------------ L4
def apply(o, a, b):
    return a + b if o == "+" else a - b if o == "-" else a * b


def race_lines(t, ops):
    return [x for o, a in ops for x in (f"r{t} = x", f"r{t} = r{t} {o} {a}", f"x = r{t}")]


def run_schedule(x0, t1, t2, sched):
    x, r, pc, ops = x0, [0, 0], [0, 0], [t1, t2]
    for ch in sched:
        t = int(ch) - 1
        o, a = ops[t][pc[t] // 3]
        ph = pc[t] % 3
        if ph == 0:
            r[t] = x
        elif ph == 1:
            r[t] = apply(o, r[t], a)
        else:
            x = r[t]
        pc[t] += 1
    return x


def schedules(n1, n2):
    """Every interleaving, in lexicographic order ('1' < '2')."""
    if n1 == 0 and n2 == 0:
        yield ""
        return
    if n1:
        for s in schedules(n1 - 1, n2):
            yield "1" + s
    if n2:
        for s in schedules(n1, n2 - 1):
            yield "2" + s


def expect_race(d):
    x0, t1, t2, ask = d["x0"], d["t1"], d["t2"], d["ask"]
    n1, n2 = 3 * len(t1), 3 * len(t2)
    need(1 <= len(t1) <= 2 and 1 <= len(t2) <= 2 and len(t1) + len(t2) <= 3, "sizes")
    witness, count = {}, 0
    for s in schedules(n1, n2):
        count += 1
        witness.setdefault(run_schedule(x0, t1, t2, s), s)
    vals = sorted(witness)
    need(len(vals) >= 2 and count == comb(n1 + n2, n1), "a race")
    s12 = run_schedule(x0, t1, t2, "1" * n1 + "2" * n2)
    s21 = run_schedule(x0, t1, t2, "2" * n2 + "1" * n1)
    rows = [("T1", race_lines(1, t1)), ("T2", race_lines(2, t2))]
    q = rf"\mathtt{{x}} = {x0} \qquad {columns(rows)}"
    steps = [step("proc.serial", rf"T_{{1}} \to T_{{2}}\colon\ x = {s12},\quad T_{{2}} \to T_{{1}}\colon\ x = {s21}")]
    sched = lambda s: r"\,".join(s)  # noqa: E731
    all_step = step("proc.all", rf"\binom{{{n1 + n2}}}{{{n1}}} = {count}:\; x \in \{{{', '.join(map(str, vals))}\}}",
                    {"n": count})
    if ask == "set":
        options = d["options"]
        need(options == sorted(set(options)) and 2 <= len(options) <= 8, "options")
        opts = [opt(str(v), str(v)) for v in options]
        ks = [i for i, v in enumerate(options) if v in witness]
        need(len(ks) == len(vals) and len(ks) < len(options), "every value shown, some impossible")
        steps += [step("proc.reach", sched(witness[v]), {"v": v}) for v in vals]
        steps.append(all_step)
        steps.append(result(multi_tex(opts, ks)))
        return stack([q, list_tex(opts)]), multi(opts, ks), steps
    need("options" not in d, "no options")
    v = vals[0] if ask == "min" else vals[-1]
    steps += [step("proc.reach", sched(witness[v]), {"v": v}), all_step, result(rf"\{ask} = {v}")]
    return q, value(v), steps


def chk_race(ex):
    d = ex["data"]
    t1, t2 = d["t1"], d["t2"]

    @lru_cache(maxsize=None)
    def finals(i, j, x, r1, r2):
        out = set()
        if i == 3 * len(t1) and j == 3 * len(t2):
            out.add(x)
        for t, (pc, ops) in enumerate(((i, t1), (j, t2))):
            if pc == 3 * len(ops):
                continue
            o, a = ops[pc // 3]
            r = (r1, r2)[t]
            nx, nr = (x, x) if pc % 3 == 0 else (x, apply(o, r, a)) if pc % 3 == 1 else (r, r)
            out |= finals(i + 1, j, nx, nr, r2) if t == 0 else finals(i, j + 1, nx, r1, nr)
        return frozenset(out)

    fin = finals(0, 0, d["x0"], 0, 0)
    a = ex["answer"]["value"]
    if d["ask"] == "set":
        need(a["form"]["ks"] == [i for i, v in enumerate(d["options"]) if v in fin], "state-space search")
    else:
        need(a["value"] == (min(fin) if d["ask"] == "min" else max(fin)), "state-space search")


# ------------------------------------------------------------------ L5
SNAME = ["-", "Ready", "Running", "Blocked", "Terminated"]


def ev_text(e):
    k, n = e
    return {"create": f"create(P{n})", "timer": "timer", "io": f"io_request(P{n})", "done": f"io_done(P{n})",
            "exit": f"exit(P{n})"}[k]


def expect_state_table(d):
    n, events = d["n"], d["events"]
    need(3 <= n <= 4 and 8 <= len(events) <= 11, "sizes")
    st, disp, rq, run = [0] * (n + 1), [0] * (n + 1), [], 0
    steps = []

    def lst(xs):
        return ", ".join(P(x) for x in xs) if xs else r"\varnothing"

    for i, (e, k) in enumerate(events):
        if e == "create":
            need(st[k] == 0 and k == sum(1 for x in events[:i] if x[0] == "create") + 1, "created in order")
            st[k] = 1
            rq.append(k)
        elif e == "timer":
            need(run and rq, "timer with a running and a ready process")
            st[run] = 1
            rq.append(run)
            run = 0
        elif e in ("io", "exit"):
            need(run == k, "only the running process")
            st[k] = 3 if e == "io" else 4
            run = 0
        else:
            need(e == "done" and st[k] == 3, "io_done of a blocked process")
            st[k] = 1
            rq.append(k)
        if not run and rq:
            run = rq.pop(0)
            st[run] = 2
            disp[run] += 1
        blocked = [j for j in range(1, n + 1) if st[j] == 3]
        cpu = P(run) if run else r"\varnothing"
        snap = (rf"\mathrm{{Running}}{{:}}\ {cpu};\ \mathrm{{Ready}}{{:}}\ {lst(rq)};\ "
                rf"\mathrm{{Blocked}}{{:}}\ {lst(blocked)}")
        steps.append(step("proc.event", rf"{tt(ev_text((e, k)))} \Rightarrow {snap}", {"i": i + 1}))
    need(all(st[1:]), "every process created")
    cols = [r"\mathrm{state}", r"\mathrm{dispatches}"]
    rows = [P(i) for i in range(1, n + 1)]
    cells, text = [], []
    for k in range(1, n + 1):
        s = SNAME[st[k]]
        cells.append([tok_cell(s, ["Waiting"] if s == "Blocked" else None), num_cell(disp[k])])
        text += [s, str(disp[k])]
    tex = table_tex(cols, rows, cells, text)
    steps.append(result(tex))
    q = grid([rf"{i + 1}.\; {tt(ev_text(e))}" for i, e in enumerate(events)], 3)
    return q, table(cols, rows, cells), steps


def chk_state_table(ex):
    """Replay without a queue: each ready process keeps the time it became ready; the oldest is dispatched."""
    d = ex["data"]
    n = d["n"]
    st, since, disp, clock = ["-"] * (n + 1), [0] * (n + 1), [0] * (n + 1), 0
    for e, k in d["events"]:
        running = st.index("Running") if "Running" in st else None
        if e in ("create", "done") or e == "timer":
            who = running if e == "timer" else k
            need(who is not None, "someone to make ready")
            st[who], since[who], clock = "Ready", clock, clock + 1
        else:
            need(running == k, "the running process")
            st[k] = "Blocked" if e == "io" else "Terminated"
        if "Running" not in st:
            ready = [i for i in range(1, n + 1) if st[i] == "Ready"]
            if ready:
                b = min(ready, key=lambda i: since[i])
                st[b] = "Running"
                disp[b] += 1
    cells = ex["answer"]["value"]["form"]["cells"]
    for i in range(1, n + 1):
        s, c = cells[i - 1]
        need(s["a"]["v"] == st[i] and c["a"]["c"][0] == str(disp[i]), f"P{i}")


# ------------------------------------------------------------------
EXPECT = {"transitions": expect_transitions, "fork": expect_fork, "interleave": expect_interleave,
          "race": expect_race, "stateTable": expect_state_table}
CHK = {"transitions": chk_transitions, "fork": chk_fork, "interleave": chk_interleave, "race": chk_race,
       "stateTable": chk_state_table}
SUB = {"transitions": lambda d: "stateTransitions",
       "fork": lambda d: "forkPrints" if d["ask"] == "prints" else "forkProcesses",
       "interleave": lambda d: "threadInterleavings",
       "race": lambda d: {"set": "raceValues", "min": "raceMinimum", "max": "raceMaximum"}[d["ask"]],
       "stateTable": lambda d: "processStateTable"}


def expect(ex):
    d = ex["data"]
    need(LEVEL[d["kind"]] == ex["difficulty"], "level and kind agree")
    sub = SUB[d["kind"]](d)
    need(ex["subcategory"] == sub and ex["question"]["instructionKey"] == f"q.proc.{sub}", "subcategory and key")
    return EXPECT[d["kind"]](d)


def chk(ex):
    CHK[ex["data"]["kind"]](ex)
