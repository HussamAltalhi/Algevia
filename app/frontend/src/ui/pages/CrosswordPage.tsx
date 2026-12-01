import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { Difficulty } from '../../core/types.ts';
import { generateCrossword, isStructurallyValid, type Crossword, type Lang } from '../../engines/puzzles/crossword.ts';
import { dictionaryThemes, loadDictionary } from '../../data/dictionaries.ts';
import { Btn, Card, Field, LevelBadge, Select, useT } from '../kit.tsx';
import { CrosswordView } from '../puzzles.tsx';

export default function CrosswordPage() {
  const t = useT();
  const [lang, setLang] = useState<Lang>(t.lang);
  const [level, setLevel] = useState<Difficulty>(2);
  const [theme, setTheme] = useState<string>('');
  const [themes, setThemes] = useState<{ id: string; label: string; n: number }[]>([]);
  const [seed, setSeed] = useState(() => Math.random().toString(36).slice(2, 8));
  const [cw, setCw] = useState<Crossword | null>(null);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    void dictionaryThemes(lang).then(setThemes);
  }, [lang]);
  const gen = async () => {
    setErr('');
    const entries = await loadDictionary(lang);
    const c = generateCrossword(entries, lang, level, seed, theme || null);
    if (!c || !isStructurallyValid(c.validation)) {
      setCw(null);
      setErr(t('cw.failed'));
      return;
    }
    setCw(c);
    setShow(false);
  };
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('cw.title')}</h1>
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
          {cw && (
            <Btn aria-pressed={show} onClick={() => setShow((s) => !s)}>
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
          <CrosswordView cw={cw} showSolution={show} />
          <p className="mt-3 text-xs text-sub">✓ {t('cw.structural')}</p>
        </Card>
      )}
    </div>
  );
}
