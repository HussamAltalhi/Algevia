// Algevia 3.0 Release F (D-63, D-68): Logic Puzzles — original generators for Kakuro-style sums, nonograms,
// arithmetic cages, Futoshiki, magic squares and cryptarithms. Every puzzle is generated on this device from
// (kind, level, seed), proven to have exactly one solution by its solver, and checked by an independent rule checker.
// The identity link (#/logic?k=…&l=…&s=…) reproduces the same puzzle anywhere; the last choice and saved puzzles
// are small LocalStorage settings on this device. Results are recorded as puzzle sessions, never as grades.
import { useEffect, useState } from 'react';
import { Bookmark, BookmarkX, Dices, Link2, Play } from 'lucide-react';
import type { Difficulty } from '../../core/types.ts';
import { takePuzzleResume, type PuzzleHandover } from '../../learning/launch.ts';
import { LOGIC_GROUPS, LOGIC_KINDS, levelSize, type LogicKind, type LogicPuzzle } from '../../engines/logic/index.ts';
import { runInWorker } from '../../workers/client.ts';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { LogicPlay } from '../logic/LogicPlay.tsx';
import { ResumeOffer } from '../resume.tsx';

const LAST = 'algevia.logic.last';
const SAVED = 'algevia.logic.saved';
const MAX_SAVED = 20;
interface Config {
  kind: LogicKind;
  level: Difficulty;
  seed: string;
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

/** The configuration named by the address (#/logic?k=&l=&s=), if any. */
function fromHash(): Config | null {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const c = {
    kind: q.get('k') as LogicKind,
    level: Number(q.get('l')) as Difficulty,
    seed: cleanSeed(q.get('s') ?? ''),
  };
  return valid(c) && c.seed ? c : null;
}
const linkOf = (c: Config) => `#/logic?k=${c.kind}&l=${c.level}&s=${encodeURIComponent(c.seed)}`;

export default function LogicPage() {
  const t = useT();
  const [cfg, setCfg] = useState<Config>(() => {
    const h = fromHash();
    if (h) return h;
    const last = read<Partial<Config> | null>(LAST, null);
    return {
      kind: last && isKind(last.kind) ? last.kind : 'futoshiki',
      level: last && isLevel(Number(last.level)) ? (Number(last.level) as Difficulty) : 1,
      seed: newSeed(),
    };
  });
  const [puzzle, setPuzzle] = useState<LogicPuzzle | null>(null);
  // Release N: "Continue" hands over a paused session of the puzzle named by the address; 3.5.1: with the exact
  // puzzle for number search, sliding tiles and memory pairs (no regeneration needed)
  const [resume, setResume] = useState<PuzzleHandover | null>(() => takePuzzleResume(LOGIC_KINDS));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<Config[]>(() => read<Config[]>(SAVED, []).filter(valid).slice(0, MAX_SAVED));
  const [copied, setCopied] = useState(false);

  const generate = async (c: Config, h: PuzzleHandover | null = null) => {
    setCfg(c);
    setResume(h);
    setNote('');
    setCopied(false);
    write(LAST, { kind: c.kind, level: c.level });
    history.replaceState(null, '', linkOf(c));
    const kept = h?.puzzle as LogicPuzzle | undefined;
    if (kept && kept.kind === c.kind && kept.seed === c.seed) {
      // the puzzle as it was played, never regenerated (3.5.1)
      setPuzzle(kept);
      return;
    }
    setBusy(true);
    const job = runInWorker<LogicPuzzle | null>({ type: 'logic', kind: c.kind, level: c.level, seed: c.seed });
    try {
      const { result, ms } = await job.promise;
      if (result) {
        setPuzzle(result);
        setNote(`${Math.round(ms)} ms`);
      } else {
        setPuzzle(null);
        setNote(t('logic.noPuzzle'));
      }
    } catch (e) {
      setNote(String(e));
    } finally {
      setBusy(false);
    }
  };
  // open the puzzle named by the address, and follow later identity links
  useEffect(() => {
    const first = window.setTimeout(() => void generate(cfg, resume), 0);
    const on = () => {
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

  const isSaved = (c: Config) => saved.some((x) => x.kind === c.kind && x.level === c.level && x.seed === c.seed);
  const toggleSave = (c: Config) => {
    const next = isSaved(c)
      ? saved.filter((x) => !(x.kind === c.kind && x.level === c.level && x.seed === c.seed))
      : [{ kind: c.kind, level: c.level, seed: c.seed }, ...saved].slice(0, MAX_SAVED);
    setSaved(next);
    write(SAVED, next);
  };
  const copyLink = async () => {
    const url = `${location.origin}${location.pathname}${linkOf(cfg)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setNote(url);
    }
  };
  const current = puzzle && { kind: puzzle.kind, level: puzzle.level, seed: puzzle.seed };
  const openHandover = (h: PuzzleHandover) => {
    const ref = h.session?.items[0];
    const p = h.puzzle as LogicPuzzle | undefined;
    const kind = (p?.kind ?? h.kind) as LogicKind;
    const level = Number(p?.level ?? (ref && ref.kind !== 'math' ? ref.ref.params.level : 1)) as Difficulty;
    const seed = p?.seed ?? (ref && ref.kind !== 'math' ? ref.ref.seed : newSeed());
    void generate({ kind, level, seed }, h);
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('nav.logic')}</h1>
      <ResumeOffer kinds={LOGIC_KINDS} onResume={openHandover} hidden={!!resume?.session} />
      <div className="flex flex-col gap-2 border-b border-line pb-1" data-testid="logic-tabs">
        {LOGIC_GROUPS.map((g) => (
          <div key={g.id} className="flex flex-wrap items-center gap-x-1 gap-y-1">
            <span className="w-full text-xs font-semibold text-sub" id={`logic-group-${g.id}`}>
              {t(`logic.group.${g.id}`)}
            </span>
            <div role="tablist" aria-labelledby={`logic-group-${g.id}`} className="flex flex-wrap gap-1">
              {g.kinds.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={cfg.kind === k}
                  disabled={busy}
                  onClick={() => void generate({ kind: k, level: cfg.level, seed: newSeed() })}
                  className={`focus-ring -mb-px rounded-t-md border-b-2 px-3 py-1.5 text-sm ${cfg.kind === k ? 'border-accent font-semibold' : 'border-transparent text-sub hover:text-ink'}`}
                >
                  {t(`logic.kind.${k}`)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Card>
        <div className="flex flex-col gap-3">
          <p className="text-sm" data-testid="logic-rules">
            {t(`logic.rules.${cfg.kind}`)}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t('common.difficulty')}>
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
                    {`${t('logic.level', { n: l })} · ${levelSize(cfg.kind, l)}`}
                  </option>
                ))}
              </Select>
            </Field>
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
              <code data-testid="logic-id">{puzzle.id}</code>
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
              <li key={`${c.kind}-${c.level}-${c.seed}`} className="flex flex-wrap items-center gap-2">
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
