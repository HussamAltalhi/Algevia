// Lightweight settings in LocalStorage (namespaced + versioned). Large data is never stored here;
// batches are exported/imported as JSON files instead.
import { useSyncExternalStore } from 'react';
import type { Lang } from '../i18n/strings.ts';
import { fontById } from '../typography/fonts.ts';

export const STORAGE_PREFIX = 'algevia:v2:';
const KEY = STORAGE_PREFIX + 'settings';
const FAV_KEY = STORAGE_PREFIX + 'favorites';
const RECENT_KEY = STORAGE_PREFIX + 'recent';
export const SETTINGS_VERSION = 1;

export interface TypoBlock {
  family: string;
  size: number;
  weight: number;
  lineHeight: number;
}
export interface Settings {
  version: number;
  language: Lang;
  theme: 'light' | 'dark' | 'system';
  density: 'compact' | 'comfortable' | 'expanded';
  uiScale: number;
  defaultQuantity: number;
  defaultLevel: number | 'mixed';
  answersVisible: boolean;
  solutionsVisible: boolean;
  shortcuts: boolean;
  arabic: TypoBlock;
  english: TypoBlock;
  code: TypoBlock & { ligatures: boolean };
  math: { scale: number; matrixStretch: number; spacing: number; align: 'start' | 'center' };
  pdf: { arabicFont: string; englishFont: string; gridFont: string; clueSize: number; titleSize: number };
}

export const DEFAULTS: Settings = {
  version: SETTINGS_VERSION,
  language: 'ar',
  theme: 'system',
  density: 'compact',
  uiScale: 100,
  defaultQuantity: 50,
  defaultLevel: 3,
  answersVisible: false,
  solutionsVisible: false,
  shortcuts: true,
  arabic: { family: 'noto-sans-arabic', size: 16, weight: 400, lineHeight: 1.7 },
  english: { family: 'inter', size: 16, weight: 400, lineHeight: 1.55 },
  code: { family: 'jetbrains-mono', size: 14, weight: 400, lineHeight: 1.5, ligatures: false },
  math: { scale: 1.1, matrixStretch: 1.2, spacing: 0.5, align: 'start' },
  pdf: {
    arabicFont: 'noto-naskh-arabic',
    englishFont: 'noto-sans',
    gridFont: 'noto-sans',
    clueSize: 10,
    titleSize: 16,
  },
};

const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : d;
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T =>
  typeof v === 'string' && (opts as readonly string[]).includes(v) ? (v as T) : d;
const font = (v: unknown, script: 'arabic' | 'latin' | 'mono', d: string) => {
  const f = typeof v === 'string' ? fontById(v) : undefined;
  return f && f.script === script ? f.id : d;
};
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function typo(v: unknown, d: TypoBlock, script: 'arabic' | 'latin' | 'mono'): TypoBlock {
  const o = isObj(v) ? v : {};
  const family = font(o.family, script, d.family);
  const weights = fontById(family)?.weights ?? [400];
  const weight =
    typeof o.weight === 'number' && weights.includes(o.weight)
      ? o.weight
      : weights.includes(d.weight)
        ? d.weight
        : weights[0];
  return { family, size: num(o.size, 10, 40, d.size), weight, lineHeight: num(o.lineHeight, 1, 3, d.lineHeight) };
}

/** Validate untrusted settings (storage or import). Unknown keys are dropped; invalid values fall back to defaults. */
export function sanitizeSettings(raw: unknown): Settings {
  const o = isObj(raw) ? raw : {};
  const D = DEFAULTS;
  const code = isObj(o.code) ? o.code : {};
  const math = isObj(o.math) ? o.math : {};
  const pdf = isObj(o.pdf) ? o.pdf : {};
  return {
    version: SETTINGS_VERSION,
    language: oneOf(o.language, ['ar', 'en'] as const, D.language),
    theme: oneOf(o.theme, ['light', 'dark', 'system'] as const, D.theme),
    density: oneOf(o.density, ['compact', 'comfortable', 'expanded'] as const, D.density),
    uiScale: num(o.uiScale, 75, 150, D.uiScale),
    defaultQuantity: Math.round(num(o.defaultQuantity, 1, 5000, D.defaultQuantity)),
    defaultLevel: o.defaultLevel === 'mixed' ? 'mixed' : Math.round(num(o.defaultLevel, 1, 5, 3)),
    answersVisible: typeof o.answersVisible === 'boolean' ? o.answersVisible : D.answersVisible,
    solutionsVisible: typeof o.solutionsVisible === 'boolean' ? o.solutionsVisible : D.solutionsVisible,
    shortcuts: typeof o.shortcuts === 'boolean' ? o.shortcuts : D.shortcuts,
    arabic: typo(o.arabic, D.arabic, 'arabic'),
    english: typo(o.english, D.english, 'latin'),
    code: {
      ...typo(code, D.code, 'mono'),
      ligatures: typeof code.ligatures === 'boolean' ? code.ligatures : D.code.ligatures,
    },
    math: {
      scale: num(math.scale, 0.7, 2, D.math.scale),
      matrixStretch: num(math.matrixStretch, 1, 2, D.math.matrixStretch),
      spacing: num(math.spacing, 0, 2, D.math.spacing),
      align: oneOf(math.align, ['start', 'center'] as const, D.math.align),
    },
    pdf: {
      arabicFont: font(pdf.arabicFont, 'arabic', D.pdf.arabicFont),
      englishFont: font(pdf.englishFont, 'latin', D.pdf.englishFont),
      gridFont: font(pdf.gridFont, 'latin', D.pdf.gridFont),
      clueSize: num(pdf.clueSize, 7, 16, D.pdf.clueSize),
      titleSize: num(pdf.titleSize, 10, 28, D.pdf.titleSize),
    },
  };
}

