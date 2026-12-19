"""CS23 routing: longest-prefix match, routing tables, distance-vector updates and rounds, link state (Dijkstra).

expect() rebuilds question, answer and steps from `data` (integer masks, Dijkstra, synchronous Bellman–Ford rounds);
chk() checks the stored answer another way: prefixes as binary strings, Floyd–Warshall with the next hop read from
the neighbours, distance vectors as cheapest simple paths of at most k + 1 links by exhaustive search, the settle order
as the sort of the Floyd–Warshall distances and the shortest-path tree as the set of tight links."""
from ._netgraph import INF, adj_of, bounded_paths, connected, dijkstra, dv_rounds, floyd
from .common import list_tex, multi, multi_tex, need, num, order, order_tex, result, step, table

CID = "CS23"
KINDS = ["route.match", "route.noMatch", "route.longest", "route.source", "route.settle", "route.tie", "route.dvMin",
         "route.dvStart", "route.dvRound", "route.lsInit", "route.lsSettle", "route.lsTree", "result"]
LEVEL = {"lpm": 1, "table": 2, "dvUpdate": 3, "dvRounds": 4, "order": 5, "spt": 5}
SUB = {"lpm": "longestPrefix", "table": "routingTable", "dvUpdate": "dvUpdate", "dvRounds": "dvRounds",
       "order": "dijkstraOrder", "spt": "shortestPathTree"}


def rt(i):
    return rf"\mathrm{{R{i}}}"


def inf(v):
    return r"\infty" if v == INF else str(v)


def inf_text(v):
    return "∞" if v == INF else str(v)


def rows4(xs):
    out = [r",\; ".join(xs[i:i + 4]) for i in range(0, len(xs), 4)]
    return r"\begin{array}{l}" + r" \\ ".join(out) + r"\end{array}"


def links_tex(links):
    return rows4([f"c({rt(a)}, {rt(b)}) = {c}" for a, b, c in links])


def verts_tex(n):
    return r"V = \{" + ", ".join(rt(i) for i in range(1, n + 1)) + r"\}"


def stack(parts):
    return r"\begin{array}{c}" + r" \\[4pt] ".join(parts) + r"\end{array}"


def dv_table(n, rows, D):
    head = " & ".join(rt(j) for j in range(1, n + 1))
    body = r" \\ ".join(f"D_{{{rt(r)}}} & " + " & ".join(inf(x) for x in D[r][1:]) for r in rows)
    return r"\begin{array}{c|" + "c" * n + "} & " + head + r" \\ \hline " + body + r"\end{array}"


def diagram_of(n, links):
    return {"kind": "graph", "directed": False, "nodes": [f"R{i}" for i in range(1, n + 1)],
            "edges": [[a - 1, b - 1, str(c)] for a, b, c in links]}


def tok_cell(v):
    return {"a": {"t": "tok", "v": v}}


def num_cell(v):
    return {"a": num(v)}


def ip_str(x):
    return ".".join(str((x >> s) & 255) for s in (24, 16, 8, 0))


def ip_num(s):
    a = [int(o) for o in s.split(".")]
    need(len(a) == 4 and all(0 <= o <= 255 for o in a), "dotted quad")
    return (a[0] << 24) | (a[1] << 16) | (a[2] << 8) | a[3]


def mask_of(n):
    return 0 if n == 0 else (0xFFFFFFFF << (32 - n)) & 0xFFFFFFFF


def check_links(n, links):
    need(all(1 <= a < b <= n and 1 <= c <= 9 for a, b, c in links), "links a < b, costs 1–9")
    need(sorted({(a, b) for a, b, _ in links}) == [(a, b) for a, b, _ in links], "links sorted, no repeats")
    need(connected(n, links), "connected topology")


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL[kind] == ex["difficulty"] and SUB[kind] == ex["subcategory"], "level and kind agree")
    if kind == "lpm":
        return expect_lpm(d)
    n, links = d["n"], [tuple(x) for x in d["links"]]
    check_links(n, links)
    if kind != "dvUpdate":
        need(d["diagram"] == diagram_of(n, links), "diagram is the topology")
    if kind == "table":
        return expect_table(n, links, d["src"])
    if kind == "dvUpdate":
        return expect_dvu(n, links, d["x"], d["k"])
    if kind == "dvRounds":
        return expect_dvr(n, links, d["k"])
    return expect_ls(kind, n, links, d["src"])


