"""Checks of the tutorials for chess puzzles, cryptograms, anagrams and arithmetic crosswords (Algevia 4.0 Release Y).

The rules of chess come from scripts/verify/chess_puzzles.py, a second implementation that shares nothing with the app and
is itself compared with published perft counts. Everything else is solved here by complete search."""
import functools
import itertools
import json
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..", "..", "..", "app", "frontend")
sys.path[:0] = [HERE, os.path.dirname(HERE)]
from chess_puzzles import STEPS, VALUE, Pos, can_mate, forces, name, sq  # noqa: E402
from words_logic import letters  # noqa: E402


# ------------------------------------------------------------------ chess
def position(board, turn):
    """The shown position; impossible ones are refused."""
    rows = ["".join(r).replace(".", "1") for r in board.rows]
    p = Pos.fen(f"{'/'.join(rows)} {turn} - -")
    if "".join(rows).count("K") != 1 or "".join(rows).count("k") != 1:
        raise ValueError("each side needs exactly one king")
    if any(x in "Pp" for x in rows[0] + rows[7]):
        raise ValueError("a pawn stands on the first or last rank")
    if Pos(p.b, not p.white, "-", 0).check():
        raise ValueError("the side that is not to move stands in check")
    return p


def san(p, m):
    """The move in chess notation, written from the rules of the notation."""
    f, t, promo = m
    piece = p.b[f].upper()
    take = p.b[t] != "." or (piece == "P" and f % 10 != t % 10)
    if piece == "K" and abs(t - f) == 2:
        s = "O-O" if t > f else "O-O-O"
    elif piece == "P":
        s = (name(f)[0] + "x" if take else "") + name(t) + (f"={promo}" if promo else "")
    else:
        rivals = [name(g) for g, u, _ in p.moves() if u == t and g != f and p.b[g] == p.b[f]]
        own = name(f)
        if not rivals:
            who = ""
        elif all(r[0] != own[0] for r in rivals):
            who = own[0]
        elif all(r[1] != own[1] for r in rivals):
            who = own[1]
        else:
            who = own
        s = piece + who + ("x" if take else "") + name(t)
    q = p.play(m)
    return s + (("+" if q.moves() else "#") if q.check() else "")


def after(p, text):
    """The position after a move written in notation; the notation has to be exactly right."""
    found = [m for m in p.moves() if san(p, m) == str(text)]
    if len(found) != 1:
        raise ValueError(f"{text} is not a legal move here")
    return p.play(found[0])


def wrong_boards(given, reached):
    """The step boards must be positions of the example: the problem, a tried move, the solution, in this order of play."""
    known = [p.b for p in reached]
    for i, b in enumerate(given.stepBoards):
        if not any(shown_rows(k) == b.rows for k in known):
            return f"step board {i + 1} is no position of this example"
    return None


def shown_rows(b):
    return [[b[21 + 10 * r + c] for c in range(8)] for r in range(8)]


def tried(p, given, keys):
    """tries: {move: the reply that meets it}. Returns the positions, or what is wrong."""
    out = []
    for move, reply in given.get("tries", {}).items():
        if move in keys:
            return f"{move} is a solution"
        q = after(p, move)
        out += [q, after(q, reply)]
    if "checks" in given:
        checks = {san(p, m) for m in p.moves() if p.play(m).check()}
        if len(checks) != int(given.checks) or not checks <= set(given.get("tries", {})) | keys:
            return f"the checks are {sorted(checks)}"
    return out


def around(p, black):
    """{square next to the king: 'own' (occupied by its side) or 'attacked'}, without the free squares"""
    k = p.king(not black)
    out = {}
    for d in STEPS["K"]:
        v = p.b[k + d]
        if v == " ":
            continue
        if v != "." and v.isupper() != black:
            out[name(k + d)] = "own"
        else:
            b = p.b[:]
            b[k], b[k + d] = ".", "k" if black else "K"
            if Pos(b, p.white, "-", 0).attacked(k + d, black):
                out[name(k + d)] = "attacked"
    return out


