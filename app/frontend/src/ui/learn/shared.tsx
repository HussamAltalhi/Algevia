// Shared pieces of the Learn pages: links, status words, the evidence of a concept.
import { useMemo } from 'react';
import { BookOpenCheck, CircleCheck, CircleDashed } from 'lucide-react';
import { evidenceFor, type Evidence, type Records } from '../../learn/graph.ts';
import { useLessonRecords, type LessonRecord } from '../../learn/records.ts';
import type { LearnIndex, LessonEntry, PubConcept } from '../../learn/types.ts';
import { checkStates, conceptMastery } from '../../learning/concepts.ts';
import { collectEvents } from '../../learning/review.ts';
import { useSessions } from '../../learning/store.ts';
import { Field, useT } from '../kit.tsx';
import { useCheckAnswers } from '../knowledge.ts';
import { Alert } from '../parts.tsx';
import { Say } from './content.tsx';

/** `at`: the part to open it at; `path`: the learning path it is read in. */
export const lessonHref = (id: string, to: { at?: string; path?: string } = {}) =>
  `#/learn?l=${id}${to.path ? `&p=${to.path}` : ''}${to.at ? `&at=${to.at}` : ''}`;
export const subjectHref = (id: string) => `#/learn?s=${id}`;
export const textLink = 'focus-ring rounded text-accent underline underline-offset-2 hover:no-underline';
/** A link that looks like a button (kit.tsx Btn). */
export const linkButton = (primary = false) =>
  `focus-ring inline-flex w-fit items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm font-medium ${primary ? 'border-transparent bg-accent text-accent-ink hover:opacity-90' : 'border-control bg-surface hover:bg-muted'}`;
export const tile = 'focus-ring block rounded-lg border border-line bg-surface p-3 hover:border-accent';

/** What the concept evidence is read from (null while loading). */
export function useRecords(): (Records & { lessons: Map<string, LessonRecord> }) | null {
  const sessions = useSessions();
  const lessons = useLessonRecords();
  const answers = useCheckAnswers(lessons);
  return useMemo(() => {
    if (!sessions || !lessons || !answers) return null;
    const mastery = conceptMastery(collectEvents(sessions));
    const checks = checkStates(answers);
    return {
      lessons,
      mastery: (c) => mastery(c)?.level ?? 'none',
      checked: (l) => checks.get(l)?.missed.length === 0,
      finished: (l) => !!lessons.get(l)?.finishedAt,
    };
  }, [sessions, lessons, answers]);
}

const NAMED = ['objectives', 'before', 'definitions', 'formulas', 'applications', 'mistakes', 'summary', 'checks'];
/** What a part of a lesson is called where only the index is loaded (the lesson page has the titles). */
export function partName(t: ReturnType<typeof useT>, part: string | undefined): string | null {
  const m = /^([se])([1-9]\d?)$/.exec(part ?? '');
  if (m) return t(m[1] === 's' ? 'learn.at.section' : 'learn.at.example', { n: m[2] });
  return part && NAMED.includes(part) ? t(`learn.part.${part}`) : null;
}
export function LessonStatus({ r }: { r: LessonRecord | undefined }) {
  const t = useT();
  const state = r?.finishedAt ? 'finished' : r ? 'started' : 'new';
  const Icon = state === 'finished' ? BookOpenCheck : CircleDashed;
  if (state === 'new') return null;
  const part = state === 'started' ? partName(t, r?.place?.part) : null;
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs ${state === 'finished' ? 'text-success' : 'text-sub'}`}
      data-testid="lesson-status"
      data-state={state}
    >
      <Icon size={13} aria-hidden /> {part ? t('learn.at', { part }) : t(`learn.status.${state}`)}
    </span>
  );
}
/** `resume`: the link goes on where reading stopped. */
export function LessonRow({
  entry,
  r,
  path,
  resume = false,
}: {
  entry: LessonEntry;
  r: LessonRecord | undefined;
  path?: string;
  resume?: boolean;
}) {
  const t = useT();
  return (
    <a
      href={lessonHref(entry.id, { path, at: resume ? r?.place?.part : undefined })}
      className={`${tile} flex flex-wrap items-center gap-x-3 gap-y-1`}
      data-lesson={entry.id}
    >
      <span className="font-medium">
        <Say b={entry.title} />
      </span>
      <span className="ms-auto flex flex-wrap items-center gap-x-3 text-xs text-sub">
        <LessonStatus r={r} />
        <span>{t(`learn.level.${entry.level}`)}</span>
        <span>{t('learn.minutes', { n: entry.minutes })}</span>
      </span>
    </a>
  );
}

const EVIDENCE_CLS: Record<Evidence, string> = {
  practised: 'text-success',
  checked: 'text-success',
  read: 'text-sub',
  assumed: 'text-sub',
  none: 'text-warning',
};
export function EvidenceLabel({ e }: { e: Evidence }) {
  const t = useT();
  const Icon = e === 'practised' || e === 'checked' ? CircleCheck : CircleDashed;
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${EVIDENCE_CLS[e]}`} data-evidence={e}>
      <Icon size={13} aria-hidden /> {t(`learn.evidence.${e}`)}
    </span>
  );
}
export function ConceptLine({ c, records }: { c: PubConcept; records: Records | null }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
      {c.lesson ? (
        <a href={lessonHref(c.lesson)} className={textLink}>
          <Say b={c.name} />
        </a>
      ) : (
        <Say b={c.name} />
      )}
      {records && <EvidenceLabel e={evidenceFor(c, records)} />}
    </span>
  );
}

/** Domains whose terms and formulas are not on this device while it is offline: said, not hidden. */
export function MissingNote({ x, missing }: { x: LearnIndex; missing: string[] }) {
  const t = useT();
  if (!missing.length) return null;
  const names = missing.map((id) => x.domains.find((d) => d.id === id)!.title[t.lang]);
  return <Alert tone="warning">{t('learn.missing', { list: names.join(t.lang === 'ar' ? '، ' : ', ') })}</Alert>;
}
export function SearchField({
  value,
  onChange,
  label,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  testId: string;
}) {
  return (
    <Field label={label} className="w-full sm:w-80">
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="focus-ring rounded-md border border-control bg-surface px-2.5 py-1.5"
      />
    </Field>
  );
}
