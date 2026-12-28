"""Checks of the lessons on applied statistics that a single claim cannot express.

The lessons use table values and formulas; here the normal areas come from the error function, the t distribution from a
numerical integral of its density, and p-values, error rates and sums of squares from complete enumeration.
"""
import itertools
import math
from fractions import Fraction


def frac(x):
    return Fraction(int(x.p), int(x.q)) if hasattr(x, "p") else Fraction(x)


def close(a, b, tolerance):
    return abs(float(a) - float(b)) <= tolerance


def phi(z):
    return (1 + math.erf(z / math.sqrt(2))) / 2


def t_inside(t, df, steps=4000):
    """P(-t < T < t) for the t distribution: Simpson's rule on the density."""
    c = math.gamma((df + 1) / 2) / (math.sqrt(df * math.pi) * math.gamma(df / 2))
    h = t / steps
    w = sum((1 if i in (0, steps) else 4 if i % 2 else 2) * (1 + (i * h) ** 2 / df) ** (-(df + 1) / 2) for i in range(steps + 1))
    return 2 * c * w * h / 3


def ci_t(g, a):
    """The interval is centred at the mean, and its half width in estimated standard errors encloses 95 % of the t curve."""
    xs = [float(x) for x in g.xs]
    n = len(xs)
    mean = math.fsum(xs) / n
    # variance from all pairs, not from the deviations as in the lesson
    s2 = sum((x - y) ** 2 for x, y in itertools.combinations(xs, 2)) / (n * (n - 1))
    lo, hi = map(float, a)
    half = [(mean - lo) / math.sqrt(s2 / n), (hi - mean) / math.sqrt(s2 / n)]
    if n - 1 != g.df or not all(close(h, g.t, 1e-9) for h in half):
        return f"mean {mean}, variance {s2}, half widths {half}"
    return True if close(t_inside(float(g.t), n - 1), g.level / 100, 5e-5) else "the critical value does not belong to 95 %"


def ci_meaning(g, a):
    """What each option claims to be 95 %, computed for a normal model with standard deviation s.

    1. share of single deliveries inside the interval; 2. probability that a new sample mean falls into the interval of the
    first one (the difference of two means has twice the variance of one), averaged over first samples; 3. a fixed interval
    contains a fixed number or not: 0 or 1; 4. probability that the method captures the mean.
    """
    s, se, mean = float(g.s), float(g.s) / math.sqrt(g.n), float(g.mean)
    lo, hi = map(float, g.ci)
    half = (hi - lo) / 2 / se
    single = phi((hi - mean) / s) - phi((lo - mean) / s)
    again = 2 * phi(half / math.sqrt(2)) - 1
    method = 2 * phi(half) - 1
    if not (close(single, 0.08, 0.005) and close(again, 0.83, 0.015)):
        return f"the explanation says 8 % and 83 %, computed {single}, {again}"
    right = [i for i, v in enumerate([single, again, None, method]) if v is not None and close(v, g.level / 100, 0.01)]
    return right == [a]


def permutation(g, a):
    """All ways to call half of the plants group A: how often is the sum at least as far from the middle as observed?"""
    every = [int(x) for x in [*g.A, *g.B]]
    middle = Fraction(sum(every) * len(g.A), len(every))
    seen = abs(sum(int(x) for x in g.A) - middle)
    sums = [sum(every[i] for i in c) for c in itertools.combinations(range(len(every)), len(g.A))]
    if len(sums) != 70 or sorted(s for s in sums if s >= 58) != [58, 58, 59, 60]:
        return "the listed sums are wrong"
    p = Fraction(sum(abs(s - middle) >= seen for s in sums), len(sums))
    return p == frac(a) and p > frac(g.alpha)


def heads(n, p):
    """Distribution of the number of heads, toss by toss."""
    d = [Fraction(1)]
    for _ in range(int(n)):
        d = [x * (1 - p) + y * p for x, y in zip([*d, 0], [0, *d])]
    return d


def errors(g, a):
    def rejected(p):
        return sum(q for k, q in enumerate(heads(g.n, p)) if k <= g.low or k >= g.high)
    return rejected(Fraction(1, 2)) == frac(a[0]) and close(1 - rejected(frac(g.p)), a[1], 5e-5)


