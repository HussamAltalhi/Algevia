import { useEffect, useState } from 'react';
import { Eye, EyeOff, PencilLine, Printer } from 'lucide-react';
import type { Difficulty } from '../../core/types.ts';
import { generateCrossword, isStructurallyValid, type Crossword, type Lang } from '../../engines/puzzles/crossword.ts';
import { dictionaryThemes, loadDictionary } from '../../data/dictionaries.ts';
import { isNetworkFailure } from '../../data/io.ts';
import { Btn, Card, Field, LevelBadge, Select, useT } from '../kit.tsx';
import { LessonLink } from '../lessonLink.tsx';
import { PageHeader } from '../parts.tsx';
import { CrosswordView } from '../puzzles.tsx';
import { CrosswordPlay, solutionShown } from '../play.tsx';
import { usePuzzleResume, type PuzzleHandover } from '../../learning/launch.ts';
import { puzzleAddress } from '../nav.ts';
import type { CrosswordState, PuzzleResume } from '../../learning/puzzleplay.ts';
import { pausedFor, ResumeOffer } from '../resume.tsx';

const CROSSWORD_KIND = ['crossword'] as const;

export default function CrosswordPage() {
  const t = useT();
  // 3.5.1 (D-80): a hand-over from Home or My Workspace (taken once, when the page opens)
  const init = usePuzzleResume(CROSSWORD_KIND);
  const initC = init?.puzzle as Crossword | undefined;
  const [lang, setLang] = useState<Lang>(() => initC?.language ?? puzzleAddress().lang ?? t.lang);
  const [level, setLevel] = useState<Difficulty>(() => initC?.difficulty ?? puzzleAddress().level ?? 2);
  const [theme, setTheme] = useState<string>(initC?.theme ?? '');
  const [themes, setThemes] = useState<{ id: string; label: string; n: number }[]>([]);
  const [seed, setSeed] = useState(() => initC?.seed ?? Math.random().toString(36).slice(2, 8));
  const [cw, setCw] = useState<Crossword | null>(initC ?? null);
  const [show, setShow] = useState(false);
  const [play, setPlay] = useState(!!initC);
  const [err, setErr] = useState('');
  // 3.5.1 (D-80): a paused crossword continues exactly as it was left (its own grid, clues and letters)
  const [resume, setResume] = useState<PuzzleResume<Crossword, CrosswordState> | null>(() =>
    init?.session && initC ? (init as unknown as PuzzleResume<Crossword, CrosswordState>) : null,
  );
  const openHandover = (h: PuzzleHandover) => {
    const c = h.puzzle as Crossword | undefined;
    if (!c) return;
    setLang(c.language);
    setLevel(c.difficulty);
    setTheme(c.theme ?? '');
    setSeed(c.seed);
    setErr('');
    setCw(c);
    setShow(false);
    setPlay(true);
    setResume(h.session ? (h as unknown as PuzzleResume<Crossword, CrosswordState>) : null);
  };
  useEffect(() => {
    void dictionaryThemes(lang).then(setThemes);
  }, [lang]);
  const gen = async () => {
    setErr('');
    let entries;
    try {
      entries = await loadDictionary(lang);
    } catch (e) {
      setCw(null); // the dictionary could not be loaded: say why instead of doing nothing (D-71)
      setErr(isNetworkFailure(e) ? t('puzzle.offlineDictionary') : String(e));
      return;
    }
    const c = generateCrossword(entries, lang, level, seed, theme || null);
    if (!c || !isStructurallyValid(c.validation)) {
      setCw(null);
      setErr(t('cw.failed'));
      return;
    }
    setCw(c);
    setShow(false);
    setPlay(false);
    setResume(null);
  };
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="crosswords" title={t('cw.title')} />
      <LessonLink covers="crossword" />
      <ResumeOffer kinds={CROSSWORD_KIND} onResume={openHandover} hidden={play} />
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('cw.language')}>
            <Select
              value={lang}
              onChange={(e) => {
                setLang(e.target.value as Lang);
                setTheme(''); // each language has its own themes
              }}
            >
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </Select>
          </Field>
          <Field label={t('common.difficulty')}>
            <Select value={level} onChange={(e) => setLevel(Number(e.target.value) as Difficulty)}>
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>{`L${l} · ${t(`level.${l}`)}`}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('cw.theme')}>
            <Select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="">{t('cw.anyTheme')}</option>
              {themes.map((th) => (
                <option key={th.id} value={th.id}>{`${th.label} (${th.n})`}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('common.seed')}>
            <input
              value={seed}
              onChange={(e) => setSeed(e.target.value.slice(0, 40))}
              dir="ltr"
              className="focus-ring w-28 rounded-md border border-control bg-surface px-2 py-1.5 text-sm code"
            />
          </Field>
          <Btn variant="primary" onClick={() => void gen()}>
            {t('common.generate')}
          </Btn>
          <a href="#/workbook" className="focus-ring inline-flex items-center gap-1 text-sm text-accent underline">
            <Printer size={14} /> {t('cw.print')}
          </a>
          {cw && (
            <Btn
              aria-pressed={play}
              onClick={() => {
                if (play) return setPlay(false);
                // the same crossword opened again continues its paused play, if there is one
                void pausedFor('crossword', cw.id).then((h) => {
                  setResume(h?.session ? (h as unknown as PuzzleResume<Crossword, CrosswordState>) : null);
                  setPlay(true);
                });
              }}
              data-testid="cw-solve"
            >
              <PencilLine size={14} /> {play ? t('play.stop') : t('play.solveHere')}
            </Btn>
          )}
          {cw && !play && (
            <Btn
              aria-pressed={show}
              onClick={() => {
                setShow(!show);
                solutionShown([cw.id]);
              }}
            >
              {show ? <EyeOff size={14} /> : <Eye size={14} />}{' '}
              {show ? t('sudoku.hideSolution') : t('sudoku.showSolution')}
            </Btn>
          )}
        </div>
        {err && (
          <p className="mt-2 text-sm text-sub" role="status">
            {err}
          </p>
        )}
      </Card>
      {cw && (
        <Card
          title={
            <span className="flex flex-wrap items-center gap-2">
              <code className="text-sm text-sub">{cw.id}</code>
              <LevelBadge level={cw.difficulty} />
              <span className="text-sm text-sub">{t('cw.words', { n: cw.words.length })}</span>
            </span>
          }
        >
          {play && (
            <CrosswordPlay
              key={`${cw.id}|${resume?.puzzle.id === cw.id ? resume.session.id : ''}`}
              cw={cw}
              resume={resume?.puzzle.id === cw.id ? resume : null}
            />
          )}
          <CrosswordView cw={cw} showSolution={show && !play} gridHidden={play} />
          <p className="mt-3 text-xs text-sub">✓ {t('cw.structural')}</p>
        </Card>
      )}
    </div>
  );
}
