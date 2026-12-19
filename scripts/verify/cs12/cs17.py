"""CS17 ER modelling: cardinality ratios and participation read from (min,max) constraints, and the mapping of an ER
schema to relations (strong and weak entity types, 1:1 and 1:N relationships by foreign key, M:N relationships and
multivalued attributes by new relations).

expect() maps the schema again from `data` and rebuilds question, answer and steps; chk() checks the stored answer by
other routes: the ratio from a table of the two maxima, the number of relations by formula, the holder of each
relationship from the side with at most one partner, keys and attribute counts per relation."""
from .common import list_tex, match, match_tex, multi, multi_tex, need, num, result, step, table, table_tex, tok

CID = "CS17"
KINDS = ["er.ratio", "er.total", "er.partial", "er.strong", "er.weak", "er.bridge", "er.fk", "er.fk11", "er.multi",
         "er.pk", "result"]
LEVEL = {"cardinality": 1, "participation": 1, "tableCount": 2, "foreignKey": 3, "primaryKey": 4, "mappingTable": 5}
RATIOS = ["11", "1N", "N1", "MN"]
RATIO_OPTS = [{"tex": "1{:}1", "text": "1:1"}, {"tex": r"1{:}\mathrm{N}", "text": "1:N"},
              {"tex": r"\mathrm{N}{:}1", "text": "N:1"}, {"tex": r"\mathrm{M}{:}\mathrm{N}", "text": "M:N"}]
COLS = [r"\#\,\mathrm{attr}", r"\mathrm{PK}", r"\#\,\mathrm{FK}"]


def mtt(s):
    return rf"\mathtt{{{s}}}"


def name_tex(s):
    return mtt(s.replace("_", r"\_", 1))


def max_tex(s):
    return r"\mathrm{N}" if s[1] == "N" else "1"


def mm(s):
    return f"({s[0]},{max_tex(s)})"


def mm_text(s):
    return f"({s[0]},{s[1]})"


def rel_tex(r):
    a = r",\ ".join(mtt(x) for x in r["a"])
    return (rf"{mtt(r['n'])}:\ {mtt(r['l'])}\,{mm(r['lm'])}\ \leftrightarrow\ {mm(r['rm'])}\,{mtt(r['r'])}"
            + (rf"\ [{a}]" if r["a"] else ""))


def rel_text(r):
    return (f"{r['n']}: {r['l']} {mm_text(r['lm'])} – {mm_text(r['rm'])} {r['r']}"
            + (f" [{', '.join(r['a'])}]" if r["a"] else ""))


def ent_tex(e):
    items = [rf"\underline{{{mtt(e['k'])}}}"] + [mtt(x) for x in e["a"]] + [rf"\{{{mtt(m)}\}}" for m in e["mv"]]
    return f"{mtt(e['n'])}({r',\ '.join(items)})"


def weak_tex(w):
    items = [rf"\underline{{{mtt(w['k'])}}}"] + [mtt(x) for x in w["a"]]
    return rf"{mtt(w['n'])}({r',\ '.join(items)})\ \Leftarrow\ {mtt(w['o'])}"


def lines(xs):
    return r"\begin{array}{l}" + r" \\ ".join(xs) + r"\end{array}"


def schema_tex(d, rels=True):
    return lines([ent_tex(e) for e in d["ents"]] + [weak_tex(w) for w in d["weak"]]
                 + ([rel_tex(r) for r in d["rels"]] if rels else []))


def num_tex(items):
    return lines([rf"{i + 1}.\; {o['tex']}" for i, o in enumerate(items)])


def ratio(r):
    lmax, rmax = r["lm"][1], r["rm"][1]
    if lmax == "1":
        return "11" if rmax == "1" else "N1"
    return "1N" if rmax == "1" else "MN"


