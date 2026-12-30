// Algevia 4.0 Release Y (D-88): playing cryptograms (F03), anagrams (F04), arithmetic crosswords (F05) and mental
// arithmetic (F06). All four keep their exact state (learning/puzzleplay.ts), count every stage of a hint, and are judged
// by the independent checkers of their engines.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Eraser, ListChecks, X } from 'lucide-react';
import { CLUE_LEVEL, checkAnagram, type AnagramPuzzle, type AnagramVerdict } from '../../engines/logic/anagram.ts';
import { checkArithCross, numberCells, type ArithCrossPuzzle } from '../../engines/logic/arithcross.ts';
import { arithHint, type ArithHint } from '../../engines/logic/arithcross-hint.ts';
import { ALPHABET, checkCryptogram, type CryptogramPuzzle } from '../../engines/logic/cryptogram.ts';
import type { MentalPuzzle, MentalQuestion } from '../../engines/logic/mental.ts';
import type {
  AnagramState,
  ArithCrossState,
  CryptogramState,
  MentalState,
  PuzzleResume,
} from '../../learning/puzzleplay.ts';
import { Btn, useT } from '../kit.tsx';
import { FilledText, RestartBtn, SaveNote, usePuzzleSession } from '../play.tsx';
import { GameFrame } from './frame.tsx';
import { cellSize, fmtTime, logicRef, useFocusOn } from './shared.tsx';

const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const OP = { '+': '+', '-': '−', '*': '×', '/': '÷' } as const;

// ---------------------------------------------------------------- cryptogram

