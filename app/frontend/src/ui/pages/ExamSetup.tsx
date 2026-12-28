// Algevia 4.0 Release X (D07, D-87): building an exam (docs/ASSESSMENT.md §30). The result is an ordinary test
// configuration with a list of sections; it is started, stored, repeated and kept as a template like every other test.
import '../../i18n/exam.strings.ts';
import { Play, Plus, Save, X } from 'lucide-react';
import type { Difficulty } from '../../core/types.ts';
import { ALL_CATEGORIES } from '../../engines/math/registry.ts';
import {
  BREAK_MINUTES,
  examError,
  examMinutes,
  examQuestions,
  MAX_SECTIONS,
  SECTION_MINUTES,
} from '../../learning/exam.ts';
import type { ExamSection, ExamSpec, TestConfig } from '../../learning/types.ts';
import { Btn, Card, Field, IconBtn, Select, useT } from '../kit.tsx';
import { catName } from '../learning.tsx';
import { levelName } from './ExamRun.tsx';

const LEVELS = ['mixed', 1, 2, 3, 4, 5] as const;
const section = (): ExamSection => ({ title: '', categories: [], level: 'mixed', quantity: 10, minutes: 15 });
export const examConfig = (exam: ExamSpec): TestConfig => {
  const minutes = examMinutes(exam);
  return {
    categories: [...new Set(exam.sections.flatMap((s) => s.categories))],
    level: 'mixed',
    quantity: examQuestions(exam),
    source: 'corpus',
    seed: String(Date.now()),
    ...(minutes ? { timeLimitMin: minutes } : {}),
    exam,
  };
};
const input = 'focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm';

function Section({
  s,
  i,
  only,
  onChange,
  onRemove,
}: {
  s: ExamSection;
  i: number;
  only: boolean;
  onChange: (p: Partial<ExamSection>) => void;
  onRemove: () => void;
}) {
  const t = useT();
  return (
    <fieldset className="min-w-0 rounded-md border border-line p-3" data-testid="exam-section">
      <legend className="px-1 text-sm font-medium">{t('exam.section', { n: i + 1 })}</legend>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('exam.section.title')}>
          <input
            className={`${input} w-48`}
            value={s.title}
            maxLength={80}
            onChange={(e) => onChange({ title: e.target.value })}
            data-testid="exam-section-title"
          />
        </Field>
        <Field label={t('common.level')}>
          <Select
            value={s.level}
            onChange={(e) =>
              onChange({ level: e.target.value === 'mixed' ? 'mixed' : (Number(e.target.value) as Difficulty) })
            }
            data-testid="exam-section-level"
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {levelName(t, l)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('tests.quantity')}>
          <input
            type="number"
            min={1}
            max={100}
            className={`${input} w-24`}
            value={s.quantity || ''}
            onChange={(e) =>
              onChange({ quantity: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))) })
            }
            data-testid="exam-section-quantity"
          />
        </Field>
        <Field label={t('test.timeLimit')}>
          <Select
            value={s.minutes}
            onChange={(e) => onChange({ minutes: Number(e.target.value) })}
            data-testid="exam-section-minutes"
          >
            {SECTION_MINUTES.map((m) => (
              <option key={m} value={m}>
                {m ? t('test.minutes', { n: m }) : t('test.untimed')}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('exam.categories')} className="min-w-0 max-w-full">
          <Select
            value=""
            className="max-w-full"
            onChange={(e) => e.target.value && onChange({ categories: [...s.categories, e.target.value] })}
            data-testid="exam-section-category"
          >
            <option value="">{t('exam.categories.add')}</option>
            {ALL_CATEGORIES.filter((c) => !s.categories.includes(c.id)).map((c) => (
              <option key={c.id} value={c.id}>{`${c.id} · ${catName(t, c.id)}`}</option>
            ))}
          </Select>
        </Field>
      </div>
      {s.categories.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {s.categories.map((c) => (
            <li key={c} className="inline-flex items-center gap-1 rounded-md bg-muted ps-2 text-sm">
              {catName(t, c)}
              <IconBtn
                label={`${t('exam.categories.remove')}: ${catName(t, c)}`}
                onClick={() => onChange({ categories: s.categories.filter((q) => q !== c) })}
              >
                <X size={14} />
              </IconBtn>
            </li>
          ))}
        </ul>
      )}
      {!only && (
        <Btn variant="ghost" className="mt-2" onClick={onRemove}>
          {t('exam.remove', { n: i + 1 })}
        </Btn>
      )}
    </fieldset>
  );
}

