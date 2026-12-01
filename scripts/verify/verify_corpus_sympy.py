"""Independent SymPy verification of the published V2 mathematics corpus.

Re-derives every answer from the record's structured `data` using SymPy (never from solution steps or the
TypeScript engines), checks uniqueness/rank conditions, integer answers, duplicate fingerprints, id uniqueness,
manifest checksums and counts. Writes sympy-verification.json (see report_dir) and, with --stamp, records the
result in each category manifest (validation.sympy).

Usage: python -I scripts/verify/verify_corpus_sympy.py [--stamp] [--only C04,C05] [--sample N]
"""
import hashlib
import json
import multiprocessing as mp
import os
import sys
import time
from fractions import Fraction

import sympy as sp

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATA = os.path.join(ROOT, "app", "frontend", "public", "data")
X = sp.Symbol("x")


def R(v):
    return sp.Rational(str(v))


def M(a):
    return sp.Matrix([[R(v) for v in row] for row in a])


# ------------------------------------------------------------------ per-category checks
def chk_det(ex):
    d, v = ex["data"], ex["answer"]["value"]
    if d["kind"] == "evaluate":
        val = M(d["A"]).det()
        assert val == v["det"], f"det {val} != {v['det']}"
        assert isinstance(v["det"], int)
        return
    A = sp.Matrix([[X * c[0] + c[1] if isinstance(c, list) else R(c) for c in row] for row in d["A"]])
    sols = sp.solve(sp.Eq(sp.expand(A.det()), d["rhs"]), X)
    assert sols == [v["x"]], f"det-eq sols {sols} != {v['x']}"


def chk_sys(ex):
    d, v = ex["data"], ex["answer"]["value"]
    A, b = M(d["A"]), M([[t] for t in d["b"]])
    assert A.rank() == len(d["vars"]), "rank"
    syms = sp.symbols(" ".join(d["vars"]))
    syms = syms if isinstance(syms, tuple) else (syms,)
    sol = sp.linsolve((A, b), *syms)
    assert len(sol) == 1, "not unique"
    (s,) = list(sol)
    exp = [v[k] for k in d["vars"]]
    assert list(s) == exp, f"{list(s)} != {exp}"
    assert all(isinstance(t, int) for t in exp)
    if ex["category"] == "C02":
        D = A.det()
        assert D == d["D"] and D != 0
        for j, Dj in enumerate(d["Ds"]):
            Aj = A.copy()
            Aj[:, j] = b
            assert Aj.det() == Dj, "Dj"


def node_expr(n):
    t = n["t"]
    if t == "term":
        return R(n["c"]) * (X if n["x"] else 1)
    if t == "sum":
        return sp.Add(*[node_expr(i) for i in n["items"]]) if n["items"] else sp.Integer(0)
    if t == "group":
        return R(n["k"]) * node_expr(n["in"])
    if t == "frac":
        return R(n["k"]) * node_expr(n["in"]) / n["den"]
    raise ValueError(t)


def chk_lin(ex):
    e = ex["data"]["eq"]
    sols = sp.solve(sp.Eq(node_expr(e["L"]), node_expr(e["R"])), X)
    assert sols == [ex["answer"]["value"]["x"]], f"{sols}"


def chk_poly(ex):
    d = ex["data"]
    A = M(d["A"])
    P = sp.zeros(A.rows)
    for k, c in enumerate(d["coefs"]):
        P += c * (A ** k)
    assert P == M(ex["answer"]["value"]["P"])


def chk_cof(ex):
    A = M(ex["data"]["A"])
    C = A.cofactor_matrix()
    v = ex["answer"]["value"]
    assert C == M(v["C"])
    if "adj" in v:
        assert A.adjugate() == M(v["adj"])


def chk_triple(ex):
    d, v = ex["data"], ex["answer"]["value"]
    a, b, c = (sp.Matrix(d[k]) for k in ("a", "b", "c"))
    if d["form"] in ("left", "both"):
        assert a.cross(b.cross(c)) == sp.Matrix(v["left"])
    if d["form"] in ("right", "both"):
        assert (a.cross(b)).cross(c) == sp.Matrix(v["right"])


