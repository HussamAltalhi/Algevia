"""Checks of the lessons on trigonometry, calculus, statistics and optimisation that a single claim cannot express.

Trigonometric equations: every quarter of a degree of the interval is tried in floating point, so a missing solution is
noticed as well as a wrong one (the lessons solve by symmetry and periods).
Extreme values: the function is tabulated on a fine exact grid of the closed interval.
Linear programmes: every crossing of two boundary lines is tested against all constraints, and a grid of feasible points
must not beat the best corner (the lessons read the corners off the intercepts).
"""
import itertools
import math
from fractions import Fraction


def scan(f, given, step=4):
    """The angles in degrees, from <= x < to, on a grid of 1/step degree, at which f(x in radians) is zero."""
    lo, hi = int(given["from"]), int(given["to"])
    return [k / step for k in range(lo * step, hi * step) if abs(f(math.radians(k / step))) < 1e-9]


def compare(found, answer):
    return True if found == [float(x) for x in answer] else f"the scan finds {found}"


def equation(g, a):
    return compare(scan(lambda x: float(g.m) * math.cos(x) + math.sqrt(g.root), g), a)


def inner_angle(g, a):
    return compare(scan(lambda x: float(g.m) * math.sin(float(g.k) * x + math.radians(g.shift)) - float(g.right), g), a)


def quadratic(g, a):
    # at a double zero (sin x = 1) the value is of second order, so the neighbours 1/4 degree away must stay above 1e-9
    return compare(scan(lambda x: float(g.a) * math.sin(x) ** 2 + float(g.b) * math.sin(x) + float(g.c), g), a)


def tangent(g, a):
    want = [{"t": "num", "d": 1, "c": [int(x), 0, 0, 0]} for x in scan(lambda x: math.sin(x) - float(g.right) * math.cos(x), g)]
    return True if a == {"t": "set", "items": want} else f"the scan finds {want}"


def touching_line(g, a):
    """y = mx + k touches y = x^2 - bx at x0: their difference is (x - x0)^2, compared coefficient by coefficient."""
    want = [2 * g.x0 - g.b, -(g.x0**2)]
    return a == {"t": "tuple", "items": [{"t": "num", "d": 1, "c": [v, 0, 0, 0]} for v in want]}


def interval(g, a):
    """[largest, its place, smallest, its places...] of a cubic on [p, q], from its values on a grid of 1/16."""
    def f(x):
        return sum(c * x**k for k, c in enumerate(reversed(g.f)))
    v = {x: f(x) for x in (g.p + (g.q - g.p) * i / 80 for i in range(81))}
    hi, lo = max(v.values()), min(v.values())
    want = [hi, *[x for x in v if v[x] == hi], lo, *[x for x in v if v[x] == lo]]
    return True if list(a) == want else f"the grid finds {want}"


def frac(x):
    return Fraction(int(x.p), int(x.q))


def programme(g):
    """Corners with their objective values, and the test whether a point is feasible."""
    cons = [[frac(x) for x in r] for r in g.cons]
    obj = [frac(x) for x in g.obj]
    up = g.sense == "max"

    def feasible(x, y):
        return x >= 0 and y >= 0 and all(p * x + q * y <= r if up else p * x + q * y >= r for p, q, r in cons)

    corners = {}
    for (a, b, c), (d, e, f) in itertools.combinations([*cons, [1, 0, 0], [0, 1, 0]], 2):
        det = a * e - b * d
        if det:
            x, y = Fraction(c * e - b * f) / det, Fraction(a * f - c * d) / det
            if feasible(x, y):
                corners[(x, y)] = obj[0] * x + obj[1] * y
    return corners, feasible, obj, up


def best(g):
    corners, feasible, obj, up = programme(g)
    z = (max if up else min)(corners.values())
    for i, j in itertools.product(range(81), repeat=2):
        x, y = Fraction(i, 4), Fraction(j, 4)
        if feasible(x, y) and (obj[0] * x + obj[1] * y > z if up else obj[0] * x + obj[1] * y < z):
            return f"({x}, {y}) is feasible and better than every corner", None
    return z, [p for p in corners if corners[p] == z]


def solved(g, a):
    z, where = best(g)
    if where is None:
        return z
    return True if len(where) == 1 and [frac(x) for x in a] == [*where[0], z] else f"the corners give {z} at {where}"


def optimum(g, a):
    z, where = best(g)
    return z if where is None else frac(a) == z


def unbounded(g, a):
    """[best corner value, x, y, z(x, y)]: the point is feasible and better, and so is every multiple of it tried."""
    corners, feasible, obj, _ = programme(g)
    x, y = (frac(v) for v in g.far)
    z = obj[0] * x + obj[1] * y
    grows = all(feasible(k * x, k * y) and obj[0] * k * x + obj[1] * k * y == k * z > 0 for k in (1, 10, 10**6))
    return grows and [frac(v) for v in a] == [max(corners.values()), x, y, z]


CHECKS = {
    "ex-trig-equation": equation,
    "ex-trig-inner-angle": inner_angle,
    "ex-trig-quadratic": quadratic,
    "chk-trig-tangent": tangent,
    "chk-deriv-tangent": touching_line,
    "ex-opt-interval": interval,
    "ex-opt-lp-max": solved,
    "ex-opt-lp-min": solved,
    "ex-opt-lp-unbounded": unbounded,
    "chk-opt-lp-value": optimum,
}
