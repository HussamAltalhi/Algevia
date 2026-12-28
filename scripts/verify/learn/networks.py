"""Checks of the network lessons: subnets with `ipaddress`, codes by polynomial division on integers and nearest code
words, routes by exhaustive search over simple paths, TCP numbers by counting bytes."""
import ipaddress as ip
from itertools import permutations


def net(s):
    return ip.ip_interface(s).network


def usable(n):
    """Addresses for hosts; for /31 and /32 the library follows RFC 3021 and the host route."""
    return len(list(n.hosts()))


def network_and_broadcast(given, answer):
    n = net(given["host"])
    return answer == [str(n.network_address), str(n.broadcast_address), n.num_addresses - 2]


def full_range(given, answer):
    n = net(given["host"])
    return answer == [str(n.network_address), str(n.broadcast_address), str(n.broadcast_address - 1)]


def same_network(given, answer):
    a, b = ip.ip_interface(given["a"]), ip.ip_address(given["b"])
    other = ip.ip_interface(f"{b}/{a.network.prefixlen}").network
    return b not in a.network and answer == [str(a.network), str(other)]


def equal_subnets(given, answer):
    n = ip.ip_network(given["net"])
    k = next(p for p in range(n.prefixlen, 33) if 2 ** (p - n.prefixlen) == given["parts"])
    s = list(n.subnets(new_prefix=k))
    x = s[int(given["index"]) - 1]
    return len(s) == given["parts"] and answer == [str(x), str(x.broadcast_address)]


def rooms(given, answer):
    whole, at = ip.ip_network(given["net"]), int(ip.ip_network(given["net"]).network_address)
    for need, text in zip(given["hosts"], answer, strict=True):
        n = ip.ip_network(text)
        half = list(n.subnets())[0]
        if not (n.subnet_of(whole) and int(n.network_address) == at and usable(n) >= need > usable(half)):
            return f"{text} does not fit"
        at += n.num_addresses
    return True


def small_blocks(given, answer):
    out = []
    for s in given["nets"]:
        n = ip.ip_network(s)
        out += [n.num_addresses, usable(n)]
    return answer == out


def broadcast_option(given, answer):
    return given["options"][int(answer)] == str(net(given["host"]).broadcast_address)


def host_option(given, answer):
    n = ip.ip_network(given["net"])
    return [i for i, o in enumerate(given["options"]) if ip.ip_address(o) in set(n.hosts())] == [answer]


# ------------------------------------------------------------------ codes
def bits(x, n):
    """A bit word of `given` or `answer` (read as a number, so without its leading zeros) with its true length."""
    return str(x).zfill(n)


def distance(a, b):
    return bin(int(a, 2) ^ int(b, 2)).count("1")


def hamming_words():
    """The 16 words of Hamming(7,4): all words of seven bits whose ones stand at positions with XOR 0."""
    out = {}
    for v in range(128):
        w = f"{v:07b}"
        x = 0
        for i, c in enumerate(w, 1):
            x ^= i * int(c)
        if x == 0:
            out[w] = w[2] + w[4] + w[5] + w[6]
    return out


def code_power(given, answer):
    code = [bits(c, 5) for c in given["code"]]
    near = min(distance(a, b) for a in code for b in code if a != b)
    best = sorted(code, key=lambda c: distance(c, bits(given["r"], 5)))
    unique = distance(best[0], bits(given["r"], 5)) < distance(best[1], bits(given["r"], 5))
    detect = max(e for e in range(6) if e < near)
    correct = max(t for t in range(6) if 2 * t < near)
    return unique and answer[:2] == [detect, correct] and bits(answer[2], 5) == best[0]


def encode(given, answer):
    return hamming_words().get(bits(answer, 7)) == bits(given["d"], 4)


def correct_one(given, answer):
    """The only code word at distance at most 1, found by trying all of them."""
    r = bits(given["r"], 7)
    near = [w for w in hamming_words() if distance(w, r) <= 1]
    flipped = [i for i, (a, b) in enumerate(zip(near[0], r), 1) if a != b]
    ok = len(near) == 1 and flipped == [answer[0]] and hamming_words()[near[0]] == bits(answer[1], 4)
    if "sent" in given:
        ok = ok and [i for i, (a, b) in enumerate(zip(bits(given["sent"], 7), r), 1) if a != b] == [1, 2]
    return ok


