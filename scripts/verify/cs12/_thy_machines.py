"""The six deterministic pushdown automata (P1-P6) and six Turing machines (T1-T6) of CS25, transcribed separately
from the engine (app/frontend/src/engines/cs/p/automata2.ts), with each machine's language or function written
independently of its transitions.

Pushdown transitions: (from, input or "" for epsilon, stack top, to, pushed string with its top first); the start
stack is Z and acceptance is by final state. Turing transitions: (state, read, next state, write, move); "_" is the
blank and the head starts on the first input cell."""
import re

PDAS = {
    "P1": {"states": 3, "accept": [2], "trans": [
        (0, "a", "Z", 0, "AZ"), (0, "a", "A", 0, "AA"), (0, "b", "A", 1, ""), (1, "b", "A", 1, ""),
        (1, "", "Z", 2, "Z")]},
    "P2": {"states": 3, "accept": [2], "trans": [
        (0, "a", "Z", 0, "AAZ"), (0, "a", "A", 0, "AAA"), (0, "b", "A", 1, ""), (1, "b", "A", 1, ""),
        (1, "", "Z", 2, "Z")]},
    "P3": {"states": 3, "accept": [2], "trans": [
        (0, "a", "Z", 0, "AZ"), (0, "a", "A", 0, "AA"), (0, "a", "B", 0, "AB"),
        (0, "b", "Z", 0, "BZ"), (0, "b", "A", 0, "BA"), (0, "b", "B", 0, "BB"),
        (0, "c", "Z", 1, "Z"), (0, "c", "A", 1, "A"), (0, "c", "B", 1, "B"),
        (1, "a", "A", 1, ""), (1, "b", "B", 1, ""), (1, "", "Z", 2, "Z")]},
    "P4": {"states": 2, "accept": [0], "trans": [
        (0, "a", "Z", 1, "AZ"), (1, "a", "A", 1, "AA"), (1, "b", "A", 1, ""), (1, "", "Z", 0, "Z")]},
    "P5": {"states": 2, "accept": [0], "trans": [
        (0, "a", "Z", 1, "AZ"), (0, "b", "Z", 1, "BZ"), (1, "a", "A", 1, "AA"), (1, "b", "B", 1, "BB"),
        (1, "a", "B", 1, ""), (1, "b", "A", 1, ""), (1, "", "Z", 0, "Z")]},
    "P6": {"states": 4, "accept": [3], "trans": [
        (0, "a", "Z", 0, "AZ"), (0, "a", "A", 0, "AA"), (0, "b", "A", 1, "A"), (1, "b", "A", 1, "A"),
        (1, "c", "A", 2, ""), (2, "c", "A", 2, ""), (2, "", "Z", 3, "Z")]},
}


def pda_member(pid, w):
    """The language of each machine, tested directly on the word."""
    if pid == "P1":  # a^n b^n, n >= 1
        m = re.fullmatch(r"(a+)(b+)", w)
        return bool(m) and len(m.group(1)) == len(m.group(2))
    if pid == "P2":  # a^n b^2n, n >= 1
        m = re.fullmatch(r"(a+)(b+)", w)
        return bool(m) and 2 * len(m.group(1)) == len(m.group(2))
    if pid == "P3":  # w c w^R
        m = re.fullmatch(r"([ab]*)c([ab]*)", w)
        return bool(m) and m.group(2) == m.group(1)[::-1]
    if pid == "P4":  # balanced, a opens and b closes
        h = 0
        for c in w:
            h += 1 if c == "a" else -1 if c == "b" else 99
            if h < 0 or h > 50:
                return False
        return h == 0
    if pid == "P5":  # as many a as b
        return set(w) <= set("ab") and w.count("a") == w.count("b")
    if pid == "P6":  # a^n b^m c^n, n, m >= 1
        m = re.fullmatch(r"(a+)(b+)(c+)", w)
        return bool(m) and len(m.group(1)) == len(m.group(3))
    raise KeyError(pid)


TMS = {
    "T1": {"states": ["q0", "q1", "qh"], "halt": ["qh"], "trans": [
        ("q0", "0", "q0", "0", "R"), ("q0", "1", "q0", "1", "R"), ("q0", "_", "q1", "_", "L"),
        ("q1", "1", "q1", "0", "L"), ("q1", "0", "qh", "1", "L"), ("q1", "_", "qh", "1", "L")]},
    "T2": {"states": ["q0", "qh"], "halt": ["qh"], "trans": [
        ("q0", "0", "q0", "1", "R"), ("q0", "1", "q0", "0", "R"), ("q0", "_", "qh", "_", "L")]},
    "T3": {"states": ["q0", "q1", "q2", "qh"], "halt": ["qh"], "trans": [
        ("q0", "1", "q0", "1", "R"), ("q0", "0", "q1", "1", "R"), ("q1", "1", "q1", "1", "R"),
        ("q1", "_", "q2", "_", "L"), ("q2", "1", "qh", "_", "L")]},
    "T4": {"states": ["q0", "q1", "qh"], "halt": ["qh"], "trans": [
        ("q0", "0", "q0", "0", "R"), ("q0", "1", "q0", "1", "R"), ("q0", "_", "q1", "_", "L"),
        ("q1", "0", "q1", "1", "L"), ("q1", "1", "qh", "0", "L")]},
    "T5": {"states": ["q0", "q1", "qh"], "halt": ["qh"], "trans": [
        ("q0", "0", "q0", "0", "R"), ("q0", "1", "q0", "1", "R"), ("q0", "_", "q1", "0", "L"),
        ("q1", "0", "q1", "0", "L"), ("q1", "1", "q1", "1", "L"), ("q1", "_", "qh", "_", "R")]},
    "T6": {"states": ["q0", "q1", "qa", "qr"], "halt": ["qa", "qr"], "trans": [
        ("q0", "0", "q0", "0", "R"), ("q0", "1", "q1", "1", "R"), ("q1", "0", "q1", "0", "R"),
        ("q1", "1", "q0", "1", "R"), ("q0", "_", "qa", "_", "L"), ("q1", "_", "qr", "_", "L")]},
}


def tm_meaning(tid, w):
    """(halting state, tape from its first to its last non-blank cell) by what the machine computes."""
    n = len(w)
    if tid == "T1":  # binary + 1, keeping the width unless it overflows
        return "qh", format(int(w, 2) + 1, "b").zfill(n)
    if tid == "T2":  # complement every bit
        return "qh", w.translate(str.maketrans("01", "10"))
    if tid == "T3":  # unary sum 1^m 0 1^n -> 1^(m+n)
        return "qh", "1" * w.count("1")
    if tid == "T4":  # binary - 1 (input >= 1), same width
        return "qh", format(int(w, 2) - 1, "b").zfill(n)
    if tid == "T5":  # times two: append 0
        return "qh", w + "0"
    if tid == "T6":  # even number of 1s: accept
        return ("qa" if w.count("1") % 2 == 0 else "qr"), w
    raise KeyError(tid)
