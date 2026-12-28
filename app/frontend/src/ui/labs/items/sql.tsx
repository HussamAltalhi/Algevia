// B08: free practice in the existing SQL sandbox (D-73): one SELECT on made-up tables, in a worker of its own, in
// memory, read-only, with a limit on rows and time. Nothing is recorded and nothing leaves the device.
import { useRef, useState } from 'react';
import {
  DATABASES,
  databaseOf,
  EXAMPLES,
  planMeaning,
  planRows,
  TASKS,
  type DbId,
  type Example,
} from '../../../labs/sql-practice.ts';
import type { Bi } from '../../../learn/types.ts';
import { compareRows, type CompareResult } from '../../../sandbox/compare.ts';
import { runSandbox, type SandboxOutcome } from '../../../sandbox/client.ts';
import { MAX_ROWS, TIME_LIMIT_MS, type SandboxTable } from '../../../sandbox/sql.ts';
import { RowsGrid } from '../../assessment.tsx';
import { Btn, Field, Select, useT } from '../../kit.tsx';
import { CodeBlock, FieldError } from '../../parts.tsx';
import { CodeNotes, Verdict } from '../cs1.tsx';
import { bi, Choice, Note, panel, Text, useBi } from '../kit.tsx';

type Outcome =
  | { k: 'rows'; out: SandboxOutcome }
  | { k: 'plan'; out: SandboxOutcome }
  | { k: 'check'; out: SandboxOutcome; ref: SandboxOutcome; diff: CompareResult | null };

/** One query field with its result. A changed query hides the old result, also one that is still on its way. */
function useQuery(start: string) {
  const [sql, setText] = useState(start);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Outcome | null>(null);
  const turn = useRef(0);
  const setSql = (s: string) => {
    turn.current++;
    setText(s);
    setOut(null);
    setBusy(false);
  };
  const ask = async (work: () => Promise<Outcome>) => {
    const mine = ++turn.current;
    setBusy(true);
    const o = await work();
    if (mine !== turn.current) return;
    setOut(o);
    setBusy(false);
  };
  const run = (tables: SandboxTable[]) => ask(async () => ({ k: 'rows', out: await runSandbox(tables, sql) }));
  const plan = (tables: SandboxTable[]) =>
    ask(async () => ({ k: 'plan', out: await runSandbox(tables, sql, undefined, undefined, true) }));
  const check = (tables: SandboxTable[], ref: string, ordered: boolean) =>
    ask(async () => {
      const mine = await runSandbox(tables, sql);
      const good = await runSandbox(tables, ref);
      return {
        k: 'check',
        out: mine,
        ref: good,
        diff:
          mine.ok && good.ok
            ? compareRows({ cols: good.result.columns.length, rows: good.result.rows, ordered }, mine.result)
            : null,
      };
    });
  return { sql, setSql, busy, out, run, plan, check };
}
type Query = ReturnType<typeof useQuery>;