def mapping(d):
    """Relations as (name, rule, [(attr, pk, fk)]) and, per relationship, the name of the relation representing it."""
    key = {e["n"]: e["k"] for e in d["ents"]}
    strong = {e["n"]: [(e["k"], True, False)] + [(a, False, False) for a in e["a"]] for e in d["ents"]}
    weak = [(w["n"], "weak", [(key[w["o"]], True, True), (w["k"], True, False)] + [(a, False, False) for a in w["a"]])
            for w in d["weak"]]
    bridges, holder = [], []
    for r in d["rels"]:
        x = ratio(r)
        if x == "MN":
            bridges.append((r["n"], "bridge", [(key[r["l"]], True, True), (key[r["r"]], True, True)]
                            + [(a, False, False) for a in r["a"]]))
            holder.append(r["n"])
            continue
        right = x == "1N" or (x == "11" and r["rm"][0] == "1")
        t, other = (r["r"], r["l"]) if right else (r["l"], r["r"])
        strong[t] += [(key[other], False, True)] + [(a, False, False) for a in r["a"]]
        holder.append(t)
    multis = [(f"{e['n']}_{m}", "multi", [(e["k"], True, True), (m, True, False)]) for e in d["ents"] for m in e["mv"]]
    rels = [(e["n"], "strong", strong[e["n"]]) for e in d["ents"]] + weak + bridges + multis
    return rels, holder


def attr_tex(a):
    n, pk, fk = a
    base = rf"\underline{{{mtt(n)}}}" if pk else mtt(n)
    return base + (r"^{\mathrm{FK}}" if fk else "")


def relation_tex(rel):
    return f"{name_tex(rel[0])}({r',\ '.join(attr_tex(a) for a in rel[2])})"


def target_step(d, rel):
    name, rule, _ = rel
    if rule == "strong":
        return step("er.strong", relation_tex(rel), {"e": name})
    if rule == "weak":
        return step("er.weak", relation_tex(rel), {"e": name, "o": next(w["o"] for w in d["weak"] if w["n"] == name)})
    if rule == "bridge":
        return step("er.bridge", relation_tex(rel), {"r": name})
    e, a = name.split("_")
    return step("er.multi", relation_tex(rel), {"e": e, "a": a})


def holder_step(d, rels, r, h):
    rel = next(x for x in rels if x[0] == h)
    if rel[1] == "bridge":
        return step("er.bridge", relation_tex(rel), {"r": r["n"]})
    other = r["r"] if h == r["l"] else r["l"]
    key = next(e["k"] for e in d["ents"] if e["n"] == other)
    tex = r",\ ".join([rf"{mtt(key)}^{{\mathrm{{FK}}}}"] + [mtt(a) for a in r["a"]]) + rf" \in {mtt(h)}"
    return step("er.fk11" if ratio(r) == "11" else "er.fk", tex, {"r": r["n"], "t": h})


def mapping_steps(d, rels, holder):
    by = {x[0]: x for x in rels}
    return ([target_step(d, by[e["n"]]) for e in d["ents"]] + [target_step(d, by[w["n"]]) for w in d["weak"]]
            + [holder_step(d, rels, r, h) for r, h in zip(d["rels"], holder)]
            + [target_step(d, x) for x in rels if x[1] == "multi"])


def check_data(d):
    for r in d["rels"]:
        need(r["lm"] in ("01", "11", "0N", "1N") and r["rm"] in ("01", "11", "0N", "1N"), "min/max")
        if ratio(r) == "11":
            need(r["lm"][0] != r["rm"][0], "a 1:1 relationship has exactly one total side")
    names = [e["n"] for e in d["ents"]]
    for r in d["rels"]:
        need(r["l"] in names and r["r"] in names or not names, "relationship between listed entity types")
    for w in d["weak"]:
        need(w["o"] in names, "owner listed")


