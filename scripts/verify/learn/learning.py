"""Checks of the lessons on supervised learning, preparation of data, regression, classification and clustering.

The lessons follow the usual procedures (sort by distance, walk through the thresholds, alternate the two steps of
k-means). Here the same answers are found from their defining property: neighbours as the set that no outside example
beats, lines from the normal equations and from a search over their neighbours, splits from counting mixed pairs,
clusterings by trying every partition. Exact arithmetic throughout.
"""
from fractions import Fraction
from itertools import combinations, product


def fr(x):
    return Fraction(int(x.p), int(x.q)) if hasattr(x, "p") else Fraction(x)


def num(v):
    return {"t": "num", "d": 1, "c": [v, 0, 0, 0]}


def dist2(p, q):
    """Squared distance; a single number counts as a point with one feature."""
    p, q = (v if isinstance(v, list) else [v] for v in (p, q))
    return sum(fr(a - b) ** 2 for a, b in zip(p, q, strict=True))


def neighbours(points, q, k):
    """The k indices such that nobody outside is nearer, and nobody outside is equally near and earlier in the list."""
    n = range(len(points))
    beats = lambda i, j: (dist2(points[i], q), i) < (dist2(points[j], q), j)  # noqa: E731
    found = [s for s in combinations(n, k) if all(beats(i, j) for i in s for j in n if j not in s)]
    assert len(found) == 1
    return found[0]


def vote(g, a):
    out = []
    for k in g.k:
        names = [g.sorts[i] for i in neighbours(g.points, g.q, int(k))]
        out.append(next(c for c in names if 2 * names.count(c) > k))
    return True if a == out else f"the neighbours vote {out}"


def mean_label(points, labels, q, k):
    return sum(fr(labels[i]) for i in neighbours(points, q, int(k))) / int(k)


def number(g, a):
    return [fr(x) for x in a] == [mean_label(g.x, g.y, g.q, k) for k in g.k]


def number_check(g, a):
    return fr(a) == mean_label(g.points, g.labels, g.q, g.k)


def separates(values, classes, t):
    """One side of the threshold holds one class only, the other side the other class only."""
    low, high = ({c for v, c in zip(values, classes) if (v <= t) == side} for side in (True, False))
    return len(low) == len(high) == 1 and low != high


def ratio(g, a):
    """No threshold on a raw column works (each gap is tried); on the ratio the answer works and is the middle of the gap."""
    def gaps(v):
        s = sorted(v)
        return [(x + y) / 2 for x, y in zip(s, s[1:])]
    if any(separates(v, g.unusual, t) for v in (g.litres, g.persons) for t in gaps(v)):
        return "a raw column is enough"
    each = [l / n for l, n in zip(g.litres, g.persons, strict=True)]
    return a in gaps(each) and separates(each, g.unusual, a)


def fitted(g, a):
    """The normal equations: the residuals are orthogonal to the constant and to the feature."""
    w, b = (fr(i.c[0]) for i in a["items"])
    r = [fr(y) - w * fr(x) - b for x, y in g.points]
    return sum(r) == 0 and sum(v * fr(x) for v, (x, _) in zip(r, g.points)) == 0 and a == {"t": "tuple", "items": [num(i.c[0]) for i in a["items"]]}


def mixed_pairs(labels):
    """Gini impurity as the share of ordered pairs (drawn with replacement) with different classes."""
    return Fraction(sum(a != b for a in labels for b in labels), len(labels) ** 2)


def weighted(groups):
    total = sum(len(g) for g in groups)
    return sum(len(g) * mixed_pairs(g) for g in groups if g) / total


def best_split(g, a):
    """Every way to cut the sorted list, with the tie; the thresholds are the middles of the gaps."""
    x, n = sorted(zip([fr(v) for v in g.x], g.c)), len(g.x)
    cuts = {(x[i - 1][0] + x[i][0]) / 2: weighted([[c for _, c in x[:i]], [c for _, c in x[i:]]]) for i in range(1, n)}
    low = min(cuts.values())
    found = [t for t in cuts if cuts[t] == low]
    return True if [fr(v) for v in a] == [*found, low] else f"the best thresholds are {found} with {low}"


def corners(g, a):
    points = [(p, "A") for p in g.a] + [(p, "B") for p in g.b]
    after = {weighted([[c for p, c in points if p[f] == v] for v in (0, 1)]) for f in (0, 1)}
    four = weighted([[c for p, c in points if p == [i, j]] for i in (0, 1) for j in (0, 1)])
    return four == 0 and len(after) == 1 and [fr(v) for v in a] == [mixed_pairs([c for _, c in points]), after.pop()]


