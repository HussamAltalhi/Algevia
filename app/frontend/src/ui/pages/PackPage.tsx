// Algevia 4.0 Release Y (F07, D-88): the daily puzzle pack. The plan, its progress and the suggestion come from
// learning/pack.ts; this page generates the puzzle that is opened and plays it in place.
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check, Pause, Play } from 'lucide-react';
import { dateKey } from '../../learning/daily.ts';
import {
  normalizePack,
  packDays,
  PACK_BANDS,
  PACK_ITEM,
  PACK_SIZES,
  packAdvice,
  packOptionsOf,
  packOrigin,
  packPlan,
  packStatus,
  type PackBand,
  type PackOptions,
  type PackPlace,
  type PackSlot,
} from '../../learning/pack.ts';
import { getItem, putItem, useSessionsWithPlay } from '../../learning/store.ts';
import type { PuzzleHandover } from '../../learning/launch.ts';
import { solvedAlone } from '../../learning/progress.ts';
import { clockNow, useToday } from '../../learning/timer.ts';
import type { PuzzleItem, SessionOrigin } from '../../learning/types.ts';
import { isNetworkFailure } from '../../data/io.ts';
import '../../i18n/puzzles.strings.ts';
import { Btn, Card, ConfirmBtn, Field, Select, useT } from '../kit.tsx';
import { LessonLink } from '../lessonLink.tsx';
import { fmtTime } from '../logic/shared.tsx';
import { Alert, Loading, PageHeader, ProgressBar } from '../parts.tsx';
import { PlayOrigin } from '../play.tsx';
import { makePuzzle, PuzzlePlayer, type AnyPuzzle } from '../player.tsx';
import { discardPuzzle, resumeOf } from '../resume.tsx';
import { puzzleEnd, puzzleName } from '../sessionname.ts';

const DAYS = 7;

/** Where more puzzles of a kind, level and language are. */
function practiceHref(kind: PuzzleItem['kind'], level: number, language: 'ar' | 'en'): string {
  if (kind === 'sudoku') return `#/sudoku?l=${level}`;
  if (kind === 'crossword') return `#/crosswords?l=${level}&g=${language}`;
  if (kind === 'wordsearch') return `#/wordsearch?l=${level}&g=${language}`;
  return `#/logic?k=${kind}&l=${level}&s=${Math.random().toString(36).slice(2, 8)}&g=${language}`;
}

/** The puzzle on the page, with the place and the origin it was opened for. */
interface Open {
  slot: PackSlot;
  puzzle: AnyPuzzle;
  resume: PuzzleHandover | null;
  origin: SessionOrigin;
}