def chess_mate(given, answer):
    """answer: the only first move that forces mate in time, or the whole line. closed: why the king has no square;
    lines: every legal reply with its mate; threat: mate if the opponent could pass; danger: what the opponent threatens"""
    p, n = position(given.board, given.turn), int(given.moves)
    if n > 1 and can_mate(p, n - 1):
        return "there is a shorter mate"
    keys = {san(p, m) for m in p.moves() if forces(p, m, n)}
    if keys != {answer[0]}:
        return f"the moves that force mate are {sorted(keys)}"
    reached = [p]
    for move in answer:
        reached.append(after(reached[-1], move))
    if len(answer) > 1 or n == 1:
        if reached[-1].moves() or not reached[-1].check():
            return "the line does not end in mate"
    key = reached[1]
    failed = tried(p, given, keys)
    if isinstance(failed, str):
        return failed
    reached += failed
    if "closed" in given and around(key, True) != dict(given.closed):
        return f"around the king: {around(key, True)}"
    if "lines" in given:
        if {san(key, r) for r in key.moves()} != set(given.lines):
            return f"the replies are {sorted(san(key, r) for r in key.moves())}"
        for reply, mate in given.lines.items():
            q = after(key, reply)
            z = after(q, mate)
            if z.moves() or not z.check():
                return f"{mate} is no mate after {reply}"
            reached += [q, z]
    if "threat" in given:
        z = after(Pos(key.b, p.white, "-", 0), given.threat)
        if z.moves() or not z.check():
            return f"{given.threat} is no threat of mate"
    if "danger" in given:
        z = after(Pos(p.b, not p.white, "-", 0), given.danger)
        if z.moves() or not z.check():
            return f"{given.danger} is no threat of mate"
    return wrong_boards(given, reached) or True


def chess_fork(given, answer):
    """answer: [key, capture, least gain]. After every reply to the key the piece on `target` can be captured; no other
    move does that. both: every square from which a knight attacks this piece and the king"""
    p = position(given.board, given.turn)
    prey = p.b[sq(given.target)]

    def captures(q):
        """for every reply the captures of the piece, wherever it went"""
        return [[(z, m) for m in z.moves() if z.b[m[1]] == prey] for z in (q.play(r) for r in q.moves())]

    keys = {san(p, m) for m in p.moves() if all(captures(p.play(m)))}
    if keys != {answer[0]}:
        return f"the moves that win the piece are {sorted(keys)}"
    q = after(p, answer[0])
    gains = []
    for options in captures(q):
        if answer[1] not in {san(z, m).rstrip("+") for z, m in options}:
            return f"{answer[1]} is not always possible"
        best = 0
        for z, m in options:
            lost = VALUE[z.b[m[0]].upper()] if any(r[1] == m[1] for r in z.play(m).moves()) else 0
            best = max(best, VALUE[prey.upper()] - lost)
        gains.append(best)
    king = p.king(not p.white)
    both = {name(s) for s in range(21, 99) if p.b[s] != " " and {king, sq(given.target)} <= {s + d for d in STEPS["N"]}}
    if both != set(given.both):
        return f"a knight attacks both from {sorted(both)}"
    failed = tried(p, given, keys)
    if isinstance(failed, str):
        return failed
    return wrong_boards(given, [p, q, *failed]) or min(gains) == answer[2] or f"the gain is at least {min(gains)}"


def chess_stalemate(given, answer):
    """answer: [the shown wrong move, which leaves no legal move without a check; the only mate in one]"""
    p = position(given.board, given.turn)
    q = after(p, given.wrong)
    if q.moves() or q.check():
        return f"{given.wrong} is not stalemate"
    keys = {san(p, m) for m in p.moves() if forces(p, m, 1)}
    failed = tried(p, given, keys)
    if isinstance(failed, str):
        return failed
    return (
        wrong_boards(given, [p, q, after(p, answer[1]), *failed])
        or [str(given.wrong), *keys] == [str(a) for a in answer]
        or f"mate in one: {sorted(keys)}"
    )


