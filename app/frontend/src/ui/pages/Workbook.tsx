import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, History, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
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
import { passwordLengths, type WsPasswordResult } from '../../engines/puzzles/wordsearch-password.ts';
import {
  DICT_VERSION,
  dictionaryThemes,
  dictVersionOf,
  loadDictionary,
  type DictVersion,
} from '../../data/dictionaries.ts';
import { runInWorker } from '../../workers/client.ts';
import { useSettings } from '../../settings/store.ts';
import { fontById } from '../../typography/fonts.ts';
import { translate } from '../../i18n/strings.ts';
import { PDF_ARABIC_FONTS, PDF_LATIN_FONTS, pdfFontSubstituted } from '../../pdf/fonts.ts';
import {
  CROSSWORD_LAYOUTS,
  MARGIN_RANGE,
  PRINT_DESIGN,
  SUDOKU_PER_PAGE,
  belowRules,
  clampMargin,
  contentBox,
  sudokuLayoutFits,
  wordSearchArrangement,
  type KeyLayout,
  type Orientation,
  type PrintDesign,
  type WorkbookOptions,
} from '../../pdf/layout.ts';
import type { WorkbookSection } from '../../pdf/workbook.ts';
import { Btn, Card, Field, IconBtn, NumInput, Select, Toggle, formatBytes, useT } from '../kit.tsx';
import { levelMeaning } from '../logicLevel.ts';
import { Alert, PageHeader } from '../parts.tsx';
import { SUDOKU_LEVELS } from './SudokuPage.tsx';
import {
  LANGUAGE_KINDS,
  LOGIC_KINDS,
  PRINTABLE_KINDS,
  generateLogic,
  sameAs,
  type PrintableKind as LogicKind,
  type PrintableLogic as LogicPuzzle,
} from '../../engines/logic/index.ts';
import { LOGIC_PER_PAGE, logicArrangement, logicDims } from '../../pdf/logic.ts';
import { newSectionDims } from '../../pdf/logic-y.ts';
import { keepPrintFonts } from '../../pdf/font-files.ts';
import { contextFor } from '../logic/open.ts';
import { GAP_PT, MIN_CELL_PT } from '../../pdf/layout.ts';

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
      /** 3.5.1 (FB-10, D-80): Hidden Password (new sections) or classic; absent in configurations saved before 3.5.1,
       * which therefore stay classic */
      mode?: 'password' | 'classic';
      /** exact password length; null/absent = automatic */
      pwlen?: number | null;
      /** print the password's dictionary clue under the puzzle (default yes) */
      clue?: boolean;
    }
  | {
      key: string;
      type: 'logic';
      kind: LogicKind;
      level: Difficulty | 'mixed';
      qty: number;
      perPage: number;
      /** cryptograms and anagrams (Release Y): the language of the puzzles; absent = the language of the page */
      lang?: Lang;
    };
type SectionType = SectionCfg['type'];

