"""CS24 network protocols: TCP segment order, sequence/acknowledgement numbers, link utilisation and throughput,
iterative DNS resolution, HTTP status codes and the TCP congestion window.

expect() rebuilds question, answer and steps from `data`; chk() checks the stored answer another way: the TCP order is
replayed through a two-endpoint state machine checking every number, sequence numbers are prefix sums, utilisation is
recomputed in integer bits and microseconds, the DNS order is replayed by a resolver that may only ask servers it has
learnt, status phrases come from Python's http.HTTPStatus, and the window is simulated acknowledgement by
acknowledgement with exact fractions."""
import http
import re
from fractions import Fraction

from steps_ext import qn, qn_json, rat_tex

from .common import list_tex, match, match_tex, need, num, order, order_tex, result, step, table

CID = "CS24"
KINDS = ["proto.open", "proto.data", "proto.close", "proto.isn", "proto.segment", "proto.pureAck", "proto.transTime",
         "proto.cycle", "proto.window", "proto.util", "proto.dnsCache", "proto.dnsChain", "proto.class2",
         "proto.class3", "proto.class4", "proto.class5", "proto.slowStart", "proto.avoidance", "proto.dupAck",
         "proto.timeout", "result"]
LEVEL = {"tcp": 1, "seqAck": 2, "saw": 3, "winUtil": 3, "throughput": 3, "dns": 4, "http": 4, "cwnd": 5}
SUB = {"tcp": "tcpSegments", "seqAck": "seqAck", "saw": "stopAndWait", "winUtil": "windowUtil",
       "throughput": "throughput", "dns": "dnsResolution", "http": "httpStatus", "cwnd": "congestion"}
