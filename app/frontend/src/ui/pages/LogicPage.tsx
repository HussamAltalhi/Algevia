// Algevia 3.0 Release F (D-63, D-68): Logic Puzzles — original generators for Kakuro-style sums, nonograms,
// arithmetic cages, Futoshiki, magic squares and cryptarithms. Every puzzle is generated on this device from
// (kind, level, seed), proven to have exactly one solution by its solver, and checked by an independent rule checker.
// The identity link (#/logic?k=…&l=…&s=…) reproduces the same puzzle anywhere; the last choice and saved puzzles
// are small LocalStorage settings on this device. Results are recorded as puzzle sessions, never as grades.
import { useEffect, useRef, useState } from 'react';
import { Bookmark, BookmarkX, Dices, Link2, Play } from 'lucide-react';
import type { Difficulty } from '../../core/types.ts';
import { usePuzzleResume, type PuzzleHandover } from '../../learning/launch.ts';
import {
  LANGUAGE_KINDS,
  LOGIC_GROUPS,
  LOGIC_KINDS,
  type LogicKind,
  type LogicPuzzle,
} from '../../engines/logic/index.ts';
import { MENTAL_COUNTS, MENTAL_LIMITS, MENTAL_OPS, mentalText, parseMental } from '../../engines/logic/mental.ts';
import '../../i18n/puzzles.strings.ts';
import { openLogic } from '../logic/open.ts';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { LessonLink } from '../lessonLink.tsx';
import { HOW, levelMeaning, levelUnit } from '../logicLevel.ts';
import { PageHeader, Tabs } from '../parts.tsx';
import { LogicPlay } from '../logic/LogicPlay.tsx';
import { logicAddress } from '../nav.ts';
import { ResumeOffer } from '../resume.tsx';

const LAST = 'algevia.logic.last';
const SAVED = 'algevia.logic.saved';
const MAX_SAVED = 20;
interface Config {
  kind: LogicKind;
  level: Difficulty;
  seed: string;
  /** Release Y: the language of a cryptogram or anagram; without it the language of the interface */
  lang?: 'ar' | 'en';
  /** Release Y: the options of a mental arithmetic round (engines/logic/mental.ts, mentalText) */
  opts?: string;
}
const newSeed = () => Math.random().toString(36).slice(2, 8);
const isKind = (k: unknown): k is LogicKind => (LOGIC_KINDS as readonly unknown[]).includes(k);
const isLevel = (l: number): l is Difficulty => Number.isInteger(l) && l >= 1 && l <= 5;
const cleanSeed = (s: string) => s.replace(/[^0-9A-Za-z_-]/g, '').slice(0, 24);

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // storage full or disabled: the page still works, it only forgets the choice
  }
}
const valid = (c: Partial<Config> | null): c is Config =>
  !!c && isKind(c.kind) && isLevel(Number(c.level)) && typeof c.seed === 'string' && cleanSeed(c.seed) === c.seed;

/** Keeps only what belongs to the kind, so that one puzzle has one address. */
const tidy = (c: Config, ui: 'ar' | 'en'): Config => ({
  kind: c.kind,
  level: c.level,
  seed: c.seed,
  ...(LANGUAGE_KINDS.includes(c.kind) ? { lang: c.lang ?? ui } : {}),
  ...(c.kind === 'mental' ? { opts: mentalText(parseMental(c.opts)) } : {}),
});

/** The configuration named by the address (#/logic?k=&l=&s=, for some kinds &g=language or &o=options), if any. Without a
 *  level it is the first one, and without a seed a new puzzle. */
function fromHash(): Config | null {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const c = {
    kind: q.get('k') as LogicKind,
    level: Number(q.get('l') ?? 1) as Difficulty,
    seed: cleanSeed(q.get('s') ?? '') || newSeed(),
    ...(q.get('g') === 'ar' || q.get('g') === 'en' ? { lang: q.get('g') as 'ar' | 'en' } : {}),
    ...(q.get('o') ? { opts: mentalText(parseMental(q.get('o'))) } : {}),
  };
  return valid(c) ? c : null;
}
const linkOf = (c: Config) => logicAddress(c);
const sameConfig = (a: Config, b: Config) => linkOf(a) === linkOf(b);