def chess_notation(given, answer):
    """options: the squares of the pieces that can go to the square of the move"""
    p = position(given.board, given.turn)
    written = {name(m[0]): san(p, m) for m in p.moves() if name(m[1]) == given.move[-2:]}
    if set(written) != set(given.options):
        return f"these pieces can go there: {written}"
    return written[given.options[int(answer)]] == given.move or f"the moves are written {written}"


def chess_flight(given, answer):
    p = position(given.board, given.turn)
    if not p.check():
        return "there is no check"
    free = {name(t) for f, t, _ in p.moves() if f == p.king(p.white)}
    return [i for i, s in enumerate(given.options) if s in free] == [int(a) for a in answer] or f"free: {sorted(free)}"


def chess_state(given, answer):
    p = position(given.board, given.turn)
    state = {(True, True): "check", (True, False): "mate", (False, False): "stalemate", (False, True): "free"}
    now = state[p.check(), bool(p.moves())]
    return given.options[int(answer)] == now or f"it is {now}"


def chess_pinned(given, answer):
    """the only listed piece without a legal move"""
    p = position(given.board, given.turn)
    moving = {name(f) for f, _, _ in p.moves()}
    return [i for i, s in enumerate(given.options) if s not in moving] == [int(answer)] or f"these can move: {sorted(moving)}"



# ------------------------------------------------------------------ arithmetic crossword
def equations(rows):
    """[(first, sign, second, result)]: a sign between two number cells, followed by an equals sign, across or down"""
    def number(x):
        r, c = x
        return 0 <= r < len(rows) and 0 <= c < len(rows[0]) and (rows[r][c] == "." or rows[r][c].isdigit())

    out = []
    for r, row in enumerate(rows):
        for c, v in enumerate(row):
            for dr, dc in ((0, 1), (1, 0)) if v in ("+", "−", "×", "÷") else ():
                a, b, d = ((r + k * dr, c + k * dc) for k in (-1, 1, 3))
                if number(a) and number(b) and number(d) and rows[r + 2 * dr][c + 2 * dc] == "=":
                    out.append((a, v, b, d))
    return out


def is_true(a, sign, b, c):
    return {"+": a + b == c, "−": a - b == c, "×": a * b == c, "÷": a == b * c}[sign]


def number_cells(rows):
    return {(r, c): int(v) for r, row in enumerate(rows) for c, v in enumerate(row) if v.isdigit()}


def fillings(rows, bank):
    """every way to put the numbers of the bank into the empty cells so that all equations are true (complete search)"""
    eqs = equations(rows)
    empty = [(r, c) for r, row in enumerate(rows) for c, v in enumerate(row) if v == "."]
    now, left, out = number_cells(rows), sorted(int(b) for b in bank), []
    if {x for a, _, b, d in eqs for x in (a, b, d)} != set(now) | set(empty):
        raise ValueError("a number cell without an equation")

    def place(i):
        if any(all(x in now for x in (a, b, d)) and not is_true(now[a], s, now[b], now[d]) for a, s, b, d in eqs):
            return
        if i == len(empty):
            out.append(dict(now))
            return
        for v in sorted(set(left)):
            left.remove(v)
            now[empty[i]] = v
            place(i + 1)
            del now[empty[i]]
            left.append(v)

    place(0)
    return out


def arithcross(given, answer):
    """answer: the numbers of the empty cells, row by row; there is one solution, and the last step board shows it"""
    rows = given.board.rows
    empty = [(r, c) for r, row in enumerate(rows) for c, v in enumerate(row) if v == "."]
    if len(empty) != len(given.bank):
        return "as many numbers as empty cells are needed"
    found = fillings(rows, given.bank)
    if len(found) != 1:
        return f"{len(found)} solutions"
    before = rows
    for i, b in enumerate(given.stepBoards):
        for r, row in enumerate(b.rows):
            for c, v in enumerate(row):
                old = before[r][c]
                if v != old and not (old == "." and v == str(found[0][r, c])):
                    return f"step board {i + 1}: {v} in row {r + 1}, column {c + 1}"
        before = b.rows
    if any("." in row for row in before):
        return "the last board is not complete"
    return [found[0][x] for x in empty] == [int(a) for a in answer] or f"the solution is {[found[0][x] for x in empty]}"


