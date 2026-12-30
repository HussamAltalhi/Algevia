// The forms of the puzzle editor (F08): a board to fill in for Sudoku, nonogram and Futoshiki, words and clues for the
// others. They only collect input; what is right is decided by engines/custom.ts.
import { useRef, useState, type KeyboardEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  FUTOSHIKI_SIZES,
  MAX_CLUE,
  MAX_TEXT,
  MAX_WORDS,
  NONOGRAM_SIZES,
  type CustomInput,
  type CustomKind,
  type WordClue,
} from '../../engines/custom.ts';
import { BOX, type SudokuSize } from '../../engines/puzzles/sudoku.ts';
import { WS_DIFFICULTIES, WS_SIZES, type WsDifficulty, type WsSize } from '../../engines/puzzles/wordsearch.ts';
import type { Difficulty } from '../../core/types.ts';
import { DIGIT, digitOf } from '../digits.ts';
import { Btn, Field, IconBtn, Select, useT } from '../kit.tsx';

type Of<K extends CustomKind> = Extract<CustomInput, { kind: K }>;
interface FormProps<K extends CustomKind> {
  x: Of<K>;
  set: (x: Of<K>) => void;
  /** the cell the last check named */
  mark?: number;
}
const zeros = (n: number) => new Array<number>(n).fill(0);

export function blank(kind: CustomKind, language: 'ar' | 'en'): CustomInput {
  const words = (n: number): WordClue[] => Array.from({ length: n }, () => ({ word: '', clue: '' }));
  switch (kind) {
    case 'sudoku':
      return { kind, size: 9, givens: zeros(81) };
    case 'nonogram':
      return { kind, n: 8, cells: zeros(64) };
    case 'futoshiki':
      return { kind, n: 4, givens: zeros(16), rel: [] };
    case 'cryptarithm':
      return { kind, op: '+', words: ['', '', ''], known: '' };
    case 'crossword':
      return { kind, language, words: words(4) };
    case 'wordsearch':
      return { kind, language, size: 10, difficulty: 'easy', words: [] };
    case 'cryptogram':
      return { kind, language, level: 3, text: '' };
    case 'anagram':
      return { kind, language, words: words(3) };
  }
}

const boxCls = 'focus-ring w-full rounded-md border border-control bg-surface px-2 py-1.5 text-sm';

function LanguageField({ value, onChange }: { value: 'ar' | 'en'; onChange: (l: 'ar' | 'en') => void }) {
  const t = useT();
  return (
    <Field label={t('logic.language')}>
      <Select value={value} onChange={(e) => onChange(e.target.value as 'ar' | 'en')} data-testid="editor-language">
        <option value="ar">{t('logic.lang.ar')}</option>
        <option value="en">{t('logic.lang.en')}</option>
      </Select>
    </Field>
  );
}

