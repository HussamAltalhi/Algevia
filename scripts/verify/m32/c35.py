"""C35 graph theory: handshake lemma, Dijkstra distances, Kruskal minimum spanning trees, the matrix-tree theorem and
walk counts.

expect() re-runs each algorithm on `data` with the standard library and rebuilds every step; chk() checks the answer
by another route: the Erdős–Gallai inequalities, every simple s–t path, every (n − 1)-edge subset, SymPy's
determinant and matrix power."""
from itertools import combinations

import sympy as sp

from .common import need, num, one_value, result, step

CID = "C35"
KINDS = ["graph.handshake", "graph.knownSum", "graph.source", "graph.settle", "graph.sorted", "graph.accept",
         "graph.reject", "graph.laplacian", "graph.minor", "graph.adjacency", "graph.power", "result"]
LEVEL_KIND = {1: "handshake", 2: "dijkstra", 3: "mst", 4: "spanningTrees", 5: "walks"}


def edge_tex(e, w=None):
    return rf"\{{{e[0]},{e[1]}\}}" + ("" if w is None else rf"{{:}}\,{w}")


def tex_mat(m, env="bmatrix"):
    rows = r" \\ ".join(" & ".join(str(x) for x in r) for r in m)
    return rf"\begin{{{env}}} {rows} \end{{{env}}}"


def adjacency(n, edges):
    A = [[0] * n for _ in range(n)]
    for a, b in edges:
        A[a - 1][b - 1] = A[b - 1][a - 1] = 1
    return A


def laplacian(n, edges):
    A = adjacency(n, edges)
    return [[sum(A[i]) if i == j else -A[i][j] for j in range(n)] for i in range(n)]


def drop(M, i):
    return [[x for c, x in enumerate(r) if c != i] for k, r in enumerate(M) if k != i]


def mat_mul(X, Y):
    return [[sum(X[i][k] * Y[k][j] for k in range(len(Y))) for j in range(len(Y[0]))] for i in range(len(X))]


def find(parent, x):
    while parent[x] != x:
        x = parent[x]
    return x


def check_graph(d):
    n, edges = d["n"], [tuple(e) for e in d["edges"]]
    need(all(1 <= a < b <= n for a, b in edges), "simple edges")
    need(edges == sorted(set(edges)), "edges in increasing order, no repeats")
    parent = list(range(n + 1))
    for a, b in edges:
        parent[find(parent, a)] = find(parent, b)
    need(len({find(parent, v) for v in range(1, n + 1)}) == 1, "connected")
    return n, edges


def adj_w(n, edges, w):
    adj = {v: [] for v in range(1, n + 1)}
    for (a, b), x in zip(edges, w):
        adj[a].append((b, x))
        adj[b].append((a, x))
    return adj