def table_of(rels):
    cells, text = [], []
    for name, rule, attrs in rels:
        pk = [a[0] for a in attrs if a[1]]
        nfk = sum(1 for a in attrs if a[2])
        row = [{"a": num(len(attrs))}]
        text.append(str(len(attrs)))
        if rule == "strong":
            row.append({"g": mtt(pk[0])})
        else:
            f = {"t": "tok", "v": ",".join(pk)}
            if len(pk) > 1:
                f["alts"] = [",".join(reversed(pk))]
            row.append({"a": f})
            text.append(",".join(pk))
        row.append({"a": num(nfk)})
        text.append(str(nfk))
        cells.append(row)
    return [name_tex(r[0]) for r in rels], cells, text


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL[kind] == ex["difficulty"], "level and kind agree")
    check_data(d)
    if kind == "cardinality":
        left = [{"tex": rel_tex(r), "text": rel_text(r)} for r in d["rels"]]
        m = [RATIOS.index(ratio(r)) for r in d["rels"]]
        steps = [step("er.ratio", rf"{mtt(r['n'])}:\ \max({mtt(r['l'])}) = {max_tex(r['lm'])},\ "
                                  rf"\max({mtt(r['r'])}) = {max_tex(r['rm'])} \Rightarrow {RATIO_OPTS[k]['tex']}")
                 for r, k in zip(d["rels"], m)]
        steps.append(result(match_tex(left, RATIO_OPTS, m)))
        return wrap([num_tex(left), list_tex(RATIO_OPTS)]), match(left, RATIO_OPTS, m), steps
    if kind == "participation":
        pairs = [(e, r["n"], s) for r in d["rels"] for e, s in ((r["l"], r["lm"]), (r["r"], r["rm"]))]
        options = [{"tex": rf"({mtt(e)},\ {mtt(r)})", "text": f"({e}, {r})"} for e, r, _ in pairs]
        ks = [i for i, p in enumerate(pairs) if p[2][0] == "1"]
        steps = [step("er.total" if s[0] == "1" else "er.partial", rf"({mtt(e)},\ {mtt(r)}):\ \min = {s[0]}")
                 for e, r, s in pairs]
        steps.append(result(multi_tex(options, ks)))
        return wrap([lines([rel_tex(r) for r in d["rels"]]), list_tex(options)]), multi(options, ks), steps
    rels, holder = mapping(d)
    if kind == "tableCount":
        steps = mapping_steps(d, rels, holder)
        cnt = [sum(1 for x in rels if x[1] == k) for k in ("strong", "weak", "bridge", "multi")]
        steps.append(result(" + ".join(map(str, cnt)) + f" = {len(rels)}"))
        return wrap([schema_tex(d)]), {"value": len(rels)}, steps
    if kind == "foreignKey":
        left = [{"tex": rel_tex(r), "text": rel_text(r)} for r in d["rels"]]
        right = [{"tex": mtt(n), "text": n} for n in [e["n"] for e in d["ents"]] + [r["n"] for r in d["rels"]]]
        m = [[o["text"] for o in right].index(h) for h in holder]
        steps = [holder_step(d, rels, r, h) for r, h in zip(d["rels"], holder)]
        steps.append(result(match_tex(left, right, m)))
        return wrap([schema_tex(d, rels=False), num_tex(left), list_tex(right)]), match(left, right, m), steps
    if kind == "primaryKey":
        t = next(x for x in rels if x[0] == d["target"])
        pk = [a[0] for a in t[2] if a[1]]
        options = [{"tex": mtt(a), "text": a} for a in d["opts"]]
        ks = [i for i, a in enumerate(d["opts"]) if a in pk]
        steps = [target_step(d, t),
                 step("er.pk", rf"\mathrm{{PK}}({name_tex(t[0])}) = \{{{r',\ '.join(mtt(a) for a in pk)}\}}"),
                 result(multi_tex(options, ks))]
        q = wrap([schema_tex(d), rf"\mathrm{{PK}}({name_tex(t[0])}) = \;?", list_tex(options)])
        return q, multi(options, ks), steps
    rows, cells, text = table_of(rels)
    steps = mapping_steps(d, rels, holder)
    steps.append(result(table_tex(COLS, rows, cells, text)))
    head = " & ".join([""] + COLS)
    body = [" & ".join([rows[i]] + [c["g"] if "g" in c else "?" for c in row]) for i, row in enumerate(cells)]
    skeleton = r"\begin{array}{cccc}" + r" \\ ".join([head] + body) + r"\end{array}"
    return wrap([schema_tex(d), skeleton]), table(COLS, rows, cells), steps