SIZES = [250, 500, 1000, 1250, 1500, 2000, 4000, 5000, 8000]
RATES = [1, 2, 4, 5, 8, 10, 16, 20, 25, 40, 50, 100]
HOSTS = ["www", "mail", "api", "docs", "shop", "news", "blog", "cdn"]
DOMAINS = ["example", "campus", "library", "museum", "travel", "garden", "orbit", "harbor", "summit", "meadow"]
TLDS = ["org", "net", "com", "edu", "info", "io"]
NET = ["192.0.2", "198.51.100", "203.0.113"]
PHRASES = {200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 206: "Partial Content",
           301: "Moved Permanently", 302: "Found", 303: "See Other", 304: "Not Modified", 307: "Temporary Redirect",
           308: "Permanent Redirect", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found",
           405: "Method Not Allowed", 406: "Not Acceptable", 408: "Request Timeout", 409: "Conflict", 410: "Gone",
           415: "Unsupported Media Type", 429: "Too Many Requests", 500: "Internal Server Error",
           501: "Not Implemented", 502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout"}


def stack(parts):
    return r"\begin{array}{c}" + r" \\[4pt] ".join(parts) + r"\end{array}"


def sd(s):
    return rf"\mathrm{{{s}}}"


def other(s):
    return "S" if s == "C" else "C"


def order_from_shown(shown):
    return [shown.index(j) for j in range(len(shown))]


def check_shown(shown, n):
    need(sorted(shown) == list(range(n)) and shown != list(range(n)), "a shuffled arrangement")


def expect(ex):
    d = ex["data"]
    kind = d["kind"]
    need(LEVEL[kind] == ex["difficulty"] and SUB[kind] == ex["subcategory"], "level and kind agree")
    return {"tcp": expect_tcp, "seqAck": expect_seqack, "saw": expect_link, "winUtil": expect_link,
            "throughput": expect_link, "dns": expect_dns, "http": expect_http, "cwnd": expect_cwnd}[kind](d)


# ------------------------------------------------------------------ level 1
def tcp_segs(x, y, closer, data):
    segs = [("C", "SYN", x, None, 0), ("S", "SYN+ACK", y, x + 1, 0), ("C", "ACK", x + 1, y + 1, 0)]
    nxt = {"C": x + 1, "S": y + 1}
    A, B = closer, other(closer)
    if data:
        segs.append((B, "ACK", nxt[B], nxt[A], data))
        nxt[B] += data
    segs += [(A, "FIN+ACK", nxt[A], nxt[B], 0), (B, "ACK", nxt[B], nxt[A] + 1, 0),
             (B, "FIN+ACK", nxt[B], nxt[A] + 1, 0), (A, "ACK", nxt[A] + 1, nxt[B] + 1, 0)]
    return segs


def flags_tex(f):
    return "{+}".join(rf"\mathtt{{{x}}}" for x in f.split("+"))


def seg_option(s):
    frm, flags, seq, ack, ln = s
    tex = rf"[{sd(frm)}{{\to}}{sd(other(frm))}]\ {flags_tex(flags)},\ \mathit{{seq}} = {seq}"
    text = f"[{frm}→{other(frm)}] {flags}, seq={seq}"
    if ack is not None:
        tex += rf",\ \mathit{{ack}} = {ack}"
        text += f", ack={ack}"
    if ln:
        tex += rf",\ \mathit{{len}} = {ln}"
        text += f", len={ln}"
    return {"tex": tex, "text": text}


def expect_tcp(d):
    x, y, closer, data, shown = d["x"], d["y"], d["closer"], d["data"], d["shown"]
    need(100 <= x <= 9000 and 100 <= y <= 9000 and closer in "CS" and 0 <= data <= 1460, "ranges")
    segs = tcp_segs(x, y, closer, data)
    check_shown(shown, len(segs))
    items = [seg_option(segs[j]) for j in shown]
    o = order_from_shown(shown)
    A, B = closer, other(closer)
    fin, fin_b = segs[4 if data else 3], segs[6 if data else 5]
    steps = [step("proto.open", rf"\mathtt{{SYN}}\ (\mathit{{seq}} = {x}) \Rightarrow \mathit{{ack}} = {x} + 1 = {x + 1};"
                                rf"\quad \mathtt{{SYN}}{{+}}\mathtt{{ACK}}\ (\mathit{{seq}} = {y}) \Rightarrow \mathit{{ack}} = {y} + 1 = {y + 1}",
                  {"x": x, "y": y})]
    if data:
        s = segs[3][2]
        steps.append(step("proto.data", rf"{sd(B)} \to {sd(A)}{{:}}\ \mathit{{seq}} = {s},\ \mathit{{len}} = {data} "
                                        rf"\Rightarrow \mathit{{ack}} = {s} + {data} = {s + data}", {"side": B, "len": data}))
    steps.append(step("proto.close", rf"{sd(A)}{{:}}\ \mathtt{{FIN}}\ (\mathit{{seq}} = {fin[2]}) \Rightarrow \mathit{{ack}} = {fin[2] + 1};"
                                     rf"\quad {sd(B)}{{:}}\ \mathtt{{ACK}},\ \mathtt{{FIN}}\ (\mathit{{seq}} = {fin_b[2]}) \Rightarrow \mathit{{ack}} = {fin_b[2] + 1}",
                      {"side": A}))
    steps.append(result(order_tex(items, o)))
    return list_tex(items), order(items, o), steps


# ------------------------------------------------------------------ level 2
def expect_seqack(d):
    x, y, segs = d["x"], d["y"], d["segs"]
    need(4 <= len(segs) <= 6 and {s for s, _ in segs} == {"C", "S"}, "4–6 segments, both directions")
    need(all(0 <= ln <= 1460 for _, ln in segs) and sum(1 for _, ln in segs if ln) >= 2, "lengths")
    nxt = {"C": x + 1, "S": y + 1}
    rows = [rf"{i + 1}\ ({sd(s)} \to {sd(other(s))})" for i, (s, _) in enumerate(segs)]
    cells, pairs = [], []
    steps = [step("proto.isn", rf"\mathit{{next}}_{{\mathrm{{C}}}} = {x} + 1 = {x + 1},\quad \mathit{{next}}_{{\mathrm{{S}}}} = {y} + 1 = {y + 1}")]
    for i, (s, ln) in enumerate(segs):
        seq, ack = nxt[s], nxt[other(s)]
        cells.append([{"g": str(ln)}, {"a": num(seq)}, {"a": num(ack)}])
        pairs.append(f"({seq}, {ack})")
        nxt[s] += ln
        tex = rf"\mathit{{seq}} = \mathit{{next}}_{{{sd(s)}}} = {seq},\ \mathit{{ack}} = \mathit{{next}}_{{{sd(other(s))}}} = {ack}"
        if ln:
            tex += rf";\quad \mathit{{next}}_{{{sd(s)}}} = {seq} + {ln} = {seq + ln}"
        steps.append(step("proto.segment" if ln else "proto.pureAck", tex, {"i": i + 1}))
    steps.append(result(r",\; ".join(pairs)))
    cols = [r"\mathit{len}", r"\mathit{seq}", r"\mathit{ack}"]
    qt = (r"\begin{array}{cccc} & " + " & ".join(cols) + r" \\ "
          + r" \\ ".join(f"{rows[i]} & {ln} & ? & ?" for i, (_, ln) in enumerate(segs)) + r"\end{array}")
    q = stack([rf"\mathrm{{C}} \to \mathrm{{S}}{{:}}\ \mathtt{{SYN}},\ \mathit{{seq}} = {x}",
               rf"\mathrm{{S}} \to \mathrm{{C}}{{:}}\ \mathtt{{SYN}}{{+}}\mathtt{{ACK}},\ \mathit{{seq}} = {y},\ \mathit{{ack}} = {x + 1}",
               rf"\mathrm{{C}} \to \mathrm{{S}}{{:}}\ \mathtt{{ACK}},\ \mathit{{seq}} = {x + 1},\ \mathit{{ack}} = {y + 1}", qt])
    return q, table(cols, rows, cells), steps


# ------------------------------------------------------------------ level 3
def expect_link(d):
    kind, L, R, rtt = d["kind"], d["L"], d["R"], d["rtt"]
    need(L in SIZES and R in RATES and 1 <= rtt <= 60, "sizes")
    t = Fraction(8 * L, 1000 * R)
    cyc = t + rtt
    steps = [step("proto.transTime", rf"t = \frac{{8 \cdot {L}}}{{{R} \cdot 10^{{3}}}}\ \mathrm{{ms}} = {rat_tex(t)}\ \mathrm{{ms}}"),
             step("proto.cycle", rf"t + \mathit{{RTT}} = {rat_tex(t)} + {rtt} = {rat_tex(cyc)}\ \mathrm{{ms}}")]
    head = rf"L = {L}\ \mathrm{{B}},\quad R = {R}\ \mathrm{{Mbit/s}},\quad \mathit{{RTT}} = {rtt}\ \mathrm{{ms}}"
    if kind == "saw":
        ans = t / cyc
        steps.append(result(rf"U = \frac{{t}}{{t + \mathit{{RTT}}}} = {rat_tex(ans)}"))
    else:
        W = d["W"]
        need(2 <= W <= 16, "window")
        head += rf",\quad W = {W}"
        wt = t * W
        ratio = wt / cyc
        U = min(Fraction(1), ratio)
        steps.append(step("proto.window", rf"W t = {W} \cdot {rat_tex(t)} = {rat_tex(wt)}\ \mathrm{{ms}}"))
        u_tex = (rf"U = \min\left(1,\ \frac{{W t}}{{t + \mathit{{RTT}}}}\right) = \min\left(1,\ {rat_tex(ratio)}\right) "
                 rf"= {rat_tex(U)}")
        if kind == "winUtil":
            ans = U
            steps.append(result(u_tex))
        else:
            ans = U * R
            steps.append(step("proto.util", u_tex))
            steps.append(result(rf"U \cdot R = {rat_tex(U)} \cdot {R} = {rat_tex(ans)}\ \mathrm{{Mbit/s}}"))
    need(ans.denominator <= 2000 and ans.numerator <= 100000, "hand-sized answer")
    return stack([head]), {"form": qn_json(qn(ans))}, steps


# ------------------------------------------------------------------ level 4
def dns_msgs(tld, zone, cache):
    out = [("H", "L", "q", None)]
    if cache < 1:
        out += [("L", "Root", "q", None), ("Root", "L", "ns", tld)]
    if cache < 2:
        out += [("L", "TLD", "q", None), ("TLD", "L", "ns", zone)]
    out += [("L", "Auth", "q", None), ("Auth", "L", "a", None), ("L", "H", "a", None)]
    return out


def msg_option(m, name, ip):
    frm, to, what, zone = m
    body_tex = {"q": rf"\mathtt{{{name}}}\ \mathtt{{A?}}", "ns": rf"\mathtt{{NS}}\ \mathtt{{{zone}}}", "a": rf"\mathtt{{A}}\ \mathtt{{{ip}}}"}[what]
    body = {"q": f"{name} A?", "ns": f"NS {zone}", "a": f"A {ip}"}[what]
    return {"tex": rf"[\mathrm{{{frm}}}{{\to}}\mathrm{{{to}}}]\ {body_tex}", "text": f"[{frm}→{to}] {body}"}


def expect_dns(d):
    host, domain, tld, cache, ip, shown = d["host"], d["domain"], d["tld"], d["cache"], d["ip"], d["shown"]
    need(host in HOSTS and domain in DOMAINS and tld in TLDS and cache in (0, 1, 2), "names")
    need(re.fullmatch(r"(192\.0\.2|198\.51\.100|203\.0\.113)\.(\d+)", ip) and 1 <= int(ip.split(".")[-1]) <= 254,
         "a documentation address")
    zone = f"{domain}.{tld}"
    name = f"{host}.{zone}"
    msgs = dns_msgs(tld, zone, cache)
    check_shown(shown, len(msgs))
    items = [msg_option(msgs[j], name, ip) for j in shown]
    o = order_from_shown(shown)
    known = [r"\varnothing", rf"\mathtt{{NS}}\ \mathtt{{{tld}}}", rf"\mathtt{{NS}}\ \mathtt{{{zone}}}"][cache]
    chain = [r"\mathrm{Root}", r"\mathrm{TLD}", r"\mathrm{Auth}"][cache:]
    steps = [step("proto.dnsCache", known), step("proto.dnsChain", r" \to ".join(chain)), result(order_tex(items, o))]
    return stack([rf"\mathrm{{L}}{{:}}\ {known}", list_tex(items)]), order(items, o), steps


def expect_http(d):
    codes, right = d["codes"], d["right"]
    need(4 <= len(codes) <= 5 and codes == sorted(set(codes)) and len(right) == len(codes) + 2, "sizes")
    need(len(set(right)) == len(right) and set(codes) <= set(right) and set(right) <= set(PHRASES), "known codes")
    left = [{"tex": rf"\mathtt{{{c}}}", "text": str(c)} for c in codes]
    ropts = [{"tex": rf"\text{{{PHRASES[c]}}}", "text": PHRASES[c]} for c in right]
    m = [right.index(c) for c in codes]
    steps = [step(f"proto.class{c // 100}", rf"\mathtt{{{c}}} \to \text{{{PHRASES[c]}}}") for c in codes]
    steps.append(result(match_tex(left, ropts, m)))
    numbered = r"\begin{array}{l}" + r" \\ ".join(rf"{i + 1}.\; {o['tex']}" for i, o in enumerate(left)) + r"\end{array}"
    q = r"\begin{array}{cc}" + numbered + " & " + list_tex(ropts) + r"\end{array}"
    return q, match(left, ropts, m), steps


# ------------------------------------------------------------------ level 5
def ev_tex(e):
    return r"3\,\mathrm{dupACK}" if e == "td" else r"\mathrm{timeout}"


def cwnd_rounds(d):
    cw, ss_of, ss = [0, 1], [0, d["ss"]], d["ss"]
    ev = dict((r, e) for r, e in d["events"])
    for r in range(1, d["m"]):
        c = cw[r]
        if r in ev:
            ss = max(c // 2, 2)
            nx = 1 if ev[r] == "to" or d["variant"] == "tahoe" else ss
        else:
            nx = min(2 * c, ss) if c < ss else c + 1
        cw.append(nx)
        ss_of.append(ss)
    return cw, ss_of


def expect_cwnd(d):
    variant, ss, m, events = d["variant"], d["ss"], d["m"], d["events"]
    need(variant in ("tahoe", "reno") and 4 <= ss <= 16 and 10 <= m <= 15 and 1 <= len(events) <= 2, "sizes")
    rs = [r for r, _ in events]
    need(4 <= rs[0] <= m - 2 and all(e in ("td", "to") for _, e in events), "events")
    need(len(rs) == 1 or rs[0] + 3 <= rs[1] <= m - 1, "events three rounds apart")
    cw, ss_of = cwnd_rounds(d)
    ev = dict((r, e) for r, e in events)
    rows = [f"{i}\\ ({ev_tex(ev[i])})" if i in ev else str(i) for i in range(1, m + 1)]
    cells = [[{"g": "1"} if i == 0 else {"a": num(cw[i + 1])}] for i in range(m)]
    steps = []
    for r in range(1, m):
        c = cw[r]
        if r in ev:
            to_one = ev[r] == "to" or variant == "tahoe"
            nxt = "1" if to_one else rf"\mathit{{ssthresh}} = {cw[r + 1]}"
            steps.append(step("proto.dupAck" if ev[r] == "td" else "proto.timeout",
                              rf"\mathit{{ssthresh}} = \max\left(\left\lfloor {c}/2 \right\rfloor, 2\right) = {ss_of[r + 1]},"
                              rf"\quad \mathit{{cwnd}}_{{{r + 1}}} = {nxt}", {"r": r}))
        elif c < ss_of[r]:
            steps.append(step("proto.slowStart", rf"\mathit{{cwnd}}_{{{r + 1}}} = \min(2 \cdot {c}, {ss_of[r]}) = {cw[r + 1]}", {"r": r}))
        else:
            steps.append(step("proto.avoidance", rf"\mathit{{cwnd}}_{{{r + 1}}} = {c} + 1 = {cw[r + 1]}", {"r": r}))
    steps.append(result(rf"\mathit{{cwnd}} = ({', '.join(map(str, cw[1:]))})"))
    qt = (r"\begin{array}{cc} & \mathit{cwnd} \\ "
          + r" \\ ".join(f"{row} & {'1' if i == 0 else '?'}" for i, row in enumerate(rows)) + r"\end{array}")
    name = "Reno" if variant == "reno" else "Tahoe"
    q = stack([rf"\mathrm{{TCP\ {name}}},\quad \mathit{{cwnd}}_{{1}} = 1,\quad \mathit{{ssthresh}} = {ss}", qt])
    return q, table([r"\mathit{cwnd}"], rows, cells), steps


# ------------------------------------------------------------------ independent check
SEG = re.compile(r"^\[([CS])→([CS])\] ([A-Z+]+), seq=(\d+)(?:, ack=(\d+))?(?:, len=(\d+))?$")


def tcp_replay(texts):
    """Both endpoints as TCP state machines; every seq/ack must be the one the sender has to use."""
    st = {"C": "CLOSED", "S": "LISTEN"}
    snd = {"C": None, "S": None}
    rcv = {"C": None, "S": None}
    for t in texts:
        m = SEG.match(t)
        need(m, "segment text")
        P, Q, flags = m[1], m[2], m[3]
        seq, ack, ln = int(m[4]), (None if m[5] is None else int(m[5])), int(m[6] or 0)
        need(Q == other(P), "between C and S")
        if flags == "SYN":
            need(P == "C" and st["C"] == "CLOSED" and st["S"] == "LISTEN" and ack is None, "C opens")
            snd["C"], st["C"], rcv["S"], st["S"] = seq + 1, "SYN-SENT", seq + 1, "SYN-RCVD"
            continue
        if flags == "SYN+ACK":
            need(P == "S" and st["S"] == "SYN-RCVD" and snd["S"] is None and ack == rcv["S"] == snd["C"], "S answers")
            need(st["C"] == "SYN-SENT", "C waits")
            snd["S"], rcv["C"], st["C"] = seq + 1, seq + 1, "ESTABLISHED"
            continue
        need(ack is not None and seq == snd[P] == rcv[Q] and ack == rcv[P], "numbers")
        if flags == "FIN+ACK":
            need(ln == 0, "no data on FIN")
            st[P] = {"ESTABLISHED": "FIN-WAIT-1", "CLOSE-WAIT": "LAST-ACK"}.get(st[P], "BAD")
            st[Q] = {"ESTABLISHED": "CLOSE-WAIT", "FIN-WAIT-2": "TIME-WAIT"}.get(st[Q], "BAD")
            need("BAD" not in st.values(), "FIN in a legal state")
            snd[P] = rcv[Q] = seq + 1
        else:
            need(flags == "ACK", "flags")
            need(st[P] in ("ESTABLISHED", "CLOSE-WAIT", "TIME-WAIT") and (ln == 0 or st[P] == "ESTABLISHED"), "sender")
            snd[P] = rcv[Q] = seq + ln
            if st[Q] == "SYN-RCVD":
                need(ln == 0 and ack == snd[Q], "handshake ACK")
                st[Q] = "ESTABLISHED"
            elif st[Q] in ("FIN-WAIT-1", "LAST-ACK") and ack == snd[Q]:
                st[Q] = "FIN-WAIT-2" if st[Q] == "FIN-WAIT-1" else "CLOSED"
            else:
                need(st[Q] in ("ESTABLISHED", "FIN-WAIT-1"), "receiver")
    need(sorted(st.values()) == ["CLOSED", "TIME-WAIT"], "closed on both sides")


def dns_replay(texts, name, tld, zone, cache):
    known = {"Root"} | ({"TLD"} if cache >= 1 else set()) | ({"Auth"} if cache >= 2 else set())
    asked, answer = None, False
    need(texts[0] == f"[H→L] {name} A?", "the host asks first")
    for t in texts[1:-1]:
        mm = re.fullmatch(r"\[(\w+)→(\w+)\] (.+)", t)
        need(mm, "message text")
        frm, to, body = mm[1], mm[2], mm[3]
        if frm == "L":
            need(asked is None and to in known and body == f"{name} A?", "L asks a server it knows")
            asked = to
        else:
            need(to == "L" and asked == frm, "a reply follows its query")
            asked = None
            if frm == "Root" and body == f"NS {tld}":
                known.add("TLD")
            elif frm == "TLD" and body == f"NS {zone}":
                known.add("Auth")
            else:
                need(frm == "Auth" and body.startswith("A "), "the answer")
                answer = True
    need(answer and texts[-1].startswith("[L→H] A "), "L answers the host last")


def asked_cells(form):
    return [c["a"]["c"][0] if c["a"]["t"] == "num" else c["a"]["v"] for row in form["cells"] for c in row if "a" in c]


def chk(ex):
    d = ex["data"]
    f = ex["answer"]["value"]["form"]
    kind = d["kind"]
    if kind in ("tcp", "dns"):
        texts = [f["items"][i]["text"] for i in f["order"]]
        if kind == "tcp":
            need(len(texts) == (8 if d["data"] else 7), "every segment")
            tcp_replay(texts)
        else:
            zone = f"{d['domain']}.{d['tld']}"
            need(len(texts) == [8, 6, 4][d["cache"]], "every message")
            dns_replay(texts, f"{d['host']}.{zone}", d["tld"], zone, d["cache"])
    elif kind == "seqAck":
        want = []
        for i, (s, _) in enumerate(d["segs"]):
            sent = lambda side: sum(ln for q, ln in d["segs"][:i] if q == side)  # noqa: E731
            isn = lambda side: (d["x"] if side == "C" else d["y"]) + 1  # noqa: E731
            want += [str(isn(s) + sent(s)), str(isn(other(s)) + sent(other(s)))]
        need(asked_cells(f) == want, "prefix sums")
    elif kind in ("saw", "winUtil", "throughput"):
        bits = 8 * d["L"]
        w = 1 if kind == "saw" else d["W"]
        den = bits + d["R"] * d["rtt"] * 1000  # bit times in µs: frame + RTT
        u = Fraction(min(w * bits, den), den)
        want = u * d["R"] if kind == "throughput" else u
        need(f["t"] == "num" and f["d"] == 1 and Fraction(f["c"][0]) == want and f["c"][1:] == ["0", "0", "0"],
             "utilisation in integer bits and microseconds")
    elif kind == "http":
        for i, o in enumerate(f["left"]):
            need(http.HTTPStatus(int(o["text"])).phrase == f["right"][f["map"][i]]["text"], "standard reason phrase")
    else:
        cw, ss = Fraction(1), d["ss"]
        got = [1]
        ev = dict((r, e) for r, e in d["events"])
        for r in range(1, d["m"]):
            W = cw
            if r in ev:
                ss = max(int(W) // 2, 2)
                cw = Fraction(1) if ev[r] == "to" or d["variant"] == "tahoe" else Fraction(ss)
            else:
                slow = W < ss
                for _ in range(int(W)):
                    cw = (cw + 1 if cw < ss else cw) if slow else cw + 1 / W
            need(cw.denominator == 1, "whole window at a round boundary")
            got.append(int(cw))
        need(asked_cells(f) == [str(x) for x in got[1:]], "window, acknowledgement by acknowledgement")