def correct_twelve(given, answer):
    """Flip every position in turn; only one result has ones whose positions give XOR 0."""
    r, good = str(given["r"]), []
    for p in range(1, 13):
        w = r[: p - 1] + str(1 - int(r[p - 1])) + r[p:]
        x = 0
        for i, c in enumerate(w, 1):
            x ^= i * int(c)
        if x == 0:
            good.append([p, int("".join(c for i, c in enumerate(w, 1) if i not in (1, 2, 4, 8)))])
    return len(r) == 12 and good == [answer]


def poly_mod(a, g):
    while a.bit_length() >= g.bit_length():
        a ^= g << (a.bit_length() - g.bit_length())
    return a


def crc(m, g):
    m, g = str(m), str(g)
    r = len(g) - 1
    return f"{poly_mod(int(m, 2) << r, int(g, 2)):0{r}b}"


def crc_value(given, answer):
    return bits(answer, 3) == crc(given["m"], given["g"])


def crc_receiver(given, answer):
    g = int(str(given["g"]), 2)
    sent, a, b = (int(str(given[k]), 2) for k in ("sent", "a", "b"))
    return [poly_mod(sent, g), poly_mod(b, g)] == [0, 0] and bin(sent ^ a).count("1") == 1 and (
        answer == [int(f"{poly_mod(a, g):b}"), bin(sent ^ b).count("1")]
    )


def crc_option(given, answer):
    shown = ["111", "010", "0010", "000"]
    return [int(x) for x in shown] == given["options"] and shown[int(answer)] == crc(given["m"], given["g"])


def go_back_n(given, answer):
    """Frame by frame: the receiver takes frames only in order; a full window without progress means a timeout."""
    n, w, k = (int(given[x]) for x in "nwk")
    sent, expected, next_frame, lost = 0, 1, 1, False
    while expected <= n:
        if next_frame <= min(expected + w - 1, n):
            sent += 1
            if next_frame == k and not lost:
                lost = True
            elif next_frame == expected:
                expected += 1
            next_frame += 1
        else:
            next_frame = expected
    return sent == answer


# ------------------------------------------------------------------ routes
INF = float("inf")


def lookup(table, dest):
    """Longest prefix match on the addresses written as 32 binary digits."""
    word = f"{int(ip.ip_address(dest)):032b}"
    hits = []
    for entry in table:
        n = ip.ip_network(entry[0])
        if word.startswith(f"{int(n.network_address):032b}"[: n.prefixlen]):
            hits.append((n.prefixlen, entry))
    return max(hits, key=lambda h: h[0])[1]


def longest_prefix(given, answer):
    return answer == lookup(given["table"], given["dest"])


def longest_prefix_option(given, answer):
    return given["options"][int(answer)] == lookup([[o] for o in given["options"]], given["dest"])[0]


def summary_table(given, answer):
    old, new = given["table"], [answer[:2], answer[2:]]
    covered = {a for e in old for a in ip.ip_network(e[0])}
    if {a for e in new for a in ip.ip_network(e[0])} != covered:
        return "the new table covers other addresses"
    return all(lookup(old, str(a))[1] == lookup(new, str(a))[1] for a in covered)


def cheapest(links, start, most=None):
    """{router: (cost, first router, last router before it)} over all simple paths of at most `most` links."""
    cost = {}
    for a, b, c in links:
        cost[a, b] = cost[b, a] = int(c)
    names = sorted({x for k in cost for x in k})
    best = {start: (0, None, None)}
    for length in range(1, (most or len(names) - 1) + 1):
        for way in permutations([x for x in names if x != start], length):
            path = (start, *way)
            c = sum(cost.get(p, INF) for p in zip(path, path[1:]))
            if c < best.get(way[-1], (INF,))[0]:
                best[way[-1]] = (c, way[0], path[-2])
    return best


def dv_update(given, answer):
    """The vectors are those of the network at the start, so the new vector holds the cheapest ways of two links."""
    links = given["links"]
    for name, vector in given["vectors"].items():
        own = cheapest(links, name, 1)
        if [str(own.get(f"R{i}", (INF,))[0]).replace("inf", "∞") for i in range(1, 6)] != [str(v) for v in vector]:
            return f"the vector of {name} does not belong to this network"
    new = cheapest(links, "R1", 2)
    return answer == [x for r in ("R2", "R3", "R4", "R5") for x in new[r][:2]]


