// LaTeX equation editor (E10): what may be typed, and what the renderer objected to. The rendering itself, its trust and
// its limits are those of the app (renderTex in ui/math.tsx); this module never renders.
import { macroIn } from '../core/tex.ts';
import { ok, say, bad, type Read, type Reader } from './read.ts';

export const MAX_TEX = 1000;
/** Levels of braces, \left and \begin: the browser needs a fifth of a second to lay out 140 roots inside each other. */
export const MAX_NESTING = 40;
/** Length of the rendered HTML: a matrix of 970 empty columns has 520 000 signs and stops the page for a while. */
export const MAX_HTML = 150_000;
function nesting(tex: string): number {
  let [depth, most] = [0, 0];
  for (const [m] of tex.matchAll(/\\(?:[a-zA-Z]+|[^])|[{}]/g))
    if (m === '{' || m === '\\left' || m === '\\begin') most = Math.max(most, ++depth);
    else if (m === '}' || m === '\\right' || m === '\\end') depth--;
  return most;
}
export const readTex: Reader<string> = (text) => {
  if (!text.trim()) return bad('labs.err.empty');
  if (text.length > MAX_TEX) return bad('labs.err.long', { n: MAX_TEX });
  if (nesting(text) > MAX_NESTING)
    return say(
      `At most ${MAX_NESTING} levels inside each other are shown here.`,
      `لا تُعرض هنا إلا ${MAX_NESTING} مستوى متداخلًا على الأكثر.`,
    );
  const own = macroIn(text);
  return own
    ? say(
        `Own commands cannot be defined here (${own}). Write the formula out.`,
        `لا يمكن تعريف أوامر خاصة هنا (\u2066${own}\u2069). اكتب الصيغة كاملة.`,
      )
    : ok(text);
};

const unescape = (s: string) =>
  s.replace(
    /&(?:#x27|quot|lt|gt|amp);/g,
    (m) => ({ '&#x27;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>', '&amp;': '&' })[m]!,
  );
const ltr = (s: string) => `\u2066${s}\u2069`;

/** What the rendered HTML says about the source: an error, a command that was refused or is unknown, or nothing. */
export function texProblem(html: string): Read<null> {
  const error = /<span class="katex-error" title="([^"]*)"/.exec(html);
  if (!error) {
    const refused = /style="color:#cc0000;"><span class="mord[^"]*"[^>]*>(\\[^<]{1,40})/.exec(html);
    if (!refused) return ok(null);
    const name = unescape(refused[1]);
    return say(`${name} is unknown or not allowed here.`, `الأمر ${ltr(name)} غير معروف أو غير مسموح هنا.`);
  }
  const m = unescape(error[1]).replace(/^ParseError: KaTeX parse error: /, '');
  const at = / at position (\d+)/.exec(m)?.[1];
  const [en, ar] = at ? [` (at character ${at})`, ` (عند الحرف ${at})`] : ['', ''];
  if (m.startsWith('Too many expansions')) return say('The formula expands too far.', 'تتوسع الصيغة أكثر من المسموح.');
  const env = /^No such environment: (\S{1,30})/.exec(m);
  if (env) return say(`There is no environment “${env[1]}”${en}.`, `لا توجد بيئة اسمها ${ltr(env[1])}${ar}.`);
  const twice = /^Double (superscript|subscript)/.exec(m);
  if (twice)
    return twice[1] === 'superscript'
      ? say(
          `Two exponents follow each other${en}. Use braces: {x^a}^b.`,
          `أسّان متتاليان${ar}. استعمل الأقواس: ${ltr('{x^a}^b')}.`,
        )
      : say(
          `Two indices follow each other${en}. Use braces: {x_a}_b.`,
          `دليلان سفليان متتاليان${ar}. استعمل الأقواس: ${ltr('{x_a}_b')}.`,
        );
  if (/\\right|\\left/.test(m.split(' at position')[0]))
    return say(
      `\\left and \\right must come in pairs${en}.`,
      `يجب أن يأتي ${ltr('\\left')} و${ltr('\\right')} زوجًا${ar}.`,
    );
  if (/^Expected 'EOF', got '}'/.test(m))
    return say(`There is a closing brace too many${en}.`, `يوجد قوس إغلاق ${ltr('}')} زائد${ar}.`);
  if (/end of input|expected '}'|Expected '}'/.test(m))
    return say(
      'The formula is not finished: a brace } or an \\end is missing.',
      `الصيغة غير مكتملة: ينقص قوس ${ltr('}')} أو أمر ${ltr('\\end')}.`,
    );
  if (/got '&'/.test(m))
    return say(
      `& is only allowed in a table or matrix${en}.`,
      `لا يُسمح بالرمز ${ltr('&')} إلا داخل جدول أو مصفوفة${ar}.`,
    );
  return say(`This cannot be read${en}.`, `لا تمكن قراءة هذا${ar}.`);
}

