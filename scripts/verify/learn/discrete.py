"""Checks of the lesson on graph theory: brute force over paths, edge subsets and small graphs (standard library only)."""
from itertools import combinations, permutations


def shortest(edges, s, t):
    """The least weight of a simple path from s to t, found by trying every path."""
    w = {}
    for a, b, c in edges:
        w[a, b] = w[b, a] = c
    inner = sorted({v for a, b, _ in edges for v in (a, b)} - {s, t})
    best = None
    for k in range(len(inner) + 1):
        for mid in permutations(inner, k):
            p = (s, *mid, t)
            if all(e in w for e in zip(p, p[1:])):
                d = sum(w[e] for e in zip(p, p[1:]))
                best = d if best is None else min(best, d)
    return best


def connected(vertices, edges):
    seen, todo = set(), [min(vertices)]
    while todo:
        v = todo.pop()
        if v not in seen:
            seen.add(v)
            todo += [b if a == v else a for a, b, *_ in edges if v in (a, b)]
    return seen == set(vertices)


def dijkstra_check(given, answer):
    return shortest(given["edges"], given["s"], given["t"]) == answer


def lightest_tree(given, answer):
    edges = given["edges"]
    vertices = {v for a, b, _ in edges for v in (a, b)}
    trees = [t for t in combinations(edges, len(vertices) - 1) if connected(vertices, t)]
    return min(sum(e[2] for e in t) for t in trees) == answer


def simple_degrees(given, answer):
    """Which sequence belongs to a simple graph: all 2^10 graphs on five vertices are tried."""
    pairs = list(combinations(range(5), 2))
    found = set()
    for mask in range(2 ** len(pairs)):
        d = [0] * 5
        for i, (a, b) in enumerate(pairs):
            if mask >> i & 1:
                d[a] += 1
                d[b] += 1
        found.add(tuple(sorted(d, reverse=True)))
    return [i for i, s in enumerate(given["sequences"], 1) if tuple(s) in found] == [answer]


CHECKS = {
    "ex-graphth-degrees": simple_degrees,
    "ex-graphth-dijkstra": dijkstra_check,
    "chk-graphth-dijkstra": dijkstra_check,
    "ex-graphth-kruskal": lightest_tree,
}
