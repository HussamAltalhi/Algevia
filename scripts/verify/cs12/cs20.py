"""CS20 graph algorithms: BFS and DFS orders, BFS-tree parents, DFS discovery/finish times, the smallest-label
topological order, the vertices on directed cycles, Dijkstra's table and settle order, Kruskal's minimum spanning
tree and Bellman-Ford rounds with the edges relaxed in the listed order.

expect() re-runs each algorithm as taught (queue, recursion, Kahn, Dijkstra, Kruskal, in-place rounds) on `data` and
rebuilds the question, the answer and every step; chk() checks the stored answer by another route: BFS by distance
layers, DFS with an explicit stack, the topological rule through a transitive closure, cycles through a Boolean
matrix closure, Dijkstra through Floyd-Warshall distances, the MST by trying every (n - 1)-edge subset, Bellman-Ford
by enumerating simple paths and counting their ascending runs in the edge order."""
from collections import deque
from itertools import combinations

from .common import list_tex, multi, multi_tex, need, num, order, order_tex, result, step, table, table_tex

CID = "CS20"
KINDS = ["galg.dequeue", "galg.tree", "galg.discover", "galg.finish", "galg.indegree", "galg.take", "galg.cycle",
         "galg.noCycle", "galg.settle", "galg.accept", "galg.reject", "galg.round", "result"]
LEVEL = {"bfsOrder": 1, "bfsTree": 1, "dfsOrder": 2, "dfsTimes": 2, "topoOrder": 3, "cycleVertices": 3,
         "dijkstraTable": 4, "dijkstraOrder": 4, "mstEdges": 5, "bellmanFord": 5}
LET = "ABCDEFGHIJ"
INF = float("inf")


def V(i):
    return rf"\mathrm{{{LET[i]}}}"


def d_tex(x):
    return r"\infty" if x == INF else str(x)


def arr(lines):
    return r"\begin{array}{l}" + r" \\ ".join(lines) + r"\end{array}"


def edge_tex(e, directed):
    base = rf"{V(e[0])}\to {V(e[1])}" if directed else rf"\{{{V(e[0])},{V(e[1])}\}}"
    return base + (rf"{{:}}\,{e[2]}" if len(e) == 3 else "")


def graph_lines(d, with_edges=True):
    lines = [r"V = \{" + ",".join(V(i) for i in range(d["n"])) + r"\}"]
    if with_edges:
        es = [edge_tex(e, d["directed"]) for e in d["edges"]]
        for i in range(0, len(es), 4):
            lines.append((r"E:\ " if i == 0 else r"\quad ") + r",\ ".join(es[i:i + 4]))
    if "s" in d:
        lines.append(f"s = {V(d['s'])}")
    if "rounds" in d:
        lines.append(f"k = {d['rounds']}")
    return lines


def diagram_of(n, directed, edges):
    return {"kind": "graph", "directed": directed, "nodes": [LET[i] for i in range(n)],
            "edges": [[e[0], e[1], str(e[2])] if len(e) == 3 else [e[0], e[1]] for e in edges]}


def items(n):
    return [{"tex": V(i), "text": LET[i]} for i in range(n)]


def tok_cell(v):
    return {"a": {"t": "tok", "v": v}}


def num_cell(x):
    return {"a": num(x)}


def dist_cell(x):
    return tok_cell("∞") if x == INF else num_cell(x)


def dist_text(x):
    return "∞" if x == INF else str(x)


def adj_of(n, edges, directed):
    adj = [[] for _ in range(n)]
    for e in edges:
        adj[e[0]].append(e[1])
        if not directed:
            adj[e[1]].append(e[0])
    return [sorted(a) for a in adj]


def weights(n, edges, directed):
    w = [[INF] * n for _ in range(n)]
    for u, v, x in edges:
        w[u][v] = x
        if not directed:
            w[v][u] = x
    return w


def vlist(xs):
    return r",\ ".join(V(x) for x in xs) if xs else r"\varnothing"


def dist_list(row):
    return r",\ ".join(rf"{V(v)}{{:}}\,{d_tex(x)}" for v, x in enumerate(row))


