"""Lessons on operating systems and cryptographic mathematics: schedules, page replacement, forks, interleavings,
protocols, deadlock and the banker's algorithm are simulated or enumerated here, without using the text's own steps.
"""
from itertools import permutations


def ints(v):
    return [ints(x) for x in v] if isinstance(v, list) else int(v)


# ------------------------------------------------------------------ CPU scheduling: one time unit after the other
def timeline(kind, procs, q=None, interrupted_first=False):
    """The process that runs in each time unit (None = idle)."""
    rest = [b for _, b in procs]
    queue, line, cur, used, t = [], [], None, 0, 0
    while any(rest):
        new = [i for i, (a, _) in enumerate(procs) if a == t]
        over = kind == "rr" and cur is not None and rest[cur] > 0 and used == q
        back = [cur] if over else []
        queue += back + new if interrupted_first else new + back
        if over or (cur is not None and rest[cur] == 0):
            cur = None
        if kind == "rr":
            if cur is None and queue:
                cur, used = queue.pop(0), 0
        elif cur is None or kind == "srtf":
            present = [i for i, (a, _) in enumerate(procs) if a <= t and rest[i]]
            size = {"fcfs": lambda i: 0, "sjf": lambda i: procs[i][1], "srtf": lambda i: rest[i]}[kind]
            cur = min(present, key=lambda i: (size(i), procs[i][0], i), default=None)
        line.append(cur)
        if cur is not None:
            rest[cur] -= 1
            used += 1
        t += 1
    return line


def waits(line, procs):
    """Counted unit by unit: arrived, not finished, not running."""
    out = []
    for i, (a, _) in enumerate(procs):
        end = max(t for t, p in enumerate(line) if p == i)
        out.append(sum(1 for t in range(a, end) if line[t] != i))
    return out


def with_total(w):
    return [*w, sum(w)]


def fcfs_convoy(g, answer):
    procs = ints(g["procs"])
    back = procs[::-1]
    return answer == with_total(waits(timeline("fcfs", procs), procs)) + [sum(waits(timeline("fcfs", back), back))]


def fcfs_idle(g, answer):
    procs = ints(g["procs"])
    return answer == with_total(waits(timeline("fcfs", procs), procs))


def sjf(g, answer):
    procs = ints(g["procs"])
    return answer == with_total(waits(timeline("sjf", procs), procs)) + [sum(waits(timeline("fcfs", procs), procs))]


def srtf(g, answer):
    procs = ints(g["procs"])
    return answer == with_total(waits(timeline("srtf", procs), procs))


def round_robin(g, answer):
    procs, q = ints(g["procs"]), int(g["q"])
    other = sum(waits(timeline("rr", procs, q, interrupted_first=True), procs))
    return answer == with_total(waits(timeline("rr", procs, q), procs)) + [other]


def huge_slice(g, answer):
    procs = ints(g["procs"])
    rr = timeline("rr", procs, int(g["q"]))
    same = [i for i, k in enumerate(("fcfs", "sjf", "srtf")) if timeline(k, procs) == rr]
    return same == [answer]


# ------------------------------------------------------------------ page replacement: the victim from the whole history
def fault_count(strategy, refs, k):
    """Returns (page faults, victims). The set in memory is recomputed from the past (or the future) at every step."""
    memory, faults, victims = set(), 0, []
    loaded = {}
    for t, page in enumerate(refs):
        if page not in memory:
            faults += 1
            if len(memory) == k:
                if strategy == "fifo":
                    out = min(memory, key=lambda x: loaded[x])
                else:
                    out = min(memory, key=lambda x: max(i for i in range(t) if refs[i] == x))
                memory.remove(out)
                victims.append(out)
            memory.add(page)
            loaded[page] = t
    return faults, victims


def fewest_faults(refs, k):
    """The minimum over every possible choice of the victim."""
    states = {frozenset(): 0}
    for page in refs:
        after = {}
        for held, cost in states.items():
            if page in held:
                choices = [(held, cost)]
            elif len(held) < k:
                choices = [(held | {page}, cost + 1)]
            else:
                choices = [((held - {x}) | {page}, cost + 1) for x in held]
            for h, c in choices:
                after[h] = min(c, after.get(h, c))
        states = after
    return min(states.values())


def lru_more_frames(g, answer):
    """Every sequence of up to 9 accesses (up to renaming the pages) with the stated number of faults."""
    k, want, more = int(g["k"]), int(g["faults"]), int(g["more"])
    seen = set()

    def grow(refs):
        if refs and fault_count("lru", refs, k)[0] == want:
            seen.add(fault_count("lru", refs, more)[0])
        if len(refs) < 9:
            for x in range(max(refs, default=-1) + 2):
                if not refs or x != refs[-1]:
                    grow([*refs, x])

    grow([])
    truth = 2 if max(seen) > want else 1 if want in seen else 0
    return min(seen) < want and answer == truth