def lpm_opt(e):
    net, ln, hop = e
    return {"tex": rf"\mathtt{{{net}/{ln}}} \to {rt(hop)}", "text": f"{net}/{ln} → R{hop}"}


def expect_lpm(d):
    dest, tab = d["dest"], d["table"]
    need(4 <= len(tab) <= 6, "4–6 entries")
    a = ip_num(dest)
    for net, ln, hop in tab:
        need(0 <= ln <= 32 and 1 <= hop <= 6 and ip_num(net) & mask_of(ln) == ip_num(net), "network with its length")
    need(len({(net, ln) for net, ln, _ in tab}) == len(tab), "distinct entries")
    options = [lpm_opt(e) for e in tab]
    hits = [a & mask_of(ln) == ip_num(net) for net, ln, _ in tab]
    best = max(ln for (net, ln, _), h in zip(tab, hits) if h)
    k = next(i for i, ((net, ln, _), h) in enumerate(zip(tab, hits)) if h and ln == best)
    need(sum(hits) >= 2 and any(ln > best for _, ln, _ in tab), "two matches and a longer entry that does not match")
    steps = [step("route.match" if h else "route.noMatch",
                  rf"\mathtt{{{dest}}} \mathbin{{\&}} \mathtt{{{ip_str(mask_of(ln))}}} = \mathtt{{{ip_str(a & mask_of(ln))}}} "
                  + ("=" if h else r"\neq") + rf" \mathtt{{{net}}}", {"len": ln})
             for (net, ln, _), h in zip(tab, hits)]
    ml = [ln for (_, ln, _), h in zip(tab, hits) if h]
    steps.append(step("route.longest", rf"\max\{{{', '.join(map(str, ml))}\}} = {best}", {"len": best}))
    steps.append(result(options[k]["tex"]))
    q = stack([rf"D = \mathtt{{{dest}}}", list_tex(options)])
    return q, {"form": {"t": "choice", "options": options, "k": k}}, steps


def expect_table(n, links, src):
    dist, settles = dijkstra(n, links, src)
    need(len([s for s in settles if s["h"] != s["v"]]) >= 2, "two destinations reached through another router")
    by = {s["v"]: s for s in settles}
    dests = sorted(by)
    cells = [[tok_cell(f"R{by[v]['h']}"), num_cell(dist[v])] for v in dests]
    steps = [step("route.source", f"d({rt(src)}) = 0", {"s": f"R{src}"})]
    for s in settles:
        v, u = s["v"], s["u"]
        steps.append(step("route.settle",
                          f"d({rt(v)}) = d({rt(u)}) + c({rt(u)}, {rt(v)}) = {dist[u]} + {s['d'] - dist[u]} = {s['d']},"
                          rf"\quad h({rt(v)}) = {rt(s['h'])}", {"r": f"R{v}", "d": s["d"], "h": f"R{s['h']}"}))
        if len(s["hs"]) > 1:
            steps.append(step("route.tie", rf"h({rt(v)}) \in \{{{', '.join(rt(h) for h in s['hs'])}\}} \Rightarrow {rt(s['h'])}",
                              {"r": f"R{v}"}))
    steps.append(result(r";\; ".join(rf"{rt(v)}{{:}}\,({rt(by[v]['h'])}, {dist[v]})" for v in dests)))
    q = stack([verts_tex(n), links_tex(links), f"s = {rt(src)}"])
    return q, table(["h", "d"], [rt(v) for v in dests], cells), steps


