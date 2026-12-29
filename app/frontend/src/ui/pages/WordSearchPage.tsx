// FB-03 (owner feedback, D-62): Word Search — generated in the browser from the bundled dictionaries, played with
// mouse, touch or keyboard, printable through the Workbook Builder.
// 3.5.1 (FB-10, D-80): two games — Hidden Password (the default: the letters left after crossing out every word spell a
// secret dictionary word; generated in the Web Worker) and the classic word search. Only the measured supported
// combinations are offered (wordsearch-password.ts WS_PASSWORD_SUPPORT); others explain why and offer the classic game.
// A paused puzzle resumes exactly (FB-13).
import { useEffect, useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import type { Lang } from '../../engines/puzzles/crossword.ts';
import {
  generateWordSearch,
  WS_DIFFICULTIES,
  WS_SIZES,
  WS_LEVEL,
  WS_WORDS,
  type WordSearch,
  type WsDifficulty,
  type WsSize,
} from '../../engines/puzzles/wordsearch.ts';
import { passwordLengths, type WsPasswordResult } from '../../engines/puzzles/wordsearch-password.ts';
import { DICT_VERSION, dictionaryThemes, loadDictionary } from '../../data/dictionaries.ts';
import { isNetworkFailure } from '../../data/io.ts';
import { runInWorker } from '../../workers/client.ts';
import { usePuzzleResume, type PuzzleHandover } from '../../learning/launch.ts';
import { puzzleAddress } from '../nav.ts';
import type { PuzzleResume, WordSearchState } from '../../learning/puzzleplay.ts';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { LessonLink } from '../lessonLink.tsx';
import { PageHeader } from '../parts.tsx';
import { WordSearchPlay } from '../play.tsx';
import { ResumeOffer, pausedFor } from '../resume.tsx';

const newSeed = () => Math.random().toString(36).slice(2, 8);

type Mode = 'password' | 'classic';
const WS_KIND = ['wordsearch'] as const;

export default function WordSearchPage() {
  const t = useT();
  // 3.5.1 (D-80): a hand-over from Home or My Workspace (taken once, when the page opens)
  const init = usePuzzleResume(WS_KIND);
  const initW = init?.puzzle as WordSearch | undefined;
  const [mode, setMode] = useState<Mode>(initW ? (initW.mode === 'password' ? 'password' : 'classic') : 'password');
  const [named] = useState(puzzleAddress);
  const [size0, difficulty0] = WS_LEVEL[named.level ?? 2];
  const [lang, setLang] = useState<Lang>(initW?.language ?? named.lang ?? t.lang);
  const [size, setSize] = useState<WsSize>(initW?.size ?? size0);
  const [difficulty, setDifficulty] = useState<WsDifficulty>(initW?.difficulty ?? difficulty0);
  const [words, setWords] = useState(initW?.requestedWords ?? WS_WORDS[size0].def);
  const [theme, setTheme] = useState(initW?.theme ?? '');
  const [themes, setThemes] = useState<{ id: string; label: string; n: number }[]>([]);
  const [seed, setSeed] = useState(() => initW?.seed ?? newSeed());
  const [pwlen, setPwlen] = useState<number | null>(initW?.requestedLength ?? null);
  const [showClue, setShowClue] = useState(true);
  const [ws, setWs] = useState<WordSearch | null>(initW ?? null);
  const [resume, setResume] = useState<PuzzleResume<WordSearch, WordSearchState> | null>(() =>
    init?.session && initW ? (init as unknown as PuzzleResume<WordSearch, WordSearchState>) : null,
  );
  const [busy, setBusy] = useState<(() => void) | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    void dictionaryThemes(lang).then(setThemes);
  }, [lang]);
  // the measured password lengths of this combination; [] = Hidden Password unsupported here
  const lengths = useMemo(
    () => passwordLengths(lang, size, difficulty, theme || null),
    [lang, size, difficulty, theme],
  );
  const unsupported = mode === 'password' && lengths.length === 0;
  const len = pwlen !== null && lengths.includes(pwlen) ? pwlen : null;

  const openHandover = (h: PuzzleHandover) => {
    const w = h.puzzle as WordSearch | undefined;
    if (!w) return;
    setMode(w.mode === 'password' ? 'password' : 'classic');
    setLang(w.language);
    setSize(w.size);
    setDifficulty(w.difficulty);
    setWords(w.requestedWords);
    setTheme(w.theme ?? '');
    setSeed(w.seed);
    setPwlen(w.requestedLength ?? null);
    setErr('');
    setWs(w);
    setResume(h.session ? (h as unknown as PuzzleResume<WordSearch, WordSearchState>) : null);
  };

  // the same puzzle generated again continues its paused attempt instead of starting a second one
  const show = async (w: WordSearch) => {
    const paused = await pausedFor('wordsearch', w.id);
    setResume(paused ? ({ ...paused, puzzle: w } as unknown as PuzzleResume<WordSearch, WordSearchState>) : null);
    setWs(w);
  };

  const gen = async (s = seed) => {
    setErr('');
    setResume(null);
    busy?.();
    try {
      const entries = await loadDictionary(lang);
      if (mode === 'password') {
        if (unsupported) return setErr(t('ws.pw.unsupported'));
        const job = runInWorker<WsPasswordResult>({
          type: 'wspassword',
          entries,
          options: { language: lang, size, difficulty, theme: theme || null, length: len, seed: s },
        });
        setBusy(() => job.cancel);
        const { result } = await job.promise.finally(() => setBusy(null));
        if (!result.puzzle) {
          setWs(null);
          setErr(t(`ws.pw.failed.${result.failure}`));
          return;
        }
        return show({ ...result.puzzle, dict: DICT_VERSION });
      }
      const w = generateWordSearch(entries, { language: lang, size, difficulty, words, theme: theme || null, seed: s });
      if (!w) {
        setWs(null);
        setErr(t('ws.failed'));
        return;
      }
      await show({ ...w, dict: DICT_VERSION });
    } catch (e) {
      if (e instanceof Error && e.message === 'cancelled') return;
      setErr(isNetworkFailure(e) ? t('puzzle.offlineDictionary') : String(e));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="wordsearch" title={t('nav.wordsearch')} />
      <LessonLink covers="wordsearch" />
      <ResumeOffer kinds={WS_KIND} onResume={openHandover} hidden={!!ws} />
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('ws.mode')}>
            <Select value={mode} onChange={(e) => setMode(e.target.value as Mode)} data-testid="ws-mode">
              <option value="password">{t('ws.mode.passwordLong')}</option>
              <option value="classic">{t('ws.mode.classic')}</option>
            </Select>
          </Field>
          <Field label={t('cw.language')}>
            <Select
              value={lang}
              onChange={(e) => {
                setLang(e.target.value as Lang);
                setTheme('');
              }}
            >
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </Select>
          </Field>
          <Field label={t('ws.gridSize')}>
            <Select
              value={size}
              onChange={(e) => {
                const v = Number(e.target.value) as WsSize;
                setSize(v);
                setWords(WS_WORDS[v].def);
              }}
            >
              {WS_SIZES.map((n) => (
                <option key={n} value={n}>{`${n}×${n}`}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('common.difficulty')}>
            <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value as WsDifficulty)}>
              {WS_DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {t(`ws.diff.${d}`)}
                </option>
              ))}
            </Select>
          </Field>
          {mode === 'classic' && (
            <Field label={t('ws.wordCount')}>
              <input
                type="number"
                min={3}
                max={WS_WORDS[size].max}
                value={words}
                onChange={(e) => setWords(Math.max(3, Math.min(WS_WORDS[size].max, Number(e.target.value) || 3)))}
                className="focus-ring w-20 rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
              />
            </Field>
          )}
          <Field label={t('cw.theme')}>
            <Select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="">{t('cw.anyTheme')}</option>
              {themes.map((th) => (
                <option key={th.id} value={th.id}>{`${th.label} (${th.n})`}</option>
              ))}
            </Select>
          </Field>
          {mode === 'password' && !unsupported && (
            <Field label={t('ws.pw.lengthLabel')}>
              <Select
                value={len === null ? '' : String(len)}
                onChange={(e) => setPwlen(e.target.value ? Number(e.target.value) : null)}
                data-testid="ws-pw-length"
              >
                <option value="">{t('ws.pw.auto')}</option>
                {lengths.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {mode === 'password' && (
            <label className="flex items-center gap-2 py-1.5 text-sm">
              <input
                type="checkbox"
                checked={showClue}
                onChange={(e) => setShowClue(e.target.checked)}
                data-testid="ws-pw-clue-toggle"
              />
              {t('ws.pw.showClue')}
            </label>
          )}
          <Field label={t('common.seed')}>
            <input
              value={seed}
              onChange={(e) => setSeed(e.target.value.slice(0, 40))}
              dir="ltr"
              className="focus-ring w-28 rounded-md border border-control bg-surface px-2 py-1.5 text-sm code"
            />
          </Field>
          <Btn variant="primary" onClick={() => void gen()} disabled={unsupported || !!busy} data-testid="ws-generate">
            {busy ? t('practice.generating', { n: 0 }) : t('common.generate')}
          </Btn>
          <a href="#/workbook" className="focus-ring inline-flex items-center gap-1 text-sm text-accent underline">
            <Printer size={14} /> {t('ws.print')}
          </a>
        </div>
        <p className="mt-2 text-xs text-sub">{t(`ws.diff.${difficulty}.note`)}</p>
        {mode === 'password' && <p className="mt-1 text-xs text-sub">{t('ws.mode.password.note')}</p>}
        {unsupported && (
          <p className="mt-2 text-sm text-sub" role="status" data-testid="ws-pw-unsupported">
            {t('ws.pw.unsupported')}
          </p>
        )}
        {err && (
          <p className="mt-2 text-sm text-sub" role="status">
            {err}
          </p>
        )}
      </Card>
      {ws && (
        <Card
          title={
            <span className="flex flex-wrap items-center gap-2">
              <code className="text-sm text-sub">{ws.id}</code>
              <span className="text-sm text-sub">
                {`${ws.size}×${ws.size} · ${t(`ws.diff.${ws.difficulty}`)} · ${t('cw.words', { n: ws.words.length })}`}
              </span>
            </span>
          }
        >
          <WordSearchPlay
            key={`${ws.id}|${resume?.session?.id ?? ''}`}
            ws={ws}
            resume={resume}
            showClue={showClue}
            onNew={() => {
              const s = newSeed();
              setSeed(s);
              void gen(s);
            }}
          />
          {ws.words.length < ws.requestedWords && (
            <p className="mt-2 text-xs text-sub">{t('ws.fewer', { n: ws.words.length, req: ws.requestedWords })}</p>
          )}
          <p className="mt-2 text-xs text-sub">✓ {t(ws.mode === 'password' ? 'ws.pw.verified' : 'ws.verified')}</p>
        </Card>
      )}
    </div>
  );
}