def purest(g, a):
    v = [weighted([["A"] * int(p) + ["B"] * int(q) for p, q in o]) for o in g.options]
    if v != [Fraction(3, 7), Fraction(3, 8), Fraction(1, 5), Fraction(1, 2)]:
        return f"the explanation states other values than {v}"
    return v.index(min(v)) == a


def lowered(g, a):
    """(faults missed, false alarms) before and after; the options as the change of both numbers."""
    def count(t):
        return (sum(fr(g.p[int(i)]) < fr(t) for i in g.faulty), sum(fr(p) >= fr(t) for i, p in enumerate(g.p) if i not in g.faulty))
    (m0, f0), (m1, f1) = count(g.old), count(g.new)
    return [(1, -1), (-1, 1), (-1, 0), None][int(a)] == (m1 - m0, f1 - f0)


def spread(points):
    """Sum of squared distances from the mean, from the pairs alone: no centre is computed."""
    return sum(dist2(p, q) for p, q in combinations(points, 2)) / len(points) if points else Fraction(0)


def partitions(points, k):
    """Every division into exactly k groups that are not empty, as lists of groups (each one several times, renumbered)."""
    for where in product(range(k), repeat=len(points)):
        if len(set(where)) == k:
            yield [[p for p, w in zip(points, where) if w == j] for j in range(k)]


def coordinates(p):
    return [fr(v) for v in (p if isinstance(p, list) else [p])]


def centre(group):
    return [sum(c) / len(group) for c in zip(*map(coordinates, group))]


def settle(points, centres, last=False):
    """The rounds of k-means; a tie goes to the first centre, or to the last one. Returns centres, groups and J per round."""
    centres, history = [coordinates(c) for c in centres], []
    while True:
        groups = [[] for _ in centres]
        for p in points:
            d = [sum((a - b) ** 2 for a, b in zip(coordinates(p), c)) for c in centres]
            groups[len(d) - 1 - d[::-1].index(min(d)) if last else d.index(min(d))].append(p)
        history.append(sum(sum((a - b) ** 2 for a, b in zip(coordinates(p), c)) for c, q in zip(centres, groups) for p in q))
        new = [centre(q) for q in groups]
        if new == centres:
            assert history == sorted(history, reverse=True)
            return centres, groups, history
        centres = new


def flat(centres):
    return [v for c in centres for v in c]


def line(g, a):
    """The result of the rounds is also the best of all divisions."""
    centres, groups, _ = settle(g.x, g.start)
    best = min(sum(map(spread, d)) for d in partitions(g.x, 2))
    return sum(map(spread, groups)) == best and [fr(v) for v in a] == [*flat(centres), best]


def plane(g, a):
    centres, groups, history = settle(g.points, g.start)
    return [fr(v) for v in a] == [*flat(centres), history[0], sum(map(spread, groups))] and history[1] == history[-1]


def local(g, a):
    out = [settle(g.points, [g.points[int(i)] for i in s])[1] for s in g.starts]
    return [fr(v) for v in a] == [sum(map(spread, groups)) for groups in out]


def tie(g, a):
    first, second = settle(g.x, g.start), settle(g.x, g.start, last=True)
    j = {sum(map(spread, r[1])) for r in (first, second)}
    return len(j) == 1 and [fr(v) for v in a] == [*flat(first[0]), *flat(second[0]), j.pop()]


def choose_k(g, a):
    return [fr(v) for v in a] == [min(sum(map(spread, d)) for d in partitions(g.x, int(k))) for k in g.k]


def one_round(g, a):
    """Each new centre is the mean of the values that lie on its side of the middle between the old centres."""
    middle = sum(g.start) / 2
    sides = [[v for v in g.x if v < middle], [v for v in g.x if v > middle]]
    return middle not in g.x and a == {"t": "tuple", "items": [num(sum(q) / len(q)) for q in sides]}


def outlier(g, a):
    best = min(partitions(g.x, 2), key=lambda d: sum(map(spread, d)))
    values = [sum(map(spread, o)) for o in g.options]
    alone = [spread(q) for o in g.options for q in o if g.x[-1] in q and len(q) > 1]
    return min(alone) > 1000 and values[int(a)] == sum(map(spread, best)) == 26 and values.count(min(values)) == 1


CHECKS = {
    "ex-kmeans-line": line,
    "ex-kmeans-plane": plane,
    "ex-kmeans-local": local,
    "ex-kmeans-tie": tie,
    "ex-kmeans-choose-k": choose_k,
    "chk-kmeans-update": one_round,
    "chk-kmeans-outlier": outlier,
    "ex-class-best-split": best_split,
    "ex-class-corners": corners,
    "chk-class-split": purest,
    "chk-class-threshold": lowered,
    "chk-reg-fit": fitted,
    "ex-prep-ratio": ratio,
    "ex-knn-vote": vote,
    "ex-knn-number": number,
    "chk-knn-number": number_check,
}
