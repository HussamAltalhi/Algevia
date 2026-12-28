"""Checks of the lessons on software architecture and design patterns (part `architecture`): the shown programs and tables are run."""
import io
from contextlib import redirect_stdout
from functools import lru_cache


@lru_cache(maxsize=None)
def python(src):
    out = io.StringIO()
    with redirect_stdout(out):
        exec(compile(src, "<shown>", "exec"), {"__name__": "shown"})  # noqa: S102 - programs of this repository
    return out.getvalue().split()


def option(words, given, answer):
    """The chosen option is the last thing the shown program prints, and no other option is."""
    return [i for i, o in enumerate(given.options) if str(o) == words[-1]] == [int(answer)]


def final_state(given):
    """The machine is run over the events; an event without an entry changes nothing."""
    state = given.start
    for event in given.events:
        state = given.table[state].get(event, state)
    return state


CHECKS = {
    "chk-create-shared": lambda given, answer: python(given.src) == [str(answer)],
    "chk-create-subclass": lambda given, answer: option(python(given.src), given, answer),
    "chk-struct-order": lambda given, answer: option(python(given.src), given, answer),
    "chk-behave-skip": lambda given, answer: option(python(given.src), given, answer),
    "chk-behave-machine": lambda given, answer: given.options[int(answer)] == final_state(given),
}