def chk_seidel(ex):
    d, v = ex["data"], ex["answer"]["value"]
    A, b = M(d["A"]), M([[t] for t in d["b"]])
    n = A.rows
    for i in range(n):
        assert abs(A[i, i]) > sum(abs(A[i, j]) for j in range(n) if j != i), "not strictly diagonally dominant"
    exact = list(A.LUsolve(b))
    assert exact == list(v["exact"].values()), "exact"
    x = [Fraction(t) for t in d["x0"]]
    tol = Fraction(d["tolerance"])
    Af = [[Fraction(int(A[i, j])) for j in range(n)] for i in range(n)]
    bf = [Fraction(t) for t in d["b"]]
    k, conv = 0, False
    for k in range(1, d["iterations"] + 1):
        ch = Fraction(0)
        for i in range(n):
            nx = (bf[i] - sum(Af[i][j] * x[j] for j in range(n) if j != i)) / Af[i][i]
            ch = max(ch, abs(nx - x[i]))
            x[i] = nx
        if ch < tol:
            conv = True
            break
    assert k == v["iterationsPerformed"] and conv == v["converged"], "iteration/convergence claim"
    for i in range(n):
        assert abs(float(x[i]) - float(v["approximation"][i])) <= 10 ** (-d["digits"]), "approximation"


def me_residual(d, Xm):
    k = [R(s) for s in d["k"]]
    mats = {name: M(a) for name, a in d["mats"].items()}
    A, B, C = mats.get("A"), mats.get("B"), mats.get("C")
    f = d["form"]
    n = d["n"]
    if f == "basic":
        return Xm + A - B
    if f == "scalar":
        return k[0] * Xm - A - B
    if f == "both_sides":
        return k[0] * Xm + A - (k[1] * Xm + B)
    if f == "transpose":
        return k[0] * Xm + A.T - B
    if f == "parentheses":
        return k[0] * (Xm - A) + B - C
    if f == "nested":
        return k[0] * (k[1] * (Xm + A) - B) - C
    if f == "fractional":
        return k[0] * (Xm + A) - B
    if f == "multiple_known":
        return k[0] * Xm + A - B - C
    if f == "AX":
        return A * Xm - B
    if f == "XA":
        return Xm * A - B
    if f == "AXB":
        return A * Xm * B - C
    if f == "combined":
        return A * Xm + k[0] * Xm - B
    raise ValueError(f)


def chk_me(ex):
    d = ex["data"]
    n = d["n"]
    syms = sp.symbols(f"x0:{n * n}")
    Xm = sp.Matrix(n, n, syms)
    eqs = list(me_residual(d, Xm))
    sol = sp.solve(eqs, syms, dict=True)
    assert len(sol) == 1 and len(sol[0]) == n * n, "not unique"
    got = [[sol[0][syms[i * n + j]] for j in range(n)] for i in range(n)]
    assert got == ex["answer"]["value"]["X"], f"{got}"


def chk_mq(ex):
    d = ex["data"]
    syms = sp.symbols(" ".join(d["vars"]))
    syms = syms if isinstance(syms, tuple) else (syms,)

    def side(terms):
        tot = sp.zeros(d["n"])
        for t in terms:
            m = sp.Matrix([[sum(R(c) * s for c, s in zip(e["c"], syms)) + R(e["k"]) for e in row] for row in t["M"]])
            tot += R(t["s"]) * m
        return tot

    eqs = [e for e in list(side(d["lhs"]) - side(d["rhs"])) if e != 0]
    sol = sp.solve(eqs, syms, dict=True)
    assert len(sol) == 1 and len(sol[0]) == len(syms), "not unique"
    exp = ex["answer"]["value"]
    assert all(sol[0][s] == exp[str(s)] for s in syms), f"{sol}"


CHECKS = {
    "C01-A": chk_det, "C01-B": chk_det, "C02": chk_sys, "C03": chk_sys, "C07": chk_sys, "C08": chk_sys,
    "C04": chk_lin, "C05": chk_lin, "C06": chk_lin, "C09": chk_poly, "C10": chk_cof, "C11": chk_triple,
    "C12": chk_seidel, "C13": chk_me, "C14": chk_mq,
}


def verify_file(args):
    path, sample = args
    raw = open(path, "rb").read()
    doc = json.loads(raw)
    fails, n = [], 0
    for i, ex in enumerate(doc["exercises"]):
        if sample and i % sample:
            continue
        n += 1
        try:
            assert ex["verification"]["passed"] is True
            CHECKS[ex["category"]](ex)
        except Exception as e:  # noqa: BLE001
            fails.append({"id": ex["id"], "error": repr(e)[:300]})
    meta = [(ex["id"], ex["fingerprint"], ex.get("crossFingerprint"), ex["category"]) for ex in doc["exercises"]]
    return path, hashlib.sha256(raw).hexdigest(), n, fails, meta