def p_meaning(g, a):
    """The probabilities that two options describe, from all sequences of votes; the other two depend on facts not given:
    the chance of "no preference" is computed for two base rates (and a clear preference of 9/10) and differs."""
    votes = [sum(v) for v in itertools.product((0, 1), repeat=int(g.n))]
    only_new = Fraction(votes.count(int(g.k)), len(votes))
    same = Fraction(sum(v in (0, int(g.n)) for v in votes), len(votes))
    given_votes = {b * only_new / (b * only_new + (1 - b) * Fraction(9, 10) ** int(g.n)) for b in (Fraction(1, 2), Fraction(9, 10))}
    if len(given_votes) != 2 or frac(g.p) in given_votes:
        return "the base rate should matter"
    return [i for i, v in enumerate([None, only_new, same, None]) if v == frac(g.p)] == [a]


def r_signed_square(points):
    """r * |r| exactly, from all pairs of points instead of the deviations from the means."""
    pairs = list(itertools.combinations([(frac(x), frac(y)) for x, y in points], 2))
    xy = sum((p[0] - q[0]) * (p[1] - q[1]) for p, q in pairs)
    xx = sum((p[0] - q[0]) ** 2 for p, q in pairs)
    yy = sum((p[1] - q[1]) ** 2 for p, q in pairs)
    return None if xx * yy == 0 else xy * abs(xy) / (xx * yy)


def confounder(g, a):
    inside = {r_signed_square(g.young), r_signed_square(g.old)}
    together, within = frac(a[0]), frac(a[1])
    return inside == {within * abs(within)} and r_signed_square([*g.young, *g.old]) == together * abs(together)


def fire(g, a):
    """The correlation is there (so option 2 is wrong), and it vanishes between towns of one size (so option 0 is wrong)."""
    all_towns = math.sqrt(r_signed_square([*g.small, *g.large]))
    same = all(len({y for _, y in towns}) == 1 for towns in (g.small, g.large))
    if not close(all_towns, 0.97, 0.005):
        return f"r = {all_towns}"
    return a == (1 if same else 0)


def two_studies(g, a):
    """d and z of both studies from the definition, the p-values of the text, and the interval of study B."""
    d_a, z_a, d_b, z_b, lo, hi = map(float, a)
    for (n, mean), d, z, p in ((g.a, d_a, z_a, 0.00006), (g.b, d_b, z_b, 0.11)):
        diff = float(mean) - float(g.mu)
        if not (close(d * float(g.sigma), diff, 1e-9) and close(z * float(g.sigma) / math.sqrt(n), diff, 1e-9)):
            return "d or z is wrong"
        if not close(2 * (1 - phi(z)), p, p / 15):
            return f"p = {2 * (1 - phi(z))}, the text says {p}"
    n, mean = g.b
    se = float(g.sigma) / math.sqrt(n)
    if not close(lo + hi, 2 * float(mean), 1e-9):
        return "the interval is not centred at the mean"
    return close(2 * phi((hi - lo) / 2 / se) - 1, g.level / 100, 1e-4)


def relevant(g, a):
    """The stated p-values fit the intervals, and one interval lies completely above the limit."""
    for mean, lo, hi, p in ([float(x) for x in o] for o in g.options):
        if not close(mean, (lo + hi) / 2, 1e-9):
            return f"{mean} is not the middle of its interval"
        exact = 2 * (1 - phi(abs(mean) / ((hi - lo) / 2 / 1.96)))
        if not (exact < p if p == 0.001 else close(exact, p, 0.005)):
            return f"p = {exact}, the option says {p}"
    return [i for i, o in enumerate(g.options) if o[1] >= g.limit] == [a]


CHECKS = {
    "ex-int-two-studies": two_studies,
    "chk-int-relevant": relevant,
    "ex-corr-confounder": confounder,
    "chk-corr-fire": fire,
    "ex-ht-permutation": permutation,
    "ex-ht-errors": errors,
    "chk-ht-meaning": p_meaning,
    "ex-ci-t": ci_t,
    "chk-ci-meaning": ci_meaning,
}
