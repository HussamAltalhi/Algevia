"""Checks of the lessons on algorithms and data structures: every answer is derived by another method than in the text."""
from itertools import combinations, permutations

INF = float("inf")


def probes(a, t):
    """Looks of a binary search, by recursion on slices, and where it ends: the position, or the place to insert t."""
    if not a:
        return 0, 0
    m = (len(a) - 1) // 2
    if a[m] == t:
        return 1, m
    if a[m] < t:
        s, p = probes(a[m + 1:], t)
        return s + 1, p + m + 1
    s, p = probes(a[:m], t)
    return s + 1, p


def search(given, answer):
    return list(given.a) == sorted(given.a) and list(answer) == list(probes(given.a, given.t))


def search_steps(given, answer):
    return list(given.a) == sorted(given.a) and answer == probes(given.a, given.t)[0]


def selection(given, answer):
    """The k smallest in order, then each minimum's old place holds the element it pushed away."""
    w = {i: x for i, x in enumerate(given.a)}
    for i, x in enumerate(sorted(given.a)[: int(given.k)]):
        at = next(j for j, y in w.items() if y == x)
        w[at], w[i] = w[i], x
    return answer == [w[i] for i in range(len(w))]


def partition(given, answer):
    """Smaller elements keep their order; each of them sends the first larger one to the end of the larger ones."""
    *rest, pivot = given.a
    small, large = [], []
    for x in rest:
        if x < pivot:
            small.append(x)
            large = large[1:] + large[:1]
        else:
            large.append(x)
    return answer == small + [pivot] + large[1:] + large[:1]


def bubble_passes(given, answer):
    n = int(given.n)
    holds = [True, True, True]
    for p in permutations(range(n)):
        w = list(p)
        for _ in range(2):
            w = [*(min(max(w[:i]), w[i]) for i in range(1, n)), max(w)]
        holds[0] &= w == sorted(w)
        holds[1] &= set(w[:2]) == {0, 1}
        holds[2] &= w[-2:] == [n - 2, n - 1]
    return [i for i, h in enumerate(holds) if h] == [answer]


def final_stack(ops):
    """What survives: a pushed element whose pop comes later is cancelled, found by a balance from the right."""
    out, pops = [], 0
    for x in reversed(ops):
        if x is None:
            pops += 1
        elif pops:
            pops -= 1
        else:
            out.append(x)
    return out[::-1]


def stack(given, answer):
    return answer == final_stack(given.ops)


def last_pop(given, answer):
    """The element missing after the last pop."""
    before, after = final_stack(given.ops[:-1]), final_stack(given.ops)
    return given.ops[-1] is None and before == [*after, answer]


def order(keys, kind):
    """The first key is the root; the smaller and the larger keys form its subtrees."""
    if not keys:
        return []
    r, *rest = keys
    left, right = order([x for x in rest if x < r], kind), order([x for x in rest if x > r], kind)
    return {"pre": [r, *left, *right], "in": [*left, r, *right], "post": [*left, *right, r]}[kind]


def tree_orders(given, answer):
    return answer == [order(given["keys"], "pre"), order(given["keys"], "post")]


def postorder_option(given, answer):
    pre, inorder, post = (order(given["keys"], k) for k in ("pre", "in", "post"))
    return list(given.options) == [pre, inorder, post] and answer == 2


def bst_rule(given, answer):
    """Every key must lie between the bounds set by all its ancestors; against its own parent alone no key is wrong."""
    wrong, wrong_locally = [], []

    def walk(t, low, high, parent, left):
        key, *sub = t if hasattr(t, "__iter__") else [t]
        if not low < key < high:
            wrong.append(key)
        if parent is not None and (key < parent) != left:
            wrong_locally.append(key)
        if sub:
            walk(sub[0], low, min(high, key), key, True)
            walk(sub[1], max(low, key), high, key, False)

    walk(given.tree, -INF, INF, None, False)
    return wrong == [answer] and not wrong_locally


def heap_insert(given, answer):
    """Along the path from the new place to the root the keys are sorted; the new key joins this sorted path."""
    h = []
    for v in given["keys"]:
        path, i = [], len(h)
        h.append(v)
        while True:
            path.append(i)
            if i == 0:
                break
            i = (i - 1) // 2
        for at, x in zip(path, sorted((h[j] for j in path), reverse=True)):
            h[at] = x
    return answer == h


def growth_class(given, answer):
    """The loops are run for two sizes; only for the right class does count / g(n) stay nearly the same."""
    def count(n):
        inner, j = 0, given.start
        while j < n:
            j, inner = j * given.factor, inner + 1
        return n * inner + n
    lg = {2 ** 8: 8, 2 ** 24: 24}
    drift = []
    for g in (lambda n: lg[n], lambda n: n, lambda n: n * lg[n], lambda n: n * n):
        a, b = (count(n) / g(n) for n in lg)
        drift.append(max(a, b) / min(a, b))
    return [i for i, d in enumerate(drift) if d < 1.2] == [answer]