def check_graph(d):
    n, edges, directed = d["n"], d["edges"], d["directed"]
    need(d["kind"] in LEVEL, "kind")
    need(all(0 <= e[0] < n and 0 <= e[1] < n and e[0] != e[1] for e in edges), "edge ends")
    pairs = [(e[0], e[1]) for e in edges]
    need(len(set(pairs)) == len(pairs), "no repeated edge")
    if not directed:
        need(all(a < b for a, b in pairs), "undirected edges as u < v")
    else:
        need(not any((b, a) in set(pairs) for a, b in pairs), "no antiparallel pair")
    if d["kind"] != "bellmanFord":
        need(pairs == sorted(pairs), "edges sorted")
    need(d["diagram"] == diagram_of(n, directed, edges), "diagram equals the edge list")


# ---------------------------------------------------------------- the algorithms as taught
def bfs(adj, s):
    seen, q, order_, parent, trace = {s}, deque([s]), [], [-1] * len(adj), []
    while q:
        u = q.popleft()
        order_.append(u)
        added = [v for v in adj[u] if v not in seen]
        for v in added:
            seen.add(v)
            parent[v] = u
            q.append(v)
        trace.append((u, added))
    return order_, parent, trace


def dfs(adj, roots):
    n = len(adj)
    dd, ff, order_, tree, events = [0] * n, [0] * n, [], [], []
    t = [0]

    def visit(u):
        t[0] += 1
        dd[u] = t[0]
        order_.append(u)
        events.append(("d", u, t[0]))
        for v in adj[u]:
            if not dd[v]:
                tree.append((u, v))
                visit(v)
        t[0] += 1
        ff[u] = t[0]
        events.append(("f", u, t[0]))

    for r in roots:
        if not dd[r]:
            visit(r)
    return dd, ff, order_, tree, events


def cycle_through(adj, v):
    parent, q = {v: -1}, deque([v])
    while q:
        u = q.popleft()
        for w in adj[u]:
            if w == v:
                path = [u]
                while path[0] != v:
                    path.insert(0, parent[path[0]])
                return path + [v]
            if w not in parent:
                parent[w] = u
                q.append(w)
    return None


def dijkstra(w, s):
    n = len(w)
    dist, done, order_, rows = [INF] * n, [False] * n, [], []
    dist[s] = 0
    for _ in range(n):
        cand = [v for v in range(n) if not done[v] and dist[v] < INF]
        need(cand, "every vertex reachable")
        best = min(dist[v] for v in cand)
        at = [v for v in cand if dist[v] == best]
        need(len(at) == 1, "no tie when settling")
        u = at[0]
        done[u] = True
        order_.append(u)
        for v in range(n):
            if not done[v] and w[u][v] < INF and dist[u] + w[u][v] < dist[v]:
                dist[v] = dist[u] + w[u][v]
        rows.append(list(dist))
    return order_, rows


def find(p, x):
    while p[x] != x:
        x = p[x]
    return x


def bellman_ford(n, edges, s, rounds):
    d = [INF] * n
    d[s] = 0
    rows, updates = [], []
    for _ in range(rounds):
        ups = []
        for u, v, x in edges:
            if d[u] < INF and d[u] + x < d[v]:
                d[v] = d[u] + x
                ups.append((v, d[v]))
        rows.append(list(d))
        updates.append(ups)
    return rows, updates