def dijkstra(n, edges, w, s, t):
    adj = adj_w(n, edges, w)
    dist = {s: 0}
    done = []
    settled = set()
    while True:
        cand = [(x, v) for v, x in dist.items() if v not in settled]
        if not cand:
            break
        db, best = min(cand)
        preds = sorted(p for p in done if any(y == p[0] and p[1] + x == db for y, x in adj[best]))
        if preds:
            u = preds[0][0]
            wu = next(x for y, x in adj[best] if y == u)
        else:
            u, wu = best, 0
        done.append((best, db, u, wu))
        settled.add(best)
        if best == t:
            break
        for y, x in adj[best]:
            if y not in settled and (y not in dist or db + x < dist[y]):
                dist[y] = db + x
    return done


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL_KIND[ex["difficulty"]] == kind, "level and kind agree")
    n = d["n"]
    if kind == "handshake":
        known, hide, m = d["known"], d["hide"], d["m"]
        need(len(known) == n - 1 and 1 <= hide <= n, "n − 1 known degrees")
        K = sum(known)
        v = 2 * m - K
        seq = [str(x) for x in known[:hide - 1]] + ["d"] + [str(x) for x in known[hide - 1:]]
        q = rf"\left(\deg v_{{1}}, \ldots, \deg v_{{{n}}}\right) = \left({', '.join(seq)}\right),\quad |E| = {m}"
        return q, num(v), [step("graph.handshake", rf"\sum_{{i=1}}^{{{n}}} \deg v_{{i}} = 2|E| = 2\cdot {m} = {2 * m}"),
                           step("graph.knownSum", f"{' + '.join(map(str, known))} = {K}"),
                           result(f"d = {2 * m} - {K} = {v}")]
    n, edges = check_graph(d)
    w = d.get("w")
    lst = r",\; ".join(edge_tex(e, None if w is None else w[i]) for i, e in enumerate(edges))
    g = rf"V = \{{{', '.join(str(i) for i in range(1, n + 1))}\}},\quad E = \{{{lst}\}}"
    if kind == "dijkstra":
        s, t = d["s"], d["t"]
        need(s != t and (min(s, t), max(s, t)) not in edges, "s and t distinct, not adjacent")
        st = dijkstra(n, edges, w, s, t)
        need(st[-1][0] == t and len(st) >= 4, "t settled after at least two other vertices")

        def line(x):
            v, dv, u, wu = x
            return f"d({v}) = d({u}) + w({u},{v}) = {dv - wu} + {wu} = {dv}"
        steps = [step("graph.source", f"d({s}) = 0", {"s": s})]
        steps += [step("graph.settle", line(x), {"v": x[0], "d": x[1]}) for x in st[1:-1]]
        steps.append(result(line(st[-1])))
        return rf"{g};\quad s = {s},\; t = {t}", num(st[-1][1]), steps
    if kind == "mst":
        need(len(set(w)) == len(w), "distinct weights")
        order = sorted(zip(w, edges))
        parent = list(range(n + 1))
        steps = [step("graph.sorted", r",\; ".join(edge_tex(e, x) for x, e in order))]
        acc = []
        for x, e in order:
            if len(acc) == n - 1:
                break
            ra, rb = find(parent, e[0]), find(parent, e[1])
            ok = ra != rb
            if ok:
                parent[ra] = rb
                acc.append(x)
            steps.append(step("graph.accept" if ok else "graph.reject", edge_tex(e, x), {"w": x}))
        need(len(acc) == n - 1 and len(steps) - 1 > n - 1, "a spanning tree, and at least one edge skipped")
        v = sum(acc)
        steps.append(result(f"w(T) = {' + '.join(map(str, acc))} = {v}"))
        return g, num(v), steps
    if kind == "spanningTrees":
        L = laplacian(n, edges)
        need(all(sum(r) == 0 for r in L), "Laplacian rows add up to 0")
        v = int(sp.Matrix(drop(L, n - 1)).det(method="bareiss"))
        return g, num(v), [step("graph.laplacian", f"L = D - A = {tex_mat(L)}"),
                           step("graph.minor", f"{tex_mat(drop(L, n - 1), 'vmatrix')} = {v}", {"n": n}),
                           result(rf"\tau(G) = {v}")]
    need(kind == "walks", f"kind {kind}")
    u, v, k = d["u"], d["v"], d["k"]
    need(2 <= k <= 4 and 1 <= u <= n and 1 <= v <= n, "walk parameters")
    A = adjacency(n, edges)
    steps = [step("graph.adjacency", f"A = {tex_mat(A)}")]
    P = A
    for e in range(2, k):
        P = mat_mul(P, A)
        prod = r"A\,A" if e == 2 else f"A^{{{e - 1}}}A"
        steps.append(step("graph.power", f"A^{{{e}}} = {prod} = {tex_mat(P)}", {"k": e}))
    left = f"A_{{{u},j}}" if k == 2 else f"(A^{{{k - 1}}})_{{{u},j}}"
    val = sum(P[u - 1][j] * A[j][v - 1] for j in range(n))
    terms = " + ".join(rf"{P[u - 1][j]}\cdot {A[j][v - 1]}" for j in range(n))
    steps.append(result(rf"(A^{{{k}}})_{{{u},{v}}} = \sum_{{j}} {left}\,A_{{j,{v}}} = {terms} = {val}"))
    return rf"{g};\quad u = {u},\; v = {v},\; k = {k}", num(val), steps


def spanning_subsets(n, edges):
    for sub in combinations(edges, n - 1):
        parent = list(range(n + 1))
        ok = True
        for a, b in sub:
            ra, rb = find(parent, a), find(parent, b)
            if ra == rb:
                ok = False
                break
            parent[ra] = rb
        if ok:
            yield sub


def chk(ex):
    d = ex["data"]
    k = d["kind"]
    got = one_value(ex)
    assert got.is_Integer, "an integer answer"
    got = int(got)
    if k == "handshake":
        seq = d["known"][:d["hide"] - 1] + [got] + d["known"][d["hide"] - 1:]
        assert sum(seq) == 2 * d["m"]
        s = sorted(seq, reverse=True)
        n = len(s)
        # Erdős–Gallai: the sequence is the degree sequence of a simple graph
        for r in range(1, n + 1):
            assert sum(s[:r]) <= r * (r - 1) + sum(min(x, r) for x in s[r:]), "Erdős–Gallai"
        return
    n, edges = d["n"], [tuple(e) for e in d["edges"]]
    if k == "dijkstra":
        adj = adj_w(n, edges, d["w"])
        best = None

        def walk(x, seen, length):
            nonlocal best
            if x == d["t"]:
                best = length if best is None else min(best, length)
                return
            for y, wy in adj[x]:
                if y not in seen:
                    walk(y, seen | {y}, length + wy)
        walk(d["s"], {d["s"]}, 0)
        assert best == got, f"shortest simple path {best} != {got}"
        return
    if k == "mst":
        wt = dict(zip(edges, d["w"]))
        assert min(sum(wt[e] for e in sub) for sub in spanning_subsets(n, edges)) == got
        return
    if k == "spanningTrees":
        assert sum(1 for _ in spanning_subsets(n, edges)) == got
        Lm = sp.Matrix(laplacian(n, edges))
        assert Lm[1:, 1:].det() == got, "the cofactor of the first vertex agrees"
        return
    A = sp.Matrix(adjacency(n, edges))
    assert (A ** d["k"])[d["u"] - 1, d["v"] - 1] == got and got > 0