def report_dir(stamp, partial, env=None):
    """Folder for sympy-verification.json (AUD-018, same rule as app/frontend/scripts/evidence.ts).

    The tracked reports/data/ copy is the evidence for the published corpus: only a full run replaces it, and only
    when that run stamps the manifests (--stamp) or evidence is refreshed on purpose (ALGEVIA_EVIDENCE=1). Ordinary
    checks and partial runs (--only, --sample) write to the git-ignored reports/local/latest/data/.
    """
    env = os.environ if env is None else env
    if not partial and (stamp or env.get("ALGEVIA_EVIDENCE") == "1"):
        return os.path.join(ROOT, "reports", "data")
    return os.path.join(ROOT, "reports", "local", "latest", "data")


def main():
    stamp = "--stamp" in sys.argv
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else None
    sample = int(sys.argv[sys.argv.index("--sample") + 1]) if "--sample" in sys.argv else 0
    root = json.load(open(os.path.join(DATA, "manifest.json"), encoding="utf-8"))
    t0 = time.time()
    jobs, manifests = [], {}
    for c in root["categories"]:
        if only and c["id"] not in only:
            continue
        mpath = os.path.join(DATA, c["manifest"])
        man = json.load(open(mpath, encoding="utf-8"))
        manifests[c["id"]] = (mpath, man)
        for f in man["files"]:
            jobs.append((os.path.join(os.path.dirname(mpath), f["path"]), sample))
    with mp.Pool(max(1, (os.cpu_count() or 2) - 1)) as pool:
        results = pool.map(verify_file, jobs, chunksize=1)
    by_path = {r[0]: r for r in results}
    report = {"tool": f"sympy {sp.__version__}", "date": time.strftime("%Y-%m-%d %H:%M:%S"), "sampleEvery": sample or 1, "categories": [], "duplicates": {}}
    ids, fps, cross = {}, {}, {}
    total_checked = total_fail = 0
    for cid, (mpath, man) in manifests.items():
        checked, fails, sha_bad, count = 0, [], [], 0
        for f in man["files"]:
            p = os.path.join(os.path.dirname(mpath), f["path"])
            _, sha, n, fl, meta = by_path[p]
            if sha != f["sha256"]:
                sha_bad.append(f["path"])
            checked += n
            fails += fl
            count += len(meta)
            for (i, fp, cf, cat) in meta:
                ids[i] = ids.get(i, 0) + 1
                fps[(cat, fp)] = fps.get((cat, fp), 0) + 1
                if cf:
                    cross[cf] = cross.get(cf, 0) + 1
        ok = not fails and not sha_bad and count == man["exerciseCount"]
        report["categories"].append({"id": cid, "records": count, "manifestCount": man["exerciseCount"], "checked": checked, "failed": len(fails), "failures": fails[:20], "checksumMismatches": sha_bad, "passed": ok})
        total_checked += checked
        total_fail += len(fails)
        if stamp:
            man["validation"]["sympy"] = ("passed" if ok else "FAILED") + f" ({report['date']}, {report['tool']}, checked {checked}/{count})"
            json.dump(man, open(mpath, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    report["duplicates"] = {
        "duplicateIds": [k for k, v in ids.items() if v > 1][:50],
        "duplicateFingerprints": sum(1 for v in fps.values() if v > 1),
        "duplicateCrossFingerprints": sum(1 for v in cross.values() if v > 1),
    }
    report["totals"] = {"records": sum(c["records"] for c in report["categories"]), "checked": total_checked, "failed": total_fail, "seconds": round(time.time() - t0, 1)}
    report["passed"] = total_fail == 0 and all(c["passed"] for c in report["categories"]) and not report["duplicates"]["duplicateIds"] and report["duplicates"]["duplicateFingerprints"] == 0 and report["duplicates"]["duplicateCrossFingerprints"] == 0
    out_dir = report_dir(stamp, partial=bool(only or sample))
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "sympy-verification.json")
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1)
    print(json.dumps({k: report[k] for k in ("totals", "duplicates", "passed")}, indent=1))
    for c in report["categories"]:
        print(c["id"], c["records"], "checked", c["checked"], "failed", c["failed"], "OK" if c["passed"] else "FAIL", c["failures"][:2])
    print("report written to", os.path.relpath(out_path, ROOT).replace(os.sep, "/"))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