def expect_dvu(n, links, x, k):
    need(0 <= k <= 2 and 1 <= x <= n, "router and rounds")
    nb = adj_of(n, links)[x]
    need(2 <= len(nb) <= 4, "two to four neighbours")
    D = dv_rounds(n, links, k + 1)
    P, after = D[k], D[k + 1][x]
    need(after != D[0][x], "the update changes the vector")
    dests = [y for y in range(1, n + 1) if y != x]

    def hop(y):
        if after[y] == INF:
            return "-"
        return "R" + str(next(v for v, c in nb if c + P[v][y] == after[y]))

    cells = [[tok_cell("∞") if after[y] == INF else num_cell(after[y]) for y in dests], [tok_cell(hop(y)) for y in dests]]
    steps = [step("route.dvMin",
                  f"D_{{{rt(x)}}}({rt(y)}) = " + r"\min\{" + r",\; ".join(f"{c} + {inf(P[v][y])}" for v, c in nb)
                  + rf"\}} = {inf(after[y])}", {"y": f"R{y}", "d": inf_text(after[y]), "h": hop(y)}) for y in dests]
    steps.append(result(f"D_{{{rt(x)}}} = ({', '.join(inf(v) for v in after[1:])})"))
    own = r",\; ".join(f"c({rt(x)}, {rt(v)}) = {c}" for v, c in nb)
    q = stack([own, dv_table(n, [v for v, _ in nb], P)])
    return q, table([rt(y) for y in dests], [f"D_{{{rt(x)}}}", "h"], cells), steps


def expect_dvr(n, links, k):
    need(1 <= k <= 3 and 4 <= n <= 5, "sizes")
    D = dv_rounds(n, links, k)

    def changes(r):
        return [f"D_{{{rt(i)}}}({rt(j)}){{:}}\\ {inf(D[r - 1][i][j])} \\to {D[r][i][j]}"
                for i in range(1, n + 1) for j in range(1, n + 1) if D[r][i][j] != D[r - 1][i][j]]

    need(changes(k), "round k still changes a vector")
    R = list(range(1, n + 1))
    F = D[k]
    cells = [[{"g": "0"} if i == j else tok_cell("∞") if F[i][j] == INF else num_cell(F[i][j]) for j in R] for i in R]
    steps = [step("route.dvStart", dv_table(n, R, D[0]))]
    steps += [step("route.dvRound", rows4(changes(r)), {"k": r}) for r in range(1, k + 1)]
    steps.append(result(dv_table(n, R, F)))
    q = stack([verts_tex(n), links_tex(links), f"k = {k}"])
    return q, table([rt(j) for j in R], [f"D_{{{rt(i)}}}" for i in R], cells), steps


def expect_ls(kind, n, links, src):
    dist, settles = dijkstra(n, links, src)
    head = [verts_tex(n)]
    steps = [step("route.lsInit", f"d({rt(src)}) = 0", {"s": f"R{src}"})]
    if kind == "order":
        need(len({s["d"] for s in settles}) == len(settles), "distinct distances")
        items = [{"tex": rt(v), "text": f"R{v}"} for v in range(1, n + 1) if v != src]
        o = [next(i for i, it in enumerate(items) if it["text"] == f"R{s['v']}") for s in settles]
        need(o != list(range(len(items))), "not already in the shown order")
        for s in settles:
            steps.append(step("route.lsSettle",
                              r",\; ".join(rf"{rt(v)}{{:}}\,{dv}" for v, dv in s["cand"]) + rf" \;\Rightarrow\; {rt(s['v'])}",
                              {"r": f"R{s['v']}", "d": s["d"]}))
        steps.append(result(order_tex(items, o)))
        head += [links_tex(links), f"s = {rt(src)}", list_tex(items)]
        return stack(head), order(items, o), steps
    need(len(links) <= 8, "at most eight links")
    adj = adj_of(n, links)
    for v in range(1, n + 1):
        if v != src:
            need(len([u for u, c in adj[v] if dist[u] + c == dist[v]]) == 1, "unique shortest paths")
    options = [{"tex": rf"{rt(a)}\!-\!{rt(b)}{{:}}\ {c}", "text": f"R{a}-R{b}: {c}"} for a, b, c in links]
    ks = sorted(next(i for i, (a, b, _) in enumerate(links) if {a, b} == {s["u"], s["v"]}) for s in settles)
    for s in settles:
        v, u = s["v"], s["u"]
        steps.append(step("route.lsTree",
                          f"d({rt(v)}) = d({rt(u)}) + c({rt(u)}, {rt(v)}) = {dist[u]} + {s['d'] - dist[u]} = {s['d']}",
                          {"r": f"R{v}", "u": f"R{u}"}))
    steps.append(result(multi_tex(options, ks)))
    head += [f"s = {rt(src)}", list_tex(options)]
    return stack(head), multi(options, ks), steps


