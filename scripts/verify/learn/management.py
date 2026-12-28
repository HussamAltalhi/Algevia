"""Checks of the data management and governance lessons. Dates are found by walking through the calendar day by day,
schedules by simulating every minute, choices by trying every possibility; the lessons calculate directly."""
from datetime import date, timedelta
from itertools import combinations, product

DAY = timedelta(days=1)


def day(s):
    return date.fromisoformat(s)


def months_after(d, n):
    """The same day of the month, n months later, found by walking (only for days that every month has)."""
    want, seen, x = d.day, 0, d
    while seen < n:
        x += DAY
        seen += x.day == want
    return x


def life_log(given, answer):
    at = {what: day(d) for d, what in given["log"]}
    active = archived = 0
    x = at["entered"]
    while x < at["deleted"]:
        if x < at["archived"]:
            active += 1
        else:
            archived += 1
        x += DAY
    return answer == [active, archived]


def life_end(given, answer):
    first = [months_after(day(given[k]), 12 * given["years"]) + DAY for k in ("closed", "opened")]
    return answer == [first[0].isoformat(), (first[0] - first[1]).days]


def life_due(given, answer):
    today = day(given["today"])
    return answer == [n for n, first, hold in given["records"] if not hold and any(today - i * DAY == day(first) for i in range(4000))]


def life_backups(given, answer):
    """Every nightly copy that still holds the record, with the day on which it is removed."""
    gone = day(given["deleted"])
    ends = {"daily": [], "monthly": []}
    x = gone - 60 * DAY
    while x < gone:  # the copy of the night of x is made after the work of day x
        if (x + DAY).day > 1:
            ends["daily"].append(x + int(given["days"]) * DAY)
        else:
            y = x
            while (y.year - x.year) * 12 + y.month - x.month < given["months"] or y.day < x.day:
                y += DAY
            ends["monthly"].append(y)
        x += DAY
    return answer == [max(ends["daily"]).isoformat(), max(ends["monthly"]).isoformat()]


def life_chk_date(given, answer):
    return given["options"][int(answer)] == months_after(day(given["ended"]), given["months"]).isoformat()


def life_chk_restore(given, answer):
    # simulate: records removed by a run are back when the copy is older than the run
    back = [i for i, run in enumerate(given["runs"]) if day(run) > day(given["copy"])]
    return answer == back


def meta_date(given, answer):
    a, b, year = map(int, given["written"].split("/"))
    return answer == abs((date(year, b, a) - date(year, a, b)).days)


def arch_freshness(given, answer):
    """Minute by minute: a job that starts copies what is visible then; the copy is visible when it ends."""
    hour, minute = map(int, given["sale"])
    sale = 60 * hour + minute
    visible = [sale] + [None] * len(given["jobs"])
    for now in range(sale, sale + 24 * 60):
        for i, (starts, length) in enumerate(given["jobs"]):
            if visible[i + 1] is None and visible[i] is not None and visible[i] <= now and now % 60 in [int(s) for s in starts]:
                visible[i + 1] = now + int(length)
    end = visible[-1]
    return answer == [f"{end // 60:02d}:{end % 60:02d}", end - sale]


def match_chain(given, answer):
    """Chain: colour the records until every matching pair has one colour. Strict: try every way to form groups."""
    names, limit = given["records"], given["limit"]
    fits = {frozenset(s[:2]): s[2] >= limit for s in given["scores"]}
    colour = {n: i for i, n in enumerate(names)}
    for _ in names:
        for pair in fits:
            if fits[pair]:
                a, b = pair
                colour[a] = colour[b] = min(colour[a], colour[b])
    groupings = set()
    for labels in product(range(len(names)), repeat=len(names)):
        groups = frozenset(frozenset(n for n, g in zip(names, labels) if g == k) for k in set(labels))
        if all(fits[frozenset(p)] for g in groups for p in combinations(sorted(g), 2)):
            groupings.add(groups)
    least = min(map(len, groupings))
    return answer == [len(set(colour.values())), least, sum(len(g) == least for g in groupings)]


def gov_queue(given, answer):
    """One list of open requests, week by week."""
    def waiting(per_area):
        open_requests = []
        for week in range(int(given["weeks"])):
            open_requests += [(week, a, r) for a in range(int(given["areas"])) for r in range(int(per_area))]
            del open_requests[: int(given["capacity"])]
        return len(open_requests)
    return answer == [waiting(given["requests"]), given["areas"] * given["common"]] and waiting(given["common"]) == 0


def steward_access(given, answer):
    """Each level names what it needs; a request is refused as soon as something needed is missing."""
    needs = {"public": set(), "internal": {"employee"}, "confidential": {"employee", "approval", "training"}}
    refused = {n for n, level, *has in given["requests"] if needs[level] - {k for k, h in zip(("employee", "approval", "training"), has) if h}}
    return answer == [r[0] for r in given["requests"] if r[0] not in refused]


def steward_leavers(given, answer):
    """The rule is broken when there was a day after the deadline on which the access was still open."""
    broken = []
    for i, (last, ended) in enumerate(given["options"]):
        end = day(ended) if ended else day(given["today"])
        if end > day(last) + DAY:
            broken.append(i)
    return answer == broken


CHECKS = {
    "ex-steward-access": steward_access,
    "chk-steward-leavers": steward_leavers,
    "ex-gov-queue": gov_queue,
    "ex-match-chain": match_chain,
    "ex-arch-freshness": arch_freshness,
    "chk-meta-date": meta_date,
    "ex-life-log": life_log,
    "ex-life-period": life_end,
    "ex-life-hold": life_due,
    "ex-life-backups": life_backups,
    "chk-life-period": life_chk_date,
    "chk-life-restore": life_chk_restore,
}
