"""Checks of the lessons on ROC curves and on explaining models that a single claim cannot express.

Permutation importance: all orders of the shuffled column are tried and averaged, while the lesson argues with one record.

ROC: the lesson walks through the sorted records and adds steps up and to the right. Here every threshold is tried on its own:
the two rates are counted from the definition, and the area is the sum of trapezia between neighbouring points. The areas
that the lesson takes from the curve are compared with a count of pairs as well.
"""
import itertools
from fractions import Fraction


def frac(x):
    return Fraction(int(x.p), int(x.q)) if hasattr(x, "p") else Fraction(x)


def points(pos, neg):
    """(false positive rate, true positive rate) for a threshold above all scores and at every score."""
    out = [(Fraction(0), Fraction(0))]
    for t in sorted({*pos, *neg}, reverse=True):
        out.append(tuple(Fraction(sum(s >= t for s in c), len(c)) for c in (neg, pos)))
    return out


def area(pts):
    return sum((x2 - x1) * (y1 + y2) / 2 for (x1, y1), (x2, y2) in zip(pts, pts[1:]))


def pairs(pos, neg):
    return Fraction(sum(2 * (p > n) + (p == n) for p in pos for n in neg), 2 * len(pos) * len(neg))


def draw(g, a):
    pos, neg = [frac(x) for x in g.pos], [frac(x) for x in g.neg]
    pts = points(pos, neg)
    # corners: points where the direction changes
    corners = [q for p, q, r in zip(pts, pts[1:], pts[2:]) if (q[0] - p[0]) * (r[1] - q[1]) != (q[1] - p[1]) * (r[0] - q[0])]
    if area(pts) != pairs(pos, neg):
        return "area and pairs differ"
    want = [*corners, area(pts)]
    got = [tuple(frac(v) for v in x) if isinstance(x, list) else frac(x) for x in a]
    return True if got == want else f"the thresholds give {want}"


def ties(g, a):
    """[area, area with the tied positive record moved up, area with it moved down]."""
    pos, neg = [frac(x) for x in g.pos], [frac(x) for x in g.neg]
    eps = Fraction(1, 1000)
    want = [area(points([p + d for p in pos], neg)) for d in (0, eps, -eps)]
    return True if [frac(x) for x in a] == want else f"the thresholds give {want}"


def same_area(g, a):
    """[common area, hits of A and B without a false alarm, hits of A and B with at most one]."""
    split = {}
    for m in "AB":
        s = [(8 - i, c) for i, c in enumerate(g[m])]
        split[m] = [[Fraction(v) for v, c in s if c == k] for k in "PN"]
    if any(len(split[m][0]) != g.P or len(split[m][1]) != g.N for m in "AB"):
        return "the orders do not hold the stated numbers of records"
    areas = {area(points(*split[m])) for m in "AB"}
    if len(areas) != 1:
        return f"the areas differ: {areas}"
    hits = [max(y for x, y in points(*split[m]) if x * g.N <= k) * g.P for k in (0, 1) for m in "AB"]
    want = [areas.pop(), *hits]
    return True if [frac(x) for x in a] == [frac(x) for x in want] else f"the thresholds give {want}"


def permutation(g, a):
    """[mean fall of the accuracy over all orders of the vibration values, fall for a column the model does not read]."""
    def right(column):
        return sum((v > g.limit) == bool(y) for v, y in zip(column, g.faulty))
    n = len(g.v)
    orders = list(itertools.permutations([int(v) for v in g.v]))
    fall = Fraction(right(g.v), n) - Fraction(sum(right(o) for o in orders), n * len(orders))
    return True if [frac(x) for x in a] == [fall, 0] else f"all orders give {fall}"


CHECKS = {
    "ex-xe-permutation": permutation,
    "ex-roc-draw": draw,
    "ex-roc-ties": ties,
    "ex-roc-same-area": same_area,
}