# ---------------------------------------------------------------- graphs
def vertices(edges):
    return sorted({v for e in edges for v in e[:2]})


def neighbours(edges, directed):
    out = {v: set() for v in vertices(edges)}
    for e in edges:
        out[e[0]].add(e[1])
        if not directed:
            out[e[1]].add(e[0])
    return out


def path_lengths(edges, s, directed=True):
    """The length of the shortest simple path to every vertex, by listing all simple paths (small graphs only)."""
    arcs = [tuple(e) for e in edges] + ([] if directed else [(e[1], e[0], *e[2:]) for e in edges])
    best = {v: INF for v in vertices(edges)}

    def go(v, seen, length):
        best[v] = min(best[v], length)
        for a in arcs:
            if a[0] == v and a[1] not in seen:
                go(a[1], seen | {a[1]}, length + (a[2] if len(a) > 2 else 1))

    go(s, {s}, 0)
    return best


def negative_cycle_free(edges):
    """No simple cycle of a directed graph has a negative weight."""
    w = {(e[0], e[1]): e[2] for e in edges}
    vs = vertices(edges)
    return all(
        sum(w.get(step, INF) for step in zip(c, c[1:] + c[:1])) >= 0 for k in range(2, len(vs) + 1) for c in permutations(vs, k)
    )


def bfs(given, answer):
    """Layer by layer; inside a layer first by the place of the earliest neighbour in the layer before, then by letter."""
    nb = neighbours(given.edges, False)
    dist = path_lengths(given.edges, given.s, False)
    order_ = [given.s]
    for k in range(1, len(nb)):
        layer = [v for v in nb if dist[v] == k]
        order_ += sorted(layer, key=lambda v: (min(order_.index(u) for u in nb[v] if dist[u] == k - 1), v))
    return answer == order_ and dist["G"] == 4


def is_dfs(edges, s, seq):
    """Next always comes the smallest unvisited neighbour of the latest vertex that still has one."""
    nb = neighbours(edges, False)
    if seq[0] != s or sorted(seq) != sorted(nb):
        return False
    for i in range(1, len(seq)):
        seen = seq[:i]
        latest = next(u for u in reversed(seen) if nb[u] - set(seen))
        if seq[i] != min(nb[latest] - set(seen)):
            return False
    return True


def dfs(given, answer):
    return is_dfs(given.edges, given.s, list(answer))


def dfs_option(given, answer):
    return [i for i, o in enumerate(given.options) if is_dfs(given.edges, given.s, list(o))] == [answer]


def reach(edges):
    """Transitive closure (Warshall)."""
    vs = vertices(edges)
    r = {(e[0], e[1]) for e in edges}
    for k in vs:
        r |= {(a, b) for a in vs for b in vs if (a, k) in r and (k, b) in r}
    return r


def dfs_times(given, answer):
    """An explicit stack instead of recursion; the cycle is confirmed by the transitive closure."""
    nb, vs = neighbours(given.edges, True), vertices(given.edges)
    d, f, clock = {}, {}, 0
    for root in vs:
        stack_ = [root] if root not in d else []
        while stack_:
            u = stack_[-1]
            if u not in d:
                clock += 1
                d[u] = clock
            new = sorted(v for v in nb[u] if v not in d)
            if new:
                stack_.append(new[0])
            else:
                clock += 1
                f[u] = clock
                stack_.pop()
    r = reach(given.edges)
    return answer == [[d[v] for v in vs], [f[v] for v in vs]] and [v for v in vs if (v, v) in r] == ["A", "B", "C"]


def topological(given, answer):
    """At each place stands the smallest vertex all of whose ancestors have been placed."""
    r, vs, placed = reach(given.edges), vertices(given.edges), []
    for _ in vs:
        placed.append(min(v for v in vs if v not in placed and all(a in placed for a in vs if (a, v) in r)))
    return answer == placed


def kahn_stuck(given, answer):
    """Removable are exactly the vertices that lie on no cycle and behind no cycle."""
    r, vs = reach(given.edges), vertices(given.edges)
    on = {v for v in vs if (v, v) in r}
    return answer == sum(1 for v in vs if v not in on and not any((c, v) in r for c in on))


def undirected_distances(given, answer):
    best = path_lengths(given.edges, given.s, False)
    return answer == [best[v] for v in vertices(given.edges)]