export default function LogicPage() {
  const t = useT();
  const [cfg, setCfg] = useState<Config>(() => {
    const h = fromHash();
    if (h) return h;
    const last = read<Partial<Config> | null>(LAST, null);
    return {
      ...(last?.lang === 'ar' || last?.lang === 'en' ? { lang: last.lang } : {}),
      ...(typeof last?.opts === 'string' ? { opts: mentalText(parseMental(last.opts)) } : {}),
      kind: last && isKind(last.kind) ? last.kind : 'futoshiki',
      level: last && isLevel(Number(last.level)) ? (Number(last.level) as Difficulty) : 1,
      seed: newSeed(),
    };
  });
  const [puzzle, setPuzzle] = useState<LogicPuzzle | null>(null);
  // Release N: "Continue" hands over a paused session of the puzzle named by the address; 3.5.1: with the exact
  // puzzle for number search, sliding tiles and memory pairs (no regeneration needed)
  const handover = usePuzzleResume(LOGIC_KINDS);
  const [resume, setResume] = useState<PuzzleHandover | null>(handover);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<Config[]>(() => read<Config[]>(SAVED, []).filter(valid).slice(0, MAX_SAVED));
  const [copied, setCopied] = useState(false);

  const run = useRef(0);
  const generate = async (config: Config, h: PuzzleHandover | null = null) => {
    const mine = ++run.current; // the latest address or choice wins, whichever generation ends first
    // the choices of the other kinds are kept for the next visit, but do not belong to this puzzle's address
    const c = tidy(config, t.lang);
    const keep = { lang: config.lang ?? cfg.lang, opts: config.opts ?? cfg.opts };
    setCfg({ ...keep, ...c });
    setResume(h);
    setNote('');
    setCopied(false);
    write(LAST, { ...keep, kind: c.kind, level: c.level });
    history.replaceState(history.state, '', linkOf(c));
    const kept = h?.puzzle as LogicPuzzle | undefined;
    if (kept && kept.kind === c.kind && kept.seed === c.seed) {
      // the puzzle as it was played, never regenerated (3.5.1)
      setPuzzle(kept);
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      const { result, ms } = await openLogic(c.kind, c.level, c.seed, { language: c.lang, options: c.opts });
      if (mine !== run.current) return;
      if (result) {
        setPuzzle(result);
        setNote(`${Math.round(ms)} ms`);
      } else {
        setPuzzle(null);
        setNote(t('logic.noPuzzle'));
      }
    } catch (e) {
      if (mine === run.current) setNote(String(e));
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };
  // open the puzzle named by the address, and follow later identity links
  useEffect(() => {
    const first = window.setTimeout(() => {
      // the address may have changed since the first render: to another puzzle, or to another page (its event is on
      // the way; writing this page's address now would undo the move)
      if (!/^#\/?logic(\?|$)/.test(location.hash)) return;
      const h = fromHash();
      const changed = h && !sameConfig(tidy(h, t.lang), tidy(cfg, t.lang));
      void (changed ? generate(h) : generate(cfg, resume));
    }, 0);
    const on = () => {
      window.clearTimeout(first);
      const h = fromHash();
      if (h) void generate(h);
    };
    addEventListener('hashchange', on);
    return () => {
      window.clearTimeout(first);
      removeEventListener('hashchange', on);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isSaved = (c: Config) => saved.some((x) => sameConfig(x, c));
  const toggleSave = (c: Config) => {
    const next = isSaved(c) ? saved.filter((x) => !sameConfig(x, c)) : [c, ...saved].slice(0, MAX_SAVED);
    setSaved(next);
    write(SAVED, next);
  };
  const copyLink = async () => {
    const url = `${location.origin}${location.pathname}${linkOf(current ?? tidy(cfg, t.lang))}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setNote(url);
    }
  };
  const current: Config | null = puzzle && {
    kind: puzzle.kind,
    level: puzzle.level,
    seed: puzzle.seed,
    ...('language' in puzzle ? { lang: puzzle.language } : {}),
    ...(puzzle.kind === 'mental' ? { opts: mentalText(puzzle) } : {}),
  };
  const openHandover = (h: PuzzleHandover) => {
    const ref = h.session?.items[0];
    const p = h.puzzle as LogicPuzzle | undefined;
    const kind = (p?.kind ?? h.kind) as LogicKind;
    const level = Number(p?.level ?? (ref && ref.kind !== 'math' ? ref.ref.params.level : 1)) as Difficulty;
    const seed = p?.seed ?? (ref && ref.kind !== 'math' ? ref.ref.seed : newSeed());
    const lang = p && 'language' in p ? p.language : undefined;
    const opts = p?.kind === 'mental' ? mentalText(p) : undefined;
    void generate({ kind, level, seed, ...(lang ? { lang } : {}), ...(opts ? { opts } : {}) }, h);
  };
  const mental = parseMental(cfg.opts);

  const how = HOW[cfg.kind];
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="logic" title={t('nav.logic')} />
      <LessonLink covers={cfg.kind} />
      <ResumeOffer kinds={LOGIC_KINDS} onResume={openHandover} hidden={!!resume?.session} />
      {/* on a phone the types would fill the screen before the puzzle begins */}
      <Field label={t('logic.type')} className="sm:hidden">
        <Select
          value={cfg.kind}
          disabled={busy}
          onChange={(e) => void generate({ ...cfg, kind: e.target.value as LogicKind, seed: newSeed() })}
          data-testid="logic-type"
        >
          {LOGIC_GROUPS.map((g) => (
            <optgroup key={g.id} label={t(`logic.group.${g.id}`)}>
              {g.kinds.map((id) => (
                <option key={id} value={id}>
                  {t(`logic.kind.${id}`)}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      <div className="hidden flex-col gap-2 sm:flex" data-testid="logic-tabs">
        {LOGIC_GROUPS.map((g) => (
          <div key={g.id} className="flex flex-wrap items-center gap-x-1 gap-y-1">
            <span className="w-full text-xs font-semibold text-sub" id={`logic-group-${g.id}`}>
              {t(`logic.group.${g.id}`)}
            </span>
            <Tabs
              labelledBy={`logic-group-${g.id}`}
              value={g.kinds.includes(cfg.kind) ? cfg.kind : null}
              disabled={busy}
              onChange={(kind) => void generate({ ...cfg, kind, seed: newSeed() })}
              items={g.kinds.map((id) => ({ id, label: t(`logic.kind.${id}`) }))}
            />
          </div>
        ))}
      </div>
      <Card>
        <div className="flex flex-col gap-3">
          <p className="text-sm" data-testid="logic-rules">
            {t(`logic.rules.${cfg.kind}`)} {how && t(how)}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={[t('common.difficulty'), levelUnit(t, cfg.kind)].filter(Boolean).join(' · ')}>
              <Select
                value={cfg.level}
                disabled={busy}
                onChange={(e) =>
                  void generate({ ...cfg, level: Number(e.target.value) as Difficulty, seed: newSeed() })
                }
                data-testid="logic-level"
              >
                {([1, 2, 3, 4, 5] as const).map((l) => (
                  <option key={l} value={l}>
                    {`${t('logic.level', { n: l })} · ${levelMeaning(t, cfg.kind, l)}`}
                  </option>
                ))}
              </Select>
            </Field>
            {LANGUAGE_KINDS.includes(cfg.kind) && (
              <Field label={t('logic.language')}>
                <Select
                  value={cfg.lang ?? t.lang}
                  disabled={busy}
                  onChange={(e) => void generate({ ...cfg, lang: e.target.value as 'ar' | 'en', seed: newSeed() })}
                  data-testid="logic-language"
                >
                  <option value="ar">{t('logic.lang.ar')}</option>
                  <option value="en">{t('logic.lang.en')}</option>
                </Select>
              </Field>
            )}
            {cfg.kind === 'mental' && (
              <>
                <Field label={t('men.count')}>
                  <Select
                    value={mental.count}
                    disabled={busy}
                    onChange={(e) =>
                      void generate({
                        ...cfg,
                        opts: mentalText({ ...mental, count: Number(e.target.value) }),
                        seed: newSeed(),
                      })
                    }
                    data-testid="mental-count"
                  >
                    {MENTAL_COUNTS.map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={t('men.time.limit')}>
                  <Select
                    value={mental.limit}
                    disabled={busy}
                    onChange={(e) =>
                      void generate({
                        ...cfg,
                        opts: mentalText({ ...mental, limit: Number(e.target.value) }),
                        seed: newSeed(),
                      })
                    }
                    data-testid="mental-limit"
                  >
                    {MENTAL_LIMITS.map((n) => (
                      <option key={n} value={n}>
                        {n ? t('men.minutes', { n }) : t('men.none')}
                      </option>
                    ))}
                  </Select>
                </Field>
                <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" disabled={busy}>
                  <legend className="mb-1 text-xs font-semibold text-sub">{t('men.ops')}</legend>
                  {MENTAL_OPS.map((op) => {
                    const on = mental.ops.includes(op);
                    return (
                      <label key={op} className="flex min-h-9 items-center gap-1.5">
                        <input
                          type="checkbox"
                          className="focus-ring h-4 w-4"
                          checked={on}
                          disabled={on && mental.ops.length === 1}
                          onChange={() => {
                            const ops = MENTAL_OPS.filter((x) => (x === op ? !on : mental.ops.includes(x)));
                            void generate({ ...cfg, opts: mentalText({ ...mental, ops }), seed: newSeed() });
                          }}
                          data-testid={`mental-op-${op}`}
                        />
                        {t(`men.op.${op}`)}
                      </label>
                    );
                  })}
                </fieldset>
              </>
            )}
            <Field label={t('common.seed')}>
              <input
                className="focus-ring h-9 w-28 rounded-md border border-control bg-surface px-2"
                dir="ltr"
                value={cfg.seed}
                maxLength={24}
                onChange={(e) => setCfg({ ...cfg, seed: cleanSeed(e.target.value) })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && cfg.seed) void generate(cfg);
                }}
                data-testid="logic-seed"
              />
            </Field>
            <Btn onClick={() => void generate(cfg)} disabled={busy || !cfg.seed} data-testid="logic-open">
              <Play size={14} /> {t('logic.open')}
            </Btn>
            <Btn
              variant="primary"
              onClick={() => void generate({ ...cfg, seed: newSeed() })}
              disabled={busy}
              data-testid="logic-new"
            >
              <Dices size={14} /> {t('logic.new')}
            </Btn>
          </div>
          {current && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-sub">
              <code data-testid="logic-id">{puzzle?.id}</code>
              <Btn variant="ghost" onClick={() => void copyLink()}>
                <Link2 size={14} /> {copied ? t('logic.linkCopied') : t('logic.copyLink')}
              </Btn>
              <Btn
                variant="ghost"
                onClick={() => toggleSave(current)}
                aria-pressed={isSaved(current)}
                data-testid="logic-save"
              >
                {isSaved(current) ? <BookmarkX size={14} /> : <Bookmark size={14} />}{' '}
                {isSaved(current) ? t('logic.unsave') : t('logic.save')}
              </Btn>
              {note && <span dir="ltr">{note}</span>}
            </div>
          )}
          {!current && note && <p className="text-sm text-sub">{note}</p>}
          {busy && <p className="text-sm text-sub">{t('logic.generating')}</p>}
        </div>
      </Card>
      {puzzle && (
        <Card>
          <LogicPlay key={`${puzzle.id}|${resume?.session?.id ?? ''}`} p={puzzle} resume={resume} />
        </Card>
      )}
      {saved.length > 0 && (
        <Card title={t('logic.saved')}>
          <ul className="flex flex-col gap-1 text-sm" data-testid="logic-saved">
            {saved.map((c) => (
              <li key={linkOf(c)} className="flex flex-wrap items-center gap-2">
                <a href={linkOf(c)} className="focus-ring underline">
                  {`${t(`logic.kind.${c.kind}`)} · ${t('logic.level', { n: c.level })} · `}
                  <span dir="ltr">{c.seed}</span>
                </a>
                <button
                  type="button"
                  className="focus-ring text-sub underline"
                  onClick={() => toggleSave(c)}
                  aria-label={`${t('logic.unsave')}: ${t(`logic.kind.${c.kind}`)} ${c.seed}`}
                >
                  {t('logic.unsave')}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-xs text-sub">{t('logic.offlineNote')}</p>
    </div>
  );
}
