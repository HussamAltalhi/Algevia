"""Graph helpers for the CS23 routing checker (routers numbered from 1; links [a, b, cost] with a < b).

The `dijkstra` and `dv_rounds` functions mirror the engine (they rebuild the steps); `floyd` and `bounded_paths`
are the independent routes used by chk()."""
INF = float("inf")


def adj_of(n, links):
    adj = [[] for _ in range(n + 1)]
    for a, b, c in links:
        adj[a].append((b, c))
        adj[b].append((a, c))
    for lst in adj:
        lst.sort()
    return adj


def dijkstra(n, links, s):
    """Settle order (ties: lower-numbered router first); next hop = lowest-numbered first hop of a shortest path."""
    adj = adj_of(n, links)
    dist = [INF] * (n + 1)
    done = [False] * (n + 1)
    hops = [[] for _ in range(n + 1)]
    dist[s] = 0
    settles = []
    while True:
        v = 0
        for i in range(1, n + 1):
            if not done[i] and dist[i] < INF and (v == 0 or dist[i] < dist[v]):
                v = i
        if not v:
            break
        cand = [(i, dist[i]) for i in range(1, n + 1) if not done[i] and dist[i] < INF]
        done[v] = True
        if v != s:
            preds = [u for u, c in adj[v] if done[u] and dist[u] + c == dist[v]]

            def first(u, v=v):
                return [v] if u == s else hops[u]

            hops[v] = sorted({h for u in preds for h in first(u)})
            h = hops[v][0]
            u = [p for p in preds if first(p)[0] == h][0]
            settles.append({"v": v, "d": dist[v], "u": u, "h": h, "hs": hops[v], "cand": cand})
        for w, c in adj[v]:
            if not done[w] and dist[v] + c < dist[w]:
                dist[w] = dist[v] + c
    return dist, settles


def dv_rounds(n, links, k):
    """Synchronous distance-vector rounds D[r][i][j], r = 0..k (round 0: own links only)."""
    adj = adj_of(n, links)
    D0 = [[0 if i == j else INF for j in range(n + 1)] for i in range(n + 1)]
    for a, b, c in links:
        D0[a][b] = D0[b][a] = c
    out = [D0]
    for _ in range(k):
        P = out[-1]
        out.append([[0 if i == j else min([INF] + [c + P[v][j] for v, c in adj[i]]) for j in range(n + 1)]
                    for i in range(n + 1)])
    return out


def floyd(n, links):
    D = [[0 if i == j else INF for j in range(n + 1)] for i in range(n + 1)]
    for a, b, c in links:
        D[a][b] = D[b][a] = min(D[a][b], c)
    for m in range(1, n + 1):
        for i in range(1, n + 1):
            for j in range(1, n + 1):
                if D[i][m] + D[m][j] < D[i][j]:
                    D[i][j] = D[i][m] + D[m][j]
    return D


def bounded_paths(n, links, s, h):
    """Cheapest simple path of at most h links from s to every router (exhaustive search)."""
    cost = {}
    for a, b, c in links:
        cost[(a, b)] = cost[(b, a)] = c
    best = [INF] * (n + 1)
    seen = {s}

    def walk(v, d, used):
        best[v] = min(best[v], d)
        if used == h:
            return
        for w in range(1, n + 1):
            if (v, w) in cost and w not in seen:
                seen.add(w)
                walk(w, d + cost[(v, w)], used + 1)
                seen.discard(w)

    walk(s, 0, 0)
    return best


def connected(n, links):
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            x = parent[x]
        return x

    for a, b, _ in links:
        parent[find(a)] = find(b)
    return len({find(v) for v in range(1, n + 1)}) == 1