def expect(ex):
    d = ex["data"]
    check_graph(d)
    kind, n, edges = d["kind"], d["n"], d["edges"]
    need(ex["subcategory"] == kind and ex["difficulty"] == LEVEL[kind], "level")
    steps, extra, with_edges = [], [], True
    if kind in ("bfsOrder", "bfsTree", "dfsOrder"):
        need(not d["directed"] and all(len(e) == 2 for e in edges), "undirected, unweighted")
        adj, s = adj_of(n, edges, False), d["s"]
        if kind == "dfsOrder":
            _, _, order_, tree, _ = dfs(adj, [s])
            need(len(order_) == n, "connected")
            steps = [step("galg.tree", rf"{V(u)}\to {V(v)}", {"u": LET[u], "v": LET[v]}) for u, v in tree]
            value, tex = order(items(n), order_), order_tex(items(n), order_)
            extra = [list_tex(items(n))]
        else:
            order_, parent, trace = bfs(adj, s)
            need(len(order_) == n, "connected")
            steps = [step("galg.dequeue", rf"{V(u)}:\ {vlist(a)}", {"v": LET[u]}) for u, a in trace]
            if kind == "bfsOrder":
                value, tex = order(items(n), order_), order_tex(items(n), order_)
                extra = [list_tex(items(n))]
            else:
                others = [v for v in range(n) if v != s]
                cols, rows_, cells = [V(v) for v in others], [r"\pi"], [[tok_cell(LET[parent[v]]) for v in others]]
                text = [LET[parent[v]] for v in others]
                value, tex = table(cols, rows_, cells), table_tex(cols, rows_, cells, text)
    elif kind == "dfsTimes":
        need(d["directed"], "directed")
        dd, ff, _, _, events = dfs(adj_of(n, edges, True), list(range(n)))
        steps = [step("galg.discover" if e == "d" else "galg.finish", f"{e}({V(v)}) = {t}", {"v": LET[v], "t": t})
                 for e, v, t in events]
        cols, rows_ = ["d", "f"], [V(v) for v in range(n)]
        cells = [[num_cell(dd[v]), num_cell(ff[v])] for v in range(n)]
        text = [str(x) for v in range(n) for x in (dd[v], ff[v])]
        value, tex = table(cols, rows_, cells), table_tex(cols, rows_, cells, text)
    elif kind == "topoOrder":
        need(d["directed"], "directed")
        indeg = [sum(1 for e in edges if e[1] == v) for v in range(n)]
        deg, order_, done = list(indeg), [], set()
        steps = [step("galg.indegree", r",\ ".join(rf"{V(v)}{{:}}\,{x}" for v, x in enumerate(indeg)))]
        while len(order_) < n:
            avail = [v for v in range(n) if v not in done and deg[v] == 0]
            need(avail, "acyclic")
            v = avail[0]
            steps.append(step("galg.take", r"\{" + ",".join(V(a) for a in avail) + rf"\}} \Rightarrow {V(v)}",
                              {"v": LET[v]}))
            done.add(v)
            order_.append(v)
            for e in edges:
                if e[0] == v:
                    deg[e[1]] -= 1
        value, tex = order(items(n), order_), order_tex(items(n), order_)
        extra = [list_tex(items(n))]
    elif kind == "cycleVertices":
        adj = adj_of(n, edges, True)
        cyc = [cycle_through(adj, v) for v in range(n)]
        on = [v for v in range(n) if cyc[v]]
        steps = [step("galg.cycle", r"\to ".join(V(x) for x in cyc[v]), {"v": LET[v]}) for v in on]
        steps.append(step("galg.noCycle", vlist([v for v in range(n) if not cyc[v]])))
        value, tex = multi(items(n), on), multi_tex(items(n), on)
        extra = [list_tex(items(n))]
    elif kind in ("dijkstraTable", "dijkstraOrder"):
        need(not d["directed"] and all(len(e) == 3 and e[2] >= 1 for e in edges), "positive weights")
        s = d["s"]
        order_, rows = dijkstra(weights(n, edges, False), s)
        steps = [step("galg.settle", dist_list(rows[k]), {"v": LET[u], "d": rows[k][u]}) for k, u in enumerate(order_)]
        if kind == "dijkstraOrder":
            value, tex = order(items(n), order_), order_tex(items(n), order_)
            extra = [list_tex(items(n))]
        else:
            cells = [[{"g": V(order_[0])}] + [{"g": d_tex(x)} for x in rows[0]]]
            cells += [[tok_cell(LET[order_[k]])] + [dist_cell(x) for x in row] for k, row in enumerate(rows) if k]
            text = [t for k, row in enumerate(rows) if k for t in [LET[order_[k]]] + [dist_text(x) for x in row]]
            cols, rows_ = ["u_{k}"] + [V(v) for v in range(n)], [str(k + 1) for k in range(n)]
            value, tex = table(cols, rows_, cells), table_tex(cols, rows_, cells, text)
    elif kind == "mstEdges":
        need(len({e[2] for e in edges}) == len(edges), "distinct weights")
        p, chosen = list(range(n)), []
        for i in sorted(range(len(edges)), key=lambda i: edges[i][2]):
            if len(chosen) == n - 1:
                break
            a, b = find(p, edges[i][0]), find(p, edges[i][1])
            e = edges[i]
            steps.append(step("galg.accept" if a != b else "galg.reject", edge_tex(e, False),
                              {"e": f"{LET[e[0]]}–{LET[e[1]]}", "w": e[2]}))
            if a != b:
                p[a] = b
                chosen.append(i)
        opts = [{"tex": edge_tex(e, False), "text": f"{{{LET[e[0]]},{LET[e[1]]}}}: {e[2]}"} for e in edges]
        chosen.sort()
        value, tex = multi(opts, chosen), multi_tex(opts, chosen)
        with_edges, extra = False, [list_tex(opts)]
    else:
        need(d["directed"] and all(len(e) == 3 for e in edges), "weighted digraph")
        s, k = d["s"], d["rounds"]
        full, fu = bellman_ford(n, edges, s, n)
        need(not fu[n - 1], "no reachable negative cycle")
        rows, updates = bellman_ford(n, edges, s, k)
        steps = [step("galg.round", r",\ ".join(f"d({V(v)}) = {x}" for v, x in ups), {"r": i + 1})
                 for i, ups in enumerate(updates)]
        row0 = [0 if v == s else INF for v in range(n)]
        cells = [[{"g": d_tex(x)} for x in row0]] + [[dist_cell(x) for x in row] for row in rows]
        text = [dist_text(x) for row in rows for x in row]
        cols, rows_ = [V(v) for v in range(n)], [str(i) for i in range(k + 1)]
        value, tex = table(cols, rows_, cells), table_tex(cols, rows_, cells, text)
    steps.append(result(tex))
    return arr(graph_lines(d, with_edges) + extra), value, steps


