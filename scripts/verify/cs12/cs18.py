"""CS18 functional dependencies: implication, the (unique) minimal cover, lossless binary decompositions, dependency
preservation and the stated BCNF decomposition procedure, on R(A, …, E/F).

expect() re-runs the textbook algorithms on `data` (attribute closures, the minimal-cover procedure, the binary
intersection rule, the Z-growing preservation test, the BCNF procedure) and rebuilds question, answer and steps.
chk() checks the stored answer by other routes: implication by the two-row semantics, the minimal cover as the set of
essential left-reduced dependencies of F+ (brute force over every subset), losslessness by the chase, preservation from
the projected dependency sets, and every BCNF result relation by brute force over its subsets."""
from itertools import combinations

from .common import letter, list_tex, multi, multi_tex, need, result, step

CID = "CS18"
KINDS = ["fd.implied", "fd.notImplied", "fd.split", "fd.decompose", "fd.extraneous", "fd.duplicate", "fd.redundant", "fd.intersect",
         "fd.closure", "fd.lossless", "fd.lossy", "fd.preserved", "fd.lost", "fd.stop", "result"]
LEVEL = {"implication": 1, "minimalCover": 2, "lossless": 3, "preserving": 4, "lostDependencies": 4,
         "bcnfDecomposition": 5}
NAMES = "ABCDEF"


def srt(s):
    return "".join(ch for ch in NAMES if ch in s)


def set_tex(s):
    return r"\{" + ", ".join(srt(s)) + r"\}"


def set_text(s):
    return "{" + ", ".join(srt(s)) + "}"


def fd_tex(l, r):
    return rf"{l} \to {r}"


def fd_opt(l, r):
    return {"tex": fd_tex(l, r), "text": f"{l}→{r}"}


def closure(x, fds):
    c = set(x)
    grown = True
    while grown:
        grown = False
        for l, r in fds:
            if set(l) <= c and not set(r) <= c:
                c |= set(r)
                grown = True
    return srt(c)


def choice(options, k):
    return {"form": {"t": "choice", "options": options, "k": k}}


def choice_tex(options, k):
    return rf"{letter(k)}\; {options[k]['tex']}"


LOSSLESS = [
    {"tex": r"\forall r:\; \pi_{R_{1}}(r) \bowtie \pi_{R_{2}}(r) = r", "text": "for every r: π_R1(r) ⋈ π_R2(r) = r"},
    {"tex": r"\exists r:\; \pi_{R_{1}}(r) \bowtie \pi_{R_{2}}(r) \supsetneq r",
     "text": "for some r: π_R1(r) ⋈ π_R2(r) ⊋ r"},
]


def preserve_options(k):
    u = r" \cup ".join(f"F_{{{i + 1}}}" for i in range(k))
    t = " ∪ ".join(f"F{i + 1}" for i in range(k))
    return [{"tex": rf"({u})^{{+}} = F^{{+}}", "text": f"({t})+ = F+"},
            {"tex": rf"({u})^{{+}} \neq F^{{+}}", "text": f"({t})+ ≠ F+"}]


def check_data(d):
    n = d["n"]
    need(n in (5, 6), "five or six attributes")
    attrs = NAMES[:n]
    for l, r in d["fds"]:
        need(l == srt(l) and r == srt(r) and l and r and set(l + r) <= set(attrs), "dependency over R")
        need(not set(l) & set(r), "right side disjoint from the left")
    return attrs


def minimal_cover(fds):
    cur = [[l, a] for l, r in fds for a in r]
    steps = [step("fd.split", "F' = \\{" + r",\; ".join(fd_tex(l, a) for l, a in cur) + "\\}")]
    for f in cur:
        for b in list(f[0]):
            if len(f[0]) < 2 or b not in f[0]:
                continue
            x = f[0].replace(b, "")
            c = closure(x, cur)
            if f[1] in c:
                before = fd_tex(*f)
                f[0] = x
                steps.append(step("fd.extraneous", rf"{before}:\; {set_tex(x)}^{{+}} = {set_tex(c)} \ni {f[1]} "
                                                   rf"\Rightarrow {fd_tex(*f)}", {"a": b}))
    keep = [all(cur[j] != f for j in range(i)) for i, f in enumerate(cur)]
    for i, f in enumerate(cur):
        if not keep[i]:
            steps.append(step("fd.duplicate", fd_tex(*f)))
    for i, f in enumerate(cur):
        if not keep[i]:
            continue
        others = [g for j, g in enumerate(cur) if j != i and keep[j]]
        c = closure(f[0], others)
        if f[1] in c:
            keep[i] = False
            steps.append(step("fd.redundant", rf"{fd_tex(*f)}:\; {set_tex(f[0])}^{{+}} = {set_tex(c)} \ni {f[1]}"))
    return [f"{l}→{a}" for (l, a), k in zip(cur, keep) if k], steps