export function CryptogramPlay({
  p,
  resume,
}: {
  p: CryptogramPuzzle;
  resume?: PuzzleResume<CryptogramPuzzle, CryptogramState> | null;
}) {
  const t = useT();
  const ref = useMemo(() => logicRef(p), [p]);
  const open = p.givens.filter((g) => !g).length;
  const {
    update: record,
    clock,
    saveState,
    running,
  } = usePuzzleSession<CryptogramState>('cryptogram', ref, open, t.lang, resume?.session, p);
  const [vals, setVals] = useState<number[]>(() => resume?.state.vals.slice() ?? p.givens.slice());
  const [hints, setHints] = useState(resume?.state.hints ?? 0);
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [sel, setSel] = useState(() =>
    Math.max(
      0,
      p.givens.findIndex((g) => !g),
    ),
  );
  /** the hint shown: the letter it is about and how far it goes (1 = where, 2 = the letter) */
  const [tip, setTip] = useState<{ id: number; stage: 1 | 2 } | null>(null);
  const letters = ALPHABET[p.language];
  const solved = checkCryptogram(p, vals);
  const locked = solved || revealed;
  const correct = (v: number[]) => v.filter((x, i) => !p.givens[i] && x === p.solution[i]).length;
  const filled = (v: number[]) => v.filter((x, i) => !p.givens[i] && x > 0).length;
  const counts = useMemo(() => {
    const n = new Array<number>(p.givens.length).fill(0);
    for (const w of p.words) for (const id of w) n[id]++;
    return n;
  }, [p]);
  const save = (v: number[], h: number, rev = false) => {
    const done = checkCryptogram(p, v);
    const result = { correct: correct(v), filled: filled(v), completed: done, hints: h, revealed: rev };
    record({ ...result, progress: v.join(',') }, done || rev, { vals: v, hints: h });
  };
  const put = (id: number, v: number, h = hints) => {
    if (locked || p.givens[id] || vals[id] === v) return;
    const next = vals.slice();
    next[id] = v;
    setVals(next);
    setChecked(false);
    setTip(null);
    save(next, h);
  };
  const order = useMemo(() => p.words.flat(), [p]);
  const boardRef = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      order.findIndex((id) => !p.givens[id]),
    ),
  );
  const go = (d: 1 | -1, skipFilled = false, v = vals) => {
    for (let k = at + d; k >= 0 && k < order.length; k += d) {
      if (p.givens[order[k]] || (skipFilled && v[order[k]])) continue;
      setAt(k);
      setSel(order[k]);
      return;
    }
  };
  useFocusOn(boardRef, `[data-at="${at}"]`);
  const rtl = p.language === 'ar';
  const letterOf = (key: string) => {
    const k = p.language === 'ar' ? key.replace(/[أإآٱ]/, 'ا') : key.toUpperCase();
    return [...k].length === 1 ? letters.indexOf(k) + 1 : 0;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const v = letterOf(e.key);
    if (v > 0) {
      const next = vals.slice();
      if (!p.givens[sel]) next[sel] = v;
      put(sel, v);
      go(1, true, next);
    } else if (e.key === 'Backspace' || e.key === 'Delete') put(sel, 0);
    else if (e.key === 'ArrowRight') go(rtl ? -1 : 1);
    else if (e.key === 'ArrowLeft') go(rtl ? 1 : -1);
    else return;
    e.preventDefault();
  };
  const wrong = (id: number) => checked && vals[id] > 0 && vals[id] !== p.solution[id];
  const check = () => {
    setChecked(true);
    setHints(hints + 1);
    save(vals, hints + 1);
  };
  const hint = () => {
    // first a letter that is wrong or missing and stands in the text most often
    const id =
      (tip?.stage === 1 ? tip.id : undefined) ??
      [...counts.keys()].filter((i) => vals[i] !== p.solution[i]).sort((a, b) => counts[b] - counts[a])[0];
    if (id === undefined) return;
    const h = hints + 1;
    setHints(h);
    if (tip?.stage === 1) {
      put(id, p.solution[id], h);
      setTip({ id, stage: 2 });
    } else {
      setTip({ id, stage: 1 });
      setSel(id);
      setAt(order.indexOf(id));
      save(vals, h);
    }
  };
  const reveal = () => {
    setRevealed(true);
    save(vals, hints, true);
    setVals(p.solution.slice());
  };
  const restart = () => {
    setVals(p.givens.slice());
    setChecked(false);
    setTip(null);
    if (!locked) return void (running() && save(p.givens.slice(), hints));
    setHints(0);
    setRevealed(false);
    clock.reset();
  };
  const printed = (id: number) => letters[p.cipher[id]];
  const twice = (id: number) => vals[id] > 0 && vals.some((v, j) => j !== id && v === vals[id]);
  // the longest word fits on a line down to 24 px a letter; a longer one goes on in the next line
  const width = `max(1.5rem, calc(${cellSize(Math.max(...p.words.map((w) => w.length)), 2.125)} - 2px))`;
  let k = -1;
  const board = (
    <div className="flex flex-col gap-4">
      <div
        ref={boardRef}
        dir={rtl ? 'rtl' : 'ltr'}
        lang={p.language}
        onKeyDown={onKey}
        data-keys
        className="board flex flex-wrap gap-x-5 gap-y-3"
        data-testid="cryptogram-text"
      >
        {p.words.map((w, i) => (
          <div key={i} className="flex flex-wrap gap-0.5">
            {w.map((id, j) => {
              k++;
              const here = k;
              const given = !!p.givens[id];
              return (
                <button
                  key={j}
                  type="button"
                  data-at={here}
                  data-letter={id}
                  tabIndex={here === at ? 0 : -1}
                  onClick={() => {
                    setAt(here);
                    setSel(id);
                  }}
                  aria-label={t('crypt.letter', {
                    c: printed(id),
                    v: vals[id] ? letters[vals[id] - 1] : t('crypt.open'),
                  })}
                  style={{ width }}
                  className={`focus-ring flex flex-col items-center rounded-sm border text-center leading-tight ${
                    id === sel ? 'border-accent bg-accent-soft' : 'border-line bg-surface'
                  } ${tip?.id === id ? 'outline outline-2 outline-warning' : ''}`}
                >
                  <span
                    className={`flex h-7 items-center text-base font-semibold ${
                      wrong(id) || twice(id) ? 'text-danger' : given ? 'text-ink' : 'text-accent'
                    }`}
                  >
                    {vals[id] ? letters[vals[id] - 1] : '\u00a0'}
                  </span>
                  <span className="w-full border-t border-line bg-muted text-xs text-sub">{printed(id)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div
        dir={rtl ? 'rtl' : 'ltr'}
        className="flex flex-wrap gap-1"
        role="group"
        aria-label={t('logic.pad')}
        data-testid="logic-pad"
      >
        {[...letters].map((c, i) => {
          const used = vals.includes(i + 1);
          return (
            <button
              key={c}
              type="button"
              disabled={locked || !!p.givens[sel]}
              onClick={() => put(sel, i + 1)}
              className={`focus-ring h-10 min-w-9 rounded-md border border-control px-1.5 text-base ${used ? 'border-dashed bg-muted text-sub' : 'bg-surface'}`}
            >
              {c}
            </button>
          );
        })}
        <button
          type="button"
          disabled={locked || !!p.givens[sel]}
          onClick={() => put(sel, 0)}
          aria-label={t('logic.erase')}
          className="focus-ring h-10 min-w-10 rounded-md border border-control bg-surface px-2"
        >
          <Eraser size={16} className="mx-auto" />
        </button>
      </div>
      <details className="text-sm">
        <summary className="focus-ring w-fit cursor-pointer text-sub">{t('crypt.counts')}</summary>
        <p
          dir={rtl ? 'rtl' : 'ltr'}
          className="mt-1 flex flex-wrap gap-x-3 gap-y-1 tabular-nums"
          data-testid="cryptogram-counts"
        >
          {[...counts.keys()]
            .sort((a, b) => counts[b] - counts[a] || a - b)
            .map((id) => (
              <span key={id}>
                {printed(id)}: {counts[id]}
              </span>
            ))}
        </p>
      </details>
      {locked && (
        <p className="text-base" lang={p.language} dir={rtl ? 'rtl' : 'ltr'} data-testid="cryptogram-solution">
          {p.text}
        </p>
      )}
    </div>
  );
  const bad = checked ? vals.filter((_, id) => wrong(id)).length : 0;
  return (
    <GameFrame
      kind="cryptogram"
      id={p.id}
      board={board}
      ms={() => clock.ms()}
      saveState={saveState}
      locked={locked}
      hintText={
        tip &&
        !locked &&
        (tip.stage === 1
          ? t('crypt.hint1', { c: printed(tip.id), n: counts[tip.id] })
          : t('crypt.hint2', { c: printed(tip.id), v: letters[p.solution[tip.id] - 1] }))
      }
      onHint={hint}
      onReveal={reveal}
      onRestart={restart}
      running={running}
      extra={
        <Btn onClick={check} disabled={locked} data-testid="logic-check">
          <ListChecks size={14} /> {t('assess.check')}
        </Btn>
      }
      status={
        <>
          <span>
            {revealed ? (
              t('logic.revealedNote')
            ) : solved ? (
              t('crypt.solved')
            ) : (
              <FilledText k="crypt.progress" n={filled(vals)} total={open} />
            )}
          </span>
          {checked && !solved && <span>{t('logic.wrongCount', { n: bad })}</span>}
        </>
      }
    />
  );
}

// ---------------------------------------------------------------- anagram

export function AnagramPlay({
  p,
  resume,
}: {
  p: AnagramPuzzle;
  resume?: PuzzleResume<AnagramPuzzle, AnagramState> | null;
}) {
  const t = useT();
  const ref = useMemo(() => logicRef(p), [p]);
  const {
    update: record,
    clock,
    saveState,
    running,
  } = usePuzzleSession<AnagramState>('anagram', ref, p.words.length, t.lang, resume?.session, p);
  const [answers, setAnswers] = useState<string[]>(() => resume?.state.answers.slice() ?? p.words.map(() => ''));
  /** hint stage per word: 1 = clue (or first letter), 2 = first letters */
  const [help, setHelp] = useState<number[]>(() => resume?.state.help.slice() ?? p.words.map(() => 0));
  const [hints, setHints] = useState(resume?.state.hints ?? 0);
  const [typed, setTyped] = useState<string[]>(() => p.words.map(() => ''));
  const [verdict, setVerdict] = useState<(AnagramVerdict | null)[]>(() => p.words.map(() => null));
  const [revealed, setRevealed] = useState(false);
  const [focus, setFocus] = useState(0);
  const count = answers.filter(Boolean).length;
  const solved = count === p.words.length;
  const locked = solved || revealed;
  const save = (a: string[], h: number, hp = help, rev = false) => {
    const n = a.filter(Boolean).length;
    const done = n === p.words.length;
    record({ correct: n, completed: done, hints: h, revealed: rev, progress: a.join(',') }, done || rev, {
      answers: a,
      help: hp,
      hints: h,
    });
  };
  const submit = (i: number) => {
    if (locked || answers[i] || !typed[i].trim()) return;
    const v = checkAnagram(p.words[i], typed[i], p.language);
    setVerdict(verdict.map((x, j) => (j === i ? v : x)));
    if (v !== 'right') return save(answers, hints);
    const next = answers.map((x, j) => (j === i ? typed[i].trim() : x));
    setAnswers(next);
    save(next, hints);
    const open = next.findIndex((x) => !x);
    if (open >= 0) document.getElementById(`anagram-${open}`)?.focus();
  };
  /** the first hint of a word shows its clue, if the level hides it and there is one (an own puzzle may have none) */
  const clueStage = (i: number) => (p.level > CLUE_LEVEL && p.words[i].clue ? 1 : 0);
  const clueShown = (i: number) => !!p.words[i].clue && (help[i] >= clueStage(i) || !!answers[i] || revealed);
  /** letters of the answer a hint has shown */
  const shown = (i: number) => [...p.words[i].answer].slice(0, Math.max(0, help[i] - clueStage(i))).join('');
  /** the last letter is never shown, so the word is still the player's */
  const canHelp = (i: number) => !answers[i] && help[i] < [...p.words[i].answer].length - 1 + clueStage(i);
  const hint = () => {
    if (locked) return;
    // the word with the cursor, or the next one that is open and has something left to tell
    const i = p.words.map((_, k) => (focus + k) % p.words.length).find(canHelp);
    if (i === undefined) return;
    const h = help.map((x, j) => (j === i ? x + 1 : x));
    setHelp(h);
    setHints(hints + 1);
    setFocus(i);
    save(answers, hints + 1, h);
  };
  const reveal = () => {
    setRevealed(true);
    save(answers, hints, help, true);
  };
  const restart = () => {
    const none = p.words.map(() => '');
    setAnswers(none);
    setTyped(none);
    setVerdict(p.words.map(() => null));
    if (!locked) return void (running() && save(none, hints));
    setHints(0);
    setHelp(p.words.map(() => 0));
    setRevealed(false);
    clock.reset();
  };
  const board = (
    <ol className="flex flex-col gap-3" data-testid="anagram-words">
      {p.words.map((w, i) => {
        const right = !!answers[i];
        return (
          <li key={i} className="flex flex-col gap-1.5 rounded-md border border-line p-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span
                dir={p.language === 'ar' ? 'rtl' : 'ltr'}
                lang={p.language}
                className="flex flex-wrap gap-1"
                aria-label={t('ana.letters', { s: [...w.letters].join(' ') })}
                role="img"
                data-testid={`anagram-letters-${i}`}
              >
                {[...w.letters].map((c, k) => (
                  <span
                    key={k}
                    aria-hidden="true"
                    className="flex h-9 min-w-9 items-center justify-center rounded-md bg-muted px-1.5 text-lg font-semibold"
                  >
                    {c}
                  </span>
                ))}
              </span>
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(i);
                }}
              >
                <input
                  id={`anagram-${i}`}
                  dir={p.language === 'ar' ? 'rtl' : 'ltr'}
                  lang={p.language}
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={t('ana.answer', { n: i + 1 })}
                  aria-invalid={verdict[i] === 'wrong' || undefined}
                  maxLength={24}
                  disabled={locked || right}
                  value={right ? answers[i] : revealed ? w.word : typed[i]}
                  onFocus={() => setFocus(i)}
                  onChange={(e) => {
                    setTyped(typed.map((x, j) => (j === i ? e.target.value : x)));
                    setVerdict(verdict.map((x, j) => (j === i ? null : x)));
                  }}
                  className="focus-ring h-10 w-44 rounded-md border border-control bg-surface px-2 text-base"
                />
                {!right && !revealed && (
                  <Btn type="submit" disabled={!typed[i].trim()} data-testid={`anagram-check-${i}`}>
                    <Check size={14} /> {t('assess.check')}
                  </Btn>
                )}
              </form>
              {right && (
                <span className="flex items-center gap-1 text-sm font-semibold text-success">
                  <Check size={16} aria-hidden="true" /> {t('ana.right')}
                </span>
              )}
            </div>
            <p className="flex flex-wrap gap-x-3 text-sm text-sub [overflow-wrap:anywhere] empty:hidden">
              {w.theme && <span>{t('ana.theme', { s: w.theme })}</span>}
              {clueShown(i) && <bdi lang={p.language}>{w.clue}</bdi>}
              {shown(i) && !right && !revealed && <span>{t('ana.begins', { s: shown(i) })}</span>}
            </p>
            <p role="status" className="text-sm empty:hidden" data-testid={`anagram-note-${i}`}>
              {right && answers[i] && w.accepted.length > 1
                ? t('ana.also', { s: w.accepted.join(p.language === 'ar' ? '، ' : ', ') })
                : verdict[i] === 'unlisted'
                  ? t('ana.unlisted')
                  : verdict[i] === 'wrong'
                    ? t('ana.wrong')
                    : ''}
            </p>
          </li>
        );
      })}
    </ol>
  );
  return (
    <GameFrame
      kind="anagram"
      id={p.id}
      board={board}
      ms={() => clock.ms()}
      saveState={saveState}
      locked={locked}
      noHint={!p.words.some((_, i) => canHelp(i))}
      onHint={hint}
      onReveal={reveal}
      onRestart={restart}
      running={running}
      status={
        <span>
          {revealed
            ? t('logic.revealedNote')
            : solved
              ? t('ana.solved')
              : t('logic.progress', { n: count, total: p.words.length })}
        </span>
      }
    />
  );
}

// ---------------------------------------------------------------- arithmetic crossword

export function ArithCrossPlay({
  p,
  resume,
}: {
  p: ArithCrossPuzzle;
  resume?: PuzzleResume<ArithCrossPuzzle, ArithCrossState> | null;
}) {
  const t = useT();
  const ref = useMemo(() => logicRef(p), [p]);
  const total = p.bank.length;
  const {
    update: record,
    clock,
    saveState,
    running,
  } = usePuzzleSession<ArithCrossState>('arithcross', ref, total, t.lang, resume?.session, p);
  const [vals, setVals] = useState<number[]>(() => resume?.state.vals.slice() ?? p.givens.slice());
  const [hints, setHints] = useState(resume?.state.hints ?? 0);
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  /** the current hint and how much of it is told: 1 where to look, 2 why, 3 the number is placed */
  const [tip, setTip] = useState<{ h: ArithHint; stage: 1 | 2 | 3 } | null>(null);
  const isNum = useMemo(() => new Set(p.eqs.flatMap((e) => numberCells(e, p.cols))), [p]);
  const symbols = useMemo(() => {
    const m = new Map<number, string>();
    for (const e of p.eqs) {
      const s = e.dir === 'A' ? 1 : p.cols;
      const i = e.r * p.cols + e.c;
      m.set(i + s, OP[e.op]);
      m.set(i + 3 * s, '=');
    }
    return m;
  }, [p]);
  const first = [...isNum].sort((a, b) => a - b).find((i) => !p.givens[i]) ?? 0;
  const [sel, setSel] = useState(first);
  const solved = checkArithCross(p, vals);
  const locked = solved || revealed;
  const correct = (v: number[]) => v.filter((x, i) => isNum.has(i) && !p.givens[i] && x === p.solution[i]).length;
  const filled = (v: number[]) => v.filter((x, i) => x > 0 && !p.givens[i]).length;
  /** how often each number of the bank is still free */
  const left = useMemo(() => {
    const m = new Map<number, number>();
    for (const b of p.bank) m.set(b, (m.get(b) ?? 0) + 1);
    vals.forEach((v, i) => {
      if (v && !p.givens[i]) m.set(v, (m.get(v) ?? 0) - 1);
    });
    return m;
  }, [p, vals]);
  const save = (v: number[], h: number, rev = false) => {
    const done = checkArithCross(p, v);
    const result = { correct: correct(v), filled: filled(v), completed: done, hints: h, revealed: rev };
    record({ ...result, progress: v.join(',') }, done || rev, { vals: v, hints: h });
  };
  const put = (i: number, v: number, h = hints) => {
    if (locked || p.givens[i] || !isNum.has(i) || vals[i] === v) return;
    const next = vals.slice();
    next[i] = v;
    setVals(next);
    setChecked(false);
    setTip(null);
    save(next, h);
  };
  const typed = useRef({ cell: -1, at: 0, text: '' });
  const move = (dr: number, dc: number) => {
    let r = Math.floor(sel / p.cols) + dr;
    let c = (sel % p.cols) + dc;
    for (; r >= 0 && r < p.rows && c >= 0 && c < p.cols; r += dr, c += dc)
      if (isNum.has(r * p.cols + c)) return setSel(r * p.cols + c);
  };
  const onKey = (e: KeyboardEvent) => {
    const k = latinDigits(e.key);
    if (k === 'ArrowUp') move(-1, 0);
    else if (k === 'ArrowDown') move(1, 0);
    else if (k === 'ArrowLeft') move(0, -1);
    else if (k === 'ArrowRight') move(0, 1);
    else if (k === 'Backspace' || k === 'Delete') put(sel, 0);
    else if (/^[0-9]$/.test(k)) {
      const now = Date.now();
      const tp = typed.current;
      const text = (tp.cell === sel && now - tp.at < 1500 ? tp.text : '') + k;
      typed.current = { cell: sel, at: now, text };
      const free = (v: number) => (left.get(v) ?? 0) + (vals[sel] === v ? 1 : 0) > 0;
      if (free(Number(text))) put(sel, Number(text));
      else if (free(Number(k))) {
        typed.current = { cell: sel, at: now, text: k };
        put(sel, Number(k));
      }
    } else return;
    e.preventDefault();
  };
  const boardRef = useRef<HTMLDivElement>(null);
  useFocusOn(boardRef, `[data-cell="${sel}"]`);
  const wrong = (i: number) => checked && !p.givens[i] && vals[i] > 0 && vals[i] !== p.solution[i];
  const eqText = (k: number) => {
    const e = p.eqs[k];
    const [a, b, c] = numberCells(e, p.cols).map((i) => vals[i] || '?');
    return `${a} ${OP[e.op]} ${b} = ${c}`;
  };
  const hint = () => {
    if (locked) return;
    const now = tip && tip.stage < 3 ? tip : null;
    const h = now?.h ?? arithHint(p, vals, sel);
    if (!h) return;
    const n = hints + 1;
    setHints(n);
    if (!now || (now.stage === 1 && h.why !== 'wrong' && h.why !== 'none')) {
      if (!now) setSel(h.cell);
      setTip({ h, stage: now ? 2 : 1 });
      save(vals, n);
      return;
    }
    put(h.cell, h.value, n);
    setTip({ h, stage: 3 });
  };
  const check = () => {
    setChecked(true);
    setHints(hints + 1);
    save(vals, hints + 1);
  };
  const reveal = () => {
    setRevealed(true);
    save(vals, hints, true);
    setVals(p.solution.slice());
  };
  const restart = () => {
    setVals(p.givens.slice());
    setChecked(false);
    setTip(null);
    if (!locked) return void (running() && save(p.givens.slice(), hints));
    setHints(0);
    setRevealed(false);
    clock.reset();
  };
  // numbers stand in every other row and column; the signs between them need less room
  const NARROW = 0.65;
  const size = cellSize((p.cols + 1) / 2 + ((p.cols - 1) / 2) * NARROW, 2.6);
  const small = `calc(${size} * ${NARROW})`;
  const marked = tip ? new Set(tip.h.eqs.flatMap((k) => numberCells(p.eqs[k], p.cols))) : null;
  const hintText = () => {
    if (!tip || locked) return null;
    const { h, stage } = tip;
    const bare = h.why === 'wrong' || h.why === 'none';
    if (stage === 1)
      return (
        <>
          <p>
            {t(
              h.why === 'wrong'
                ? 'hint.wrong'
                : h.why === 'none'
                  ? 'hint.noStep'
                  : h.eqs.length > 1
                    ? 'arc.hint1both'
                    : 'arc.hint1',
            )}
          </p>
          <p className="mt-1 text-xs text-sub">{t(bare ? 'hint.nextValue' : 'hint.nextWhy')}</p>
        </>
      );
    return (
      <>
        <p>{stage === 2 ? t(`arc.hint.${h.why}`) : t('arc.hint3', { v: h.value })}</p>
        <p dir="ltr" className="mt-1 flex w-fit flex-wrap gap-x-6 tabular-nums">
          {h.eqs.map((k) => (
            <bdi key={k}>{eqText(k)}</bdi>
          ))}
        </p>
        {stage === 2 && <p className="mt-1 text-xs text-sub">{t('hint.nextValue')}</p>}
      </>
    );
  };
  const board = (
    <div className="flex flex-col gap-3">
      <div
        ref={boardRef}
        dir="ltr"
        role="grid"
        aria-label={t('logic.kind.arithcross')}
        onKeyDown={onKey}
        data-keys
        className="inline-grid w-fit"
        style={{ gridTemplateColumns: Array.from({ length: p.cols }, (_, c) => (c % 2 ? small : size)).join(' ') }}
        data-testid="arithcross-grid"
      >
        {Array.from({ length: p.rows * p.cols }, (_, i) => {
          if (isNum.has(i))
            return (
              <div
                key={i}
                data-cell={i}
                role="gridcell"
                tabIndex={i === sel ? 0 : -1}
                aria-selected={i === sel}
                aria-invalid={wrong(i) || undefined}
                aria-label={`${t('sudoku.cell', { r: Math.floor(i / p.cols) + 1, c: (i % p.cols) + 1 })}: ${vals[i] || '—'}`}
                onPointerDown={() => setSel(i)}
                onFocus={() => setSel(i)}
                className={`focus-ring relative flex cursor-pointer select-none items-center justify-center border border-ink/70 tabular-nums ${
                  i === sel ? 'z-10 ring-2 ring-inset ring-accent' : ''
                } ${wrong(i) ? 'bg-danger-soft text-danger' : p.givens[i] ? 'bg-muted font-bold' : 'bg-surface text-accent'} ${
                  marked?.has(i) ? 'outline outline-2 -outline-offset-2 outline-warning' : ''
                }`}
                style={{ height: size, fontSize: `calc(${size} * 0.42)` }}
              >
                {vals[i] || ''}
              </div>
            );
          return (
            <div
              key={i}
              aria-hidden="true"
              className="flex items-center justify-center font-semibold text-sub"
              style={{ height: Math.floor(i / p.cols) % 2 ? small : size, fontSize: `calc(${size} * 0.45)` }}
            >
              {symbols.get(i) ?? ''}
            </div>
          );
        })}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-sub">{t('arc.bank')}</span>
        <div dir="ltr" className="flex flex-wrap gap-1" role="group" aria-label={t('arc.bank')} data-testid="logic-pad">
          {[...new Set(p.bank)].map((b) => {
            const n = left.get(b) ?? 0;
            return (
              <button
                key={b}
                type="button"
                disabled={locked || !!p.givens[sel] || n <= 0}
                onClick={() => put(sel, b)}
                aria-label={t('arc.free', { v: b, n: Math.max(0, n) })}
                className={`focus-ring h-10 min-w-10 rounded-md border border-control px-2 text-base tabular-nums ${n <= 0 ? 'text-sub line-through opacity-50' : 'bg-surface'}`}
              >
                {b}
                {n > 1 && <sub className="ms-0.5 text-xs text-sub">×{n}</sub>}
              </button>
            );
          })}
          <button
            type="button"
            disabled={locked || !!p.givens[sel]}
            onClick={() => put(sel, 0)}
            aria-label={t('logic.erase')}
            className="focus-ring h-10 min-w-10 rounded-md border border-control bg-surface px-2"
          >
            <Eraser size={16} className="mx-auto" />
          </button>
        </div>
      </div>
    </div>
  );
  return (
    <GameFrame
      kind="arithcross"
      id={p.id}
      board={board}
      ms={() => clock.ms()}
      saveState={saveState}
      locked={locked}
      hintText={hintText()}
      onHint={hint}
      onReveal={reveal}
      onRestart={restart}
      running={running}
      extra={
        <Btn onClick={check} disabled={locked} data-testid="logic-check">
          <ListChecks size={14} /> {t('assess.check')}
        </Btn>
      }
      status={
        <>
          <span>
            {revealed ? (
              t('logic.revealedNote')
            ) : solved ? (
              t('arc.solved')
            ) : (
              <FilledText k="arc.progress" n={filled(vals)} total={total} />
            )}
          </span>
          {checked && !solved && <span>{t('logic.wrongCount', { n: vals.filter((_, i) => wrong(i)).length })}</span>}
        </>
      }
    />
  );
}

// ---------------------------------------------------------------- mental arithmetic

const questionText = (q: MentalQuestion) => `${q.a} ${OP[q.op]} ${q.b}`;

export function MentalPlay({
  p,
  resume,
}: {
  p: MentalPuzzle;
  resume?: PuzzleResume<MentalPuzzle, MentalState> | null;
}) {
  const t = useT();
  const ref = useMemo(() => logicRef(p), [p]);
  const total = p.questions.length;
  const {
    update: record,
    clock,
    saveState,
    running,
  } = usePuzzleSession<MentalState>('mental', ref, total, t.lang, resume?.session, p);
  const [answers, setAnswers] = useState<number[]>(() => resume?.state.answers.slice() ?? []);
  const [started, setStarted] = useState(!!resume);
  const [text, setText] = useState('');
  const [ended, setEnded] = useState<'time' | 'player' | null>(null);
  const [shownMs, setShownMs] = useState(0);
  const at = answers.length;
  const finished = at === total;
  const over = finished || ended !== null;
  const right = answers.filter((a, i) => a === p.solution[i]).length;
  const input = useRef<HTMLInputElement>(null);
  const limitMs = p.limit * 60_000;
  const save = (a: number[], end: boolean, stopped?: 'time' | 'player') =>
    record(
      {
        correct: a.filter((x, i) => x === p.solution[i]).length,
        completed: a.length === total,
        hints: 0,
        revealed: false,
        progress: a.join(','),
        ...(stopped ? { stopped } : {}),
      },
      end,
      { answers: a },
    );
  const finish = (why: 'time' | 'player') => {
    setShownMs(clock.ms());
    setEnded(why);
    if (at > 0) save(answers, true, why);
  };
  // the time limit runs on active time: a hidden page or a long pause stops the clock
  const [now, setNow] = useState(0);
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });
  useEffect(() => {
    if (!started || over) return;
    const id = window.setInterval(() => {
      const ms = clock.ms();
      setNow(ms);
      if (limitMs && ms >= limitMs) finishRef.current('time');
    }, 250);
    return () => window.clearInterval(id);
  }, [started, over, clock, limitMs]);
  useEffect(() => {
    if (started && !over) input.current?.focus();
  }, [started, over, at]);
  const begin = () => {
    clock.reset();
    setStarted(true);
  };
  const submit = () => {
    const s = latinDigits(text.trim());
    if (!/^\d{1,6}$/.test(s) || over) return;
    const next = [...answers, Number(s)];
    setAnswers(next);
    setText('');
    if (next.length === total) setShownMs(clock.ms());
    save(next, next.length === total);
  };
  const restart = () => {
    // in the middle of a round: its answers stay in the history, without being a result
    if (!over && at > 0) save(answers, true);
    setAnswers([]);
    setText('');
    setEnded(null);
    setStarted(false);
    clock.reset();
  };
  const last = at > 0 ? at - 1 : -1;
  const lastRight = last >= 0 && answers[last] === p.solution[last];
  return (
    <div className="flex flex-col gap-3" data-testid="logic-play" data-kind="mental">
      {!started ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm">
            {t('men.intro', { n: total })} {p.limit ? t('men.limit', { n: p.limit }) : t('men.noLimit')}
          </p>
          <Btn variant="primary" onClick={begin} data-testid="mental-start">
            {t('men.start')}
          </Btn>
        </div>
      ) : !over ? (
        <form
          className="flex flex-col items-start gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <span className="text-sm text-sub">{t('men.question', { n: at + 1, total })}</span>
          <label className="flex flex-wrap items-center gap-3 text-3xl font-semibold tabular-nums" dir="ltr">
            <span data-testid="mental-question">{questionText(p.questions[at])}</span>
            <span aria-hidden="true">=</span>
            <input
              ref={input}
              inputMode="numeric"
              autoComplete="off"
              aria-label={t('men.answer', { q: questionText(p.questions[at]) })}
              value={text}
              maxLength={6}
              onChange={(e) => setText(latinDigits(e.target.value).replace(/[^0-9]/g, ''))}
              className="focus-ring h-14 w-32 rounded-md border border-control bg-surface px-3 text-center text-3xl"
              data-testid="mental-answer"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Btn type="submit" variant="primary" disabled={!text} data-testid="mental-next">
              {t('men.next')}
            </Btn>
            <Btn onClick={() => finish('player')} data-testid="mental-stop">
              {t('men.stop')}
            </Btn>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3" data-testid="mental-result">
          <p className="font-semibold">{t(finished ? 'men.done' : ended === 'time' ? 'men.timeUp' : 'men.stopped')}</p>
          <dl className="grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm">
            <dt className="text-sub">{t('men.right')}</dt>
            <dd className="tabular-nums" data-testid="mental-right">
              {t('men.of', { n: right, total: at })}
            </dd>
            <dt className="text-sub">{t('men.accuracy')}</dt>
            <dd className="tabular-nums" data-testid="mental-accuracy">
              {at ? `${Math.round((right / at) * 100)}%` : '—'}
            </dd>
            <dt className="text-sub">{t('men.time')}</dt>
            <dd className="tabular-nums" dir="ltr" data-testid="mental-time">
              {fmtTime(shownMs)}
            </dd>
            <dt className="text-sub">{t('men.per')}</dt>
            <dd className="tabular-nums">{at ? t('men.seconds', { n: (shownMs / at / 1000).toFixed(1) }) : '—'}</dd>
          </dl>
          {answers.some((a, i) => a !== p.solution[i]) && (
            <div>
              <p className="text-sm font-semibold">{t('men.mistakes')}</p>
              <ul className="mt-1 flex flex-col gap-1 text-sm tabular-nums" data-testid="mental-mistakes">
                {answers.map((a, i) =>
                  a === p.solution[i] ? null : (
                    <li key={i} className="flex flex-wrap items-center gap-2">
                      <bdi dir="ltr">
                        {questionText(p.questions[i])} = {p.solution[i]}
                      </bdi>
                      <span className="text-sub">{t('men.yours', { n: a })}</span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" role="status" data-testid="logic-status">
        {started && !over && last >= 0 && (
          <span className={`flex items-center gap-1 ${lastRight ? 'text-success' : 'text-danger'}`}>
            {lastRight ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
            {lastRight ? t('men.lastRight') : t('men.lastWrong')}{' '}
            <bdi dir="ltr">
              {questionText(p.questions[last])} = {p.solution[last]}
            </bdi>
          </span>
        )}
        {started && !over && (
          <span className="tabular-nums text-sub" data-testid="logic-time">
            {limitMs ? t('men.left') : t('logic.time')}:{' '}
            <span dir="ltr">{fmtTime(limitMs ? Math.max(0, limitMs - now) : now)}</span>
          </span>
        )}
        {started && <SaveNote state={saveState} />}
      </div>
      {started && (
        <div>
          <RestartBtn onRestart={restart} running={() => !over && running()} ends />
        </div>
      )}
    </div>
  );
}