def wrap(parts):
    return r"\begin{array}{c}" + r" \\[6pt] ".join(parts) + r"\end{array}"


# ---------------------------------------------------------------- independent checks
MAXES = {("1", "1"): "1:1", ("N", "1"): "1:N", ("1", "N"): "N:1", ("N", "N"): "M:N"}


def holds(e, r):
    """The relation of entity type e holds relationship r's foreign key: e has at most one partner, and the other
    side has many or e takes part totally."""
    if e == r["l"]:
        mine, theirs = r["lm"], r["rm"]
    elif e == r["r"]:
        mine, theirs = r["rm"], r["lm"]
    else:
        return False
    return mine[1] == "1" and (theirs[1] == "N" or mine[0] == "1")


def chk(ex):
    d = ex["data"]
    v = ex["answer"]["value"]
    kind = d["kind"]
    if kind == "cardinality":
        f = v["form"]
        got = [f["right"][k]["text"] for k in f["map"]]
        need(got == [MAXES[(r["lm"][1], r["rm"][1])] for r in d["rels"]], "ratios")
        return
    if kind == "participation":
        f = v["form"]
        mins = [s for r in d["rels"] for s in (r["lm"], r["rm"])]
        need(f["ks"] == [i for i, s in enumerate(mins) if s.startswith("1")], "total participation")
        return
    ents = {e["n"]: e for e in d["ents"]}
    for r in d["rels"]:
        need(sum(holds(e, r) for e in ents) <= 1, "one holder")
    bridges = [r for r in d["rels"] if not any(holds(e, r) for e in ents)]
    count = len(d["ents"]) + len(d["weak"]) + len(bridges) + sum(len(e["mv"]) for e in d["ents"])
    if kind == "tableCount":
        need(v == {"value": count}, "relation count by formula")
        return
    f = v["form"]
    if kind == "foreignKey":
        got = [f["right"][k]["text"] for k in f["map"]]
        need(got == [next((e for e in ents if holds(e, r)), r["n"]) for r in d["rels"]], "holders")
        return
    # keys and sizes per relation name
    info = {}
    for e in d["ents"]:
        held = [r for r in d["rels"] if holds(e["n"], r)]
        info[e["n"]] = (1 + len(e["a"]) + sum(1 + len(r["a"]) for r in held), [e["k"]], len(held))
    for w in d["weak"]:
        info[w["n"]] = (2 + len(w["a"]), [ents[w["o"]]["k"], w["k"]], 1)
    for r in bridges:
        info[r["n"]] = (2 + len(r["a"]), [ents[r["l"]]["k"], ents[r["r"]]["k"]], 2)
    for e in d["ents"]:
        for m in e["mv"]:
            info[f"{e['n']}_{m}"] = (2, [e["k"], m], 1)
    need(len(info) == count, "relation names distinct")
    if kind == "primaryKey":
        pk = info[d["target"]][1]
        need(sorted(f["options"][k]["text"] for k in f["ks"]) == sorted(pk), "primary key")
        return
    need(len(f["rows"]) == count, "one row per relation")
    for name, row in zip(info, f["cells"]):
        size, pk, nfk = info[name]
        need(row[0]["a"]["c"][0] == str(size) and row[2]["a"]["c"][0] == str(nfk), f"{name} counts")
        given = row[1].get("g")
        need(given == mtt(pk[0]) if given else sorted(row[1]["a"]["v"].split(",")) == sorted(pk), f"{name} key")
