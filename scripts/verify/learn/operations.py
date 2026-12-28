"""Checks of the lessons on cloud and DevOps (part `operations`): commit graphs, pipelines, order of a release."""


# ------------------------------------------------------------------ commit graphs: {commit: [parents]}
def history(parents, c):
    """The commit itself and everything reachable along the arrows to the parents."""
    seen, todo = set(), [c]
    while todo:
        x = todo.pop()
        if x not in seen:
            seen.add(x)
            todo += parents[x]
    return seen


def merge_bases(parents, a, b):
    """Common ancestors that are not in the history of another common ancestor."""
    common = history(parents, a) & history(parents, b)
    return {c for c in common if not any(c != d and c in history(parents, d) for d in common)}


def history_sizes(given, answer):
    return [len(history(given.parents, c)) for c in given.ask] == list(answer)


def base_only(given, answer):
    return merge_bases(given.parents, *given.tips) == {answer}


def base_and_new(given, answer):
    """The base, then the commits of the second tip that the first one does not have yet."""
    main, branch = given.tips
    new = history(given.parents, branch) - history(given.parents, main)
    return merge_bases(given.parents, main, branch) == {answer[0]} and sorted(answer[1:]) == list(answer[1:]) == sorted(new)


def fast_forward(given, answer):
    """The tip of main is the base itself: moving the name keeps the commits, a merge commit adds one."""
    main, branch = given.tips
    n = len(history(given.parents, main) | history(given.parents, branch))
    return merge_bases(given.parents, main, branch) == {main} and [n, n + 1] == list(answer)


# ------------------------------------------------------------------ pipelines: {stage: [minutes, [stages before it]]}
def pipeline(given, answer):
    """Simulated minute by minute: a stage starts when all stages before it have ended."""
    end, clock = {}, 0
    while len(end) < len(given.stages):
        for name, (minutes, before) in given.stages.items():
            if name not in end and all(b in end and end[b] <= clock for b in before):
                end[name] = clock + int(minutes)
        clock += 1
    return [max(end.values()), sum(int(m) for m, _ in given.stages.values())] == list(answer)


def safe_order(given, answer):
    """The orders in which the running version always finds its columns and the old one still works right after the release."""
    def ok(steps):
        columns, running = {"old"}, "old"
        for step in steps:
            if step == "add":
                columns.add("new")
            elif step == "remove":
                columns.discard("old")
            else:
                running = "new"
                if "old" not in columns:
                    return False
            if running not in columns:
                return False
        return True

    return [i for i, steps in enumerate(given.options) if ok(steps)] == [answer]


CHECKS = {
    "ex-cd-pipeline": pipeline,
    "chk-cd-order": safe_order,
    "ex-vc-history": history_sizes,
    "ex-vc-merge-base": base_only,
    "ex-vc-base-moves": base_and_new,
    "ex-vc-fast-forward": fast_forward,
    "chk-vc-history": lambda given, answer: len(history(given.parents, given.ask)) == answer,
}
