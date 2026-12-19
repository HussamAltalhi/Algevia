// FB-03 (owner feedback, D-62): Word Search — generated in the browser from the bundled dictionaries, played with
// mouse, touch or keyboard, printable through the Workbook Builder.
import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import type { Lang } from '../../engines/puzzles/crossword.ts';
import {
  generateWordSearch,
  WS_DIFFICULTIES,
  WS_SIZES,
  WS_WORDS,
  type WordSearch,
  type WsDifficulty,
  type WsSize,
} from '../../engines/puzzles/wordsearch.ts';
import { dictionaryThemes, loadDictionary } from '../../data/dictionaries.ts';
import { isNetworkFailure } from '../../data/io.ts';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { WordSearchPlay } from '../play.tsx';

const newSeed = () => Math.random().toString(36).slice(2, 8);

export default function WordSearchPage() {
  const t = useT();
  const [lang, setLang] = useState<Lang>(t.lang);
  const [size, setSize] = useState<WsSize>(10);
  const [difficulty, setDifficulty] = useState<WsDifficulty>('easy');
  const [words, setWords] = useState(WS_WORDS[10].def);
  const [theme, setTheme] = useState('');
  const [themes, setThemes] = useState<{ id: string; label: string; n: number }[]>([]);
  const [seed, setSeed] = useState(newSeed);
  const [ws, setWs] = useState<WordSearch | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    void dictionaryThemes(lang).then(setThemes);
  }, [lang]);

  const gen = async (s = seed) => {
    setErr('');
    try {
      const entries = await loadDictionary(lang);
      const w = generateWordSearch(entries, { language: lang, size, difficulty, words, theme: theme || null, seed: s });
      if (!w) {
        setWs(null);
        setErr(t('ws.failed'));
        return;
      }
      setWs(w);
    } catch (e) {
      setErr(isNetworkFailure(e) ? t('puzzle.offlineDictionary') : String(e));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('nav.wordsearch')}</h1>
      <Card>
        <div className="flex flex-wrap items-end gap-3">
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
          <Btn variant="primary" onClick={() => void gen()} data-testid="ws-generate">
            {t('common.generate')}
          </Btn>
          <a href="#/workbook" className="focus-ring inline-flex items-center gap-1 text-sm text-accent underline">
            <Printer size={14} /> {t('ws.print')}
          </a>
        </div>
        <p className="mt-2 text-xs text-sub">{t(`ws.diff.${difficulty}.note`)}</p>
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
            key={ws.id}
            ws={ws}
            onNew={() => {
              const s = newSeed();
              setSeed(s);
              void gen(s);
            }}
          />
          {ws.words.length < ws.requestedWords && (
            <p className="mt-2 text-xs text-sub">{t('ws.fewer', { n: ws.words.length, req: ws.requestedWords })}</p>
          )}
          <p className="mt-2 text-xs text-sub">✓ {t('ws.verified')}</p>
        </Card>
      )}
    </div>
  );
}