def preserved_z(l, r, parts, fds):
    z = set(l)
    grown = True
    while grown:
        grown = False
        for p in parts:
            add = set(closure(srt(z & set(p)), fds)) & set(p)
            if not add <= z:
                z |= add
                grown = True
    return srt(z), set(r) <= z


def bcnf_split(attrs, fds):
    rels = [attrs]
    steps = []
    while True:
        hit = None
        for i, s in enumerate(rels):
            for l, r in fds:
                if not set(l) <= set(s):
                    continue
                c = closure(l, fds)
                cs = srt(set(c) & set(s))
                if cs == l or cs == s:
                    continue
                hit = (i, s, l, r, cs, srt(set(l) | (set(s) - set(c))))
                break
            if hit:
                break
        if not hit:
            return rels, steps
        i, s, l, r, s1, s2 = hit
        steps.append(step("fd.decompose", rf"{set_tex(s)}:\; {fd_tex(l, r)},\; {set_tex(l)}^{{+}} \cap S = {set_tex(s1)} "
                                      rf"\Rightarrow {set_tex(s1)},\; {set_tex(s2)}"))
        rels[i:i + 1] = [s1, s2]
        need(len(steps) < 20, "the procedure stops")


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL[kind] == ex["difficulty"], "level and kind agree")
    n = d["n"]
    attrs = check_data(d)
    fds = [tuple(f) for f in d["fds"]]
    head = [f"R({', '.join(attrs)})", "F = \\{" + r",\; ".join(fd_tex(l, r) for l, r in fds) + "\\}"]
    parts = d.get("parts")
    if parts:
        head.append(r",\; ".join(f"R_{{{i + 1}}}({', '.join(p)})" for i, p in enumerate(parts)))
    if kind == "implication":
        options = [fd_opt(l, r) for l, r in d["opts"]]
        ks, steps = [], []
        for i, (x, y) in enumerate(d["opts"]):
            c = closure(x, fds)
            ok = set(y) <= set(c)
            if ok:
                ks.append(i)
            steps.append(step("fd.implied" if ok else "fd.notImplied",
                              rf"{set_tex(x)}^{{+}} = {set_tex(c)} {r'\supseteq' if ok else r'\not\supseteq'} {set_tex(y)}"))
        head.append(list_tex(options))
        steps.append(result(multi_tex(options, ks)))
        ans = multi(options, ks)
    elif kind == "minimalCover":
        cover, steps = minimal_cover(fds)
        options = [fd_opt(l, r) for l, r in d["opts"]]
        ks = [i for i, o in enumerate(options) if o["text"] in cover]
        need(len(ks) == len(cover), "every cover dependency is shown")
        head.append(list_tex(options))
        steps.append(result(multi_tex(options, ks)))
        ans = multi(options, ks)
    elif kind == "lossless":
        r1, r2 = parts
        inter = srt(set(r1) & set(r2))
        need(inter and set(r1) | set(r2) == set(attrs), "a decomposition with a common attribute")
        c = closure(inter, fds)
        in1, in2 = set(r1) <= set(c), set(r2) <= set(c)
        k = 0 if in1 or in2 else 1
        steps = [step("fd.intersect", rf"R_{{1}} \cap R_{{2}} = {set_tex(inter)}"),
                 step("fd.closure", rf"{set_tex(inter)}^{{+}} = {set_tex(c)}"),
                 step("fd.lossless", rf"{set_tex(inter)}^{{+}} \supseteq {'R_{1}' if in1 else 'R_{2}'}") if k == 0 else
                 step("fd.lossy", rf"{set_tex(inter)}^{{+}} \not\supseteq R_{{1}},\; {set_tex(inter)}^{{+}} \not\supseteq R_{{2}}"),
                 result(choice_tex(LOSSLESS, k))]
        head.append(list_tex(LOSSLESS))
        ans = choice(LOSSLESS, k)
    elif kind in ("preserving", "lostDependencies"):
        need(set("".join(parts)) == set(attrs), "the relations cover R")
        res = [preserved_z(l, r, parts, fds) for l, r in fds]
        steps = [step("fd.preserved" if ok else "fd.lost", rf"{fd_tex(l, r)}:\; Z = {set_tex(z)} {r'\ni' if ok else r'\not\ni'} {r}")
                 for (l, r), (z, ok) in zip(fds, res)]
        lost = [i for i, (_, ok) in enumerate(res) if not ok]
        if kind == "lostDependencies":
            options = [fd_opt(l, r) for l, r in fds]
            need(0 < len(lost) < len(fds), "some but not all lost")
            head.append(list_tex(options))
            steps.append(result(multi_tex(options, lost)))
            ans = multi(options, lost)
        else:
            options = preserve_options(len(parts))
            k = 1 if lost else 0
            head.append(list_tex(options))
            steps.append(result(choice_tex(options, k)))
            ans = choice(options, k)
    else:
        rels, steps = bcnf_split(attrs, fds)
        options = [{"tex": set_tex(s), "text": set_text(s)} for s in d["sets"]]
        ks = [i for i, s in enumerate(d["sets"]) if s in rels]
        need(len(ks) == len(rels), "every result relation is shown")
        steps.append(step("fd.stop", r",\; ".join(set_tex(s) for s in rels)))
        steps.append(result(multi_tex(options, ks)))
        head.append(list_tex(options))
        ans = multi(options, ks)
    q = r"\begin{array}{c}" + r" \\[4pt] ".join(head) + r"\end{array}"
    return q, ans, steps