// Release G (D-69): spacing between puzzles, named templates and a history of built workbooks (LocalStorage, this
// device only). A history entry keeps the seed and settings, so "Rebuild" regenerates the same puzzles.
const SPACING = { compact: 8, standard: GAP_PT, wide: 24 } as const;
type Spacing = keyof typeof SPACING;
interface WorkbookConfig {
  sections: Omit<SectionCfg, 'key'>[];
  pageSize: 'A4' | 'Letter';
  orientation: Orientation;
  margin: number;
  gridLine: number;
  fontScale: number;
  pageNumbers: boolean;
  ids: boolean;
  answerKey: 'none' | 'appended' | 'separate';
  keyLayout: KeyLayout;
  cover: boolean;
  coverTitle: string;
  inkSaving: boolean;
  spacing: Spacing;
  /** page design; absent in a configuration stored before design 2 (H11) */
  design?: PrintDesign;
  /** the rules above logic puzzles (design 3) */
  rules?: boolean;
}
interface HistoryEntry {
  at: number;
  seed: string;
  config: WorkbookConfig;
  produced: number;
  requested: number;
  /** dictionary version of its crosswords and word searches (recorded since D-69; absent = 2.0) */
  dict?: DictVersion;
}
const TEMPLATES = 'algevia.workbook.templates';
const HISTORY = 'algevia.workbook.history';
const MAX_TEMPLATES = 20;
const MAX_HISTORY = 10;
function readList<T>(key: string): T[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}
function writeList(key: string, v: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // storage full or disabled: the workbook still builds, it is only not remembered
  }
}
const SECTION_TYPES: SectionType[] = ['sudoku', 'crossword', 'wordsearch', 'logic'];
/** Named on the page, so nobody looks for them in the list (brief §36). */
const SCREEN_ONLY = LOGIC_KINDS.filter((k) => !(PRINTABLE_KINDS as readonly string[]).includes(k));
/** A stored configuration is accepted only in the shape this version writes. */
function validConfig(c: unknown): c is WorkbookConfig {
  const x = c as WorkbookConfig;
  return (
    !!x &&
    Array.isArray(x.sections) &&
    x.sections.length > 0 &&
    x.sections.every(
      (sc) => SECTION_TYPES.includes(sc.type) && Number.isInteger(sc.qty) && sc.qty >= 1 && sc.qty <= 300,
    ) &&
    (x.pageSize === 'A4' || x.pageSize === 'Letter') &&
    typeof x.margin === 'number' &&
    x.spacing in SPACING
  );
}
/** Board size of a logic section's largest level, for the puzzles-per-page choices (cached; generation is fast). */
const dimsCache = new Map<string, { w: number; h: number }>();
function logicSectionDims(kind: LogicKind, level: Difficulty | 'mixed', lang: Lang) {
  if (kind === 'chess' || kind === 'cryptogram' || kind === 'anagram' || kind === 'arithcross')
    return newSectionDims(kind, level, lang);
  const lv = (level === 'mixed' ? 5 : level) as Difficulty;
  const k = `${kind}/${lv}`;
  let d = dimsCache.get(k);
  if (!d) {
    const p = generateLogic(kind, lv, 'layout') as LogicPuzzle | null;
    d = p ? logicDims(p) : { w: 10, h: 10 };
    dimsCache.set(k, d);
  }
  return d;
}

/** The language of a section's words, or null for puzzles without words. */
const langOf = (sec: SectionCfg): Lang | null =>
  sec.type === 'sudoku' ? null : sec.type === 'logic' && !LANGUAGE_KINDS.includes(sec.kind) ? null : (sec.lang ?? null);

let nextKey = 1;
function newSection(type: SectionType, lang: Lang): SectionCfg {
  const key = `s${nextKey++}`;
  if (type === 'sudoku') return { key, type, size: 9, level: 2, qty: 10, perPage: 4 };
  if (type === 'crossword') return { key, type, lang, level: 2, theme: '', qty: 5, perPage: 1 };
  if (type === 'logic') return { key, type, kind: 'futoshiki', level: 2, qty: 10, perPage: 2 };
  return {
    key,
    type,
    lang,
    size: 10,
    difficulty: 'easy',
    words: WS_WORDS[10].def,
    theme: '',
    qty: 5,
    perPage: 1,
    mode: 'password',
    pwlen: null,
    clue: true,
  };
}