def arithcross_swap(given, answer):
    """a filled board with a false equation: the only two numbers of the bank whose exchange makes every equation true"""
    rows, eqs = given.board.rows, equations(given.board.rows)
    now = number_cells(rows)

    def right(n):
        return all(is_true(n[a], s, n[b], n[d]) for a, s, b, d in eqs)

    if right(now) or not set(int(b) for b in given.bank) <= set(now.values()):
        return "the board has no error, or a number of the list is missing"
    cells = [x for x in now if now[x] in [int(b) for b in given.bank]]
    pairs = {tuple(sorted((now[x], now[y]))) for x in cells for y in cells if x < y and right({**now, x: now[y], y: now[x]})}
    last = number_cells(given.stepBoards[-1].rows)
    if any(number_cells(b.rows) != now for b in given.stepBoards[:-1]) or not right(last) or sorted(last.values()) != sorted(now.values()):
        return "the step boards do not lead from the wrong board to the right one"
    return pairs == {tuple(int(a) for a in answer)} or f"pairs: {pairs}"


def arithcross_cell(given, answer):
    """the only number of the highlighted cell, whatever numbers are available"""
    rows = given.board.rows
    r, c = (int(k) - 1 for k in given.board.mark[1:].split("c"))
    open_cells = [(i, k) for i, row in enumerate(rows) for k, v in enumerate(row) if v == "."]
    values = set()
    for a in range(1, 100):
        for b in range(1, 100):
            now = {**number_cells(rows), **dict(zip(open_cells, (a, b)))}
            if len(open_cells) == 2 and all(is_true(now[x], s, now[y], now[z]) for x, s, y, z in equations(rows)):
                values.add(now[r, c])
    return values == {int(answer)} or f"possible: {sorted(values)}"


def arithcross_pairs(given, answer):
    """options: numbers for the two empty cells, in this order; both have to be in the list"""
    rows = given.board.rows
    a, s, b, d = equations(rows)[0]
    fits = [
        i
        for i, (x, y) in enumerate(given.options)
        if x in given.bank and y in given.bank and is_true(int(x), s, int(y), int(rows[d[0]][d[1]]))
    ]
    return fits == [int(k) for k in answer] or f"these fit: {fits}"


def arithcross_certain(given, answer):
    """options: [column, number], true if every solution has the number there; the option after them says that none is"""
    found = fillings(given.board.rows, given.bank)
    sure = [i for i, (c, v) in enumerate(given.options) if all(f[0, int(c) - 1] == v for f in found)]
    return bool(found) and (sure or [len(given.options)]) == [int(answer)] or f"certain: {sure}"



# ------------------------------------------------------------------ cryptogram
def lines_of(board):
    """[(found letters, printed letters)]: the rows of the board come in pairs"""
    return list(zip(board.rows[::2], board.rows[1::2]))


def printed_words(board):
    return [w for _, low in lines_of(board) for w in "".join(low).split("#") if w]


def readings(words, listed, known, itself=False):
    """every assignment of listed words to the printed ones: one letter for each printed letter and the reverse, and no
    letter for itself (unless allowed). known: {printed letter: letter}"""
    out = []

    def place(i, key):
        if i == len(words):
            out.append(key)
            return
        for word in sorted(set(listed)):
            if len(word) != len(words[i]):
                continue
            new = dict(key)
            for a, b in zip(words[i], word):
                if new.setdefault(a, b) != b or (a == b and not itself):
                    break
            else:
                if len(set(new.values())) == len(new):
                    place(i + 1, new)

    place(0, known)
    return [" ".join("".join(k[c] for c in w) for w in words) for k in out], out


