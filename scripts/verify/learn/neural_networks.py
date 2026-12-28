"""Checks of the lessons on neural networks that a single claim cannot express (the name differs from networks.py, which
belongs to the lessons on computer networks).

Forward passes are recomputed neuron by neuron with exact fractions (the lessons use matrix products). Derivatives are
compared with central difference quotients of the recomputed loss, never with the chain rule of the lessons. Where the loss
is a quadratic function of one weight and no ReLU changes its state within the step, the central quotient is exact.
"""
import math
from fractions import Fraction as F


def fr(v):
    return [fr(x) for x in v] if isinstance(v, (list, tuple)) else F(int(v.p), int(v.q)) if hasattr(v, "p") else F(v)


def relu(z):
    return z if z > 0 else F(0)


def dense(W, b, x, g):
    out = []
    for i in range(len(W)):
        z = b[i]
        for j in range(len(x)):
            z += W[i][j] * x[j]
        out.append(g(z))
    return out


def same(found, answer):
    a = fr(answer)
    return True if found == a else f"recomputed {found}, the text says {a}"


def numbers(form):
    """The rational numbers of a tuple form; anything else in it is an error."""
    if form["t"] != "tuple" or any(x["t"] != "num" or x["d"] != 1 or x["c"][1:] != [0, 0, 0] for x in form["items"]):
        raise ValueError("not a tuple of rational numbers")
    return [x["c"][0] for x in form["items"]]


def forward(g, a):
    h = dense(fr(g.W), fr(g.b), fr(g.x), relu)
    return same(dense([fr(g.v)], [fr(g.c)], h, lambda z: z)[0], a)


def collapse(g, a):
    # the single neuron is read off three points of the plane, then tested at others
    f = lambda x: dense([fr(g.v)], [fr(g.c)], dense(fr(g.W), fr(g.b), fr(x), lambda z: z), lambda z: z)[0]  # noqa: E731
    c = f([0, 0])
    w1, w2 = f([1, 0]) - c, f([0, 1]) - c
    if any(f([p, q]) != w1 * p + w2 * q + c for p in range(-3, 4) for q in range(-3, 4)):
        return "not a single neuron"
    return same([w1, w2, c], a)


def slope(f, p, i, h=F(1, 10**6)):
    """Central difference quotient of f in the coordinate i; exact when f is quadratic in it."""
    up, down = list(p), list(p)
    up[i] += h
    down[i] -= h
    return (f(up) - f(down)) / (2 * h)


def step(f, p, eta):
    return [p[i] - eta * slope(f, p, i) for i in range(len(p))]


def one_step(f, losses):
    """One step on a quadratic loss of two weights; losses: the answer also states the loss before and after."""
    def check(g, a):
        p = fr(g.p)
        q = step(f, p, fr(g.eta))
        return same(q + ([f(p), f(q)] if losses else []), a)
    return check


def regression_step(g, a):
    pts = fr(g.points)
    f = lambda p: sum((p[0] * x + p[1] - t) ** 2 for x, t in pts) / len(pts)  # noqa: E731
    p = fr(g.start)
    q = step(f, p, fr(g.eta))
    return same([*q, f(p), f(q)], a)


def learning_rates(g, a):
    f = lambda p: fr(g.c) * p[0] ** 2  # noqa: E731
    out = []
    for eta in fr(g.rates):
        p = [fr(g.w0)]
        for _ in range(int(g.steps)):
            p = step(f, p, eta)
        out.append(p[0])
    return same(out, a)


def stationary(g, a):
    # for w^4 the central quotient differs from the derivative by 4 w h^2: compare within a tolerance
    f = lambda p: p[0] ** 4 - 2 * p[0] ** 2  # noqa: E731
    out = [step(f, [w], fr(g.eta))[0] for w in fr(g.starts)]
    if any(abs(x - y) > F(1, 10**9) for x, y in zip(out, fr(a))):
        return f"recomputed {[float(x) for x in out]}"
    ends = []
    for w in fr(g.starts):
        w = float(w)
        for _ in range(500):
            w -= float(g.eta) * (4 * w**3 - 4 * w)
        ends.append(round(w, 6))
    return True if ends == [0, 1, -1] else f"the long run ends at {ends}"


def narrow_valley(g, a):
    if g.k != g.ratio**2:
        return "the second derivative is the square of the ratio of the scales"
    f = lambda p: (p[0] ** 2 + fr(g.k) * p[1] ** 2) / 2  # noqa: E731
    p, n = fr(g.start), 0
    while p[0] >= g.bound:
        p, n = step(f, p, fr(g.eta)), n + 1
    scaled = step(lambda p: (p[0] ** 2 + p[1] ** 2) / 2, [fr(g.start)[0], fr(g.ratio) * fr(g.start)[1]], F(1))
    return same(n, a) if scaled == [0, 0] else "the scaled problem is not solved in one step"