export interface Snippet {
  /** the piece with ▢ for the places to fill */
  put: string;
  /** what the button shows */
  show: string;
  name: { en: string; ar: string };
}
const s = (put: string, show: string, en: string, ar: string): Snippet => ({ put, show, name: { en, ar } });
export const SNIPPETS: { title: { en: string; ar: string }; items: Snippet[] }[] = [
  {
    title: { en: 'Structure', ar: 'البنية' },
    items: [
      s('\\frac{▢}{▢}', '\\frac{a}{b}', 'Fraction', 'كسر'),
      s('^{▢}', 'x^{n}', 'Exponent', 'أس'),
      s('_{▢}', 'x_{i}', 'Index', 'دليل سفلي'),
      s('\\sqrt{▢}', '\\sqrt{x}', 'Square root', 'جذر تربيعي'),
      s('\\sqrt[▢]{▢}', '\\sqrt[n]{x}', 'Root of higher order', 'جذر من رتبة أعلى'),
      s('\\left(▢\\right)', '\\left(\\cdot\\right)', 'Brackets that grow', 'أقواس تكبر مع المحتوى'),
      s('\\text{▢}', '\\text{abc}', 'Words in a formula', 'كلمات داخل الصيغة'),
    ],
  },
  {
    title: { en: 'Sums and calculus', ar: 'المجاميع والتحليل' },
    items: [
      s('\\sum_{▢}^{▢} ▢', '\\sum', 'Sum', 'مجموع'),
      s('\\prod_{▢}^{▢} ▢', '\\prod', 'Product', 'جداء'),
      s('\\int_{▢}^{▢} ▢\\,dx', '\\int', 'Integral', 'تكامل'),
      s('\\lim_{▢ \\to ▢} ▢', '\\lim', 'Limit', 'نهاية'),
      s('\\frac{d}{dx}\\left(▢\\right)', '\\frac{d}{dx}', 'Derivative', 'مشتقة'),
      s('\\infty', '\\infty', 'Infinity', 'لا نهاية'),
    ],
  },
  {
    title: { en: 'Matrices and cases', ar: 'المصفوفات والحالات' },
    items: [
      s(
        '\\begin{pmatrix} ▢ & ▢ \\\\ ▢ & ▢ \\end{pmatrix}',
        '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}',
        'Matrix, 2 × 2',
        'مصفوفة 2 × 2',
      ),
      s(
        '\\begin{vmatrix} ▢ & ▢ \\\\ ▢ & ▢ \\end{vmatrix}',
        '\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}',
        'Determinant, 2 × 2',
        'محدد 2 × 2',
      ),
      s('\\begin{cases} ▢ & ▢ \\\\ ▢ & ▢ \\end{cases}', '\\begin{cases}a\\\\b\\end{cases}', 'Cases', 'حالات'),
      s(
        '\\begin{aligned} ▢ &= ▢ \\\\ &= ▢ \\end{aligned}',
        '\\begin{aligned}a&=b\\\\&=c\\end{aligned}',
        'Aligned lines',
        'أسطر متحاذية',
      ),
    ],
  },
  {
    title: { en: 'Relations and sets', ar: 'العلاقات والمجموعات' },
    items: [
      s('\\le ', '\\le', 'Less than or equal', 'أصغر من أو يساوي'),
      s('\\ge ', '\\ge', 'Greater than or equal', 'أكبر من أو يساوي'),
      s('\\ne ', '\\ne', 'Not equal', 'لا يساوي'),
      s('\\approx ', '\\approx', 'Approximately equal', 'يساوي تقريبًا'),
      s('\\cdot ', '\\cdot', 'Multiplication dot', 'نقطة الضرب'),
      s('\\in ', '\\in', 'Is an element of', 'ينتمي إلى'),
      s('\\subseteq ', '\\subseteq', 'Subset', 'مجموعة جزئية'),
      s('\\cup ', '\\cup', 'Union', 'اتحاد'),
      s('\\cap ', '\\cap', 'Intersection', 'تقاطع'),
      s('\\Rightarrow ', '\\Rightarrow', 'Implies', 'يستلزم'),
      s('\\forall ', '\\forall', 'For all', 'لكل'),
      s('\\exists ', '\\exists', 'There is', 'يوجد'),
    ],
  },
  {
    title: { en: 'Greek letters', ar: 'الحروف اليونانية' },
    items: (
      [
        'alpha',
        'beta',
        'gamma',
        'delta',
        'epsilon',
        'theta',
        'lambda',
        'mu',
        'pi',
        'sigma',
        'varphi',
        'omega',
        'Delta',
        'Sigma',
        'Omega',
      ] as const
    ).map((x) => s(`\\${x} `, `\\${x}`, x, `الحرف \u2066${x}\u2069`)),
  },
];