# ------------------------------------------------------------------ independent check
def asked(form):
    return [c["a"]["c"][0] if c["a"]["t"] == "num" else c["a"]["v"] for row in form["cells"] for c in row if "a" in c]


def tok_of(v):
    return "∞" if v == INF else str(v)


def chk(ex):
    d = ex["data"]
    f = ex["answer"]["value"]["form"]
    if d["kind"] == "lpm":
        bits = lambda ip: "".join(format(int(o), "08b") for o in ip.split("."))  # noqa: E731
        b = bits(d["dest"])
        hits = [b[:ln] == bits(net)[:ln] for net, ln, _ in d["table"]]
        best = max(ln for (_, ln, _), h in zip(d["table"], hits) if h)
        net, ln, hop = d["table"][f["k"]]
        need(hits[f["k"]] and ln == best and f["options"][f["k"]]["text"] == f"{net}/{ln} → R{hop}", "longest match")
        return
    n, links = d["n"], [tuple(x) for x in d["links"]]
    adj = adj_of(n, links)
    if d["kind"] == "table":
        F = floyd(n, links)
        s = d["src"]
        want = []
        for v in range(1, n + 1):
            if v != s:
                want += [f"R{min(w for w, c in adj[s] if c + F[w][v] == F[s][v])}", str(F[s][v])]
        need(asked(f) == want, "next hops and costs (Floyd–Warshall)")
    elif d["kind"] == "dvUpdate":
        x, k = d["x"], d["k"]
        best = bounded_paths(n, links, x, k + 2)
        near = [(v, c, bounded_paths(n, links, v, k + 1)) for v, c in adj[x]]
        ys = [y for y in range(1, n + 1) if y != x]
        hops = ["-" if best[y] == INF else f"R{min(v for v, c, B in near if c + B[y] == best[y])}" for y in ys]
        need(asked(f) == [tok_of(best[y]) for y in ys] + hops, "vector = cheapest paths of at most k + 2 links")
    elif d["kind"] == "dvRounds":
        want = []
        for i in range(1, n + 1):
            B = bounded_paths(n, links, i, d["k"] + 1)
            want += [tok_of(B[j]) for j in range(1, n + 1) if j != i]
        need(asked(f) == want, "vectors = cheapest paths of at most k + 1 links")
    elif d["kind"] == "order":
        F = floyd(n, links)[d["src"]]
        got = [f["items"][i]["text"] for i in f["order"]]
        want = sorted((v for v in range(1, n + 1) if v != d["src"]), key=lambda v: F[v])
        need(len({F[v] for v in want}) == len(want) and got == [f"R{v}" for v in want], "settle order = sorted distances")
    else:
        F = floyd(n, links)[d["src"]]
        tight = [i for i, (a, b, c) in enumerate(links) if F[a] + c == F[b] or F[b] + c == F[a]]
        need(len(tight) == n - 1 and f["ks"] == tight, "tree = tight links")