def pattern(word):
    seen = []
    for c in word:
        if c not in seen:
            seen.append(c)
    return [seen.index(c) + 1 for c in word]


def cryptogram(given, answer):
    """answer: the text; before it, if the example asks for it, the pattern of the first printed word. guess: a first word
    that leaves no reading; unaided: how many readings there are without the letters given in the problem"""
    words, listed = printed_words(given.board), [str(w) for w in given.words]
    known = {b: a for up, low in lines_of(given.board) for a, b in zip(up, low) if a not in ".#"}
    texts, keys = readings(words, listed, known)
    if len(texts) != 1:
        return f"{len(texts)} readings: {texts[:3]}"
    key, before = keys[0], None
    for i, b in enumerate(given.stepBoards):
        if [low for _, low in lines_of(b)] != [low for _, low in lines_of(given.board)]:
            return f"step board {i + 1}: other printed letters"
        shown = {}
        for up, low in lines_of(b):
            for x, y in zip(up, low):
                if (x == "#") != (y == "#") or (y != "#" and shown.setdefault(y, x) != x):
                    return f"step board {i + 1}: a letter is not entered everywhere"
        if any(x != "." and y != "#" and x != key[y] for y, x in shown.items()):
            return f"step board {i + 1}: a letter that is not in the solution"
        if before and any(x != "." and shown[y] != x for y, x in before.items()):
            return f"step board {i + 1}: a letter has disappeared"
        before = shown
    if "." in before.values():
        return "the last board is not complete"
    if "guess" in given:
        first = [str(given.guess), *listed]
        if any(t.split()[0] == given.guess for t in texts) or readings(words[1:], first, dict(zip(words[0], str(given.guess))))[0]:
            return "the guess does not fail"
    if "unaided" in given and len(readings(words, listed, {})[0]) != given.unaided:
        return f"{len(readings(words, listed, {})[0])} readings without the given letters"
    numbers = [int(a) for a in answer[:-1]]
    if numbers and numbers != pattern(words[0]):
        return f"the pattern is {pattern(words[0])}"
    return texts[0] == str(answer[-1]) or f"the text is {texts[0]}"


def cryptogram_self(given, answer):
    """the text is the only reading because a letter may not stand for itself"""
    if len(readings(printed_words(given.board), [str(w) for w in given.words], {}, itself=True)[0]) < 2:
        return "the rule is not needed"
    return cryptogram(given, answer)


def cryptogram_word(given, answer):
    """options: words; correct are those that the printed word can stand for"""
    fits = [i for i, w in enumerate(given.options) if readings([str(given.printed)], [str(w)], {})[0]]
    return fits == [int(a) for a in answer] or f"possible: {fits}"


def alif_forms(given, answer):
    """options: letters; correct are those whose base letter in the Unicode standard is the bare alif"""
    forms = [i for i, c in enumerate(given.options) if unicodedata.normalize("NFD", str(c))[0] == "\u0627"]
    return forms == [int(a) for a in answer] or f"forms of alif: {forms}"


# ------------------------------------------------------------------ anagrams
@functools.lru_cache(maxsize=None)
def word_list(language):
    """the published dictionary and the further words of the anagram rounds"""
    with open(os.path.join(APP, "public", "data", "dictionaries", f"{language}-3.json"), encoding="utf-8") as f:
        words = {letters(e["word"]) for e in json.load(f)["entries"]}
    with open(os.path.join(APP, "src", "engines", "logic", "anagram-words.ts"), encoding="utf-8") as f:
        further = re.search(rf"^  {language}: `([^`]+)`", f.read(), re.M)
    return words | {letters(w) for w in further[1].split()}


