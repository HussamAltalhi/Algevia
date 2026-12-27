import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  FONTS,
  fontById,
  fontStatus,
  isFontCached,
  loadFont,
  onFontStatus,
  type Script,
} from '../../typography/fonts.ts';
import { resetSettings, setSettings, useSettings, type Settings, type TypoBlock } from '../../settings/store.ts';
import { PDF_ARABIC_FONTS, PDF_LATIN_FONTS, pdfFontSubstituted } from '../../pdf/fonts.ts';
import { Btn, Card, Field, MathTex, Select, Toggle, useT } from '../kit.tsx';
import { CodeBlock, PageHeader } from '../parts.tsx';

const SIZES = [12, 14, 16, 18, 20, 22, 24];
const AR_PREVIEW = [
  'ألجيفيا — الرياضيات والمنطق والتحديات البرمجية',
  'اختر التمرين المناسب، ثم ابدأ الحل باستخدام الورقة والقلم.',
  'يمكنك إظهار الإجابة النهائية وطريقة الحل عند الحاجة.',
  '0123456789 — ٠١٢٣٤٥٦٧٨٩',
];
const EN_PREVIEW = [
  'Algevia — Mathematics, Logic and Programming',
  'Generate new exercises, practice independently, and reveal answers whenever needed.',
];
const CODE_PREVIEW = `def calculate(n):
    result = 0
    for i in range(1, n + 1):
        result += i * i
    return result

print(calculate(4))
# 0O o 1lI |  - −  <= >= != ==  { } ( ) ;`;
const MATH_PREVIEW = [
  '7x + 3 = 4x + 24',
  '\\dfrac{2x - 1}{3} + \\dfrac{x + 4}{6} = 5',
  '\\begin{vmatrix} 3 & -2 \\\\ 5 & 4 \\end{vmatrix} = 22',
  '\\begin{vmatrix} 2 & 0 & 1 \\\\ -1 & 3 & 2 \\\\ 4 & 1 & -3 \\end{vmatrix}',
  'A = \\begin{bmatrix} 1 & -2 & 0 \\\\ 3 & 4 & -1 \\\\ 0 & 5 & 2 \\end{bmatrix},\\quad A^{T}, A^{-1}',
  '\\left\\{\\begin{array}{rcrcrcl} x & + & 2y & - & z & = & 3 \\\\ 2x & - & y & + & 3z & = & 9 \\\\ -x & + & y & + & z & = & 0 \\end{array}\\right.',
  'x_{1}^{2} + x_{2}^{2},\\quad \\alpha + \\beta = \\lambda,\\quad \\sum_{i=1}^{n} i^{2} = \\dfrac{n(n+1)(2n+1)}{6}',
];

/** AUD-023: the status of one face, re-read after subscribing — a load that finished between this page's first render
 * and its subscription (the app shell starts loading the chosen fonts first) is not missed. */
const useFontStatus = (id: string, weight: number) => useSyncExternalStore(onFontStatus, () => fontStatus(id, weight));