/** A square board: arrow keys move, digits fill, Space or a click switches a shaded cell. */
function Board({
  n,
  values,
  onCell,
  max,
  mark,
  rel,
  box,
  sel,
  setSel,
}: {
  n: number;
  values: readonly number[];
  onCell: (i: number, v: number) => void;
  /** largest digit; 0 = a picture */
  max: number;
  mark?: number;
  /** Futoshiki: the signs between the cells */
  rel?: readonly (readonly [number, number])[];
  /** Sudoku: box size [rows, columns] */
  box?: readonly [number, number];
  sel: number;
  setSel: (i: number) => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const go = (i: number) => {
    setSel(i);
    ref.current?.querySelector<HTMLElement>(`[data-cell="${i}"]`)?.focus();
  };
  const key = (e: KeyboardEvent, i: number) => {
    const r = Math.floor(i / n);
    const c = i % n;
    const k = e.key;
    // the cell that has the keyboard is the chosen one, whatever way it got there
    if (i !== sel) setSel(i);
    if (k === 'ArrowUp') go(((r + n - 1) % n) * n + c);
    else if (k === 'ArrowDown') go(((r + 1) % n) * n + c);
    else if (k === 'ArrowLeft') go(r * n + ((c + n - 1) % n));
    else if (k === 'ArrowRight') go(r * n + ((c + 1) % n));
    else if (max && DIGIT.test(k)) {
      if (digitOf(k) <= max) onCell(i, digitOf(k));
    } else if (k === 'Backspace' || k === 'Delete') onCell(i, 0);
    else if (!max && (k === ' ' || k === 'Enter')) onCell(i, values[i] ? 0 : 1);
    else return;
    e.preventDefault();
  };
  const sign = (a: number, b: number) =>
    rel?.some(([x, y]) => x === a && y === b) ? 1 : rel?.some(([x, y]) => x === b && y === a) ? -1 : 0;
  const size = `min(${max ? 2.6 : 1.9}rem, calc((100vw - 5rem) / ${n + (rel ? (n - 1) * 0.45 : 0)}))`;
  return (
    <div
      ref={ref}
      dir="ltr"
      role="group"
      aria-label={t('ed.board')}
      className="board inline-flex w-fit max-w-full flex-col overflow-x-auto p-1"
      data-testid="editor-board"
    >
      {Array.from({ length: n }, (_, r) => (
        <div key={r}>
          <div className="flex">
            {Array.from({ length: n }, (_, c) => {
              const i = r * n + c;
              const v = values[i];
              const s = c + 1 < n ? sign(i, i + 1) : 0;
              return (
                <span key={c} className="flex items-center">
                  <button
                    type="button"
                    data-cell={i}
                    tabIndex={i === sel ? 0 : -1}
                    aria-label={`${t('sudoku.cell', { r: r + 1, c: c + 1 })}, ${max ? v || t('ed.empty') : t(v ? 'ed.shaded' : 'ed.empty')}`}
                    {...(max ? {} : { 'aria-pressed': !!v })}
                    onFocus={() => setSel(i)}
                    onClick={() => (max ? setSel(i) : onCell(i, v ? 0 : 1))}
                    onKeyDown={(e) => key(e, i)}
                    data-keys
                    style={{
                      width: size,
                      height: size,
                      ...(box
                        ? {
                            borderTopWidth: r % box[0] === 0 ? 2 : 0.5,
                            borderLeftWidth: c % box[1] === 0 ? 2 : 0.5,
                            borderBottomWidth: r === n - 1 ? 2 : 0.5,
                            borderRightWidth: c === n - 1 ? 2 : 0.5,
                          }
                        : {}),
                    }}
                    className={`focus-ring relative flex items-center justify-center border border-control text-lg font-semibold tabular-nums focus:z-10 ${
                      !max && v ? 'bg-ink' : mark === i ? 'bg-danger-soft text-danger' : 'bg-surface'
                    } ${i === sel && max ? 'z-10 ring-2 ring-inset ring-accent' : ''}`}
                  >
                    {max ? v || '' : mark === i ? <span className="text-danger">?</span> : ''}
                  </button>
                  {rel && c + 1 < n && (
                    <span
                      aria-hidden
                      className="flex items-center justify-center font-semibold"
                      style={{ width: `calc(${size} * 0.45)` }}
                    >
                      {s === 1 ? '<' : s === -1 ? '>' : ''}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
          {rel && r + 1 < n && (
            <div className="flex" style={{ height: `calc(${size} * 0.45)` }}>
              {Array.from({ length: n }, (_, c) => {
                const s = sign(r * n + c, r * n + c + n);
                return (
                  <span key={c} className="flex" aria-hidden>
                    <span className="flex items-center justify-center font-semibold" style={{ width: size }}>
                      {s ? <span className={s === 1 ? 'rotate-90' : '-rotate-90'}>{'<'}</span> : ''}
                    </span>
                    {c + 1 < n && <span style={{ width: `calc(${size} * 0.45)` }} />}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Pad({ max, onPick }: { max: number; onPick: (d: number) => void }) {
  const t = useT();
  return (
    <div className="flex w-fit flex-wrap gap-1" role="group" aria-label={t('ed.digits')} dir="ltr">
      {Array.from({ length: max }, (_, k) => (
        <Btn key={k} className="min-h-9 min-w-9 justify-center" onClick={() => onPick(k + 1)}>
          {k + 1}
        </Btn>
      ))}
      <Btn className="min-h-9" onClick={() => onPick(0)}>
        {t('ed.erase')}
      </Btn>
    </div>
  );
}

function SudokuForm({ x, set, mark }: FormProps<'sudoku'>) {
  const t = useT();
  const [sel, setSel] = useState(0);
  const put = (i: number, v: number) => set({ ...x, givens: x.givens.map((g, k) => (k === i ? v : g)) });
  return (
    <>
      <Field label={t('ed.size')}>
        <Select
          value={x.size}
          onChange={(e) => {
            const size = Number(e.target.value) as SudokuSize;
            setSel(0);
            set({ kind: 'sudoku', size, givens: zeros(size * size) });
          }}
          data-testid="editor-size"
        >
          {[4, 6, 9].map((n) => (
            <option key={n} value={n}>
              {`\u2066${n}×${n}\u2069`}
            </option>
          ))}
        </Select>
      </Field>
      <Board
        n={x.size}
        values={x.givens}
        onCell={put}
        max={x.size}
        mark={mark}
        box={BOX[x.size]}
        sel={sel}
        setSel={setSel}
      />
      <Pad max={x.size} onPick={(d) => put(sel, d)} />
    </>
  );
}

function NonogramForm({ x, set, mark }: FormProps<'nonogram'>) {
  const t = useT();
  const [sel, setSel] = useState(0);
  return (
    <>
      <Field label={t('ed.size')}>
        <Select
          value={x.n}
          onChange={(e) => {
            const n = Number(e.target.value);
            setSel(0);
            set({ kind: 'nonogram', n, cells: zeros(n * n) });
          }}
          data-testid="editor-size"
        >
          {NONOGRAM_SIZES.map((n) => (
            <option key={n} value={n}>
              {`\u2066${n}×${n}\u2069`}
            </option>
          ))}
        </Select>
      </Field>
      <Board
        n={x.n}
        values={x.cells}
        onCell={(i, v) => set({ ...x, cells: x.cells.map((g, k) => (k === i ? v : g)) })}
        max={0}
        mark={mark}
        sel={sel}
        setSel={setSel}
      />
    </>
  );
}

function FutoshikiForm({ x, set, mark }: FormProps<'futoshiki'>) {
  const t = useT();
  const [sel, setSel] = useState(0);
  const { n } = x;
  const put = (i: number, v: number) => set({ ...x, givens: x.givens.map((g, k) => (k === i ? v : g)) });
  const relOf = (a: number, b: number) =>
    x.rel.some(([p, q]) => p === a && q === b) ? '<' : x.rel.some(([p, q]) => p === b && q === a) ? '>' : '';
  const setRel = (a: number, b: number, s: string) => {
    const rest = x.rel.filter(([p, q]) => !((p === a && q === b) || (p === b && q === a)));
    set({ ...x, rel: s === '<' ? [...rest, [a, b]] : s === '>' ? [...rest, [b, a]] : rest });
  };
  const sides = [
    { id: 'right', to: sel + 1, on: (sel % n) + 1 < n },
    { id: 'below', to: sel + n, on: sel + n < n * n },
  ];
  return (
    <>
      <Field label={t('ed.size')}>
        <Select
          value={n}
          onChange={(e) => {
            const m = Number(e.target.value);
            setSel(0);
            set({ kind: 'futoshiki', n: m, givens: zeros(m * m), rel: [] });
          }}
          data-testid="editor-size"
        >
          {FUTOSHIKI_SIZES.map((m) => (
            <option key={m} value={m}>
              {`\u2066${m}×${m}\u2069`}
            </option>
          ))}
        </Select>
      </Field>
      <Board n={n} values={x.givens} onCell={put} max={n} mark={mark} rel={x.rel} sel={sel} setSel={setSel} />
      <Pad max={n} onPick={(d) => put(sel, d)} />
      <div className="flex flex-wrap items-end gap-3">
        {sides.map((s) => (
          <Field key={s.id} label={t(`ed.sign.${s.id}`)}>
            <Select
              value={s.on ? relOf(sel, s.to) : ''}
              disabled={!s.on}
              onChange={(e) => setRel(sel, s.to, e.target.value)}
              data-testid={`editor-sign-${s.id}`}
            >
              <option value="">{t('ed.sign.none')}</option>
              <option value="<">{t('ed.sign.less')}</option>
              <option value=">">{t('ed.sign.more')}</option>
            </Select>
          </Field>
        ))}
        <p className="pb-1 text-xs text-sub">{t('sudoku.cell', { r: Math.floor(sel / n) + 1, c: (sel % n) + 1 })}</p>
      </div>
    </>
  );
}

function CryptarithmForm({ x, set }: FormProps<'cryptarithm'>) {
  const t = useT();
  const last = x.words.length - 1;
  return (
    <>
      <Field label={t('ed.cry.op')}>
        <Select
          value={x.op}
          onChange={(e) => {
            const op = e.target.value as '+' | '-';
            const words = op === '-' ? [x.words[0], x.words[1], x.words[last]] : x.words;
            set({ ...x, op, words });
          }}
          data-testid="editor-op"
        >
          <option value="+">+</option>
          <option value="-">−</option>
        </Select>
      </Field>
      <div className="flex max-w-xs flex-col gap-2">
        {x.words.map((w, i) => (
          <Field key={i} label={i === last ? t('ed.cry.result') : t('ed.cry.number', { n: i + 1 })}>
            <input
              dir="ltr"
              className={`${boxCls} uppercase`}
              value={w}
              maxLength={8}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => set({ ...x, words: x.words.map((y, k) => (k === i ? e.target.value : y)) })}
              data-testid={`editor-word-${i + 1}`}
            />
          </Field>
        ))}
        {x.op === '+' && (
          <div className="flex gap-2">
            <Btn
              disabled={x.words.length >= 5}
              onClick={() => set({ ...x, words: [...x.words.slice(0, last), '', x.words[last]] })}
            >
              <Plus size={14} aria-hidden /> {t('ed.cry.more')}
            </Btn>
            <Btn
              disabled={x.words.length <= 3}
              onClick={() => set({ ...x, words: [...x.words.slice(0, last - 1), x.words[last]] })}
            >
              <Trash2 size={14} aria-hidden /> {t('ed.cry.less')}
            </Btn>
          </div>
        )}
        <Field label={t('ed.cry.known')}>
          <input
            dir="ltr"
            className={`${boxCls} uppercase`}
            value={x.known}
            maxLength={60}
            placeholder="A=1, B=5"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => set({ ...x, known: e.target.value })}
            data-testid="editor-known"
          />
        </Field>
      </div>
    </>
  );
}

function WordRows({ x, set, max }: { x: Of<'crossword'> | Of<'anagram'>; set: (w: WordClue[]) => void; max: number }) {
  const t = useT();
  const dir = x.language === 'ar' ? 'rtl' : 'ltr';
  const put = (i: number, patch: Partial<WordClue>) => set(x.words.map((w, k) => (k === i ? { ...w, ...patch } : w)));
  return (
    <div className="flex w-full flex-col gap-2">
      <ol className="flex flex-col gap-2">
        {x.words.map((w, i) => (
          <li key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[14rem_1fr_auto]">
            <input
              dir={dir}
              lang={x.language}
              className={boxCls}
              value={w.word}
              maxLength={24}
              placeholder={t('ed.word')}
              aria-label={`${t('ed.word')} ${i + 1}`}
              onChange={(e) => put(i, { word: e.target.value })}
              data-testid={`editor-word-${i + 1}`}
            />
            <input
              dir={dir}
              lang={x.language}
              className={`${boxCls} col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto`}
              value={w.clue}
              maxLength={MAX_CLUE}
              placeholder={t(x.kind === 'anagram' ? 'ed.clueOptional' : 'ed.clue')}
              aria-label={`${t('ed.clue')} ${i + 1}`}
              onChange={(e) => put(i, { clue: e.target.value })}
              data-testid={`editor-clue-${i + 1}`}
            />
            <IconBtn
              label={t('ed.removeWord', { n: i + 1 })}
              className="col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto"
              disabled={x.words.length <= 1}
              onClick={() => set(x.words.filter((_, k) => k !== i))}
            >
              <Trash2 size={14} aria-hidden />
            </IconBtn>
          </li>
        ))}
      </ol>
      <Btn
        className="w-fit"
        disabled={x.words.length >= max}
        onClick={() => set([...x.words, { word: '', clue: '' }])}
        data-testid="editor-add-word"
      >
        <Plus size={14} aria-hidden /> {t('ed.addWord')}
      </Btn>
    </div>
  );
}

function WordSearchForm({ x, set }: FormProps<'wordsearch'>) {
  const t = useT();
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <LanguageField value={x.language} onChange={(language) => set({ ...x, language })} />
        <Field label={t('ed.size')}>
          <Select value={x.size} onChange={(e) => set({ ...x, size: Number(e.target.value) as WsSize })}>
            {WS_SIZES.map((n) => (
              <option key={n} value={n}>
                {`\u2066${n}×${n}\u2069`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('common.difficulty')}>
          <Select value={x.difficulty} onChange={(e) => set({ ...x, difficulty: e.target.value as WsDifficulty })}>
            {WS_DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {t(`ws.diff.${d}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t('ed.wordLines')}>
        <textarea
          dir={x.language === 'ar' ? 'rtl' : 'ltr'}
          lang={x.language}
          rows={8}
          className={`${boxCls} max-w-sm`}
          value={x.words.join('\n')}
          maxLength={800}
          onChange={(e) => set({ ...x, words: e.target.value.split('\n') })}
          data-testid="editor-words"
        />
      </Field>
    </>
  );
}

function CryptogramForm({ x, set }: FormProps<'cryptogram'>) {
  const t = useT();
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <LanguageField value={x.language} onChange={(language) => set({ ...x, language })} />
        <Field label={t('ed.crg.level')}>
          <Select value={x.level} onChange={(e) => set({ ...x, level: Number(e.target.value) as Difficulty })}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {t('logic.level', { n })}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t('ed.crg.text')}>
        <textarea
          dir={x.language === 'ar' ? 'rtl' : 'ltr'}
          lang={x.language}
          rows={3}
          className={`${boxCls} max-w-xl`}
          value={x.text}
          maxLength={MAX_TEXT}
          onChange={(e) => set({ ...x, text: e.target.value })}
          data-testid="editor-text"
        />
      </Field>
    </>
  );
}

export function EditorForm({ x, set, mark }: { x: CustomInput; set: (x: CustomInput) => void; mark?: number }) {
  switch (x.kind) {
    case 'sudoku':
      return <SudokuForm x={x} set={set} mark={mark} />;
    case 'nonogram':
      return <NonogramForm x={x} set={set} mark={mark} />;
    case 'futoshiki':
      return <FutoshikiForm x={x} set={set} mark={mark} />;
    case 'cryptarithm':
      return <CryptarithmForm x={x} set={set} />;
    case 'wordsearch':
      return <WordSearchForm x={x} set={set} />;
    case 'cryptogram':
      return <CryptogramForm x={x} set={set} />;
    case 'crossword':
    case 'anagram':
      return (
        <>
          <LanguageField value={x.language} onChange={(language) => set({ ...x, language })} />
          <WordRows x={x} set={(words) => set({ ...x, words })} max={x.kind === 'anagram' ? 10 : MAX_WORDS} />
        </>
      );
  }
}
