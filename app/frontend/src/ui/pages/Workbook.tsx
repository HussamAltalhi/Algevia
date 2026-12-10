import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from 'lucide-react';
import type { Difficulty } from '../../core/types.ts';
import type { SudokuPuzzle, SudokuSize } from '../../engines/puzzles/sudoku.ts';
import { generateCrossword, isStructurallyValid, type Crossword, type Lang } from '../../engines/puzzles/crossword.ts';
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
import { runInWorker } from '../../workers/client.ts';
import { useSettings } from '../../settings/store.ts';
import { fontById } from '../../typography/fonts.ts';
import { translate } from '../../i18n/strings.ts';
import { PDF_ARABIC_FONTS, PDF_LATIN_FONTS, pdfFontSubstituted } from '../../pdf/fonts.ts';
import {
  CROSSWORD_LAYOUTS,
  MARGIN_RANGE,
  SUDOKU_PER_PAGE,
  clampMargin,
  contentBox,
  sudokuLayoutFits,
  wordSearchArrangement,
  type KeyLayout,
  type Orientation,
  type WorkbookOptions,
} from '../../pdf/layout.ts';
import type { WorkbookSection } from '../../pdf/workbook.ts';
import { Btn, Card, Field, IconBtn, Select, Toggle, formatBytes, useT } from '../kit.tsx';
import { SUDOKU_LEVELS } from './SudokuPage.tsx';

const QUANTITIES = [1, 5, 10, 25, 50, 100];
const WS_PER_PAGE = [1, 2, 3, 4, 6];

type SectionCfg =
  | { key: string; type: 'sudoku'; size: SudokuSize; level: Difficulty | 'mixed'; qty: number; perPage: number }
  | {
      key: string;
      type: 'crossword';
      lang: Lang;
      level: Difficulty | 'mixed';
      theme: string;
      qty: number;
      perPage: number;
    }
  | {
      key: string;
      type: 'wordsearch';
      lang: Lang;
      size: WsSize;
      difficulty: WsDifficulty;
      words: number;
      theme: string;
      qty: number;
      perPage: number;
    };
type SectionType = SectionCfg['type'];

let nextKey = 1;
function newSection(type: SectionType, lang: Lang): SectionCfg {
  const key = `s${nextKey++}`;
  if (type === 'sudoku') return { key, type, size: 9, level: 2, qty: 10, perPage: 4 };
  if (type === 'crossword') return { key, type, lang, level: 2, theme: '', qty: 5, perPage: 1 };
  return { key, type, lang, size: 12, difficulty: 'medium', words: WS_WORDS[12].def, theme: '', qty: 5, perPage: 1 };
}

const TYPE_LABEL: Record<SectionType, string> = {
  sudoku: 'wb.title.sudoku',
  crossword: 'wb.title.crossword',
  wordsearch: 'wb.title.wordsearch',
};