function FontBlock({
  title,
  script,
  block,
  part,
  preview,
}: {
  title: string;
  script: Script;
  block: TypoBlock;
  part: 'arabic' | 'english' | 'code';
  preview: React.ReactNode;
}) {
  const t = useT();
  const st = useFontStatus(block.family, block.weight);
  const [cached, setCached] = useState(false);
  const f = fontById(block.family);
  useEffect(() => {
    void loadFont(block.family, block.weight);
    void isFontCached(block.family, block.weight).then(setCached);
  }, [block.family, block.weight]);
  const upd = (p: Partial<TypoBlock>) => setSettings((s) => ({ [part]: { ...s[part], ...p } }) as Partial<Settings>);
  const options = FONTS.filter((x) => x.script === script);
  return (
    <Card
      title={title}
      actions={
        <Btn variant="ghost" onClick={() => resetSettings(part)}>
          {t(`typo.reset.${part === 'english' ? 'english' : part}`)}
        </Btn>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('typo.family')}>
          <Select
            value={block.family}
            onChange={(e) => {
              const nf = fontById(e.target.value)!;
              upd({ family: nf.id, weight: nf.weights.includes(block.weight) ? block.weight : nf.weights[0] });
            }}
            data-testid={`font-${part}`}
          >
            {script === 'latin'
              ? (['sans', 'serif'] as const).map((g) => (
                  <optgroup key={g} label={t(g === 'sans' ? 'typo.sans' : 'typo.serif')}>
                    {options
                      .filter((o) => o.style === g)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.family}
                        </option>
                      ))}
                  </optgroup>
                ))
              : options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.family}
                    {o.required ? ` (${t('typo.required')})` : ''}
                  </option>
                ))}
          </Select>
        </Field>
        <Field label={t('typo.size')}>
          <div className="flex gap-1">
            <Select
              value={SIZES.includes(block.size) ? block.size : 'c'}
              onChange={(e) => e.target.value !== 'c' && upd({ size: Number(e.target.value) })}
            >
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} px
                </option>
              ))}
              <option value="c">{t('common.custom')}</option>
            </Select>
            <input
              type="number"
              min={10}
              max={40}
              value={block.size}
              onChange={(e) => upd({ size: Number(e.target.value) })}
              className="focus-ring w-16 rounded-md border border-control bg-surface px-2 text-sm"
              aria-label={t('common.custom')}
            />
          </div>
        </Field>
        {part !== 'code' && (
          <Field label={t('typo.weight')}>
            <Select value={block.weight} onChange={(e) => upd({ weight: Number(e.target.value) })}>
              {(f?.weights ?? [400]).map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={`${t('typo.lineHeight')} (${block.lineHeight.toFixed(2)})`}>
          <input
            type="range"
            min={1}
            max={2.4}
            step={0.05}
            value={block.lineHeight}
            onChange={(e) => upd({ lineHeight: Number(e.target.value) })}
          />
        </Field>
      </div>
      <p className="mt-2 text-xs text-sub" role="status" data-testid={`font-status-${part}`}>
        {st === 'loaded'
          ? t('typo.status.loaded')
          : st === 'failed'
            ? t('typo.status.failed')
            : t('typo.status.loading')}
        {cached ? ` · ${t('typo.status.cached')}` : ''}
      </p>
      <div className="mt-2 rounded-md border border-line bg-bg p-3">{preview}</div>
    </Card>
  );
}

export default function Typography() {
  const t = useT();
  const s = useSettings();
  const arStyle = {
    fontFamily: `var(--font-ar)`,
    fontSize: s.arabic.size,
    fontWeight: s.arabic.weight,
    lineHeight: s.arabic.lineHeight,
  };
  const enStyle = {
    fontFamily: `var(--font-en)`,
    fontSize: s.english.size,
    fontWeight: s.english.weight,
    lineHeight: s.english.lineHeight,
  };
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="typography" title={t('typo.title')} />
      <FontBlock
        title={t('typo.arabic')}
        script="arabic"
        block={s.arabic}
        part="arabic"
        preview={
          <div lang="ar" dir="rtl" style={arStyle} data-testid="preview-ar">
            {AR_PREVIEW.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
        }
      />
      <FontBlock
        title={t('typo.english')}
        script="latin"
        block={s.english}
        part="english"
        preview={
          <div lang="en" dir="ltr" style={enStyle} data-testid="preview-en">
            {EN_PREVIEW.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
        }
      />
      <FontBlock
        title={t('typo.code')}
        script="mono"
        block={s.code}
        part="code"
        preview={
          <div>
            <Toggle
              checked={s.code.ligatures}
              onChange={(v) => setSettings((x) => ({ code: { ...x.code, ligatures: v } }))}
              label={`${t('typo.ligatures')}${fontById(s.code.family)?.ligatures ? '' : ' —'}`}
            />
            <div className="mt-2">
              <CodeBlock code={CODE_PREVIEW} label={t('typo.code')} testId="preview-code" />
            </div>
            <p className="text-sm text-sub">{t('typo.codeOutput')}</p>
          </div>
        }
      />
      <Card
        title={t('typo.math')}
        actions={
          <Btn variant="ghost" onClick={() => resetSettings('math')}>
            {t('typo.reset.math')}
          </Btn>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={`${t('typo.mathScale')} (${s.math.scale.toFixed(2)})`}>
            <input
              type="range"
              min={0.7}
              max={2}
              step={0.05}
              value={s.math.scale}
              onChange={(e) => setSettings((x) => ({ math: { ...x.math, scale: Number(e.target.value) } }))}
            />
          </Field>
          <Field label={`${t('typo.eqSpacing')} (${s.math.spacing.toFixed(2)} rem)`}>
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={s.math.spacing}
              onChange={(e) => setSettings((x) => ({ math: { ...x.math, spacing: Number(e.target.value) } }))}
            />
          </Field>
          <Field label={t('typo.align')}>
            <Select
              value={s.math.align}
              onChange={(e) =>
                setSettings((x) => ({ math: { ...x.math, align: e.target.value as 'start' | 'center' } }))
              }
            >
              <option value="start">{t('typo.align.start')}</option>
              <option value="center">{t('typo.align.center')}</option>
            </Select>
          </Field>
        </div>
        <div
          className={`mt-3 rounded-md border border-line bg-bg p-3 ${s.math.align === 'center' ? 'math-center' : ''}`}
          data-testid="preview-math"
        >
          {MATH_PREVIEW.map((m) => (
            <MathTex key={m} tex={m} display />
          ))}
        </div>
      </Card>
      <Card title={t('typo.mixedPreview')}>
        <p lang="ar" dir="rtl" style={arStyle}>
          حُلّ المعادلة <MathTex tex="7x + 3 = 4x + 24" /> ثم تحقق بالتعويض، واكتب الناتج باستخدام{' '}
          <bdi lang="en" style={enStyle}>
            Python
          </bdi>
          : <code>print(7)</code>
        </p>
        <p lang="en" dir="ltr" style={enStyle} className="mt-2">
          The determinant <MathTex tex="\begin{vmatrix} 3 & -2 \\ 5 & 4 \end{vmatrix} = 22" /> —{' '}
          <bdi lang="ar" style={arStyle}>
            المحدد
          </bdi>{' '}
          — and <code>det(A) != 0</code>.
        </p>
      </Card>
      <Card
        title={t('typo.pdf')}
        actions={
          <Btn variant="ghost" onClick={() => resetSettings('pdf')}>
            {t('typo.reset.pdf')}
          </Btn>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label={t('typo.pdfArabic')}>
            <Select
              value={s.pdf.arabicFont}
              onChange={(e) => setSettings((x) => ({ pdf: { ...x.pdf, arabicFont: e.target.value } }))}
            >
              {PDF_ARABIC_FONTS.map((f) => (
                <option key={f} value={f}>
                  {fontById(f)?.family}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('typo.pdfEnglish')}>
            <Select
              value={s.pdf.englishFont}
              onChange={(e) => setSettings((x) => ({ pdf: { ...x.pdf, englishFont: e.target.value } }))}
            >
              {PDF_LATIN_FONTS.map((f) => (
                <option key={f} value={f}>
                  {fontById(f)?.family}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('typo.pdfGrid')}>
            <Select
              value={s.pdf.gridFont}
              onChange={(e) => setSettings((x) => ({ pdf: { ...x.pdf, gridFont: e.target.value } }))}
            >
              {PDF_LATIN_FONTS.map((f) => (
                <option key={f} value={f}>
                  {fontById(f)?.family}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`${t('typo.clueSize')} (${s.pdf.clueSize})`}>
            <input
              type="range"
              min={7}
              max={16}
              value={s.pdf.clueSize}
              onChange={(e) => setSettings((x) => ({ pdf: { ...x.pdf, clueSize: Number(e.target.value) } }))}
            />
          </Field>
          <Field label={`${t('typo.titleSize')} (${s.pdf.titleSize})`}>
            <input
              type="range"
              min={10}
              max={28}
              value={s.pdf.titleSize}
              onChange={(e) => setSettings((x) => ({ pdf: { ...x.pdf, titleSize: Number(e.target.value) } }))}
            />
          </Field>
        </div>
        {pdfFontSubstituted(s.pdf.arabicFont) && (
          <p className="mt-2 text-xs text-sub" data-testid="pdf-ink-note">
            {t('pdf.inkNote')}
          </p>
        )}
      </Card>
    </div>
  );
}