def network_loss(p, x, t):
    """Half the squared error of a network with two inputs, two hidden ReLU neurons and one output.
    p: the four hidden weights by rows, the two biases, the two output weights."""
    h = dense([p[0:2], p[2:4]], p[4:6], x, relu)
    return (p[6] * h[0] + p[7] * h[1] - t) ** 2 / 2


def network_gradient(g):
    p = [*fr(g.W)[0], *fr(g.W)[1], *fr(g.b), *fr(g.v)]
    return [slope(lambda q: network_loss(q, fr(g.x), fr(g.t)), p, i) for i in range(8)]


def network(g, a):
    d = network_gradient(g)
    return same([*d[6:8], [d[0:2], d[2:4]]], a)


def silent(g, a):
    d = network_gradient(g)
    return same([d[0:2], d[2:4]], a)


def chain(g, a):
    f = lambda p: (p[0] * relu(p[1] * fr(g.x) + p[2]) - fr(g.t)) ** 2 / 2  # noqa: E731
    p = fr([g.w2, g.w1, g.get("b", 0)])
    d = [slope(f, p, i) for i in range(3)]
    return same(d if isinstance(a, list) else d[1], a)


def batch_gradient(g, a):
    def mean_loss(examples):
        return lambda p: sum((p[0] * x - t) ** 2 for x, t in examples) / (2 * len(examples))
    one, two = fr(g.first), fr(g.second)
    return same([slope(mean_loss(e), [fr(g.w)], 0) for e in (one + two, one, two)], a)


def cross_entropy(z, c):
    return math.log(sum(math.exp(v) for v in z)) - z[c]


def score_gradient(z, c, h=1e-5):
    return [(cross_entropy([v + h * (i == j) for j, v in enumerate(z)], c)
             - cross_entropy([v - h * (i == j) for j, v in enumerate(z)], c)) / (2 * h) for i in range(len(z))]


def close(found, answer, tol):
    ok = len(found) == len(answer) and all(abs(x - float(y)) < tol for x, y in zip(found, answer))
    return True if ok else f"recomputed {found}"


def softmax(g, a):
    # each probability is e to the minus loss that its class would have
    z = [math.log(g.p), math.log(g.q), 0.0]
    if a[3] != F(round(cross_entropy(z, 1), 3)).limit_denominator(1000):
        return "the loss is wrong"
    return close([math.exp(-cross_entropy(z, i)) for i in range(3)] + score_gradient(z, 1), a[:3] + a[4:], 1e-8)


def signal(g, a):
    return close(score_gradient([math.log(p) for p in g.p], int(g.c) - 1), numbers(a), 1e-8)


def vanishing(g, a):
    """The derivative of the last output with respect to the first sum, by a difference quotient through the whole chain."""
    def factor(w, act, z0):
        w = float(w)
        def run(z):
            for _ in range(int(g.n)):
                z = w * act(z) + z0 - w * act(z0)  # the bias keeps every sum at z0
            return z
        h = 1e-4
        return (run(z0 + h) - run(z0 - h)) / (2 * h)
    logistic = lambda z: 1 / (1 + math.exp(-z))  # noqa: E731
    found = [factor(g.w[0], logistic, float(g.z)), factor(g.w[1], logistic, float(g.z)), factor(g.w[2], lambda z: max(0.0, z), 1.0)]
    return True if all(abs(x / float(y) - 1) < 1e-4 for x, y in zip(found, a)) and len(a) == 3 else f"recomputed {found}"


def early_stopping(g, a):
    v = list(g.validation)
    for end in range(1, len(v) + 1):
        best = min(range(end), key=lambda i: v[i])
        if end - 1 - best >= g.patience:
            return same([end, best + 1], a)
    return "the rule never stops"


CHECKS = {
    "ex-train-batch-gradient": batch_gradient,
    "ex-train-softmax": softmax,
    "chk-train-signal": signal,
    "ex-train-vanishing": vanishing,
    "ex-train-twins": silent,
    "ex-train-early-stopping": early_stopping,
    "ex-bp-chain": chain,
    "chk-bp-chain": chain,
    "ex-bp-network": network,
    "ex-bp-silent": silent,
    "ex-fml-gradient-step": one_step(lambda p: p[0] ** 2 + p[0] * p[1] + p[1] ** 2, True),
    "ex-gd-two-weights": one_step(lambda p: (p[0] - 1) ** 2 + 2 * (p[1] + 2) ** 2, True),
    "ex-gd-regression": regression_step,
    "ex-gd-learning-rates": learning_rates,
    "ex-gd-stationary": stationary,
    "ex-gd-narrow-valley": narrow_valley,
    "chk-gd-together": lambda g, a: one_step(lambda p: (p[0] + 2 * p[1] - 3) ** 2, False)(g, numbers(a)),
    "ex-nn-forward": forward,
    "ex-nn-collapse": collapse,
}
