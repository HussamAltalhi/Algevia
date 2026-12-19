// Algevia 3.0 Release H (D-63, D-70): the personal feedback notebook. Notes stay on this device (never synchronised,
// never sent); the owner can export them as JSON or Markdown.
import { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileText, RotateCcw, ShieldCheck } from 'lucide-react';
import { download } from '../../data/io.ts';
import { subscribeResults } from '../../learning/store.ts';
import {
  FEEDBACK_MAX_TEXT,
  FEEDBACK_TYPES,
  addFeedback,
  feedbackJson,
  feedbackMarkdown,
  listFeedback,
  removeFeedback,
  setFeedbackStatus,
  type FeedbackItem,
  type FeedbackStatus,
  type FeedbackType,
} from '../../learning/feedback.ts';
import { NAV_GROUPS } from '../nav.ts';
import { Btn, Card, DeleteButton, Field, Select, useT } from '../kit.tsx';

type Filter = FeedbackStatus | 'all';

function useFeedback(): FeedbackItem[] | null {
  const [list, setList] = useState<FeedbackItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => void listFeedback().then((l) => alive && setList(l));
    load();
    const off = subscribeResults(load);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return list;
}

export default function FeedbackPage() {
  const t = useT();
  const notes = useFeedback();
  const [type, setType] = useState<FeedbackType>('idea');
  const [area, setArea] = useState('');
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<Filter>('open');
  const [saved, setSaved] = useState(false);
  const items = NAV_GROUPS.flatMap((g) => g.items);
  const routes = items.map((i) => i.r);
  const areaName = (a: string) => {
    const key = items.find((i) => i.r === a)?.label;
    return key ? t(key) : a || t('fb.areaAll');
  };
  const typeName = (x: FeedbackType) => t(`fb.type.${x}`);
  const save = async () => {
    if (await addFeedback({ type, area, text })) {
      setText('');
      setSaved(true);
    }
  };
  const shown = (notes ?? []).filter((n) => filter === 'all' || n.data.status === filter);
  const count = (s: FeedbackStatus) => (notes ?? []).filter((n) => n.data.status === s).length;
  const stamp = () => new Date().toISOString().slice(0, 10);
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString(t.lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t('fb.title')}</h1>
      <p className="flex items-start gap-2 text-sm text-sub" data-testid="fb-privacy">
        <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden /> {t('fb.privacy')}
      </p>
      <Card title={t('fb.new')}>
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('fb.type')}>
              <Select value={type} onChange={(e) => setType(e.target.value as FeedbackType)} data-testid="fb-type">
                {FEEDBACK_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {typeName(x)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('fb.area')}>
              <Select value={area} onChange={(e) => setArea(e.target.value)} data-testid="fb-area">
                <option value="">{t('fb.areaAll')}</option>
                {routes.map((r) => (
                  <option key={r} value={r}>
                    {areaName(r)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={t('fb.text')}>
            <textarea
              value={text}
              maxLength={FEEDBACK_MAX_TEXT}
              rows={4}
              dir="auto"
              onChange={(e) => {
                setText(e.target.value);
                setSaved(false);
              }}
              className="focus-ring rounded-md border border-control bg-surface px-2 py-1.5 text-sm"
              data-testid="fb-text"
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" disabled={!text.trim()} onClick={() => void save()} data-testid="fb-save">
              {t('fb.save')}
            </Btn>
            <span className="text-xs text-sub">
              {text.length} / {FEEDBACK_MAX_TEXT}
            </span>
            {saved && (
              <span role="status" className="text-sm text-sub" data-testid="fb-saved">
                {t('fb.saved')}
              </span>
            )}
          </div>
        </div>
      </Card>
      <Card
        title={t('fb.notes')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Btn
              disabled={!notes?.length}
              onClick={() =>
                notes && download(`algevia-feedback-${stamp()}.json`, JSON.stringify(feedbackJson(notes), null, 2))
              }
              data-testid="fb-export-json"
            >
              <Download size={14} aria-hidden /> JSON
            </Btn>
            <Btn
              disabled={!notes?.length}
              onClick={() =>
                notes &&
                download(
                  `algevia-feedback-${stamp()}.md`,
                  feedbackMarkdown(notes, {
                    title: t('fb.title'),
                    exported: t('fb.exported'),
                    open: t('fb.open'),
                    done: t('fb.done'),
                    none: t('fb.none'),
                    type: typeName,
                    area: areaName,
                  }),
                  'text/markdown',
                )
              }
              data-testid="fb-export-md"
            >
              <FileText size={14} aria-hidden /> Markdown
            </Btn>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label={t('fb.filter')}>
          {(['open', 'done', 'all'] as const).map((f) => (
            <Btn
              key={f}
              variant={filter === f ? 'primary' : 'ghost'}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              data-testid={`fb-filter-${f}`}
            >
              {f === 'all' ? t('fb.all') : t(`fb.${f}`)}
              {f !== 'all' && ` (${count(f)})`}
            </Btn>
          ))}
        </div>
        {notes === null ? (
          <p className="text-sub">{t('common.loading')}</p>
        ) : !shown.length ? (
          <p className="text-sm text-sub" data-testid="fb-empty">
            {t('fb.none')}
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="fb-list">
            {shown.map((n) => (
              <li
                key={n.id}
                className={`rounded-md border border-line p-3 ${n.data.status === 'done' ? 'opacity-70' : ''}`}
                data-testid="fb-note"
              >
                <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sub">
                  <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-ink">{typeName(n.data.type)}</span>
                  <span>{areaName(n.data.area)}</span>
                  <span>{fmt(n.data.createdAt)}</span>
                  {n.data.status === 'done' && (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 size={12} aria-hidden /> {t('fb.done')}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm" dir="auto">
                  {n.data.text}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {n.data.status === 'open' ? (
                    <Btn variant="ghost" onClick={() => void setFeedbackStatus(n, 'done')} data-testid="fb-mark-done">
                      <CheckCircle2 size={14} aria-hidden /> {t('fb.markDone')}
                    </Btn>
                  ) : (
                    <Btn variant="ghost" onClick={() => void setFeedbackStatus(n, 'open')} data-testid="fb-reopen">
                      <RotateCcw size={14} aria-hidden /> {t('fb.reopen')}
                    </Btn>
                  )}
                  <DeleteButton onDelete={() => void removeFeedback(n.id)} testId="fb-delete" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
