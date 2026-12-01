// Font registry. All fonts are self-hosted from Fontsource npm packages (SIL OFL 1.1, verified in
// reports/font-license-report.md). Nothing is fetched from a font CDN. Each font/subset/weight is a separate
// lazily-imported CSS module, so only the selected faces are ever downloaded.

export type Script = 'arabic' | 'latin' | 'mono';
export interface FontDef {
  id: string;
  family: string; // CSS family name as declared by Fontsource
  script: Script;
  pkg: string;
  weights: number[];
  style?: 'serif' | 'sans';
  ligatures?: boolean;
  required?: boolean;
  fallback: string;
}

const AR_FALLBACK = "'Noto Sans Arabic', 'Segoe UI', Tahoma, sans-serif";
const EN_FALLBACK = "system-ui, 'Segoe UI', Roboto, Arial, sans-serif";
const MONO_FALLBACK = "ui-monospace, Consolas, 'Courier New', monospace";

export const FONTS: FontDef[] = [
  // --- explicitly required Arabic fonts (owner decision, V2 §30)
  {
    id: 'aref-ruqaa',
    family: 'Aref Ruqaa',
    script: 'arabic',
    pkg: '@fontsource/aref-ruqaa',
    weights: [400, 700],
    required: true,
    fallback: AR_FALLBACK,
  },
  {
    id: 'aref-ruqaa-ink',
    family: 'Aref Ruqaa Ink',
    script: 'arabic',
    pkg: '@fontsource/aref-ruqaa-ink',
    weights: [400, 700],
    required: true,
    fallback: AR_FALLBACK,
  },
  {
    id: 'baloo-bhaijaan-2',
    family: 'Baloo Bhaijaan 2',
    script: 'arabic',
    pkg: '@fontsource/baloo-bhaijaan-2',
    weights: [400, 500, 600, 700, 800],
    required: true,
    fallback: AR_FALLBACK,
  },
  // --- additional Arabic fonts
  {
    id: 'noto-sans-arabic',
    family: 'Noto Sans Arabic',
    script: 'arabic',
    pkg: '@fontsource/noto-sans-arabic',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'noto-naskh-arabic',
    family: 'Noto Naskh Arabic',
    script: 'arabic',
    pkg: '@fontsource/noto-naskh-arabic',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'ibm-plex-sans-arabic',
    family: 'IBM Plex Sans Arabic',
    script: 'arabic',
    pkg: '@fontsource/ibm-plex-sans-arabic',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'cairo',
    family: 'Cairo',
    script: 'arabic',
    pkg: '@fontsource/cairo',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'tajawal',
    family: 'Tajawal',
    script: 'arabic',
    pkg: '@fontsource/tajawal',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'amiri',
    family: 'Amiri',
    script: 'arabic',
    pkg: '@fontsource/amiri',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'almarai',
    family: 'Almarai',
    script: 'arabic',
    pkg: '@fontsource/almarai',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'readex-pro',
    family: 'Readex Pro',
    script: 'arabic',
    pkg: '@fontsource/readex-pro',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'vazirmatn',
    family: 'Vazirmatn',
    script: 'arabic',
    pkg: '@fontsource/vazirmatn',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'noto-kufi-arabic',
    family: 'Noto Kufi Arabic',
    script: 'arabic',
    pkg: '@fontsource/noto-kufi-arabic',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'lateef',
    family: 'Lateef',
    script: 'arabic',
    pkg: '@fontsource/lateef',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  {
    id: 'scheherazade-new',
    family: 'Scheherazade New',
    script: 'arabic',
    pkg: '@fontsource/scheherazade-new',
    weights: [400, 700],
    fallback: AR_FALLBACK,
  },
  // --- English
  {
    id: 'inter',
    family: 'Inter',
    script: 'latin',
    style: 'sans',
    pkg: '@fontsource/inter',
    weights: [400, 700],
    fallback: EN_FALLBACK,
  },
  {
    id: 'noto-sans',
    family: 'Noto Sans',
    script: 'latin',
    style: 'sans',
    pkg: '@fontsource/noto-sans',
    weights: [400, 700],
    fallback: EN_FALLBACK,
  },
  {
    id: 'roboto',
    family: 'Roboto',
    script: 'latin',
    style: 'sans',
    pkg: '@fontsource/roboto',
    weights: [400, 700],
    fallback: EN_FALLBACK,
  },
  {
    id: 'open-sans',
    family: 'Open Sans',
    script: 'latin',
    style: 'sans',
    pkg: '@fontsource/open-sans',
    weights: [400, 700],
    fallback: EN_FALLBACK,
  },
  {
    id: 'lato',
    family: 'Lato',
    script: 'latin',
    style: 'sans',
    pkg: '@fontsource/lato',
    weights: [400, 700],
    fallback: EN_FALLBACK,
  },
  {
    id: 'source-sans-3',
    family: 'Source Sans 3',
    script: 'latin',
    style: 'sans',
    pkg: '@fontsource/source-sans-3',
    weights: [400, 700],
    fallback: EN_FALLBACK,
  },
  {
    id: 'ibm-plex-sans',
    family: 'IBM Plex Sans',
    script: 'latin',
    style: 'sans',
    pkg: '@fontsource/ibm-plex-sans',
    weights: [400, 700],
    fallback: EN_FALLBACK,
  },
  {
    id: 'nunito',
    family: 'Nunito',
    script: 'latin',
    style: 'sans',
    pkg: '@fontsource/nunito',
    weights: [400, 700],
    fallback: EN_FALLBACK,
  },
  {
    id: 'merriweather',
    family: 'Merriweather',
    script: 'latin',
    style: 'serif',
    pkg: '@fontsource/merriweather',
    weights: [400, 700],
    fallback: "Georgia, 'Times New Roman', serif",
  },
  {
    id: 'noto-serif',
    family: 'Noto Serif',
    script: 'latin',
    style: 'serif',
    pkg: '@fontsource/noto-serif',
    weights: [400, 700],
    fallback: "Georgia, 'Times New Roman', serif",
  },
  {
    id: 'source-serif-4',
    family: 'Source Serif 4',
    script: 'latin',
    style: 'serif',
    pkg: '@fontsource/source-serif-4',
    weights: [400, 700],
    fallback: "Georgia, 'Times New Roman', serif",
  },
  {
    id: 'lora',
    family: 'Lora',
    script: 'latin',
    style: 'serif',
    pkg: '@fontsource/lora',
    weights: [400, 700],
    fallback: "Georgia, 'Times New Roman', serif",
  },
  // --- Programming
  {
    id: 'jetbrains-mono',
    family: 'JetBrains Mono',
    script: 'mono',
    pkg: '@fontsource/jetbrains-mono',
    weights: [400, 700],
    ligatures: true,
    fallback: MONO_FALLBACK,
  },
  {
    id: 'fira-code',
    family: 'Fira Code',
    script: 'mono',
    pkg: '@fontsource/fira-code',
    weights: [400, 700],
    ligatures: true,
    fallback: MONO_FALLBACK,
  },
  {
    id: 'cascadia-code',
    family: 'Cascadia Code',
    script: 'mono',
    pkg: '@fontsource/cascadia-code',
    weights: [400, 700],
    ligatures: true,
    fallback: MONO_FALLBACK,
  },
  {
    id: 'ibm-plex-mono',
    family: 'IBM Plex Mono',
    script: 'mono',
    pkg: '@fontsource/ibm-plex-mono',
    weights: [400, 700],
    fallback: MONO_FALLBACK,
  },
  {
    id: 'source-code-pro',
    family: 'Source Code Pro',
    script: 'mono',
    pkg: '@fontsource/source-code-pro',
    weights: [400, 700],
    fallback: MONO_FALLBACK,
  },
  {
    id: 'roboto-mono',
    family: 'Roboto Mono',
    script: 'mono',
    pkg: '@fontsource/roboto-mono',
    weights: [400, 700],
    fallback: MONO_FALLBACK,
  },
  {
    id: 'inconsolata',
    family: 'Inconsolata',
    script: 'mono',
    pkg: '@fontsource/inconsolata',
    weights: [400, 700],
    fallback: MONO_FALLBACK,
  },
];

export const fontById = (id: string) => FONTS.find((f) => f.id === id);

// Literal glob patterns (Vite requires literals). Only the subsets/weights offered above are bundled.
const CSS = import.meta.glob([
  '/node_modules/@fontsource/{aref-ruqaa,aref-ruqaa-ink,noto-sans-arabic,noto-naskh-arabic,ibm-plex-sans-arabic,cairo,tajawal,amiri,almarai,readex-pro,vazirmatn,noto-kufi-arabic,lateef,scheherazade-new}/arabic-{400,700}.css',
  '/node_modules/@fontsource/baloo-bhaijaan-2/arabic-{400,500,600,700,800}.css',
  '/node_modules/@fontsource/baloo-bhaijaan-2/latin-{400,500,600,700,800}.css',
  '/node_modules/@fontsource/{inter,noto-sans,roboto,open-sans,lato,source-sans-3,ibm-plex-sans,nunito,merriweather,noto-serif,source-serif-4,lora}/latin-{400,700}.css',
  '/node_modules/@fontsource/{jetbrains-mono,fira-code,cascadia-code,ibm-plex-mono,source-code-pro,roboto-mono,inconsolata}/latin-{400,700}.css',
]);

export type FontStatus = 'idle' | 'loading' | 'loaded' | 'failed';
const status = new Map<string, FontStatus>();
const listeners = new Set<() => void>();
/** Subscribe to status changes (shaped for React's useSyncExternalStore, which re-reads after subscribing). */
export const onFontStatus = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const setStatus = (key: string, s: FontStatus) => {
  status.set(key, s);
  listeners.forEach((l) => l());
};
/** The face actually loaded for a requested weight: the weight itself, else 400, else the font's first weight. */
const faceKey = (id: string, weight: number) => {
  const f = fontById(id);
  const w = !f || f.weights.includes(weight) ? weight : f.weights.includes(400) ? 400 : f.weights[0];
  return { w, key: `${id}@${w}` };
};
export const fontStatus = (id: string, weight: number): FontStatus => status.get(faceKey(id, weight).key) ?? 'idle';

const SAMPLE: Record<Script, string> = { arabic: 'ألجيفيا', latin: 'Algevia', mono: '0Oo1lI{}' };

// AUD-023: the app shell and the typography page both ask for the chosen font. Concurrent requests share one load:
// a second, separate load found the face before its @font-face rule was in place and reported "failed" until the
// first one finished.
const pending = new Map<string, Promise<boolean>>();

/** Lazily load one face. Resolves to true when the browser reports the face as usable. */
export function loadFont(id: string, weight: number): Promise<boolean> {
  const f = fontById(id);
  if (!f) return Promise.resolve(false);
  const { w, key } = faceKey(id, weight);
  if (status.get(key) === 'loaded') return Promise.resolve(true);
  const running = pending.get(key);
  if (running) return running;
  const load = (async () => {
    setStatus(key, 'loading');
    try {
      const subsets =
        f.script === 'arabic' ? (f.id === 'baloo-bhaijaan-2' ? ['arabic', 'latin'] : ['arabic']) : ['latin'];
      for (const s of subsets) {
        const loader = CSS[`/node_modules/${f.pkg}/${s}-${w}.css`];
        if (!loader) throw new Error(`no css for ${key} ${s}`);
        await loader();
      }
      const faces = await document.fonts.load(`${w} 16px "${f.family}"`, SAMPLE[f.script]);
      const ok = faces.length > 0;
      setStatus(key, ok ? 'loaded' : 'failed');
      return ok;
    } catch {
      setStatus(key, 'failed');
      return false;
    }
  })();
  pending.set(key, load);
  // settled: the next request starts afresh (a failed face may load later, e.g. back online)
  void load.then(() => {
    if (pending.get(key) === load) pending.delete(key);
  });
  return load;
}

export const familyStack = (id: string) => {
  const f = fontById(id);
  return f ? `'${f.family}', ${f.fallback}` : EN_FALLBACK;
};

/** Is any cached response for this font present in the service-worker font cache? */
export async function isFontCached(id: string, weight: number): Promise<boolean> {
  try {
    if (!('caches' in window)) return false;
    const c = await caches.open('algevia-fonts');
    const keys = await c.keys();
    const slug = `${id}-`;
    return keys.some((k) => k.url.includes(slug) && k.url.includes(`-${weight}-`));
  } catch {
    return false;
  }
}