export default function Workbook() {
  const t = useT();
  const s = useSettings();
  const [sections, setSections] = useState<SectionCfg[]>(() => [newSection('sudoku', t.lang)]);
  const [pageSize, setPageSize] = useState<'A4' | 'Letter'>('A4');
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const [margin, setMargin] = useState(15);
  const [gridLine, setGridLine] = useState(0.6);
  const [fontScale, setFontScale] = useState(0.55);
  const [pageNumbers, setPageNumbers] = useState(true);
  const [ids, setIds] = useState(true);
  const [answerKey, setAnswerKey] = useState<'none' | 'appended' | 'separate'>('appended');
  const [keyLayout, setKeyLayout] = useState<KeyLayout>('compact');
  const [cover, setCover] = useState(false);
  const [coverTitle, setCoverTitle] = useState('');
  const [arFont, setArFont] = useState(
    PDF_ARABIC_FONTS.includes(s.pdf.arabicFont) ? s.pdf.arabicFont : 'noto-naskh-arabic',
  );
  const [enFont, setEnFont] = useState(PDF_LATIN_FONTS.includes(s.pdf.englishFont) ? s.pdf.englishFont : 'noto-sans');
  const [themes, setThemes] = useState<Record<Lang, { id: string; label: string; n: number }[]>>({ ar: [], en: [] });
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [out, setOut] = useState<{ main: Blob; key?: Blob; name: string } | null>(null);
  // fewer unique puzzles than requested: reported, never padded with duplicates (AUD-020)
  const [short, setShort] = useState<{ n: number; req: number } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([dictionaryThemes('ar'), dictionaryThemes('en')]).then(([ar, en]) => setThemes({ ar, en }));
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const geometry = useMemo(
    () => ({ pageSize, orientation, marginMm: margin, titleSize: s.pdf.titleSize, pageNumbers, gridLine }),
    [pageSize, orientation, margin, s.pdf.titleSize, pageNumbers, gridLine],
  );
  /** Puzzles-per-page choices that stay legible for a section on the current page geometry. */
  const layoutsFor = (sec: SectionCfg): number[] => {
    if (sec.type === 'sudoku') return SUDOKU_PER_PAGE.filter((n) => sudokuLayoutFits(sec.size, n, geometry).fits);
    if (sec.type === 'crossword') return [...CROSSWORD_LAYOUTS];
    const box = contentBox(geometry);
    return WS_PER_PAGE.filter((n) => wordSearchArrangement(n, box, sec.size, sec.words, s.pdf.clueSize) !== null);
  };
  const perPageOf = (sec: SectionCfg) => {
    const ls = layoutsFor(sec);
    return ls.includes(sec.perPage) ? sec.perPage : (ls.filter((n) => n <= sec.perPage).pop() ?? ls[0] ?? 1);
  };

  const update = (key: string, patch: Partial<SectionCfg>) =>
    setSections((xs) => xs.map((x) => (x.key === key ? ({ ...x, ...patch } as SectionCfg) : x)));
  const move = (i: number, d: -1 | 1) =>
    setSections((xs) => {
      const ys = [...xs];
      const j = i + d;
      if (j < 0 || j >= ys.length) return xs;
      [ys[i], ys[j]] = [ys[j], ys[i]];
      return ys;
    });

  // labels follow the puzzles' language when every section is a crossword/word search in one language
  const pdfLang: Lang = (() => {
    const langs = new Set(sections.map((x) => (x.type === 'sudoku' ? null : x.lang)));
    return langs.size === 1 && !langs.has(null) ? [...langs][0]! : t.lang;
  })();
  const L = (k: string) => translate(pdfLang, k);

  const build = async () => {
    setErr('');
    setOut(null);
    setShort(null);
    const seed = Math.random().toString(36).slice(2, 8);
    const o: WorkbookOptions = {
      pageSize,
      orientation,
      marginMm: margin,
      perPage: 1,
      gridLine,
      fontSize: fontScale,
      titleSize: s.pdf.titleSize,
      clueSize: s.pdf.clueSize,
      pageNumbers,
      showIds: ids,
      answerKey,
      keyLayout,
      language: pdfLang,
      arabicFont: arFont,
      latinFont: enFont,
      gridFont: PDF_LATIN_FONTS.includes(s.pdf.gridFont) ? s.pdf.gridFont : enFont,
      labels: {
        title: `Algevia — ${L(TYPE_LABEL[sections[0]?.type ?? 'sudoku'])}`,
        answers: `Algevia — ${L('wb.title.answers')}`,
        across: L('cw.across'),
        down: L('cw.down'),
        page: L('common.page'),
        number: L('wb.no'),
        words: L('ws.words'),
      },
    };
    try {
      const { buildWorkbookPdf } = await import('../../pdf/workbook.ts');
      const built: WorkbookSection[] = [];
      let produced = 0;
      let requested = 0;
      for (const [si, sec] of sections.entries()) {
        requested += sec.qty;
        const title = `${L(TYPE_LABEL[sec.type])}${sections.length > 1 ? ` (${si + 1})` : ''}`;
        const perPage = perPageOf(sec);
        if (sec.type === 'sudoku') {
          setBusy(t('practice.generating', { n: produced }));
          const job = runInWorker<{ puzzles: SudokuPuzzle[] }>(
            { type: 'sudoku', size: sec.size, difficulty: sec.level, quantity: sec.qty, seed: `${seed}/${si}` },
            (n) => setBusy(t('practice.generating', { n: produced + n })),
          );
          const { result } = await job.promise;
          produced += result.puzzles.length;
          built.push({ type: 'sudoku', title, perPage, puzzles: result.puzzles });
        } else if (sec.type === 'crossword') {
          const entries = await loadDictionary(sec.lang);
          const list: Crossword[] = [];
          for (let i = 0; list.length < sec.qty && i < sec.qty * 3; i++) {
            const lv = (sec.level === 'mixed' ? (i % 5) + 1 : sec.level) as Difficulty;
            const c = generateCrossword(entries, sec.lang, lv, `${seed}/${si}/${i}`, sec.theme || null);
            if (c && isStructurallyValid(c.validation)) list.push(c);
            setBusy(t('practice.generating', { n: produced + list.length }));
            await new Promise((r) => setTimeout(r, 0));
          }
          produced += list.length;
          built.push({ type: 'crossword', title, perPage, puzzles: list });
        } else {
          const entries = await loadDictionary(sec.lang);
          const list: WordSearch[] = [];
          const seen = new Set<string>();
          for (let i = 0; list.length < sec.qty && i < sec.qty * 3; i++) {
            const w = generateWordSearch(entries, {
              language: sec.lang,
              size: sec.size,
              difficulty: sec.difficulty,
              words: sec.words,
              theme: sec.theme || null,
              seed: `${seed}/${si}/${i}`,
            });
            if (w && !seen.has(w.fingerprint)) {
              seen.add(w.fingerprint);
              list.push(w);
            }
            setBusy(t('practice.generating', { n: produced + list.length }));
            await new Promise((r) => setTimeout(r, 0));
          }
          produced += list.length;
          built.push({ type: 'wordsearch', title, perPage, puzzles: list });
        }
      }
      if (!produced) throw new Error(t('wb.none'));
      const res = await buildWorkbookPdf(built, o, {
        cover: cover
          ? {
              title: coverTitle.trim() || `Algevia — ${L('wb.workbook')}`,
              subtitle: new Date().toLocaleDateString(pdfLang === 'ar' ? 'ar' : 'en'),
              contents: true,
              contentsLabel: L('wb.contents'),
            }
          : undefined,
        onProgress: (n) => setBusy(t('wb.building', { n })),
      });
      const main = new Blob([res.main as BlobPart], { type: 'application/pdf' });
      const key = res.key ? new Blob([res.key as BlobPart], { type: 'application/pdf' }) : undefined;
      const name = sections.length === 1 ? sections[0].type : 'workbook';
      setOut({ main, key, name });
      setShort(produced < requested ? { n: produced, req: requested } : null);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(main));
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    } finally {
      setBusy('');
    }
  };
  const save = (b: Blob, name: string) => {
    const u = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = u;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
  };
  const fname = (k: string) => fontById(k)?.family ?? k;
  const numInput = 'focus-ring w-20 rounded-md border border-control bg-surface px-2 py-1.5 text-sm';

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('wb.title')}</h1>
      <p className="text-sm text-sub">{t('wb.scope')}</p>
      <Card title={t('wb.sections')}>
        <ol className="flex flex-col gap-3" data-testid="wb-sections">
          {sections.map((sec, i) => {
            const layouts = layoutsFor(sec);
            const per = perPageOf(sec);
            const label = t(TYPE_LABEL[sec.type]);
            return (
              <li
                key={sec.key}
                className="rounded-lg border border-line p-3"
                data-testid="wb-section"
                aria-label={`${i + 1}. ${label}`}
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="font-semibold">
                    {i + 1}. {label}
                  </span>
                  <span className="ms-auto flex gap-1">
                    <IconBtn label={t('wb.moveUp')} onClick={() => move(i, -1)} disabled={i === 0}>
                      <ArrowUp size={14} />
                    </IconBtn>
                    <IconBtn label={t('wb.moveDown')} onClick={() => move(i, 1)} disabled={i === sections.length - 1}>
                      <ArrowDown size={14} />
                    </IconBtn>
                    <IconBtn
                      label={t('wb.remove')}
                      onClick={() => setSections((xs) => xs.filter((x) => x.key !== sec.key))}
                      disabled={sections.length === 1}
                    >
                      <Trash2 size={14} />
                    </IconBtn>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <Field label={t('wb.type')}>
                    <Select
                      value={sec.type}
                      onChange={(e) =>
                        setSections((xs) =>
                          xs.map((x) =>
                            x.key === sec.key
                              ? { ...newSection(e.target.value as SectionType, t.lang), key: x.key }
                              : x,
                          ),
                        )
                      }
                    >
                      <option value="sudoku">{t('nav.sudoku')}</option>
                      <option value="crossword">{t('nav.crosswords')}</option>
                      <option value="wordsearch">{t('nav.wordsearch')}</option>
                    </Select>
                  </Field>
                  {sec.type !== 'sudoku' && (
                    <Field label={t('cw.language')}>
                      <Select
                        value={sec.lang}
                        onChange={(e) => update(sec.key, { lang: e.target.value as Lang, theme: '' })}
                      >
                        <option value="ar">العربية</option>
                        <option value="en">English</option>
                      </Select>
                    </Field>
                  )}
                  {sec.type === 'sudoku' && (
                    <Field label={t('sudoku.size')}>
                      <Select
                        value={sec.size}
                        onChange={(e) => {
                          const v = Number(e.target.value) as SudokuSize;
                          const level =
                            sec.level !== 'mixed' && !SUDOKU_LEVELS[v].includes(sec.level)
                              ? SUDOKU_LEVELS[v][0]
                              : v === 4 && sec.level === 'mixed'
                                ? 1
                                : sec.level;
                          update(sec.key, { size: v, level });
                        }}
                      >
                        <option value={4}>4×4</option>
                        <option value={6}>6×6</option>
                        <option value={9}>9×9</option>
                      </Select>
                    </Field>
                  )}
                  {sec.type === 'wordsearch' && (
                    <Field label={t('ws.gridSize')}>
                      <Select
                        value={sec.size}
                        onChange={(e) => {
                          const v = Number(e.target.value) as WsSize;
                          update(sec.key, { size: v, words: Math.min(sec.words, WS_WORDS[v].max) });
                        }}
                      >
                        {WS_SIZES.map((n) => (
                          <option key={n} value={n}>{`${n}×${n}`}</option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  {sec.type === 'wordsearch' ? (
                    <Field label={t('common.difficulty')}>
                      <Select
                        value={sec.difficulty}
                        onChange={(e) => update(sec.key, { difficulty: e.target.value as WsDifficulty })}
                      >
                        {WS_DIFFICULTIES.map((d) => (
                          <option key={d} value={d}>
                            {t(`ws.diff.${d}`)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ) : (
                    <Field label={t('common.difficulty')}>
                      <Select
                        value={String(sec.level)}
                        onChange={(e) =>
                          update(sec.key, {
                            level: e.target.value === 'mixed' ? 'mixed' : (Number(e.target.value) as Difficulty),
                          })
                        }
                      >
                        {[1, 2, 3, 4, 5].map((l) => (
                          <option
                            key={l}
                            value={l}
                            disabled={sec.type === 'sudoku' && !SUDOKU_LEVELS[sec.size].includes(l as Difficulty)}
                          >{`L${l} · ${t(`level.${l}`)}`}</option>
                        ))}
                        {!(sec.type === 'sudoku' && sec.size === 4) && (
                          <option value="mixed">{t('common.mixed')}</option>
                        )}
                      </Select>
                    </Field>
                  )}
                  {sec.type !== 'sudoku' && (
                    <Field label={t('cw.theme')}>
                      <Select value={sec.theme} onChange={(e) => update(sec.key, { theme: e.target.value })}>
                        <option value="">{t('cw.anyTheme')}</option>
                        {themes[sec.lang].map((th) => (
                          <option key={th.id} value={th.id}>{`${th.label} (${th.n})`}</option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  {sec.type === 'wordsearch' && (
                    <Field label={t('ws.wordCount')}>
                      <input
                        type="number"
                        min={3}
                        max={WS_WORDS[sec.size].max}
                        value={sec.words}
                        onChange={(e) =>
                          update(sec.key, {
                            words: Math.max(3, Math.min(WS_WORDS[sec.size].max, Number(e.target.value) || 3)),
                          })
                        }
                        className={numInput}
                      />
                    </Field>
                  )}
                  <Field label={t('common.quantity')}>
                    <div className="flex gap-1">
                      <Select
                        value={QUANTITIES.includes(sec.qty) ? sec.qty : 'c'}
                        onChange={(e) => e.target.value !== 'c' && update(sec.key, { qty: Number(e.target.value) })}
                        aria-label={t('common.quantity')}
                      >
                        {QUANTITIES.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                        <option value="c">{t('common.custom')}</option>
                      </Select>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={sec.qty}
                        onChange={(e) =>
                          update(sec.key, { qty: Math.max(1, Math.min(300, Number(e.target.value) || 1)) })
                        }
                        aria-label={t('common.custom')}
                        className="focus-ring w-16 rounded-md border border-control bg-surface px-2 text-sm"
                      />
                    </div>
                  </Field>
                  <Field label={t('wb.perPage')}>
                    <Select
                      value={per}
                      onChange={(e) => update(sec.key, { perPage: Number(e.target.value) })}
                      data-testid="wb-per-page"
                    >
                      {layouts.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                {sec.type === 'crossword' && per === 2 && <p className="mt-2 text-xs text-sub">{t('wb.cwHalf')}</p>}
                {sec.type === 'sudoku' && <p className="mt-2 text-xs text-sub">{t('wb.layoutLimited')}</p>}
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['sudoku', 'crossword', 'wordsearch'] as const).map((ty) => (
            <Btn key={ty} onClick={() => setSections((xs) => [...xs, newSection(ty, t.lang)])}>
              <Plus size={14} /> {t(TYPE_LABEL[ty])}
            </Btn>
          ))}
        </div>
      </Card>
      <Card title={t('wb.printOptions')}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Field label={t('wb.pageSize')}>
            <Select value={pageSize} onChange={(e) => setPageSize(e.target.value as 'A4' | 'Letter')}>
              <option value="A4">A4</option>
              <option value="Letter">{t('wb.letter')}</option>
            </Select>
          </Field>
          <Field label={t('wb.orientation')}>
            <Select value={orientation} onChange={(e) => setOrientation(e.target.value as Orientation)}>
              <option value="portrait">{t('wb.portrait')}</option>
              <option value="landscape">{t('wb.landscape')}</option>
            </Select>
          </Field>
          <Field label={t('wb.margins')}>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={MARGIN_RANGE.min}
                max={MARGIN_RANGE.max}
                step={MARGIN_RANGE.step}
                value={margin}
                onChange={(e) => setMargin(clampMargin(Number(e.target.value)))}
                aria-label={t('wb.margins')}
                className="min-w-0 flex-1"
              />
              <input
                type="number"
                min={MARGIN_RANGE.min}
                max={MARGIN_RANGE.max}
                step={MARGIN_RANGE.step}
                value={margin}
                onChange={(e) => setMargin(clampMargin(Number(e.target.value)))}
                className={numInput}
                data-testid="wb-margin"
              />
            </div>
          </Field>
          <Field label={t('wb.gridLine')}>
            <input
              type="number"
              step={0.1}
              min={0.3}
              max={2}
              value={gridLine}
              onChange={(e) => setGridLine(Math.max(0.3, Math.min(2, Number(e.target.value))))}
              className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
            />
          </Field>
          <Field label={t('wb.fontSize')}>
            <input
              type="range"
              min={0.4}
              max={0.7}
              step={0.05}
              value={fontScale}
              onChange={(e) => setFontScale(Number(e.target.value))}
            />
          </Field>
          <Field label={t('typo.pdfArabic')}>
            <Select value={arFont} onChange={(e) => setArFont(e.target.value)}>
              {PDF_ARABIC_FONTS.map((f) => (
                <option key={f} value={f}>
                  {fname(f)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('typo.pdfEnglish')}>
            <Select value={enFont} onChange={(e) => setEnFont(e.target.value)}>
              {PDF_LATIN_FONTS.map((f) => (
                <option key={f} value={f}>
                  {fname(f)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('wb.answerKey')}>
            <Select
              value={answerKey}
              onChange={(e) => setAnswerKey(e.target.value as 'none' | 'appended' | 'separate')}
              data-testid="wb-answer-key"
            >
              <option value="none">{t('common.no')}</option>
              <option value="appended">{t('wb.answerKey')}</option>
              <option value="separate">{t('wb.answerKeySeparate')}</option>
            </Select>
          </Field>
          <Field label={t('wb.keyLayout')}>
            <Select
              value={keyLayout}
              onChange={(e) => setKeyLayout(e.target.value as KeyLayout)}
              disabled={answerKey === 'none'}
              data-testid="wb-key-layout"
            >
              <option value="compact">{t('wb.key.compact')}</option>
              <option value="standard">{t('wb.key.standard')}</option>
              <option value="full">{t('wb.key.full')}</option>
            </Select>
          </Field>
        </div>
        <p className="mt-2 text-xs text-sub" data-testid="wb-margin-note">
          {t('wb.marginNote')}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Toggle checked={pageNumbers} onChange={setPageNumbers} label={t('wb.pageNumbers')} />
          <Toggle checked={ids} onChange={setIds} label={t('wb.ids')} />
          <Toggle checked={cover} onChange={setCover} label={t('wb.cover')} />
          {cover && (
            <input
              value={coverTitle}
              onChange={(e) => setCoverTitle(e.target.value.slice(0, 80))}
              placeholder={t('wb.coverTitle')}
              aria-label={t('wb.coverTitle')}
              className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
            />
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Btn variant="primary" onClick={() => void build()} disabled={!!busy}>
            {t('wb.build')}
          </Btn>
          {busy && (
            <span className="text-sm text-sub" role="status">
              {busy}
            </span>
          )}
        </div>
        {pdfFontSubstituted(arFont) && (
          <p className="mt-1 text-xs text-sub" data-testid="pdf-ink-note">
            {t('pdf.inkNote')}
          </p>
        )}
        {err && (
          <p className="mt-2 text-sm text-red-600" role="alert">
            {err}
          </p>
        )}
      </Card>
      {out && (
        <Card
          title={t('wb.ready', { size: formatBytes(out.main.size) })}
          actions={
            <div className="flex gap-2">
              <Btn onClick={() => save(out.main, `algevia-${out.name}-${Date.now()}.pdf`)}>
                <Download size={14} /> PDF
              </Btn>
              {out.key && (
                <Btn onClick={() => save(out.key!, `algevia-${out.name}-answers-${Date.now()}.pdf`)}>
                  <Download size={14} /> {t('wb.title.answers')}
                </Btn>
              )}
            </div>
          }
        >
          {short && (
            <p className="mb-2 text-sm text-sub" role="status" data-testid="wb-shortfall">
              {t('wb.shortfall', short)}
            </p>
          )}
          {preview && (
            <iframe
              title={t('wb.preview')}
              src={preview}
              className="h-[75vh] w-full rounded border border-line bg-white"
              data-testid="pdf-preview"
            />
          )}
        </Card>
      )}
    </div>
  );
}