# ------------------------------------------------------------------ processes and threads
def play(events):
    """The states and the number of turns; the ready process that has been ready longest runs next."""
    state, since, turns = {}, {}, {}
    for t, event in enumerate(events):
        name, _, p = event.partition(" ")
        running = next((q for q in state if state[q] == "Running"), None)
        if name == "create":
            state[p], turns[p] = "Ready", 0
        elif name == "timer":
            p, state[running] = running, "Ready"
        else:
            assert state[p] == {"io_request": "Running", "io_done": "Blocked", "exit": "Running"}[name], event
            state[p] = {"io_request": "Blocked", "io_done": "Ready", "exit": "Terminated"}[name]
        since[p] = t
        ready = [q for q in state if state[q] == "Ready"]
        if ready and "Running" not in state.values():
            q = min(ready, key=lambda r: since[r])
            state[q] = "Running"
            turns[q] += 1
    return state, turns


def final_states(g, answer):
    state, turns = play(g["events"])
    return answer == [x for p in sorted(state) for x in (state[p], turns[p])]


def after_io(g, answer):
    state, _ = play(g["events"])
    return state["1"] == "Running" and g["options"][int(answer)] == state["2"]


def forks(program):
    """Every process walks through the program by itself; returns (processes, prints per line)."""
    todo, processes, prints = [0], 1, [0] * len(program)
    while todo:
        at = todo.pop()
        while at < len(program):
            line = program[at]
            at += 1
            if line == "print":
                prints[at - 1] += 1
            elif line == "exit":
                break
            elif line.startswith("fork"):
                processes += 1
                todo.append(at)  # the child goes on here; the parent jumps over a block for the child
                if line == "fork if child":
                    at = program.index("end", at) + 1
    return processes, prints


def fork_prints(g, answer):
    per_line = [n for n, line in zip(forks(g["program"])[1], g["program"]) if line == "print"]
    return answer == with_total(per_line)


def workers(g, answer):
    rounds = int(g["rounds"])
    return answer == [forks(["fork if child", *end, "end"] * rounds)[0] for end in (["exit"], [])]


def outputs(threads):
    """All outputs of threads that start, join and print, by trying every next step."""
    out = set()

    def go(at, started, text):
        if all(at[t] == len(threads[t]) for t in threads):
            out.add(text)
        for t in threads:
            if t not in started or at[t] == len(threads[t]):
                continue
            name, x = threads[t][at[t]].split()
            if name == "join" and at["T" + x] < len(threads["T" + x]):
                continue
            go({**at, t: at[t] + 1}, started | {"T" + x} if name == "start" else started, text + x if name == "print" else text)

    go({t: 0 for t in threads}, frozenset({"main"}), "")
    return sorted(out)


def thread_output(g, answer):
    found = outputs({t: g[t] for t in ("main", "T1", "T2")})
    return answer == [len(found), *found]


def impossible_output(g, answer):
    found = outputs({t: g[t] for t in ("main", "T1")})
    return [i for i, o in enumerate(g["options"]) if o not in found] == [answer]