def dv_rounds(given, answer):
    names = ["R1", "R2", "R3", "R4"]
    def state(k):
        return [[cheapest(given["links"], a, k + 1).get(b, (INF,))[0] for b in names] for a in names]
    last = max(k for k in range(1, 4) if state(k) != state(k - 1))
    return answer == [*state(last)[0], last]


def settle_order(given, answer):
    best = cheapest(given["links"], "R1")
    order = sorted((r for r in best if r != "R1"), key=lambda r: best[r][0])
    hops = [best[r][1] for r in ("R2", "R3", "R4", "R5")]
    return hops == ["R3", "R3", "R4", "R4"] and answer == [x for r in order for x in (r, best[r][0])]


def after_failure(given, answer):
    best = cheapest(given["links"], "R1")
    return {best[r][1] for r in best if r != "R1"} == {"R4"} and answer == [best[r][0] for r in ("R2", "R3", "R4", "R5")]


def rounds_on_a_line(given, answer):
    n = int(given["n"])
    links = [(f"R{i}", f"R{i + 1}", 1) for i in range(1, n)]
    return answer == min(k for k in range(1, n) if f"R{n}" in cheapest(links, "R1", k + 1))


def tree_links(given, answer):
    best = cheapest(given["options"], "R1")
    used = {frozenset((r, best[r][2])) for r in best if r != "R1"}
    return answer == [i for i, (a, b, _) in enumerate(given["options"]) if frozenset((a, b)) in used]


# ------------------------------------------------------------------ TCP
class Side:
    """One end of a connection: what it has sent and received, as sets of numbered bytes (SYN and FIN count as one)."""

    def __init__(self, first):
        self.sent, self.first, self.got = [first], first, []

    def send(self, other, count):
        numbers = [max(self.sent) + 1 + i for i in range(count)]
        header = (max(self.sent) + 1, max(other.sent if not self.got else self.got) + 1)
        self.sent += numbers
        other.got += numbers
        return header


def connect(x, y):
    c, s = Side(int(x)), Side(int(y))
    c.got, s.got = [int(y)], [int(x)]
    return {"C": c, "S": s}


def exchange(given, answer):
    end = connect(given["x"], given["y"])
    out = []
    for who, count in given["segments"]:
        out += end[who].send(end["S" if who == "C" else "C"], int(count))
    return answer == out


def last_segment(given, answer):
    end = connect(given["x"], given["y"])
    c, s = end["C"], end["S"]
    s.send(c, int(given["len"]))
    c.send(s, 1)  # FIN of the client
    s.send(c, 0)
    s.send(c, 1)  # FIN of the server
    return answer == list(c.send(s, 0))


CHECKS = {
    "ex-ip-whole-bytes": network_and_broadcast,
    "ex-ip-and": network_and_broadcast,
    "ex-ip-third-number": full_range,
    "ex-ip-same-network": same_network,
    "ex-ip-equal-subnets": equal_subnets,
    "ex-ip-three-rooms": rooms,
    "ex-ip-small-blocks": small_blocks,
    "chk-ip-broadcast": broadcast_option,
    "chk-ip-host-address": host_option,
    "ex-err-minimum": code_power,
    "ex-err-hamming-encode": encode,
    "ex-err-hamming-correct": correct_one,
    "ex-err-hamming-double": correct_one,
    "ex-err-hamming-twelve": correct_twelve,
    "ex-err-crc": crc_value,
    "ex-err-crc-receiver": crc_receiver,
    "ex-err-go-back": go_back_n,
    "chk-err-crc": crc_option,
    "chk-err-go-back": go_back_n,
    "ex-route-prefix": longest_prefix,
    "ex-route-summary": summary_table,
    "ex-route-dv-update": dv_update,
    "ex-route-dv-rounds": dv_rounds,
    "ex-route-link-state": settle_order,
    "ex-route-after-failure": after_failure,
    "chk-route-prefix": longest_prefix_option,
    "chk-route-rounds": rounds_on_a_line,
    "chk-route-tree": tree_links,
    "ex-proto-exchange": exchange,
    "ex-proto-open-close": last_segment,
}