def bellman_ford(given, answer):
    """No rounds are run: a path counts from round k on if its edges form at most k ascending runs in the given order."""
    found = []

    def go(v, seen, length, last, runs):
        found.append((v, runs, length))
        for i, e in enumerate(given.edges):
            if e[0] == v and e[1] not in seen:
                go(e[1], seen | {e[1]}, length + e[2], i, runs + (i < last))

    go(given.s, {given.s}, 0, -1, 1)
    table = [[min((x for v, r, x in found if v == u and r <= k), default=INF) for u in vertices(given.edges)] for k in range(1, 5)]
    shown = [[0, 5, 4, INF, INF], [0, 5, 4, 2, INF], [0, 5, 4, 2, 4], [0, 5, 4, 2, 4]]
    return negative_cycle_free(given.edges) and table == shown and answer == table[-1]


def one_distance(given, answer):
    return answer == path_lengths(given.edges, given.s)[given.t]


def dijkstra(edges, s):
    """As taught: a settled value never changes again."""
    d, open_ = {v: INF for v in vertices(edges)}, set(vertices(edges))
    d[s] = 0
    while open_:
        u = min(open_, key=lambda v: d[v])
        open_.remove(u)
        for e in edges:
            if e[0] == u and e[1] in open_:
                d[e[1]] = min(d[e[1]], d[u] + e[2])
    return d


def dijkstra_wrong(given, answer):
    return answer == [dijkstra(given.edges, given.s)[given.t], path_lengths(given.edges, given.s)[given.t]]


def choice(given, answer):
    true = path_lengths(given.edges, given.s)[given.t]
    direct = next(e[2] for e in given.edges if (e[0], e[1]) == (given.s, given.t))  # one edge: what BFS takes
    found = [direct, dijkstra(given.edges, given.s)[given.t], true]
    return negative_cycle_free(given.edges) and [i for i, x in enumerate(found) if x == true] == [answer]


def spanning_tree(given, answer):
    """The cheapest of all choices of n - 1 edges that join every vertex."""
    vs = vertices(given.edges)
    totals = {}
    for c in combinations(given.edges, len(vs) - 1):
        if INF not in path_lengths_or_inf(c, vs):
            totals.setdefault(sum(e[2] for e in c), []).append({e[0] + e[1] for e in c})
    return answer == min(totals) and totals[min(totals)] == [{"AC", "BC", "DE", "CD"}]


def path_lengths_or_inf(edges, vs):
    known = path_lengths(edges, edges[0][0], False)
    return [known.get(v, INF) for v in vs]


def spanning_tree_option(given, answer):
    """All spanning trees are listed; the cheapest is unique, and the second option is the tree of shortest paths from A."""
    vs, w = vertices(given.edges), {e[0] + e[1]: e[2] for e in given.edges}
    trees = [c for c in combinations(given.edges, len(vs) - 1) if INF not in path_lengths_or_inf(c, vs)]
    cost = {frozenset(e[0] + e[1] for e in c): sum(e[2] for e in c) for c in trees}
    cheapest = [t for t, x in cost.items() if x == min(cost.values())]
    first, second, third = (frozenset(o) for o in given.options)
    from_a = path_lengths([e for e in given.edges if e[0] + e[1] in second], "A", False)
    return (
        len(cheapest) == 1
        and [i for i, o in enumerate(given.options) if frozenset(o) == cheapest[0]] == [answer]
        and (cost[third], cost[second]) == (10, 11)
        and first not in cost
        and sorted(w[e] for e in first) == sorted(w.values())[:3]
        and from_a == path_lengths(given.edges, "A", False)
    )


CHECKS = {
    "ex-galg-bfs": bfs,
    "ex-galg-dfs": dfs,
    "ex-galg-times": dfs_times,
    "ex-galg-topological": topological,
    "ex-galg-dijkstra": undirected_distances,
    "ex-galg-negative": dijkstra_wrong,
    "ex-galg-bellman-ford": bellman_ford,
    "ex-galg-kruskal": spanning_tree,
    "chk-galg-dfs": dfs_option,
    "chk-galg-kahn": kahn_stuck,
    "chk-galg-distance": one_distance,
    "chk-galg-spanning-tree": spanning_tree_option,
    "chk-galg-choice": choice,
    "chk-cplx-class": growth_class,
    "ex-ds-stack": stack,
    "chk-ds-stack": last_pop,
    "ex-ds-bst": tree_orders,
    "ex-ds-bst-rule": bst_rule,
    "chk-ds-postorder": postorder_option,
    "ex-ds-heap-insert": heap_insert,
    "ex-search-found": search,
    "ex-search-missing": search,
    "chk-search-steps": search_steps,
    "ex-sort-selection": selection,
    "ex-sort-partition": partition,
    "chk-sort-after-passes": bubble_passes,
}