def race(x, first, second):
    """Final values of x; first and second are lists of functions, each done as load, calculate, store."""
    found = set()

    def go(i, j, x, r, s):
        if i == 3 * len(first) and j == 3 * len(second):
            found.add(x)
        if i < 3 * len(first):
            go(i + 1, j, r if i % 3 == 2 else x, x if i % 3 == 0 else first[i // 3](r) if i % 3 == 1 else r, s)
        if j < 3 * len(second):
            go(i, j + 1, s if j % 3 == 2 else x, r, x if j % 3 == 0 else second[j // 3](s) if j % 3 == 1 else s)

    go(0, 0, x, None, None)
    return sorted(found)


def race_extremes(g, answer):
    n = int(g["times"])
    found = race(int(g["x"]), [lambda v: v + 1] * n, [lambda v: v + 1] * n)
    x, reg, at = int(g["x"]), {}, {1: 0, 2: 0}
    for t in ints(g["order"]):  # the order shown in the text reaches the smallest value
        if at[t] % 3 == 0:
            reg[t] = x
        elif at[t] % 3 == 1:
            reg[t] += 1
        else:
            x = reg[t]
        at[t] += 1
    return answer == [found[0], found[-1]] and x == found[0] and set(at.values()) == {3 * n}


def race_values(g, answer):
    found = race(int(g["x"]), [lambda v: v * int(g["factor"])], [lambda v: v + int(g["plus"])])
    return answer == {"t": "set", "items": [{"t": "num", "d": 1, "c": [v, 0, 0, 0]} for v in found]}


# ------------------------------------------------------------------ semaphores and protocols
def semaphore(s, ops):
    """Counted with a value that may go below 0: its amount is then the number of waiting processes."""
    value, waiting = s, []
    for op in ops:
        p, name = op.split()
        assert p not in waiting, "a blocked process does nothing"
        if name == "wait":
            value -= 1
            if value < 0:
                waiting.append(p)
        else:
            value += 1
            if value <= 0:
                waiting.pop(0)
    assert len(waiting) == max(0, -value)
    return [max(0, value), *map(int, waiting)]


def protocol(lines, start):
    """lines: line -> function(i, shared) giving the next line. Returns step(state, i); state = (lines, shared)."""

    def step(state, i):
        at, shared = list(state[0]), dict(state[1])
        at[i] = lines[at[i]](i, shared)
        return tuple(at), tuple(sorted(shared.items()))

    return step, ((1, 1), tuple(sorted(start.items())))


def put(shared, **new):
    shared.update(new)
    return True


NAIVE = protocol({
    1: lambda i, s: 1 if s["locked"] else 2,
    2: lambda i, s: put(s, locked=True) and 3,
    3: lambda i, s: 4,
    4: lambda i, s: put(s, locked=False) and 1,
}, {"locked": False})
ATOMIC = protocol({
    1: lambda i, s: 1 if s["locked"] else put(s, locked=True) and 3,
    3: lambda i, s: 4,
    4: lambda i, s: put(s, locked=False) and 1,
}, {"locked": False})
PETERSON = protocol({
    1: lambda i, s: put(s, **{f"flag{i}": True}) and 2,
    2: lambda i, s: put(s, turn=1 - i) and 3,
    3: lambda i, s: 3 if s[f"flag{1 - i}"] and s["turn"] == 1 - i else 4,
    4: lambda i, s: 5,
    5: lambda i, s: put(s, **{f"flag{i}": False}) and 6,
    6: lambda i, s: 1,
}, {"flag0": False, "flag1": False, "turn": 0})


def both_inside(p, line):
    """Can both processes stand at the critical section? Every reachable state is visited."""
    step, start = p
    seen, todo = {start}, [start]
    while todo:
        state = todo.pop()
        for i in (0, 1):
            nxt = step(state, i)
            if nxt not in seen:
                seen.add(nxt)
                todo.append(nxt)
    return any(at == (line, line) for at, _ in seen)


def run_schedule(p, schedule):
    step, state = p
    for i in schedule:
        state = step(state, i)
    return state[0], dict(state[1])


def naive_lock(g, answer):
    at, _ = run_schedule(NAIVE, ints(g["schedule"]))
    return answer == list(at) and both_inside(NAIVE, 3) and not both_inside(ATOMIC, 3)


def peterson(g, answer):
    at, shared = run_schedule(PETERSON, ints(g["schedule"]))
    return answer == [*at, shared["turn"]] and not both_inside(PETERSON, 4)


# ------------------------------------------------------------------ deadlock and the banker's algorithm
def finishing_orders(free, holds, asks):
    """All orders in which every process obtains what it asks for and then returns everything."""
    n = len(holds)
    out = []
    for order in permutations(range(n)):
        now, ok = list(free), True
        for p in order:
            if any(a > f for a, f in zip(asks[p], now)):
                ok = False
                break
            now = [f + h for f, h in zip(now, holds[p])]
        if ok:
            out.append(list(order))
    return out


def on_circles(g, answer):
    """Single instances: the processes that wait for themselves in the end."""
    holder = {int(r): p for p, rs in g["holds"].items() for r in rs}
    waits_for = {p: {holder[int(r)] for r in rs if int(r) in holder} for p, rs in g["asks"].items()}
    reach = {p: set(q) for p, q in waits_for.items()}
    for _ in reach:
        reach = {p: set(q).union(*(reach[x] for x in q)) for p, q in reach.items()}
    stuck = [p for p in reach if any(x in reach[x] for x in reach[p] | {p})]
    return all(p in reach[p] for p in stuck) and answer == [int(p[1:]) for p in stuck]


def two_instances(g, answer):
    holds, asks = ints(g["holds"]), ints(g["asks"])
    free = [t - sum(h[r] for h in holds) for r, t in enumerate(ints(g["total"]))]
    cycle = asks[0][1] and holds[1][1] and asks[1][0] and holds[0][0]
    return bool(cycle) and [[p + 1 for p in o] for o in finishing_orders(free, holds, asks)] == [answer]


def banker(g, answer):
    """The lexicographically smallest finishing order is the one that always takes the smallest number."""
    holds, most = ints(g["holds"]), ints(g["max"])
    asks = [[m - h for m, h in zip(a, b)] for a, b in zip(most, holds)]
    return answer == min(finishing_orders(ints(g["free"]), holds, asks))


def unsafe_request(g, answer):
    free, holds, most, p, x = int(g["free"]), ints(g["holds"]), ints(g["max"]), int(g["who"]), int(g["request"])

    def orders(f, h, m):
        return finishing_orders([f], [[a] for a in h], [[b - a] for a, b in zip(h, m)])

    after = [h + x * (i == p) for i, h in enumerate(holds)]
    allowed = x <= most[p] - holds[p] and x <= free
    ends = [q for q in range(3) if q != 1]  # P1 ends without asking for more: the others can finish, P2 first
    early = orders(free - x + after[1], [after[q] for q in ends], [most[q] for q in ends])
    return (allowed and bool(orders(free, holds, most)) and not orders(free - x, after, most) and early == [[1, 0]]
            and answer == [free - x, min(m - h for m, h in zip(most, after))])


def lock_orders(g, answer):
    """Every reachable state of threads that take their locks one by one and release all at the end."""

    def can_block(threads):
        seen, todo = set(), [(0,) * len(threads)]
        while todo:
            at = todo.pop()
            if at in seen:
                continue
            seen.add(at)
            held = {x for t, n in zip(threads, at) if n <= len(t) for x in t[:n]}
            moves = [i for i, (t, n) in enumerate(zip(threads, at)) if n == len(t) or n < len(t) and t[n] not in held]
            if not moves and any(n <= len(t) for t, n in zip(threads, at)):
                return True
            todo += [tuple(n + (i == j) for j, n in enumerate(at)) for i in moves]
        return False

    return [i for i, threads in enumerate(g["options"]) if not can_block(threads)] == [answer]


def kind_of_state(g, answer):
    holds, most, asks, free = ints(g["holds"]), ints(g["max"]), ints(g["asks"]), int(g["free"])
    one = [[h] for h in holds]
    safe = bool(finishing_orders([free], one, [[m - h] for m, h in zip(most, holds)]))
    dead = not finishing_orders([free], one, [[a] for a in asks])
    return answer == (0 if safe else 2 if dead else 1)


CHECKS = {
    "ex-cpu-fcfs-convoy": fcfs_convoy,
    "ex-cpu-fcfs-idle": fcfs_idle,
    "ex-cpu-sjf": sjf,
    "ex-cpu-srtf": srtf,
    "ex-cpu-round-robin": round_robin,
    "chk-cpu-huge-slice": huge_slice,
    "ex-mem-fifo": lambda g, a: a == fault_count("fifo", ints(g["refs"]), int(g["k"]))[0],
    "ex-mem-lru": lambda g, a: a == fault_count("lru", ints(g["refs"]), int(g["k"]))[0],
    "ex-mem-optimal": lambda g, a: a == fewest_faults(ints(g["refs"]), int(g["k"])),
    "chk-mem-victim": lambda g, a: [g["options"][int(a)]] == fault_count("lru", ints(g["refs"]), int(g["k"]))[1],
    "chk-mem-more-frames": lru_more_frames,
    "ex-proc-states": final_states,
    "ex-proc-fork-prints": fork_prints,
    "ex-proc-workers": workers,
    "ex-proc-thread-output": thread_output,
    "ex-proc-minimum": race_extremes,
    "chk-proc-after-io": after_io,
    "chk-proc-fork": lambda g, a: a == forks(g["program"])[0],
    "chk-proc-order": impossible_output,
    "chk-proc-race-values": race_values,
    "ex-sync-semaphore": lambda g, a: a == semaphore(int(g["s"]), g["ops"]),
    "chk-sync-value": lambda g, a: a == semaphore(int(g["s"]), g["ops"])[0],
    "ex-sync-naive-lock": naive_lock,
    "ex-sync-peterson": peterson,
    "ex-sync-resource-graph": on_circles,
    "ex-sync-two-instances": two_instances,
    "ex-sync-banker": banker,
    "ex-sync-unsafe": unsafe_request,
    "chk-sync-lock-order": lock_orders,
    "chk-sync-unsafe": kind_of_state,
}