# ---------------------------------------------------------------- independent checks
def closure(n, edges, directed):
    R = [[False] * n for _ in range(n)]
    for e in edges:
        R[e[0]][e[1]] = True
        if not directed:
            R[e[1]][e[0]] = True
    for k in range(n):
        for i in range(n):
            if R[i][k]:
                for j in range(n):
                    if R[k][j]:
                        R[i][j] = True
    return R


def floyd(w):
    n = len(w)
    D = [[min(0, x) if i == j else x for j, x in enumerate(r)] for i, r in enumerate(w)]
    for k in range(n):
        for i in range(n):
            for j in range(n):
                if D[i][k] + D[k][j] < D[i][j]:
                    D[i][j] = D[i][k] + D[k][j]
    return D


def has_edge(d, u, v):
    return any((e[0] == u and e[1] == v) or (not d["directed"] and e[0] == v and e[1] == u) for e in d["edges"])


def bfs_layers(d):
    n, s = d["n"], d["s"]
    D = floyd([[1 if has_edge(d, i, j) else INF for j in range(n)] for i in range(n)])[s]
    order_, parent = [s], [-1] * n
    for k in range(1, n):
        layer = []
        for v in range(n):
            if D[v] == k:
                p = next(i for i, u in enumerate(order_) if D[u] == k - 1 and has_edge(d, u, v))
                layer.append((p, v))
        for p, v in sorted(layer):
            parent[v] = order_[p]
            order_.append(v)
    return order_, parent


def dfs_stack(d, roots):
    n = d["n"]
    nb = [[v for v in range(n) if has_edge(d, u, v)] for u in range(n)]
    disc, fin, order_, t = [0] * n, [0] * n, [], 0
    for r in roots:
        if disc[r]:
            continue
        t += 1
        disc[r] = t
        order_.append(r)
        stack = [[r, 0]]
        while stack:
            top = stack[-1]
            nxt = next((v for v in nb[top[0]][top[1]:] if not disc[v]), None)
            if nxt is None:
                t += 1
                fin[top[0]] = t
                stack.pop()
                continue
            top[1] = nb[top[0]].index(nxt) + 1
            t += 1
            disc[nxt] = t
            order_.append(nxt)
            stack.append([nxt, 0])
    return order_, disc, fin