function safeGet(key: string): unknown {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}
function safeSet(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage unavailable or full: settings stay in memory */
  }
}

let current: Settings = sanitizeSettings(safeGet(KEY));
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const getSettings = () => current;
export function setSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  const p = typeof patch === 'function' ? patch(current) : patch;
  current = sanitizeSettings({ ...current, ...p });
  safeSet(KEY, current);
  emit();
}
export function resetSettings(part?: keyof Settings) {
  if (!part)
    current = { ...DEFAULTS, language: current.language }; // AUD-025: the interface language is kept
  else current = sanitizeSettings({ ...current, [part]: DEFAULTS[part] });
  safeSet(KEY, current);
  emit();
}
/** Change notifications for code outside React (the optional cloud sync of O-09 / CL-004). */
export function subscribeSettings(f: () => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}
export function useSettings(): Settings {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => current,
  );
}

// ---------------------------------------------------------------- favorites (exercise ids only) and recent categories
export interface FavRef {
  id: string;
  category: string;
  kind: 'math';
  /** For on-demand (non-corpus) exercises: generation seed and level allow exact regeneration. */
  seed?: string;
  difficulty?: number;
}
let favs: FavRef[] = sanitizeFavs(safeGet(FAV_KEY));
const favSubs = new Set<() => void>();
function sanitizeFavs(v: unknown): FavRef[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(
      (x): x is FavRef =>
        isObj(x) && typeof x.id === 'string' && /^[A-Z0-9-]{4,40}$/.test(x.id) && typeof x.category === 'string',
    )
    .slice(0, 2000)
    .map((x) => ({
      id: x.id,
      category: x.category,
      kind: 'math' as const,
      ...(typeof x.seed === 'string' && x.seed.length < 300 ? { seed: x.seed } : {}),
      ...(typeof x.difficulty === 'number' && x.difficulty >= 1 && x.difficulty <= 5
        ? { difficulty: x.difficulty }
        : {}),
    }));
}
export function toggleFavorite(ref: FavRef) {
  favs = favs.some((f) => f.id === ref.id) ? favs.filter((f) => f.id !== ref.id) : [...favs, ref];
  safeSet(FAV_KEY, favs);
  favSubs.forEach((f) => f());
}
export const getFavorites = (): FavRef[] => favs;
export function subscribeFavorites(f: () => void): () => void {
  favSubs.add(f);
  return () => favSubs.delete(f);
}
/**
 * Re-reads favourites and settings from LocalStorage (another tab of this browser changed them). Used by the optional
 * cloud sync so a tab never writes back a stale list; the default build never calls it.
 */
export function reloadPersonalFromStorage() {
  const s = sanitizeSettings(safeGet(KEY));
  if (JSON.stringify(s) !== JSON.stringify(current)) {
    current = s;
    emit();
  }
  const f = sanitizeFavs(safeGet(FAV_KEY));
  if (JSON.stringify(f) !== JSON.stringify(favs)) {
    favs = f;
    favSubs.forEach((x) => x());
  }
}
export function useFavorites(): FavRef[] {
  return useSyncExternalStore(
    (f) => {
      favSubs.add(f);
      return () => favSubs.delete(f);
    },
    () => favs,
  );
}
export function setFavorites(list: unknown) {
  favs = sanitizeFavs(list);
  safeSet(FAV_KEY, favs);
  favSubs.forEach((f) => f());
}
export function pushRecent(cat: string) {
  const r = (safeGet(RECENT_KEY) as string[] | null)?.filter((x) => typeof x === 'string' && x !== cat) ?? [];
  safeSet(RECENT_KEY, [cat, ...r].slice(0, 6));
}
export const getRecent = (): string[] =>
  ((safeGet(RECENT_KEY) as string[] | null) ?? []).filter((x) => typeof x === 'string').slice(0, 6);
