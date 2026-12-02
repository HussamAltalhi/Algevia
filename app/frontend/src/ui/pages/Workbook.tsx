import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { Difficulty } from '../../core/types.ts';
import type { SudokuPuzzle, SudokuSize } from '../../engines/puzzles/sudoku.ts';
import { generateCrossword, isStructurallyValid, type Crossword, type Lang } from '../../engines/puzzles/crossword.ts';
import { loadDictionary } from '../../data/dictionaries.ts';
import { runInWorker } from '../../workers/client.ts';
import { useSettings } from '../../settings/store.ts';
import { fontById } from '../../typography/fonts.ts';
import { PDF_ARABIC_FONTS, PDF_LATIN_FONTS, pdfFontSubstituted } from '../../pdf/fonts.ts';
import { CROSSWORD_LAYOUTS, sudokuLayoutFits, type WorkbookOptions } from '../../pdf/layout.ts';
import { Btn, Card, Field, Select, Toggle, formatBytes, useT } from '../kit.tsx';
import { SUDOKU_LEVELS } from './SudokuPage.tsx';

const QUANTITIES = [1, 5, 10, 25, 50, 100];

export default function Workbook() {
  const t = useT();
  const s = useSettings();
  const [type, setType] = useState<'sudoku' | 'crossword'>('sudoku');
  const [size, setSize] = useState<SudokuSize>(9);
  const [lang, setLang] = useState<Lang>(t.lang);
  const [level, setLevel] = useState<Difficulty | 'mixed'>(2);
  const [qty, setQty] = useState(10);
  const [perPage, setPerPage] = useState<1 | 2 | 4 | 6>(4);
  const [pageSize, setPageSize] = useState<'A4' | 'Letter'>('A4');
  const [margin, setMargin] = useState(15);
  const [gridLine, setGridLine] = useState(0.6);
  const [fontScale, setFontScale] = useState(0.55);
  const [pageNumbers, setPageNumbers] = useState(true);
  const [ids, setIds] = useState(true);
  const [answerKey, setAnswerKey] = useState<'none' | 'appended' | 'separate'>('appended');
  const [arFont, setArFont] = useState(
    PDF_ARABIC_FONTS.includes(s.pdf.arabicFont) ? s.pdf.arabicFont : 'noto-naskh-arabic',
  );
  const [enFont, setEnFont] = useState(PDF_LATIN_FONTS.includes(s.pdf.englishFont) ? s.pdf.englishFont : 'noto-sans');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [out, setOut] = useState<{ main: Blob; key?: Blob } | null>(null);
  // fewer unique puzzles than requested: reported, never padded with duplicates (AUD-020)
  const [short, setShort] = useState<{ n: number; req: number } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const layouts = useMemo(
    () =>
      ([1, 2, 4, 6] as const).filter((n) =>
        type === 'crossword'
          ? (CROSSWORD_LAYOUTS as readonly number[]).includes(n)
          : sudokuLayoutFits(size, n, { pageSize, marginMm: margin }).fits,
      ),
    [type, size, pageSize, margin],
  );
  // the chosen layout, or the largest one that fits when the chosen one does not fit the current size/page/margin
  const per = layouts.includes(perPage) ? perPage : (layouts[layouts.length - 1] ?? 1);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const build = async () => {
    setErr('');
    setOut(null);
    setShort(null);
    const L = (level === 'mixed' ? 'mixed' : level) as Difficulty | 'mixed';
    const seed = Math.random().toString(36).slice(2, 8);
    const pdfLang = type === 'crossword' ? lang : t.lang;
    const label = (k: string) =>
      pdfLang === t.lang
        ? t(k)
        : k === 'wb.title.sudoku'
          ? pdfLang === 'ar'
            ? 'سودوكو'
            : 'Sudoku'
          : k === 'wb.title.crossword'
            ? pdfLang === 'ar'
              ? 'كلمات متقاطعة'
              : 'Crossword'
            : k === 'wb.title.answers'
              ? pdfLang === 'ar'
                ? 'مفتاح الحل'
                : 'Answer key'
              : k === 'cw.across'
                ? pdfLang === 'ar'
                  ? 'أفقي'
                  : 'Across'
                : k === 'cw.down'
                  ? pdfLang === 'ar'
                    ? 'عمودي'
                    : 'Down'
                  : pdfLang === 'ar'
                    ? 'الصفحة'
                    : 'Page';
    const o: WorkbookOptions = {
      pageSize,
      marginMm: margin,
      perPage: per,
      gridLine,
      fontSize: fontScale,
      titleSize: s.pdf.titleSize,
      clueSize: s.pdf.clueSize,
      pageNumbers,
      showIds: ids,
      answerKey,
      language: pdfLang,
      arabicFont: arFont,
      latinFont: enFont,
      gridFont: PDF_LATIN_FONTS.includes(s.pdf.gridFont) ? s.pdf.gridFont : enFont,
      labels: {
        title: `Algevia — ${label(type === 'sudoku' ? 'wb.title.sudoku' : 'wb.title.crossword')}`,
        answers: `Algevia — ${label('wb.title.answers')}`,
        across: label('cw.across'),
        down: label('cw.down'),
        page: label('common.page'),
      },
    };
    try {
      const { buildSudokuPdf, buildCrosswordPdf } = await import('../../pdf/workbook.ts');
      let res: { main: Uint8Array; key?: Uint8Array };
      let produced: number;
      if (type === 'sudoku') {
        setBusy(t('practice.generating', { n: 0 }));
        const job = runInWorker<{ puzzles: SudokuPuzzle[] }>(
          { type: 'sudoku', size, difficulty: L, quantity: qty, seed },
          (n) => setBusy(t('practice.generating', { n })),
        );
        const { result } = await job.promise;
        produced = result.puzzles.length;
        if (!produced) throw new Error(t('wb.none'));
        res = await buildSudokuPdf(result.puzzles, o, (n) => setBusy(t('wb.building', { n })));
      } else {
        const entries = await loadDictionary(lang);
        const list: Crossword[] = [];
        for (let i = 0; list.length < qty && i < qty * 3; i++) {
          const lv = (L === 'mixed' ? (i % 5) + 1 : L) as Difficulty;
          const c = generateCrossword(entries, lang, lv, `${seed}/${i}`);
          if (c && isStructurallyValid(c.validation)) list.push(c);
          setBusy(t('practice.generating', { n: list.length }));
          await new Promise((r) => setTimeout(r, 0));
        }
        produced = list.length;
        if (!produced) throw new Error(t('wb.none'));
        res = await buildCrosswordPdf(list, o, (n) => setBusy(t('wb.building', { n })));
      }
      const main = new Blob([res.main as BlobPart], { type: 'application/pdf' });
      const key = res.key ? new Blob([res.key as BlobPart], { type: 'application/pdf' }) : undefined;
      setOut({ main, key });
      setShort(produced < qty ? { n: produced, req: qty } : null);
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

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('wb.title')}</h1>
      <p className="text-sm text-sub">{t('wb.scope')}</p>
      <Card>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Field label={t('wb.type')}>
            <Select value={type} onChange={(e) => setType(e.target.value as 'sudoku' | 'crossword')}>
              <option value="sudoku">{t('nav.sudoku')}</option>
              <option value="crossword">{t('nav.crosswords')}</option>
            </Select>
          </Field>
          {type === 'sudoku' ? (
            <Field label={t('sudoku.size')}>
              <Select
                value={size}
                onChange={(e) => {
                  const v = Number(e.target.value) as SudokuSize;
                  setSize(v);
                  if (v === 4 && level !== 'mixed' && level > 2) setLevel(2);
                }}
              >
                <option value={4}>4×4</option>
                <option value={6}>6×6</option>
                <option value={9}>9×9</option>
              </Select>
            </Field>
          ) : (
            <Field label={t('cw.language')}>
              <Select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </Select>
            </Field>
          )}
          <Field label={t('common.difficulty')}>
            <Select
              value={String(level)}
              onChange={(e) => setLevel(e.target.value === 'mixed' ? 'mixed' : (Number(e.target.value) as Difficulty))}
            >
              {[1, 2, 3, 4, 5].map((l) => (
                <option
                  key={l}
                  value={l}
                  disabled={type === 'sudoku' && !SUDOKU_LEVELS[size].includes(l as Difficulty)}
                >{`L${l} · ${t(`level.${l}`)}`}</option>
              ))}
              {!(type === 'sudoku' && size === 4) && <option value="mixed">{t('common.mixed')}</option>}
            </Select>
          </Field>
          <Field label={t('common.quantity')}>
            <div className="flex gap-1">
              <Select
                value={QUANTITIES.includes(qty) ? qty : 'c'}
                onChange={(e) => e.target.value !== 'c' && setQty(Number(e.target.value))}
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
                value={qty}
                onChange={(e) => setQty(Math.max(1, Math.min(300, Number(e.target.value))))}
                aria-label={t('common.custom')}
                className="focus-ring w-16 rounded-md border border-control bg-surface px-2 text-sm"
              />
            </div>
          </Field>
          <Field label={t('wb.perPage')}>
            <Select value={per} onChange={(e) => setPerPage(Number(e.target.value) as 1 | 2 | 4 | 6)}>
              {layouts.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('wb.pageSize')}>
            <Select value={pageSize} onChange={(e) => setPageSize(e.target.value as 'A4' | 'Letter')}>
              <option value="A4">A4</option>
              <option value="Letter">{t('wb.letter')}</option>
            </Select>
          </Field>
          <Field label={t('wb.margins')}>
            <input
              type="number"
              min={5}
              max={30}
              value={margin}
              onChange={(e) => setMargin(Math.max(5, Math.min(30, Number(e.target.value))))}
              className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
            />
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
            >
              <option value="none">{t('common.no')}</option>
              <option value="appended">{t('wb.answerKey')}</option>
              <option value="separate">{t('wb.answerKeySeparate')}</option>
            </Select>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Toggle checked={pageNumbers} onChange={setPageNumbers} label={t('wb.pageNumbers')} />
          <Toggle checked={ids} onChange={setIds} label={t('wb.ids')} />
          <Btn variant="primary" onClick={() => void build()} disabled={!!busy}>
            {t('wb.build')}
          </Btn>
          {busy && (
            <span className="text-sm text-sub" role="status">
              {busy}
            </span>
          )}
        </div>
        <p className="mt-2 text-xs text-sub">{t('wb.layoutLimited')}</p>
        {pdfFontSubstituted(arFont) && (
          <p className="mt-1 text-xs text-sub" data-testid="pdf-ink-note">
            {t('pdf.inkNote')}
          </p>
        )}
        {type === 'crossword' && per === 2 && <p className="mt-1 text-xs text-sub">{t('wb.cwHalf')}</p>}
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
              <Btn onClick={() => save(out.main, `algevia-${type}-${Date.now()}.pdf`)}>
                <Download size={14} /> PDF
              </Btn>
              {out.key && (
                <Btn onClick={() => save(out.key!, `algevia-${type}-answers-${Date.now()}.pdf`)}>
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
