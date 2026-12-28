"""Checks for the lessons on linear algebra and numerical methods (batch linear-algebra).

The iterates of Gauss-Seidel are recomputed by the matrix form of the method, (D + L) x_new = b - U x_old, solved with
SymPy; the lessons use one formula per unknown. Rounding: half away from zero, as in the exercise engine of C12.
"""
import sympy as sp


def sweeps(A, b, x0, n):
    """The iterates x(1) .. x(n) of the Gauss-Seidel method, exact."""
    A, b, x = sp.Matrix(A), sp.Matrix(b), sp.Matrix(x0)
    m = A.shape[0]
    low = sp.Matrix(m, m, lambda i, j: A[i, j] if j <= i else 0)
    up = A - low
    out = []
    for _ in range(int(n)):
        x = low.LUsolve(b - up * x)
        out.append(list(x))
    return out


def rounded(x, digits):
    s = 10 ** int(digits)
    q = sp.floor(abs(x) * s + sp.Rational(1, 2)) / s
    return -q if x < 0 else q


def dominant(A):
    return all(2 * abs(r[i]) > sum(abs(v) for v in r) for i, r in enumerate(A))


def after(given, answer):
    if not dominant(given.A):
        return "the text says that the method converges, but the matrix is not strictly diagonally dominant"
    return sweeps(given.A, given.b, [0] * len(given.b), given.n)[-1] == list(answer)


def tolerance(given, answer):
    n, *x = answer
    if not 1 <= n <= 50:
        return False
    xs = [[0] * len(given.b), *sweeps(given.A, given.b, [0] * len(given.b), n)]
    change = [max(abs(p - q) for p, q in zip(u, v)) for u, v in zip(xs, xs[1:])]
    return change[-1] < given.tol and all(c >= given.tol for c in change[:-1]) and xs[-1] == x


def three(given, answer):
    x = sweeps(given.A, given.b, [0, 0, 0], given.n)[-1]
    exact = sp.Matrix(given.A).LUsolve(sp.Matrix(given.b))
    return dominant(given.A) and [rounded(v, given.digits) for v in x] == list(answer) and list(exact) == [1, -1, 2]


def reorder(given, answer):
    if dominant(given.A):
        return "the system is dominant as written"
    A, b = given.A[::-1], given.b[::-1]
    first = sweeps(given.A, given.b, [0, 0], 2)
    return dominant(A) and first[0] == [7, 21] and first[1][0] == -98 and sweeps(A, b, [0, 0], given.n)[-1] == list(answer)


def factor(given, answer):
    """The error of y in successive iterations, measured from the exact solution."""
    exact = sp.Matrix(given.A).LUsolve(sp.Matrix(given.b))
    err = [-exact[1], *(x[1] - exact[1] for x in sweeps(given.A, given.b, [0, 0], 4))]
    return not dominant(given.A) and abs(answer) < 1 and all(v == answer * u for u, v in zip(err, err[1:]))


def plate(given, answer):
    A = [[4, -1], [-1, 4]]
    b = [sum(given.P), sum(given.Q)]
    return list(sp.Matrix(A).LUsolve(sp.Matrix(b))) == [16, 12] and sweeps(A, b, [0, 0], given.n)[-1] == list(answer)


def first_y(given, answer):
    return sweeps(given.A, given.b, [0, 0], 1)[0][1] == answer


def conclusion(given, answer):
    x = sweeps(given.A, [0, 0], [0, 1], 2)  # solution (0, 0), so the values are the errors
    says = [None, sp.Rational(2, 3), sp.Rational(4, 3)]
    right = [i for i, f in enumerate(says) if f is not None and x[0][1] == f and x[1][1] == f**2]
    return right == [answer] and not dominant(given.A)


def with_start(given, answer):
    return sweeps(given.A, given.b, given.start, 1)[0] == list(answer)


CHECKS = {
    "ex-seidel-one-iteration": after,
    "ex-seidel-tolerance": tolerance,
    "ex-seidel-three-unknowns": three,
    "ex-seidel-reorder": reorder,
    "ex-seidel-not-necessary": factor,
    "ex-seidel-plate": plate,
    "chk-seidel-first": first_y,
    "chk-seidel-conclusion": conclusion,
    "ex-fml-gauss-seidel": with_start,
}