def anagram(given, answer):
    """answer: every word of the list with exactly these letters. ending / first, last: the part set aside in the steps"""
    shown = sorted(letters(given.letters))
    found = {w for w in word_list(given.language) if sorted(w) == shown}
    words = [letters(a) for a in answer]
    if "ending" in given and not all(w.endswith(letters(given.ending)) for w in found):
        return "the word does not end like that"
    if "first" in given and not all(w[0] == given["first"] and w[-1] == given["last"] for w in found):
        return "the word does not begin or end like that"
    return bool(found) and len(words) == len(set(words)) and set(words) == found or f"the list holds {sorted(found)}"


def verdict(given, word):
    if sorted(letters(word)) != sorted(letters(given.letters)):
        return "wrong"
    return "right" if letters(word) in word_list(given.language) else "unlisted"


def anagram_verdicts(given, answer):
    """answer: a right word, one with other letters, one that is not in the list, in this order"""
    if [str(a) for a in answer] != [str(a) for a in given.answers]:
        return "other answers than in the problem"
    judged = [verdict(given, a) for a in answer]
    return judged == ["right", "wrong", "unlisted"] or f"judged: {judged}"


def anagram_count(given, answer):
    """arrangements of n different letters, then with one and with two of them in their places, counted one by one"""
    ways = list(itertools.permutations(range(int(given.n))))
    last = [w for w in ways if w[-1] == 0]
    counts = [len(ways), len(last), sum(w[0] == 1 for w in last)]
    return counts == [int(a) for a in answer] or f"counted: {counts}"


def same_letters(given, answer):
    fits = [i for i, w in enumerate(given.options) if sorted(str(w)) == sorted(str(given.word))]
    return fits == [int(a) for a in answer] or f"same letters: {fits}"


def different_arrangements(given, answer):
    n = len(set(itertools.permutations(str(given.word))))
    return n == int(answer) or f"counted: {n}"


def anagram_judged(given, answer):
    """options: right, right letters but another clue, other letters, not in the list"""
    return ["right", None, "wrong", "unlisted"][int(answer)] == verdict(given, given.answers[0]) or verdict(given, given.answers[0])


CHECKS = {
    "ex-cryptogram-pattern": cryptogram,
    "ex-cryptogram-short-words": cryptogram,
    "ex-cryptogram-article": cryptogram,
    "ex-cryptogram-self": cryptogram_self,
    "ex-cryptogram-wrong-guess": cryptogram,
    "ex-cryptogram-complete": cryptogram,
    "chk-cryptogram-pattern": cryptogram_word,
    "chk-cryptogram-self": cryptogram_word,
    "chk-cryptogram-alif": alif_forms,
    "ex-anagram-vowel": anagram,
    "ex-anagram-several": anagram,
    "ex-anagram-ending": anagram,
    "ex-anagram-arabic": anagram,
    "ex-anagram-count": anagram_count,
    "ex-anagram-verdicts": anagram_verdicts,
    "chk-anagram-letters": same_letters,
    "chk-anagram-repeated": different_arrangements,
    "chk-anagram-accepted": anagram_judged,
    "ex-arithcross-gap": arithcross,
    "ex-arithcross-crossing": arithcross,
    "ex-arithcross-divisors": arithcross,
    "ex-arithcross-twice": arithcross,
    "ex-arithcross-ring": arithcross,
    "ex-arithcross-swap": arithcross_swap,
    "chk-arithcross-cell": arithcross_cell,
    "chk-arithcross-pairs": arithcross_pairs,
    "chk-arithcross-largest": arithcross_certain,
    "ex-chess-back-rank": chess_mate,
    "ex-chess-four-checks": chess_mate,
    "ex-chess-knight": chess_mate,
    "ex-chess-fork": chess_fork,
    "ex-chess-sacrifice": chess_mate,
    "ex-chess-quiet": chess_mate,
    "ex-chess-stalemate": chess_stalemate,
    "chk-chess-notation": chess_notation,
    "chk-chess-flight": chess_flight,
    "chk-chess-state": chess_state,
    "chk-chess-pin": chess_pinned,
}
