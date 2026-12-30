// E10: LaTeX source with a live preview through the app's own renderer (its trust and limits are unchanged).
import { useDeferredValue, useState } from 'react';
import { MAX_HTML, MAX_TEX, readTex, SNIPPETS, texProblem } from '../../../labs/latex.ts';
import { say, type Problem, type Read } from '../../../labs/read.ts';
import { Btn } from '../../kit.tsx';
import { MathTex, renderTex } from '../../math.tsx';
import { FieldError } from '../../parts.tsx';
import { bi, Choice, CopyBtn, Note, panel, Text, TextField, useBi, useField } from '../kit.tsx';
import { Key, useInsert } from '../math2.tsx';

/** Can the source be shown, and what is wrong with it? A refused command is shown in red beside the rest. */
export function inspect(tex: string, display: boolean): { show: boolean; problem: Problem | null } {
  let html: string;
  const refuse = (r: Read<null>) => ({ show: false, problem: r.ok ? null : r.problem });
  try {
    html = renderTex(tex, display);
  } catch {
    // nesting deeper than the renderer can follow
    return refuse(say('This formula is nested too deeply.', 'هذه الصيغة متداخلة أكثر من المسموح.'));
  }
  if (html.length > MAX_HTML)
    return refuse(
      say(
        'This formula has too many parts for the live preview. Shorten it.',
        'أجزاء هذه الصيغة أكثر مما تتسع له المعاينة الفورية. اختصرها.',
      ),
    );
  const r = texProblem(html);
  return { show: !html.includes('class="katex-error"'), problem: r.ok ? null : r.problem };
}

interface Start {
  tex: string;
  mode: 'display' | 'inline';
}
function Editor({ start }: { start: Start }) {
  const w = useBi();
  const f = useField(start.tex, readTex);
  const [mode, setMode] = useState(start.mode);
  const [before, setBefore] = useState<string | null>(null);
  const { box, insert } = useInsert(f);
  const change = (act: () => void) => {
    setBefore(f.text);
    act();
  };
  const typed = {
    ...f,
    setText: (s: string) => {
      setBefore(null);
      f.setText(s);
    },
  };
  // typing stays ahead of the preview
  const tex = useDeferredValue(f.value);
  return (
    <div className="flex flex-col gap-4">
      <div ref={box}>
        <TextField label={w(bi('LaTeX source', 'نص LaTeX'))} f={typed} testId="tex" multiline />
      </div>
      <p className="text-xs text-sub" data-testid="tex-length">
        <bdi dir="ltr">
          {f.text.length} / {MAX_TEX}
        </bdi>
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <Choice
          label={w(bi('Form', 'طريقة العرض'))}
          value={mode}
          onChange={setMode}
          testId="tex-mode"
          options={[
            { id: 'display', title: bi('on a line of its own', 'في سطر مستقل') },
            { id: 'inline', title: bi('inside a sentence', 'داخل جملة') },
          ]}
        />
        <CopyBtn text={f.text} label={w(bi('Copy the source', 'انسخ النص'))} testId="tex-copy" />
        <Btn onClick={() => change(() => f.setText(''))} disabled={!f.text} data-testid="tex-clear">
          {w(bi('Clear', 'مسح الكل'))}
        </Btn>
        <Btn
          onClick={() => {
            f.setText(before!);
            setBefore(null);
          }}
          disabled={before === null}
          data-testid="tex-undo"
        >
          {w(bi('Undo', 'تراجع'))}
        </Btn>
      </div>
      <section className="flex min-w-0 flex-col gap-2" aria-label={w(bi('Preview', 'المعاينة'))}>
        <h2 className="text-sm text-sub">{w(bi('Preview', 'المعاينة'))}</h2>
        {tex === null ? (
          <Note testId="tex-none">
            <Text
              b={bi('The preview appears as soon as the source can be read.', 'تظهر المعاينة عندما تمكن قراءة النص.')}
            />
          </Note>
        ) : (
          <Preview tex={tex} display={mode === 'display'} />
        )}
      </section>
      <div className="flex flex-col gap-3">
        {SNIPPETS.map((g) => (
          <div key={g.title.en} className="flex flex-col gap-1" role="group" aria-label={w(g.title)}>
            <span className="text-sm text-sub">{w(g.title)}</span>
            <div className="flex flex-wrap gap-1" dir="ltr">
              {g.items.map((s) => (
                <Key
                  key={s.put}
                  label={w(s.name)}
                  onClick={() => change(() => insert(s.put))}
                  testId={`put-${s.name.en}`}
                >
                  <MathTex tex={s.show} />
                </Key>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
function Preview({ tex, display }: { tex: string; display: boolean }) {
  const w = useBi();
  const { show, problem } = inspect(tex, display);
  return (
    <>
      {problem && 'say' in problem && <FieldError testId="tex-problem">{w(problem.say)}</FieldError>}
      {show && (
        <div
          className="min-w-0 overflow-x-auto rounded-md border border-line bg-surface p-4"
          data-testid="tex-preview"
          tabIndex={0}
          role="group"
          aria-label={w(bi('Preview', 'المعاينة'))}
        >
          {display ? (
            <MathTex tex={tex} display />
          ) : (
            <p>
              {w(bi('Text before', 'نص قبل الصيغة'))} <MathTex tex={tex} /> {w(bi('and after.', 'ونص بعدها.'))}
            </p>
          )}
        </div>
      )}
    </>
  );
}

export default [
  panel<Start>({
    id: 'editor',
    title: bi('Editor', 'المحرر'),
    how: [
      bi(
        'Type LaTeX without dollar signs. A button inserts its piece at the cursor; selected text goes into the first place to fill.',
        'اكتب بصيغة LaTeX من دون علامة الدولار. يُدرج كل زر جزءًا عند المؤشر، ويوضع النص المحدد في أول موضع فارغ.',
      ),
      bi(
        `At most ${MAX_TEX} characters. Links, images and own commands are not allowed.`,
        `الحد الأقصى ${MAX_TEX} حرف. ولا يُسمح بالروابط ولا الصور ولا تعريف أوامر خاصة.`,
      ),
    ],
    exact: bi(
      'The preview uses KaTeX, which knows the mathematical part of LaTeX. It shows a formula; it does not check whether it is true.',
      'تستعمل المعاينة مكتبة KaTeX، وهي تعرف الجزء الرياضي من LaTeX. وهي تعرض الصيغة ولا تتحقق من صحتها.',
    ),
    presets: [
      {
        title: bi('Quadratic formula', 'القانون العام'),
        start: { tex: 'x_{1,2} = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', mode: 'display' },
      },
      { title: bi('Sum', 'مجموع'), start: { tex: '\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}', mode: 'inline' } },
      {
        title: bi('Matrix', 'مصفوفة'),
        start: {
          tex: '\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}\n\\begin{pmatrix} x \\\\ y \\end{pmatrix}\n= \\begin{pmatrix} 5 \\\\ 11 \\end{pmatrix}',
          mode: 'display',
        },
      },
      {
        title: bi('Aligned lines', 'أسطر متحاذية'),
        start: {
          tex: '\\begin{aligned}\n(x+3)^2 &= (x+3)(x+3) \\\\\n&= x^2 + 6x + 9\n\\end{aligned}',
          mode: 'display',
        },
      },
      {
        title: bi('Cases', 'حالات'),
        start: {
          tex: '|x| = \\begin{cases} x & x \\ge 0 \\\\ -x & x < 0 \\end{cases}',
          mode: 'display',
        },
      },
    ],
    View: Editor,
  }),
];