export const newExam = (): ExamSpec => ({
  title: '',
  instructions: '',
  sections: [section()],
  breakMin: 0,
  review: 'section',
});

/** The page holds the draft, so that a look at the other tab does not lose it. */
export function ExamSetup({
  draft: e,
  onChange,
  busy,
  onStart,
  onSave,
}: {
  draft: ExamSpec;
  onChange: (e: ExamSpec) => void;
  busy: boolean;
  onStart: (c: TestConfig) => void;
  onSave: (name: string, c: TestConfig) => void;
}) {
  const t = useT();
  const set = (p: Partial<ExamSpec>) => onChange({ ...e, ...p });
  const error = examError(e);
  const minutes = examMinutes(e);
  return (
    <Card title={t('exam.build')}>
      <div className="flex flex-col gap-4" data-testid="exam-setup">
        <p className="text-sm text-sub">{t('exam.intro')}</p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('exam.title')}>
            <input
              className={`${input} w-64 max-w-full`}
              value={e.title}
              maxLength={80}
              onChange={(v) => set({ title: v.target.value })}
              data-testid="exam-title"
            />
          </Field>
          <Field label={t('exam.break')}>
            <Select
              value={e.breakMin}
              onChange={(v) => set({ breakMin: Number(v.target.value) })}
              data-testid="exam-break-minutes"
            >
              {BREAK_MINUTES.map((m) => (
                <option key={m} value={m}>
                  {m ? t('test.minutes', { n: m }) : t('exam.break.none')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('exam.review')}>
            <Select
              value={e.review}
              onChange={(v) => set({ review: v.target.value as ExamSpec['review'] })}
              data-testid="exam-review-rule"
            >
              {(['section', 'forward'] as const).map((r) => (
                <option key={r} value={r}>
                  {t(`exam.review.${r}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t('exam.instructions')} className="max-w-prose">
          <textarea
            className={input}
            rows={3}
            maxLength={2000}
            value={e.instructions}
            onChange={(v) => set({ instructions: v.target.value })}
            data-testid="exam-instructions"
          />
        </Field>
        {e.sections.map((s, i) => (
          <Section
            key={i}
            s={s}
            i={i}
            only={e.sections.length === 1}
            onChange={(p) => set({ sections: e.sections.map((q, k) => (k === i ? { ...q, ...p } : q)) })}
            onRemove={() => set({ sections: e.sections.filter((_, k) => k !== i) })}
          />
        ))}
        {e.sections.length < MAX_SECTIONS && (
          <Btn className="w-fit" onClick={() => set({ sections: [...e.sections, section()] })} data-testid="exam-add">
            <Plus size={14} aria-hidden /> {t('exam.add')}
          </Btn>
        )}
        <p className="text-sm" role="status" data-testid="exam-total">
          {t('exam.total', {
            n: examQuestions(e),
            time: minutes ? t('test.minutes', { n: minutes }) : t('exam.untimed'),
          })}
        </p>
        {error && (
          <p id="exam-missing" className="text-sm text-sub" role="status" data-testid="exam-error">
            {t(`exam.error.${error}`)}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Btn
            variant="primary"
            disabled={busy || !!error}
            aria-describedby={error ? 'exam-missing' : undefined}
            onClick={() => onStart(examConfig(e))}
            data-testid="exam-prepare"
          >
            <Play size={14} aria-hidden /> {t('exam.prepare')}
          </Btn>
          <Btn
            disabled={!!error}
            onClick={() => onSave(e.title || t('exam.tab.exam'), examConfig(e))}
            data-testid="exam-save"
          >
            <Save size={14} aria-hidden /> {t('test.templateSave')}
          </Btn>
        </div>
      </div>
    </Card>
  );
}