function QueryField({ q }: { q: Query }) {
  const t = useT();
  return (
    <Field label={t('sandbox.query')}>
      <textarea
        className="code focus-ring w-full rounded-md border border-control bg-surface p-2"
        dir="ltr"
        rows={Math.min(14, Math.max(4, q.sql.split('\n').length + 1))}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        value={q.sql}
        onChange={(e) => q.setSql(e.target.value)}
        data-testid="lab-sql"
      />
    </Field>
  );
}
function Tables({ db }: { db: DbId }) {
  const w = useBi();
  const d = databaseOf(db);
  return (
    <section className="flex min-w-0 flex-col gap-2" data-testid="tables">
      <Note>
        <Text b={d.about} />
      </Note>
      <div className="flex flex-wrap gap-4" aria-label={w(bi('Tables', 'الجداول'))} role="group">
        {d.tables.map((x) => (
          <RowsGrid key={x.name} columns={x.columns} rows={x.rows} caption={x.name} />
        ))}
      </div>
    </section>
  );
}
function Failure({ out }: { out: Extract<SandboxOutcome, { ok: false }> }) {
  const t = useT();
  return (
    <FieldError testId="lab-sql-error">
      {t(`sandbox.err.${out.code}`, { s: TIME_LIMIT_MS / 1000 })}
      {out.message && (
        <code className="ms-1 break-words text-xs" dir="ltr">
          {out.message}
        </code>
      )}
    </FieldError>
  );
}
function Rows({ out }: { out: Extract<SandboxOutcome, { ok: true }> }) {
  const t = useT();
  return (
    <>
      <RowsGrid
        columns={out.result.columns}
        rows={out.result.rows}
        caption={t('sandbox.rows', { n: out.result.rows.length, ms: out.result.ms })}
      />
      {out.result.truncated && <Note>{t('sandbox.truncated', { n: MAX_ROWS })}</Note>}
    </>
  );
}
function Plan({ out }: { out: Extract<SandboxOutcome, { ok: true }> }) {
  const w = useBi();
  const t = useT();
  if (!out.result.rows.length)
    return (
      <Note testId="lab-sql-noplan">
        <Text
          b={bi(
            'SQLite names no step for this text. Run it to see whether it is a query that can be answered here.',
            'لا يذكر SQLite أي خطوة لهذا النص. نفّذه لترى هل هو استعلام يمكن الإجابة عنه هنا.',
          )}
        />
      </Note>
    );
  return (
    <>
      <CodeNotes
        label={w(bi('How SQLite would answer the query', 'كيف سيجيب SQLite عن الاستعلام'))}
        testId="lab-sql-plan"
        items={planRows(out.result.rows).map((r) => ({
          code: r.detail,
          note: w(planMeaning(r.detail)),
          depth: r.depth,
        }))}
      />
      {out.result.truncated && <Note testId="lab-sql-plan-cut">{t('sandbox.truncated', { n: MAX_ROWS })}</Note>}
      <Note>
        <Text
          b={bi(
            'This is the plan only; the query was not run. The tables here have no indexes. Another version of SQLite can choose another plan.',
            'هذه هي الخطة فقط، ولم يُنفَّذ الاستعلام. ولا فهارس للجداول هنا. وقد يختار إصدار آخر من SQLite خطة أخرى.',
          )}
        />
      </Note>
    </>
  );
}
function Compared({ o }: { o: Extract<Outcome, { k: 'check' }> }) {
  const t = useT();
  const { diff, ref, out } = o;
  if (!ref.ok) return <Failure out={ref} />;
  if (!diff || !out.ok) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="lab-sql-verdict" data-reason={diff.reason ?? ''}>
      <Verdict good={diff.ok}>
        {diff.ok
          ? t('lab.same')
          : t(`lab.diff.${diff.reason}`, { cols: ref.result.columns.length, row: diff.firstDiff + 1 })}
      </Verdict>
      {diff.missing.length > 0 && (
        <RowsGrid columns={ref.result.columns} rows={diff.missing} caption={t('lab.missing')} />
      )}
      {diff.extra.length > 0 && <RowsGrid columns={out.result.columns} rows={diff.extra} caption={t('lab.extra')} />}
    </div>
  );
}
function QueryResult({ q }: { q: Query }) {
  const o = q.out;
  return (
    <div className="flex min-w-0 flex-col gap-3" aria-live="polite" data-testid="lab-sql-result">
      {o && (o.out.ok ? o.k === 'plan' ? <Plan out={o.out} /> : <Rows out={o.out} /> : <Failure out={o.out} />)}
      {o?.k === 'check' && <Compared o={o} />}
    </div>
  );
}

// ---------------------------------------------------------------- free practice
function Practice({ start }: { start: Example }) {
  const w = useBi();
  const t = useT();
  const [db, setDb] = useState<DbId>(start.db);
  const q = useQuery(start.sql);
  const tables = databaseOf(db).tables;
  return (
    <div className="flex flex-col gap-4">
      <Choice
        label={w(bi('Database', 'قاعدة البيانات'))}
        value={db}
        onChange={(id) => {
          setDb(id);
          q.setSql(`SELECT *\nFROM ${databaseOf(id).tables[0].name}`);
        }}
        options={DATABASES}
        testId="lab-sql-db"
      />
      <Tables db={db} />
      <QueryField q={q} />
      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" onClick={() => void q.run(tables)} disabled={q.busy} data-testid="lab-sql-run">
          {q.busy ? t('sandbox.running') : t('sandbox.run')}
        </Btn>
        <Btn onClick={() => void q.plan(tables)} disabled={q.busy} data-testid="lab-sql-explain">
          {w(bi('Show the plan', 'اعرض الخطة'))}
        </Btn>
      </div>
      <QueryResult q={q} />
    </div>
  );
}