def cell_val(c):
    if "g" in c:
        return None
    a = c["a"]
    if a["t"] == "num":
        return int(a["c"][0])
    return INF if a["v"] == "∞" else a["v"]


def bellman_paths(d, k):
    n, s, edges = d["n"], d["s"], d["edges"]
    best = [0 if v == s else INF for v in range(n)]

    def walk(v, seen, w, last, runs):
        for i, e in enumerate(edges):
            if e[0] != v or e[1] in seen:
                continue
            r = 1 if runs == 0 else (runs if i > last else runs + 1)
            if r > k:
                continue
            x = w + e[2]
            best[e[1]] = min(best[e[1]], x)
            walk(e[1], seen | {e[1]}, x, i, r)

    walk(s, {s}, 0, -1, 0)
    return best


def chk(ex):
    d = ex["data"]
    f = ex["answer"]["value"]["form"]
    kind, n, edges = d["kind"], d["n"], d["edges"]
    if kind in ("bfsOrder", "bfsTree"):
        o, parent = bfs_layers(d)
        if kind == "bfsOrder":
            need(f["order"] == o, "BFS order by layers")
        else:
            others = [v for v in range(n) if v != d["s"]]
            need([cell_val(c) for c in f["cells"][0]] == [LET[parent[v]] for v in others], "BFS parents by layers")
    elif kind == "dfsOrder":
        need(f["order"] == dfs_stack(d, [d["s"]])[0], "DFS order with a stack")
    elif kind == "dfsTimes":
        _, disc, fin = dfs_stack(d, list(range(n)))
        need([[cell_val(c) for c in row] for row in f["cells"]] == [[disc[v], fin[v]] for v in range(n)],
             "DFS times with a stack")
    elif kind == "topoOrder":
        o = f["order"]
        R = closure(n, edges, True)
        need(sorted(o) == list(range(n)), "a permutation")
        pos = {v: i for i, v in enumerate(o)}
        need(all(pos[u] < pos[v] for u, v in edges), "topological")
        for i, v in enumerate(o):
            rest = o[i:]
            need(all(w >= v or any(a != w and R[a][w] for a in rest) for w in rest), "smallest free vertex")
    elif kind == "cycleVertices":
        R = closure(n, edges, True)
        need(f["ks"] == [v for v in range(n) if R[v][v]], "vertices on a cycle by closure")
    elif kind in ("dijkstraTable", "dijkstraOrder"):
        w = weights(n, edges, False)
        D = floyd(w)[d["s"]]
        need(len(set(D)) == n and INF not in D, "distinct finite distances")
        o = sorted(range(n), key=lambda v: D[v])
        if kind == "dijkstraOrder":
            need(f["order"] == o, "settle order = increasing distance")
        else:
            for k, row in enumerate(f["cells"]):
                S = o[:k + 1]
                want = [D[v] if v in S else min([INF] + [D[u] + w[u][v] for u in S]) for v in range(n)]
                if k == 0:
                    need(row[0]["g"] == V(o[0]), "first settled vertex")
                    got = [INF if c["g"] == r"\infty" else int(c["g"]) for c in row[1:]]
                else:
                    need(cell_val(row[0]) == LET[o[k]], "settled vertex")
                    got = [cell_val(c) for c in row[1:]]
                need(got == want, f"tentative distances after {k + 1} settled")
    elif kind == "mstEdges":
        best, ties = None, 0
        for sub in combinations(range(len(edges)), n - 1):
            p = list(range(n))
            for i in sub:
                p[find(p, edges[i][0])] = find(p, edges[i][1])
            if len({find(p, v) for v in range(n)}) != 1:
                continue
            wt = sum(edges[i][2] for i in sub)
            if best is None or wt < best[0]:
                best, ties = (wt, list(sub)), 0
            elif wt == best[0]:
                ties += 1
        need(best and not ties and f["ks"] == best[1], "MST by every spanning tree")
    else:
        for k, row in enumerate(f["cells"][1:]):
            need([cell_val(c) for c in row] == bellman_paths(d, k + 1), f"round {k + 1} by path runs")