type WsSection = Extract<SectionCfg, { type: 'wordsearch' }>;
/** Hidden Password options of a word-search section: only the measured supported lengths are offered (FB-10). */
function WsPasswordFields({ sec, onChange }: { sec: WsSection; onChange: (p: Partial<WsSection>) => void }) {
  const t = useT();
  const lengths = passwordLengths(sec.lang, sec.size, sec.difficulty, sec.theme || null);
  if (!lengths.length)
    return (
      <p className="max-w-md text-xs text-sub" role="status" data-testid="wb-ws-unsupported">
        {t('ws.pw.unsupported')}
      </p>
    );
  const len = sec.pwlen != null && lengths.includes(sec.pwlen) ? sec.pwlen : null;
  return (
    <>
      <Field label={t('ws.pw.lengthLabel')}>
        <Select
          value={len === null ? '' : String(len)}
          onChange={(e) => onChange({ pwlen: e.target.value ? Number(e.target.value) : null })}
          data-testid="wb-ws-pwlen"
        >
          <option value="">{t('ws.pw.auto')}</option>
          {lengths.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </Field>
      <label className="flex items-center gap-2 py-1.5 text-sm">
        <input
          type="checkbox"
          checked={sec.clue !== false}
          onChange={(e) => onChange({ clue: e.target.checked })}
          data-testid="wb-ws-clue"
        />
        {t('ws.pw.showClue')}
      </label>
    </>
  );
}

const TYPE_LABEL: Record<SectionType, string> = {
  sudoku: 'wb.title.sudoku',
  crossword: 'wb.title.crossword',
  wordsearch: 'wb.title.wordsearch',
  logic: 'nav.logic',
};
const sectionLabel = (t: ReturnType<typeof useT>, sec: SectionCfg) =>
  sec.type === 'logic' ? t(`logic.kind.${sec.kind}`) : t(TYPE_LABEL[sec.type]);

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
  // sections whose puzzles need more room than the choice "puzzles per page" gives them (Release Y)
  const [fewer, setFewer] = useState<{ name: string; n: number; m: number }[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [inkSaving, setInkSaving] = useState(false);
  const [spacing, setSpacing] = useState<Spacing>('standard');
  const [design, setDesign] = useState<PrintDesign>(PRINT_DESIGN);
  const [rules, setRules] = useState(true);
  const [templates, setTemplates] = useState(() =>
    readList<{ name: string; config: WorkbookConfig }>(TEMPLATES).filter(
      (x) => typeof x.name === 'string' && validConfig(x.config),
    ),
  );
  const [history, setHistory] = useState(() => readList<HistoryEntry>(HISTORY).filter((h) => validConfig(h.config)));
  const [templateName, setTemplateName] = useState('');
  const [lastSeed, setLastSeed] = useState('');
  const [pendingRebuild, setPendingRebuild] = useState<{ seed: string; dict: DictVersion } | null>(null);

  const config = (): WorkbookConfig => ({
    sections: sections.map((x) => {
      const rest: Partial<SectionCfg> = { ...x };
      delete rest.key;
      return rest as Omit<SectionCfg, 'key'>;
    }),
    pageSize,
    orientation,
    margin,
    gridLine,
    fontScale,
    pageNumbers,
    ids,
    answerKey,
    keyLayout,
    cover,
    coverTitle,
    inkSaving,
    spacing,
    design,
    rules,
  });
  /** `stored`: a workbook to rebuild keeps the design it was built with. A template is for new workbooks: the newest design,
   *  unless it asks for the classic one. */
  const apply = (c: WorkbookConfig, stored = false) => {
    setDesign(stored ? (c.design ?? 1) : c.design === 1 ? 1 : PRINT_DESIGN);
    setRules(c.rules ?? !stored);
    setSections(c.sections.map((x) => ({ ...x, key: `s${nextKey++}` }) as SectionCfg));
    setPageSize(c.pageSize);
    setOrientation(c.orientation);
    setMargin(clampMargin(c.margin));
    setGridLine(c.gridLine);
    setFontScale(c.fontScale);
    setPageNumbers(c.pageNumbers);
    setIds(c.ids);
    setAnswerKey(c.answerKey);
    setKeyLayout(c.keyLayout);
    setCover(c.cover);
    setCoverTitle(c.coverTitle);
    setInkSaving(c.inkSaving);
    setSpacing(c.spacing);
  };
  const saveTemplate = () => {
    const name = templateName.trim().slice(0, 60);
    if (!name) return;
    const next = [{ name, config: config() }, ...templates.filter((x) => x.name !== name)].slice(0, MAX_TEMPLATES);
    setTemplates(next);
    writeList(TEMPLATES, next);
    setTemplateName('');
  };
  const removeTemplate = (name: string) => {
    const next = templates.filter((x) => x.name !== name);
    setTemplates(next);
    writeList(TEMPLATES, next);
  };

  useEffect(() => {
    void Promise.all([dictionaryThemes('ar'), dictionaryThemes('en')]).then(([ar, en]) => setThemes({ ar, en }));
  }, []);
  // the chosen fonts are fetched now, so that this page can also print later without a connection (Release Y)
  const gridFont = PDF_LATIN_FONTS.includes(s.pdf.gridFont) ? s.pdf.gridFont : enFont;
  useEffect(() => void keepPrintFonts({ arabicFont: arFont, latinFont: enFont, gridFont }), [arFont, enFont, gridFont]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const geometry = useMemo(
    () => ({
      pageSize,
      orientation,
      marginMm: margin,
      titleSize: s.pdf.titleSize,
      pageNumbers,
      gridLine,
      gapPt: SPACING[spacing],
    }),
    [pageSize, orientation, margin, s.pdf.titleSize, pageNumbers, gridLine, spacing],
  );
  /** Puzzles-per-page choices that stay legible for a section on the current page geometry. */
  const layoutsFor = (sec: SectionCfg): number[] => {
    if (sec.type === 'sudoku') return SUDOKU_PER_PAGE.filter((n) => sudokuLayoutFits(sec.size, n, geometry).fits);
    if (sec.type === 'crossword') return [...CROSSWORD_LAYOUTS];
    if (sec.type === 'logic') {
      const d = logicSectionDims(sec.kind, sec.level, langOf(sec) ?? t.lang);
      const box = belowRules(contentBox(geometry), rules && design === 3 ? L(`logic.rules.${sec.kind}`) : '');
      return LOGIC_PER_PAGE.filter((n) => logicArrangement(n, box, d.w, d.h, geometry.gapPt, 12).unit >= MIN_CELL_PT);
    }
    const box = contentBox(geometry);
    const pw = sec.mode === 'password';
    const words = pw ? WS_WORDS[sec.size].max : sec.words;
    return WS_PER_PAGE.filter((n) => wordSearchArrangement(n, box, sec.size, words, s.pdf.clueSize, pw) !== null);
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

  // labels follow the puzzles' language when every section holds words of one language
  const pdfLang: Lang = (() => {
    const langs = new Set(sections.map(langOf));
    return langs.size === 1 && !langs.has(null) ? [...langs][0]! : t.lang;
  })();
  const L = (k: string) => translate(pdfLang, k);

  const build = async (given?: string, dictGiven?: DictVersion) => {
    const dict = dictGiven ?? DICT_VERSION;
    setErr('');
    setOut(null);
    setShort(null);
    setFewer([]);
    const seed = given ?? Math.random().toString(36).slice(2, 8);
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
      gridFont,
      inkSaving,
      gapPt: SPACING[spacing],
      design,
      rules,
      labels: {
        title: `Algevia — ${L(TYPE_LABEL[sections[0]?.type ?? 'sudoku'])}`,
        answers: `${design === 1 ? 'Algevia — ' : ''}${L('wb.title.answers')}`,
        across: L('cw.across'),
        down: L('cw.down'),
        page: L('common.page'),
        number: L('wb.no'),
        words: L('ws.words'),
        magic: L('wb.magicSum'),
        // Hidden Password: printed in each puzzle's own language (its reading direction is part of the instruction)
        password: {
          ar: { instructions: translate('ar', 'ws.pw.print'), clue: translate('ar', 'ws.pw.clue') },
          en: { instructions: translate('en', 'ws.pw.print'), clue: translate('en', 'ws.pw.clue') },
        },
      },
    };
    try {
      const { buildWorkbookPdf, logicPerPage } = await import('../../pdf/workbook.ts');
      const built: WorkbookSection[] = [];
      const less: typeof fewer = [];
      let produced = 0;
      let requested = 0;
      for (const [si, sec] of sections.entries()) {
        requested += sec.qty;
        const label = sec.type === 'logic' ? L(`logic.kind.${sec.kind}`) : L(TYPE_LABEL[sec.type]);
        const title = sections.length < 2 ? label : design === 1 ? `${label} (${si + 1})` : `${si + 1}. ${label}`;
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
          const entries = await loadDictionary(sec.lang, dict);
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
        } else if (sec.type === 'logic') {
          // the same seed scheme as the other sections; "mixed" cycles levels 1–5 evenly
          const ctx = await contextFor(sec.kind, { language: langOf(sec) ?? t.lang, dict });
          const list: LogicPuzzle[] = [];
          const seen = new Set<string>();
          for (let i = 0; list.length < sec.qty && i < sec.qty * 3; i++) {
            const lv = (sec.level === 'mixed' ? (i % 5) + 1 : sec.level) as Difficulty;
            const p = generateLogic(sec.kind, lv, `${seed}/${si}/${i}`, ctx) as LogicPuzzle | null;
            if (p && !seen.has(sameAs(p))) {
              seen.add(sameAs(p));
              list.push(p);
            }
            setBusy(t('practice.generating', { n: produced + list.length }));
            await new Promise((r) => setTimeout(r, 0));
          }
          produced += list.length;
          const n = logicPerPage(list, perPage, o);
          if (n < perPage) less.push({ name: title, n, m: perPage });
          built.push({ type: 'logic', title, perPage: n, puzzles: list });
        } else {
          const entries = await loadDictionary(sec.lang, dict);
          const list: WordSearch[] = [];
          const seen = new Set<string>();
          const pwMode = sec.mode === 'password';
          if (pwMode && !passwordLengths(sec.lang, sec.size, sec.difficulty, sec.theme || null).length)
            throw new Error(t('ws.pw.unsupported'));
          for (let i = 0; list.length < sec.qty && i < sec.qty * 3; i++) {
            if (pwMode) {
              // generated in the Web Worker, one puzzle at a time, so the page stays responsive
              const pwlen = sec.pwlen ?? null;
              const { result } = await runInWorker<WsPasswordResult>({
                type: 'wspassword',
                entries,
                options: {
                  language: sec.lang,
                  size: sec.size,
                  difficulty: sec.difficulty,
                  theme: sec.theme || null,
                  length:
                    pwlen !== null &&
                    passwordLengths(sec.lang, sec.size, sec.difficulty, sec.theme || null).includes(pwlen)
                      ? pwlen
                      : null,
                  seed: `${seed}/${si}/${i}`,
                },
              }).promise;
              const w = result.puzzle;
              if (w && w.password && !seen.has(w.fingerprint)) {
                seen.add(w.fingerprint);
                list.push(sec.clue === false ? { ...w, password: { ...w.password, clue: null } } : w);
              }
              setBusy(t('practice.generating', { n: produced + list.length }));
              continue;
            }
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
      setLastSeed(seed);
      const entry: HistoryEntry = { at: Date.now(), seed, config: config(), produced, requested, dict };
      const next = [entry, ...history.filter((h) => h.seed !== seed)].slice(0, MAX_HISTORY);
      setHistory(next);
      writeList(HISTORY, next);
      setShort(produced < requested ? { n: produced, req: requested } : null);
      setFewer(less);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(main));
    } catch (e) {
      setErr((e as Error).name === 'PdfFontError' ? t('pdf.fontOffline') : String((e as Error).message ?? e));
    } finally {
      setBusy('');
    }
  };
  // "Rebuild": the configuration is applied first; the build runs once that render has committed it
  useEffect(() => {
    if (!pendingRebuild) return;
    const { seed, dict } = pendingRebuild;
    const id = window.setTimeout(() => {
      setPendingRebuild(null);
      void build(seed, dict);
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRebuild]);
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
      <PageHeader route="workbook" title={t('nav.workbook')} intro={t('wb.scope')} />
      <Card title={t('wb.sections')}>
        <ol className="flex flex-col gap-3" data-testid="wb-sections">
          {sections.map((sec, i) => {
            const layouts = layoutsFor(sec);
            const per = perPageOf(sec);
            const label = sectionLabel(t, sec);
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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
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
                      <option value="logic">{t('nav.logic')}</option>
                    </Select>
                  </Field>
                  {sec.type === 'logic' && (
                    <Field label={t('wb.puzzleType')}>
                      <Select
                        value={sec.kind}
                        onChange={(e) => {
                          const kind = e.target.value as LogicKind;
                          const lang = LANGUAGE_KINDS.includes(kind) ? (sec.lang ?? t.lang) : undefined;
                          update(sec.key, { kind, lang });
                        }}
                        data-testid="wb-logic-kind"
                      >
                        {PRINTABLE_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {t(`logic.kind.${k}`)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  {langOf(sec) && (
                    <Field label={t('cw.language')}>
                      <Select
                        value={langOf(sec)!}
                        onChange={(e) => {
                          const lang = e.target.value as Lang;
                          update(sec.key, sec.type === 'logic' ? { lang } : { lang, theme: '' });
                        }}
                        data-testid="wb-language"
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
                    <Field label={t('ws.mode')}>
                      <Select
                        value={sec.mode ?? 'classic'}
                        onChange={(e) => update(sec.key, { mode: e.target.value as 'password' | 'classic' })}
                        data-testid="wb-ws-mode"
                      >
                        <option value="password">{t('ws.mode.passwordLong')}</option>
                        <option value="classic">{t('ws.mode.classic')}</option>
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
                          >
                            {sec.type === 'logic'
                              ? `L${l} · ${levelMeaning(t, sec.kind, l as Difficulty)}`
                              : `L${l} · ${t(`level.${l}`)}`}
                          </option>
                        ))}
                        {!(sec.type === 'sudoku' && sec.size === 4) && (
                          <option value="mixed">{t('common.mixed')}</option>
                        )}
                      </Select>
                    </Field>
                  )}
                  {(sec.type === 'crossword' || sec.type === 'wordsearch') && (
                    <Field label={t('cw.theme')}>
                      <Select value={sec.theme} onChange={(e) => update(sec.key, { theme: e.target.value })}>
                        <option value="">{t('cw.anyTheme')}</option>
                        {themes[sec.lang].map((th) => (
                          <option key={th.id} value={th.id}>{`${th.label} (${th.n})`}</option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  {sec.type === 'wordsearch' && sec.mode === 'password' && (
                    <WsPasswordFields sec={sec} onChange={(patch) => update(sec.key, patch)} />
                  )}
                  {sec.type === 'wordsearch' && sec.mode !== 'password' && (
                    <Field label={t('ws.wordCount')}>
                      <NumInput
                        min={3}
                        max={WS_WORDS[sec.size].max}
                        value={sec.words}
                        onValue={(words) => update(sec.key, { words })}
                        className="w-20 px-2 py-1.5"
                      />
                    </Field>
                  )}
                  <Field label={t('common.quantity')}>
                    <div className="flex gap-1">
                      <Select
                        value={QUANTITIES.includes(sec.qty) ? sec.qty : 'c'}
                        onChange={(e) => e.target.value !== 'c' && update(sec.key, { qty: Number(e.target.value) })}
                        aria-label={t('common.quantity')}
                        className="min-w-0 flex-1"
                      >
                        {QUANTITIES.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                        <option value="c">{t('common.custom')}</option>
                      </Select>
                      <NumInput
                        min={1}
                        max={300}
                        value={sec.qty}
                        onValue={(qty) => update(sec.key, { qty })}
                        aria-label={t('common.custom')}
                        className="w-14 shrink-0 px-2"
                        data-testid="wb-qty"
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
          {SECTION_TYPES.map((ty) => (
            <Btn
              key={ty}
              onClick={() => setSections((xs) => [...xs, newSection(ty, t.lang)])}
              data-testid={`wb-add-${ty}`}
            >
              <Plus size={14} /> {t(TYPE_LABEL[ty])}
            </Btn>
          ))}
        </div>
        <p className="mt-2 text-xs text-sub" data-testid="wb-screen-only">
          {t('wb.screenOnly', {
            list: SCREEN_ONLY.map((k) => t(`logic.kind.${k}`)).join(t.lang === 'ar' ? '، ' : ', '),
          })}
        </p>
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
              <NumInput
                min={MARGIN_RANGE.min}
                max={MARGIN_RANGE.max}
                step={MARGIN_RANGE.step}
                value={margin}
                onValue={(n) => setMargin(clampMargin(n))}
                className="w-20 px-2 py-1.5"
                aria-label={t('wb.margins')}
                data-testid="wb-margin"
              />
            </div>
          </Field>
          <Field label={t('wb.gridLine')}>
            <NumInput
              step={0.1}
              min={0.3}
              max={2}
              value={gridLine}
              onValue={setGridLine}
              className="min-w-0 px-2 py-1.5"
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
          <Toggle checked={inkSaving} onChange={setInkSaving} label={t('wb.inkSaving')} />
          <label className="flex items-center gap-2 text-sm">
            {t('wb.spacing')}
            <Select value={spacing} onChange={(e) => setSpacing(e.target.value as Spacing)} data-testid="wb-spacing">
              {(Object.keys(SPACING) as Spacing[]).map((k) => (
                <option key={k} value={k}>
                  {t(`wb.spacing.${k}`)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            {t('wb.design')}
            <Select
              value={design}
              onChange={(e) => setDesign(Number(e.target.value) as PrintDesign)}
              data-testid="wb-design"
            >
              <option value={3}>{t('wb.design.3')}</option>
              {design === 2 && <option value={2}>{t('wb.design.2')}</option>}
              <option value={1}>{t('wb.design.1')}</option>
            </Select>
          </label>
          {design === 3 && sections.some((x) => x.type === 'logic') && (
            <Toggle checked={rules} onChange={setRules} label={t('wb.rules')} />
          )}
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
          <Btn variant="primary" onClick={() => void build()} disabled={!!busy} data-testid="wb-build">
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
          <Alert tone="danger" className="mt-2">
            {err}
          </Alert>
        )}
      </Card>
      <Card title={t('wb.templates')}>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value.slice(0, 60))}
            onKeyDown={(e) => e.key === 'Enter' && saveTemplate()}
            placeholder={t('wb.templateName')}
            aria-label={t('wb.templateName')}
            className="focus-ring min-w-0 max-w-full rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
            data-testid="wb-template-name"
          />
          <Btn onClick={saveTemplate} disabled={!templateName.trim()} data-testid="wb-template-save">
            <Save size={14} /> {t('wb.saveTemplate')}
          </Btn>
        </div>
        {templates.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1 text-sm" data-testid="wb-templates">
            {templates.map((x) => (
              <li key={x.name} className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{x.name}</span>
                <span className="text-sub">
                  {x.config.sections.map((sc) => sectionLabel(t, { ...sc, key: '' } as SectionCfg)).join(' · ')}
                </span>
                <Btn variant="ghost" onClick={() => apply(x.config)}>
                  {t('wb.useTemplate')}
                </Btn>
                <IconBtn label={`${t('wb.remove')}: ${x.name}`} onClick={() => removeTemplate(x.name)}>
                  <Trash2 size={14} />
                </IconBtn>
              </li>
            ))}
          </ul>
        )}
        {history.length > 0 && (
          <>
            <h3 className="mt-3 flex items-center gap-1 text-sm font-semibold">
              <History size={14} /> {t('wb.history')}
            </h3>
            <ul className="mt-1 flex flex-col gap-1 text-sm" data-testid="wb-history">
              {history.map((h) => (
                <li key={`${h.at}-${h.seed}`} className="flex flex-wrap items-center gap-2">
                  <span className="text-sub">{new Date(h.at).toLocaleString(t.lang === 'ar' ? 'ar' : 'en')}</span>
                  <span>
                    {h.config.sections
                      .map((sc) => `${sectionLabel(t, { ...sc, key: '' } as SectionCfg)} ×${sc.qty}`)
                      .join(' · ')}
                  </span>
                  <code dir="ltr" className="text-xs text-sub">
                    {h.seed}
                  </code>
                  <Btn
                    variant="ghost"
                    disabled={!!busy}
                    onClick={() => {
                      apply(h.config, true);
                      setPendingRebuild({ seed: h.seed, dict: dictVersionOf(h.dict) ?? DICT_VERSION });
                    }}
                  >
                    <RotateCcw size={14} /> {t('wb.rebuild')}
                  </Btn>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-sub">{t('wb.historyNote')}</p>
          </>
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
          <p className="mb-2 text-xs text-sub" data-testid="wb-seed">
            {t('wb.seedNote')} <code dir="ltr">{lastSeed}</code>
          </p>
          {short && (
            <p className="mb-2 text-sm text-sub" role="status" data-testid="wb-shortfall">
              {t('wb.shortfall', short)}
            </p>
          )}
          {fewer.map((f) => (
            <p key={f.name} className="mb-2 text-sm text-sub" role="status" data-testid="wb-fewer">
              {t('wb.fewer', f)}
            </p>
          ))}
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