export default function PackPage() {
  const t = useT();
  const data = useSessionsWithPlay();
  const sessions = data?.sessions;
  const now = useToday();
  // the day that was chosen or played; without one the page goes on to the new day at midnight
  const [chosen, setChosen] = useState<string | null>(null);
  const date = chosen ?? dateKey(now);
  const [wish, setWish] = useState<PackOptions | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [problem, setProblem] = useState<{ n: number; text: string; discard?: () => void } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  /** counts what was asked for: a puzzle that is ready after the day or the choices changed is not shown */
  const run = useRef(0);
  const clear = () => {
    run.current++;
    setBusy(null);
    setOpen(null);
    setProblem(null);
  };
  useEffect(() => {
    void getItem<Partial<PackOptions>>(PACK_ITEM).then((i) => setWish(normalizePack(i?.data, t.lang)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the stored choice is read once
  }, []);
  const fixed = useMemo(() => (sessions ? packOptionsOf(sessions, date) : null), [sessions, date]);
  const o = fixed ?? wish;
  const places = useMemo(
    () => (data && o ? packStatus(data.sessions, date, packPlan(date, o), data.play) : null),
    [data, o, date],
  );
  const week = useMemo(
    () =>
      sessions && wish
        ? packDays(now, DAYS).map((d) => {
            const plan = packPlan(d, packOptionsOf(sessions, d) ?? wish);
            return {
              d,
              total: plan.length,
              done: packStatus(sessions, d, plan).filter((p) => p.state === 'done').length,
            };
          })
        : [],
    [sessions, wish, now],
  );

  const change = (patch: Partial<PackOptions>) => {
    const next = normalizePack({ ...wish, ...patch }, t.lang);
    setWish(next);
    clear();
    void putItem({ id: PACK_ITEM, kind: 'pref', updatedAt: clockNow(), data: next });
  };
  const go = async (p: PackPlace) => {
    if (!o) return;
    const { slot } = p;
    const origin = packOrigin(date, o);
    clear();
    const mine = run.current;
    setChosen(date);
    setBusy(slot.n);
    try {
      let resume: PuzzleHandover | null = null;
      if (p.state === 'paused' && p.session) {
        const r = await resumeOf(p.session);
        if (mine !== run.current) return;
        if (!r.ok) {
          const s = p.session;
          setProblem({
            n: slot.n,
            text: t(`resume.problem.${r.problem}`),
            ...(r.problem === 'finished'
              ? {}
              : {
                  discard: async () => {
                    const p = await discardPuzzle(s);
                    setProblem(p && { n: slot.n, text: t(`resume.problem.${p}`) });
                  },
                }),
          });
          return;
        }
        resume = r.h;
      }
      const puzzle =
        (resume?.puzzle as AnyPuzzle | undefined) ?? (await makePuzzle(slot.kind, slot.level, slot.seed, o.language));
      if (mine !== run.current) return;
      if (!puzzle) {
        setProblem({ n: slot.n, text: t('logic.noPuzzle') });
        return;
      }
      flushSync(() => setOpen({ slot, puzzle, resume, origin }));
      area.current?.focus();
    } catch (e) {
      if (mine === run.current)
        setProblem({ n: slot.n, text: isNetworkFailure(e) ? t('puzzle.offlineDictionary') : String(e) });
    } finally {
      if (mine === run.current) setBusy(null);
    }
  };

  if (!places || !o)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader route="pack" title={t('nav.pack')} intro={t('pack.intro')} />
        <Loading lines={6} />
      </div>
    );
  const finished = places.filter((p) => p.state === 'done');
  const done = finished.length;
  const alone = finished.filter((p) => solvedAlone(p.item!)).length;
  const advice = packAdvice(places);
  const today = date === dateKey(now);
  const played = open && places.find((p) => p.slot.seed === open.slot.seed);
  const dayName = (d: string) => {
    const [y, m, k] = d.split('-').map(Number);
    return new Date(y, m - 1, k).toLocaleDateString(t.lang === 'ar' ? 'ar' : 'en', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  };
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="pack" title={t('nav.pack')} intro={t('pack.intro')} />
      <Card title={today ? t('pack.today') : t('pack.day', { d: dayName(date) })}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t('pack.size')}>
              <Select
                value={o.size}
                disabled={!!fixed}
                onChange={(e) => change({ size: Number(e.target.value) as 3 | 5 })}
                data-testid="pack-size"
              >
                {PACK_SIZES.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('common.difficulty')}>
              <Select
                value={o.band}
                disabled={!!fixed}
                onChange={(e) => change({ band: e.target.value as PackBand })}
                data-testid="pack-band"
              >
                {PACK_BANDS.map((b) => (
                  <option key={b} value={b}>
                    {t(`pack.band.${b}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('logic.language')}>
              <Select
                value={o.language}
                disabled={!!fixed}
                onChange={(e) => change({ language: e.target.value as 'ar' | 'en' })}
                data-testid="pack-language"
              >
                <option value="ar">{t('logic.lang.ar')}</option>
                <option value="en">{t('logic.lang.en')}</option>
              </Select>
            </Field>
            <p className="max-w-md pb-1 text-xs text-sub">{t(fixed ? 'pack.fixed' : 'pack.choose')}</p>
          </div>
          <div className="max-w-md">
            <p className="mb-1 text-sm" data-testid="pack-progress">
              {t('pack.progress', { n: done, total: places.length })}
              {done > 0 && ` · ${t('pack.alone', { n: alone })}`}
            </p>
            <ProgressBar value={done} max={places.length} label={t('nav.pack')} />
          </div>
          <ol className="flex flex-col" data-testid="pack-list">
            {places.map((p) => (
              <li
                key={p.slot.n}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2 last:border-b-0"
                data-testid="pack-item"
                data-kind={p.slot.kind}
                data-state={p.state}
              >
                <span className="min-w-52 font-semibold">
                  {p.slot.n + 1}. {puzzleName(t, p.slot.kind)}{' '}
                  <span className="text-sm font-normal text-sub">{t('logic.level', { n: p.slot.level })}</span>
                </span>
                {p.state === 'done' ? (
                  <span className="flex flex-wrap items-center gap-x-3 text-sm" data-testid="pack-result">
                    <span className="flex items-center gap-1" data-end={puzzleEnd(p.session!)}>
                      {p.item!.completed && <Check size={14} aria-hidden />} {t(`session.end.${puzzleEnd(p.session!)}`)}
                    </span>
                    <span>
                      {t('history.completion')}: <bdi dir="ltr">{`${p.item!.correct}/${p.item!.total}`}</bdi>
                    </span>
                    <span>{t('pack.hints', { n: p.item!.hints })}</span>
                    <span>
                      {t('logic.time')}: <bdi dir="ltr">{fmtTime(p.session!.activeMs)}</bdi>
                    </span>
                  </span>
                ) : (
                  <Btn
                    onClick={() => void go(p)}
                    variant={
                      p.state === 'paused' || p.slot.n === places.findIndex((x) => x.state === 'open')
                        ? 'primary'
                        : undefined
                    }
                    disabled={busy !== null || open?.slot.n === p.slot.n}
                    data-testid={`pack-open-${p.slot.n + 1}`}
                  >
                    {p.state === 'paused' ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
                    {t(
                      open?.slot.n === p.slot.n
                        ? 'pack.playing'
                        : p.state === 'paused'
                          ? 'resume.resume'
                          : p.state === 'away'
                            ? 'pack.startHere'
                            : 'pack.start',
                    )}
                  </Btn>
                )}
                {p.state === 'away' && open?.slot.n !== p.slot.n && (
                  <span className="text-sm text-sub">{t('pack.away')}</span>
                )}
                {busy === p.slot.n && <span className="text-sm text-sub">{t('logic.generating')}</span>}
                {problem?.n === p.slot.n && (
                  <span className="flex flex-wrap items-center gap-2 text-sm" role="status" data-testid="pack-problem">
                    {problem.text}
                    {problem.discard && (
                      <ConfirmBtn
                        label={t('resume.discard')}
                        confirm={t('resume.discardConfirm')}
                        onConfirm={problem.discard}
                        testId="pack-discard"
                      />
                    )}
                  </span>
                )}
              </li>
            ))}
          </ol>
          {done === places.length && (
            <Alert tone="success" testId="pack-complete">
              {t('pack.complete')}{' '}
              <a href="#/history" className="focus-ring underline">
                {t('nav.history')}
              </a>
            </Alert>
          )}
          {advice && (
            <p className="text-sm" data-testid="pack-advice" data-reason={advice.reason}>
              {t(`pack.advice.${advice.reason}${advice.limit ? '.limit' : ''}`, {
                kind: puzzleName(t, advice.kind),
                n: advice.level,
              })}{' '}
              <a
                href={practiceHref(advice.kind, advice.level, o.language)}
                className="focus-ring text-accent underline"
              >
                {t('pack.advice.go')}
              </a>
            </p>
          )}
        </div>
      </Card>
      {open && (
        <Card>
          <div ref={area} tabIndex={-1} className="flex flex-col gap-3 outline-none" data-testid="pack-play">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 className="text-lg font-semibold">{puzzleName(t, open.slot.kind)}</h2>
              <LessonLink covers={open.slot.kind} />
            </div>
            {/* a finished puzzle played again is ordinary practice: a pack counts each puzzle once */}
            <PlayOrigin.Provider value={played?.state === 'done' ? undefined : open.origin}>
              <PuzzlePlayer kind={open.slot.kind} puzzle={open.puzzle} resume={open.resume} />
            </PlayOrigin.Provider>
          </div>
        </Card>
      )}
      <Card title={t('pack.week')}>
        <ul className="flex flex-wrap gap-2" data-testid="pack-week">
          {week.map((w) => (
            <li key={w.d}>
              <button
                type="button"
                aria-pressed={w.d === date}
                onClick={() => {
                  clear();
                  setChosen(w.d);
                }}
                className={`focus-ring flex min-w-20 flex-col items-center rounded-md border px-2 py-1.5 text-sm ${w.d === date ? 'border-accent bg-accent/10 font-semibold' : 'border-control'}`}
                data-date={w.d}
              >
                <span>{dayName(w.d)}</span>
                <span className="text-xs text-sub">
                  <bdi dir="ltr">{`${w.done}/${w.total}`}</bdi>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-sub">{t('pack.note')}</p>
      </Card>
    </div>
  );
}