# ---------------------------------------------------------------- independent checks
def subsets(s):
    return ["".join(c) for k in range(len(s) + 1) for c in combinations(s, k)]


def implies(attrs, fds, x, y):
    """Two-row semantics: every agreement set closed under F that contains X contains Y."""
    for s in subsets(attrs):
        ss = set(s)
        if all(not set(l) <= ss or set(r) <= ss for l, r in fds) and set(x) <= ss and not set(y) <= ss:
            return False
    return True


def chase(attrs, fds, r1, r2):
    rows = [[("a" if ch in ri else f"b{k}") for ch in attrs] for k, ri in enumerate((r1, r2))]
    changed = True
    while changed:
        changed = False
        for l, r in fds:
            if all(rows[0][attrs.index(ch)] == rows[1][attrs.index(ch)] for ch in l):
                for ch in r:
                    i = attrs.index(ch)
                    if rows[0][i] != rows[1][i]:
                        v = "a" if "a" in (rows[0][i], rows[1][i]) else rows[0][i]
                        rows[0][i] = rows[1][i] = v
                        changed = True
    return any(all(v == "a" for v in row) for row in rows)


def chk(ex):
    d = ex["data"]
    attrs = NAMES[:d["n"]]
    fds = [tuple(f) for f in d["fds"]]
    f = ex["answer"]["value"]["form"]
    texts = [o["text"] for o in f["options"]]
    kind = d["kind"]
    if kind == "implication":
        want = [i for i, (x, y) in enumerate(d["opts"]) if implies(attrs, fds, x, y)]
        need(f["ks"] == want and 0 < len(want) < len(texts), "implied dependencies")
    elif kind == "minimalCover":
        single = [(l, a) for l, r in fds for a in r]
        cand = [(x, a) for x in subsets(attrs) if x for a in attrs if a not in x and implies(attrs, single, x, a)
                and not any(implies(attrs, single, x.replace(b, ""), a) for b in x if len(x) > 1)]
        ess = [g for i, g in enumerate(cand) if not implies(attrs, cand[:i] + cand[i + 1:], g[0], g[1])]
        need(all(implies(attrs, ess, l, a) for l, a in single), "the minimal cover is unique")
        cover = {f"{l}→{a}" for l, a in ess}
        need({texts[k] for k in f["ks"]} == cover, "the cover selected exactly")
    elif kind == "lossless":
        need(f["k"] == (0 if chase(attrs, fds, *d["parts"]) else 1), "chase")
    elif kind in ("preserving", "lostDependencies"):
        g = [(x, a) for p in d["parts"] for x in subsets(p) for a in p if a not in x and implies(attrs, fds, x, a)]
        lost = [i for i, (l, r) in enumerate(fds) if not implies(attrs, g, l, r)]
        if kind == "preserving":
            need(f["k"] == (1 if lost else 0), "preservation")
        else:
            need(f["ks"] == lost, "lost dependencies")
    else:
        chosen = [d["sets"][k] for k in f["ks"]]
        need(len(chosen) >= 2 and set("".join(chosen)) == set(attrs), "the relations cover R")
        for s in chosen:
            for x in subsets(s):
                c = {a for a in s if implies(attrs, fds, x, a)}
                need(c == set(x) or c == set(s), f"{s} in BCNF")
        need(sorted(chosen) == sorted(bcnf_split(attrs, fds)[0]), "the stated procedure's result")