// ---------------------------------------------------------------- tasks
function Tasks({ start }: { start: string }) {
  const w = useBi();
  const [id, setId] = useState(start);
  const i = Math.max(
    0,
    TASKS.findIndex((x) => x.id === id),
  );
  return (
    <div className="flex flex-col gap-4">
      <Field label={w(bi('Task', 'المهمة'))}>
        <Select value={TASKS[i].id} onChange={(e) => setId(e.target.value)} data-testid="task-pick">
          {TASKS.map((x, k) => (
            <option key={x.id} value={x.id}>
              {k + 1} · {w(databaseOf(x.db).title)}
            </option>
          ))}
        </Select>
      </Field>
      <TaskView key={TASKS[i].id} i={i} />
    </div>
  );
}
function TaskView({ i }: { i: number }) {
  const w = useBi();
  const t = useT();
  const task = TASKS[i];
  const { tables } = databaseOf(task.db);
  const q = useQuery(`SELECT *\nFROM ${tables[0].name}`);
  const [shown, setShown] = useState(false);
  return (
    <>
      <p className="max-w-prose font-medium" data-testid="task-text">
        <Text b={task.text} />
      </p>
      <Tables db={task.db} />
      <QueryField q={q} />
      <div className="flex flex-wrap gap-2">
        <Btn
          variant="primary"
          onClick={() => void q.check(tables, task.ref, task.ordered)}
          disabled={q.busy}
          data-testid="lab-sql-check"
        >
          {q.busy ? t('sandbox.running') : w(bi('Run and compare', 'نفّذ وقارن'))}
        </Btn>
        <Btn onClick={() => setShown(!shown)} aria-expanded={shown} data-testid="lab-sql-ref">
          {w(shown ? bi('Hide the solution', 'أخفِ الحل') : bi('Show a solution', 'اعرض حلًا'))}
        </Btn>
      </div>
      {shown && <CodeBlock code={task.ref} label={w(bi('Solution', 'الحل'))} testId="lab-sql-solution" />}
      <QueryResult q={q} />
    </>
  );
}

const LIMITS: Bi = bi(
  `The queries run on this device in a real SQLite, in memory. One \`SELECT\` or \`WITH\`, at most ${MAX_ROWS} rows and ${TIME_LIMIT_MS / 1000} seconds; the tables cannot be changed. Nothing is recorded.`,
  `تُنفَّذ الاستعلامات على هذا الجهاز في SQLite حقيقي داخل الذاكرة. استعلام \`SELECT\` أو \`WITH\` واحد، و${MAX_ROWS} صف و${TIME_LIMIT_MS / 1000} ثوانٍ على الأكثر، ولا يمكن تعديل الجداول. ولا يُسجَّل شيء.`,
);
const task = (id: string, title: Bi) => ({ title, start: id });
export default [
  panel<Example>({
    id: 'practice',
    title: bi('Free practice', 'تدريب حر'),
    how: [
      bi('Choose a database, read its tables and write a query.', 'اختر قاعدة بيانات واقرأ جداولها ثم اكتب استعلامًا.'),
      bi(
        'Change one of the examples: another condition, another group, another order.',
        'غيّر أحد الأمثلة: شرطًا آخر أو تجميعًا آخر أو ترتيبًا آخر.',
      ),
      bi(
        '“Show the plan” tells how the database would find the rows.',
        'يبيّن زر «اعرض الخطة» كيف ستصل قاعدة البيانات إلى الصفوف.',
      ),
    ],
    exact: LIMITS,
    presets: EXAMPLES.map((x) => ({ title: x.title, start: x })),
    View: Practice,
  }),
  panel<string>({
    id: 'tasks',
    title: bi('Tasks', 'مهام'),
    how: [
      bi('Choose a task and write a query for it.', 'اختر مهمة واكتب استعلامًا لها.'),
      bi(
        'Your rows are compared with those of a reference query. Column names do not matter; the order counts only where the task asks for it.',
        'تُقارن صفوفك بصفوف استعلام مرجعي. لا تهم أسماء الأعمدة، ولا يهم الترتيب إلا حيث تطلبه المهمة.',
      ),
    ],
    exact: {
      en: `${LIMITS.en} The same rows on these tables do not prove that a query is right for all data.`,
      ar: `${LIMITS.ar} وتطابق الصفوف على هذه الجداول لا يثبت صحة الاستعلام لكل البيانات.`,
    },
    presets: [
      task('cheap', bi('Filter and sort', 'تصفية وترتيب')),
      task('unsold', bi('Rows without a partner', 'صفوف بلا مقابل')),
      task('running', bi('Running total', 'مجموع تراكمي')),
      task('above', bi('Subquery', 'استعلام فرعي')),
      task('reach', bi('Recursion', 'التكرار')),
    ],
    View: Tasks,
  }),
];
