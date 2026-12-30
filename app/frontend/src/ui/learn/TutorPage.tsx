// Algevia 4.0 Release T (A10): the step-by-step tutor. The learner writes the next line; src/learn/tutor.ts decides
// whether it is equivalent to the line before, and says so when it cannot decide. Nothing is recorded: the tutor is a
// place to try, and hints or a shown solution would make its results no evidence of mastery.
import '../../i18n/learn.strings.ts';
import { useCallback, useId, useMemo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { CircleCheck, Lightbulb } from 'lucide-react';
import {
  boolText,
  checkStep,
  lineTex,
  makeProblem,
  nextStep,
  ownProblem,
  solutionFrom,
  tableParts,
  TUTOR_KINDS,
  wrongRow,
  type Said,
  type TutorKind,
  type TutorProblem,
  type Verdict,
} from '../../learn/tutor.ts';
import { evalBool } from '../../viz/models.ts';
import { Btn, Card, Field, Select, useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { Alert, FieldError, PageHeader, TableFrame, Tabs } from '../parts.tsx';
import { useHashChoice } from '../useHashParam.ts';

type Level = 1 | 2 | 3;
let count = 0;
const seed = () => `${Date.now()}-${count++}`;

/** Values inside a sentence stay left to right and look like the formulas beside them. */
function useSay() {
  const t = useT();
  return (prefix: string, s: Said) =>
    t(
      `${prefix}.${s.code}`,
      Object.fromEntries(
        Object.entries(s.p ?? {}).map(([k, v]) => [
          k,
          `\u2066${v.replace(/ \* /g, ' × ').replace(/\*/g, '×').replace(/-/g, '−')}\u2069`,
        ]),
      ),
    );
}
function Lines({ kind, lines }: { kind: TutorKind; lines: string[] }) {
  return (
    <div className="flex flex-col gap-1">
      {lines.map((l, i) => {
        const tex = lineTex(kind, l);
        return tex ? (
          <MathTex key={i} tex={tex} />
        ) : (
          <code key={i} dir="ltr">
            {l}
          </code>
        );
      })}
    </div>
  );
}
const hintKey = (code: string, kind: TutorKind) =>
  kind === 'arithmetic' ? 'tutor.hint.order' : code.startsWith('law.') ? 'tutor.hint.law' : `tutor.hint.${code}`;

function Input({
  kind,
  value,
  onChange,
  onEnter,
}: {
  kind: TutorKind;
  value: string[];
  onChange: (v: string[]) => void;
  onEnter: () => void;
}) {
  const t = useT();
  const id = useId();
  const [last, setLast] = useState(0);
  const put = (i: number, s: string) => onChange(value.map((x, j) => (j === i ? s : x)));
  const insert = (sym: string) => {
    const el = document.getElementById(`${id}-${last}`) as HTMLInputElement;
    const at = el.selectionStart ?? el.value.length;
    // shown at once, so that the next key or symbol already finds the right place
    flushSync(() => put(last, value[last].slice(0, at) + sym + value[last].slice(el.selectionEnd ?? at)));
    el.focus();
    el.setSelectionRange(at + sym.length, at + sym.length);
  };
  return (
    <div className="flex flex-col gap-2">
      {value.map((v, i) => {
        const tex = v.trim() ? lineTex(kind, v) : null;
        return (
          <div key={i} className="flex flex-wrap items-center gap-3">
            <input
              id={`${id}-${i}`}
              dir="ltr"
              value={v}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-label={value.length > 1 ? t('tutor.lineN', { n: i + 1 }) : t('tutor.line')}
              data-testid={`tutor-line-${i}`}
              onFocus={() => setLast(i)}
              onChange={(e) => put(i, e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onEnter()}
              className="focus-ring code w-full max-w-md rounded-md border border-control bg-surface px-3 py-2"
            />
            {tex && <MathTex tex={tex} />}
          </div>
        );
      })}
      {kind === 'boolean' && (
        <div className="flex flex-wrap gap-1" dir="ltr" role="group" aria-label={t('tutor.symbols')}>
          {['¬', '∧', '∨', '⊕', '(', ')', '0', '1'].map((s) => (
            <Btn key={s} onClick={() => insert(s)} className="code min-w-9 justify-center">
              {s}
            </Btn>
          ))}
        </div>
      )}
    </div>
  );
}

function StepsTutor({ pb }: { pb: TutorProblem }) {
  const t = useT();
  const say = useSay();
  const [done, setDone] = useState<string[][]>([pb.lines]); // accepted lines, the problem first
  const [typed, setTyped] = useState<string[]>(() => pb.lines.map(() => ''));
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [hints, setHints] = useState(0);
  const [solution, setSolution] = useState(false);
  const now = done[done.length - 1];
  const step = useMemo(() => nextStep(pb, now), [pb, now]);
  const finished = (verdict?.state === 'accepted' && verdict.done) || (done.length > 1 && !step && !!pb.chain);
  const check = () => {
    const v = checkStep(pb, now, typed);
    setVerdict(v);
    if (v.state !== 'accepted') return;
    setDone([...done, typed]);
    setTyped(pb.lines.map(() => ''));
    setHints(0);
  };
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col gap-3" data-testid="tutor-lines">
        {done.map((l, i) => (
          <li key={i} className="flex items-start gap-3">
            {i ? (
              <CircleCheck size={16} aria-label={t('tutor.accepted')} className="mt-1.5 shrink-0 text-success" />
            ) : (
              <span className="w-4 shrink-0" />
            )}
            <Lines kind={pb.kind} lines={l} />
          </li>
        ))}
      </ol>
      {finished ? (
        <Alert tone="success" testId="tutor-done">
          {t('tutor.done')}
        </Alert>
      ) : (
        <>
          <p className="text-sm text-sub">{t(`tutor.goal.${pb.kind}`)}</p>
          <Input kind={pb.kind} value={typed} onChange={setTyped} onEnter={check} />
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" onClick={check} data-testid="tutor-check">
              {t('tutor.check')}
            </Btn>
            <Btn
              onClick={() => setHints(Math.min(3, hints + 1))}
              disabled={hints >= 3 || !step}
              data-testid="tutor-hint"
            >
              <Lightbulb size={14} aria-hidden /> {t(hints ? 'tutor.moreHint' : 'tutor.hintBtn')}
            </Btn>
            <Btn
              onClick={() => setSolution(!solution)}
              disabled={!step}
              aria-expanded={solution}
              data-testid="tutor-solution"
            >
              {t('tutor.solution')}
            </Btn>
          </div>
        </>
      )}
      <div role="status" className="flex flex-col gap-3 empty:hidden">
        {verdict && !finished && (
          <Alert
            still
            testId="tutor-verdict"
            tone={verdict.state === 'accepted' ? 'success' : verdict.state === 'wrong' ? 'danger' : 'info'}
          >
            <span data-state={verdict.state}>
              {verdict.state === 'accepted'
                ? t('tutor.accepted')
                : verdict.state === 'same'
                  ? t('tutor.same')
                  : verdict.state === 'wrong'
                    ? say('tutor.wrong', verdict)
                    : t(`tutor.unsupported.${verdict.code}`)}
            </span>
          </Alert>
        )}
        {!finished && hints > 0 && step && (
          <Alert still testId="tutor-hints">
            <p>{t(hintKey(step.code, pb.kind))}</p>
            {hints > 1 && <p>{say('tutor.step', step)}</p>}
            {hints > 2 && <Lines kind={pb.kind} lines={step.lines} />}
          </Alert>
        )}
        {!finished && !step && <p className="text-sm text-sub">{t('tutor.noChain')}</p>}
      </div>
      {solution && !finished && (
        <ol className="flex flex-col gap-3 rounded-md border border-line p-3" data-testid="tutor-worked">
          {solutionFrom(pb, now).map((s, i) => (
            <li key={i} className="flex flex-col gap-1">
              <span className="text-sm text-sub">{say('tutor.step', s)}</span>
              <Lines kind={pb.kind} lines={s.lines} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** A truth table with one column for every part of the formula; `cell` draws what stands in column i and row k. */
function BoolTable({
  of: { vars, rows, parts },
  label,
  testId,
  cell,
  marked,
}: {
  of: ReturnType<typeof tableParts>;
  label: string;
  testId: string;
  cell: (i: number, k: number) => ReactNode;
  marked?: (i: number, k: number) => boolean;
}) {
  const box = 'border border-line px-2 py-1 text-center';
  return (
    <TableFrame label={label}>
      <table dir="ltr" className="text-sm tabular-nums" data-testid={testId}>
        <thead className="bg-muted">
          <tr>
            {[...vars, ...parts.map((p) => boolText(p))].map((h) => (
              <th key={h} scope="col" className={`${box} code`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, k) => (
            <tr key={k}>
              {vars.map((v) => (
                <td key={v} className={box}>
                  {r[v]}
                </td>
              ))}
              {parts.map((_, i) => (
                <td key={i} className={`${box} ${marked?.(i, k) ? 'bg-danger-soft' : ''}`}>
                  {cell(i, k)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TableFrame>
  );
}
/** Truth tables: the learner fills one column after another; inner parts come first. */
function TableTutor({ pb }: { pb: TutorProblem }) {
  const t = useT();
  const say = useSay();
  const table = useMemo(() => tableParts(pb.lines[0]), [pb]);
  const { rows, parts } = table;
  const [bits, setBits] = useState<(0 | 1 | null)[][]>(() => parts.map(() => rows.map(() => null)));
  const [checked, setChecked] = useState(false);
  const [solution, setSolution] = useState(false);
  // help with one column: which one, its rule, and at last the column itself
  const [help, setHelp] = useState<{ i: number; n: number } | null>(null);
  const open = (i: number) => bits[i].includes(null) || !!wrongRow(parts[i], rows, bits[i] as (0 | 1)[]);
  const left = parts.findIndex((_, i) => open(i));
  const going = !!help && open(help.i);
  const hint = () => {
    const now = going ? { i: help.i, n: help.n + 1 } : { i: left, n: 1 };
    setHelp(now);
    if (now.n < 3) return;
    setChecked(false);
    setBits(bits.map((c, j) => (j === now.i ? rows.map((r) => evalBool(parts[j], r) as 0 | 1) : c)));
  };
  const wrong = checked
    ? parts.map((p, i) => (bits[i].includes(null) ? null : wrongRow(p, rows, bits[i] as (0 | 1)[])))
    : [];
  const complete = bits.every((c) => !c.includes(null));
  const right = checked && complete && wrong.every((x) => !x);
  const flip = (i: number, r: number) => {
    setChecked(false);
    setBits(bits.map((c, j) => (j === i ? c.map((b, k) => (k === r ? (b === 1 ? 0 : b === 0 ? 1 : 0) : b)) : c)));
  };
  const first = wrong.findIndex(Boolean);
  const name = (i: number) => `\u2066${boolText(parts[i])}\u2069`;
  return (
    <div className="flex flex-col gap-4">
      <Lines kind="table" lines={pb.lines} />
      <p className="text-sm text-sub">{t('tutor.goal.table')}</p>
      <BoolTable
        of={table}
        label={t('learn.tool.truth')}
        testId="tutor-table"
        marked={(i, k) => wrong[i]?.row === k}
        cell={(i, k) => (
          <button
            type="button"
            onClick={() => flip(i, k)}
            data-testid={`cell-${i}-${k}`}
            aria-label={t('tutor.cell', { f: boolText(parts[i]), n: k + 1, v: bits[i][k] ?? '–' })}
            className="focus-ring code h-8 w-10 rounded-md border border-control bg-surface"
          >
            {bits[i][k] ?? ''}
          </button>
        )}
      />
      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" onClick={() => setChecked(true)} data-testid="tutor-check">
          {t('tutor.check')}
        </Btn>
        <Btn onClick={hint} disabled={left < 0} data-testid="tutor-hint">
          <Lightbulb size={14} aria-hidden /> {t(going ? 'tutor.moreHint' : 'tutor.hintBtn')}
        </Btn>
        <Btn onClick={() => setSolution(!solution)} aria-expanded={solution} data-testid="tutor-solution">
          {t('tutor.solution')}
        </Btn>
      </div>
      <div role="status" className="flex flex-col gap-3 empty:hidden">
        {right ? (
          <Alert still tone="success" testId="tutor-done">
            {t('tutor.done')}
          </Alert>
        ) : first >= 0 ? (
          <Alert still tone="danger" testId="tutor-verdict">
            {say('tutor.wrong', wrong[first]!)}
          </Alert>
        ) : checked ? (
          <Alert still testId="tutor-verdict">
            {t(bits.some((c) => !c.includes(null)) ? 'tutor.columnsRight' : 'tutor.unsupported.empty')}
          </Alert>
        ) : null}
        {help && !right && (
          <Alert still testId="tutor-hints">
            <p>{t(help.n > 2 ? 'tutor.hint.filled' : 'tutor.hint.column', { f: name(help.i) })}</p>
            {help.n > 1 && <p>{t(`tutor.rule.${parts[help.i].t}`)}</p>}
          </Alert>
        )}
      </div>
      {solution && (
        <div className="flex flex-col gap-3 rounded-md border border-line p-3" data-testid="tutor-worked">
          <BoolTable
            of={table}
            label={t('tutor.solution')}
            testId="tutor-worked-table"
            cell={(i, k) => evalBool(parts[i], rows[k])}
          />
          <ol className="flex list-decimal flex-col gap-1 ps-5 text-sm">
            {parts.map((p, i) => (
              <li key={i}>
                <bdi className="code">{boolText(p)}</bdi>: {t(`tutor.rule.${p.t}`)}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export default function TutorPage() {
  const t = useT();
  const [kind, setKind] = useState<TutorKind>('equation');
  const [level, setLevel] = useState<Level>(1);
  const [pb, setPb] = useState<{ id: string; pb: TutorProblem }>(() => {
    const id = seed();
    return { id, pb: makeProblem('equation', 1, id) };
  });
  const [own, setOwn] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fresh = useCallback((k: TutorKind, l: Level) => {
    const id = seed();
    setKind(k);
    setLevel(l);
    setPb({ id, pb: makeProblem(k, l, id) });
    setOwn(null);
    setError(null);
  }, []);
  useHashChoice(
    'k',
    useCallback((k) => (TUTOR_KINDS as readonly string[]).includes(k) && fresh(k as TutorKind, 1), [fresh]),
  );
  const start = () => {
    const p = ownProblem(kind, own!);
    if ('code' in p) return setError(p.code);
    setPb({ id: seed(), pb: p });
    setOwn(null);
    setError(null);
  };
  return (
    <div className="flex flex-col gap-4">
      <PageHeader route="tutor" title={t('nav.tutor')} intro={t('tutor.intro')} />
      <Tabs
        label={t('nav.tutor')}
        testId="tutor-kinds"
        value={kind}
        onChange={(k) => fresh(k, level)}
        items={TUTOR_KINDS.map((id) => ({ id, label: t(`tutor.kind.${id}`) }))}
      />
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('tutor.level')}>
          <Select
            value={level}
            onChange={(e) => fresh(kind, Number(e.target.value) as Level)}
            data-testid="tutor-level"
          >
            {([1, 2, 3] as const).map((l) => (
              <option key={l} value={l}>
                {t(`learn.level.${['beginner', 'intermediate', 'advanced'][l - 1]}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Btn onClick={() => fresh(kind, level)} data-testid="tutor-new">
          {t('tutor.new')}
        </Btn>
        <Btn
          onClick={() => {
            setOwn(own ? null : Array.from({ length: kind === 'system' ? 3 : 1 }, () => ''));
            setError(null);
          }}
          aria-expanded={!!own}
          data-testid="tutor-own"
        >
          {t('tutor.own')}
        </Btn>
      </div>
      {own && (
        <Card title={t('tutor.own')}>
          <div className="flex flex-col gap-3">
            <p className="text-sm text-sub">{t(`tutor.own.${kind}`)}</p>
            <Input kind={kind === 'table' ? 'boolean' : kind} value={own} onChange={setOwn} onEnter={start} />
            {error && <FieldError testId="tutor-own-error">{t(`tutor.ownError.${error}`)}</FieldError>}
            <Btn variant="primary" className="w-fit" onClick={start} data-testid="tutor-own-start">
              {t('tutor.start')}
            </Btn>
          </div>
        </Card>
      )}
      <Card>
        {pb.pb.kind === 'table' ? <TableTutor key={pb.id} pb={pb.pb} /> : <StepsTutor key={pb.id} pb={pb.pb} />}
      </Card>
      <p className="text-sm text-sub">{t('tutor.note')}</p>
    </div>
  );
}
