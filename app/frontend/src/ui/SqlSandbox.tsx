// Algevia 3.1 Release K (D-73): the local SQL sandbox under an SQL exercise (CS03, CS10). The learner can run their own
// SELECT against the exercise's synthetic tables; the query runs in a throw-away in-memory database in a worker and
// never touches the device's results, the private cloud database or the network. It is a tool to explore, not an
// answer check: the answer field stays the only assessed input.
// Algevia 3.5 Release P (D-78): "Compare with the question's query" runs the question's own query too and shows how
// the learner's result differs (columns, missing/extra rows, order when the query sorts) by the rules of
// src/sandbox/compare.ts — still exploration only, never recorded.
import { useState } from 'react';
import type { Exercise } from '../core/types.ts';
import { runSandbox, type SandboxOutcome } from '../sandbox/client.ts';
import { compareRows, type CompareResult } from '../sandbox/compare.ts';
import { MAX_ROWS, sandboxStarter, sandboxTables, skeleton, TIME_LIMIT_MS, type SandboxTable } from '../sandbox/sql.ts';
import { RowsGrid as Grid } from './assessment.tsx';
import { Btn, useT } from './kit.tsx';

/** The question's query sorts its result when its outermost statement has ORDER BY. */
const sorts = (sql: string) => /\border\s+by\b/i.test(skeleton(sql));

export function SqlSandbox({ ex }: { ex: Exercise }) {
  const t = useT();
  const tables: SandboxTable[] | null = sandboxTables(ex.category, ex.data);
  const [sql, setSql] = useState(() => sandboxStarter(ex.data));
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<SandboxOutcome | null>(null);
  const [cmp, setCmp] = useState<{ ref: SandboxOutcome; diff: CompareResult | null } | null>(null);
  if (!tables) return null;
  const reference = sandboxStarter(ex.data);
  const run = async () => {
    setBusy(true);
    setCmp(null);
    setOut(await runSandbox(tables, sql));
    setBusy(false);
  };
  const compare = async () => {
    setBusy(true);
    const mine = await runSandbox(tables, sql);
    const ref = await runSandbox(tables, reference);
    setOut(mine);
    setCmp({
      ref,
      diff:
        mine.ok && ref.ok
          ? compareRows(
              { cols: ref.result.columns.length, rows: ref.result.rows, ordered: sorts(reference) },
              mine.result,
            )
          : null,
    });
    setBusy(false);
  };
  return (
    <details className="mt-3 rounded-md border border-line px-3 py-2" data-testid="sql-sandbox">
      <summary className="cursor-pointer text-sm font-medium">{t('sandbox.title')}</summary>
      <p className="mt-1 text-xs text-sub">{t('sandbox.intro', { rows: MAX_ROWS, s: TIME_LIMIT_MS / 1000 })}</p>
      <div className="mt-2 flex flex-wrap gap-4">
        {tables.map((tb) => (
          <Grid key={tb.name} columns={tb.columns} rows={tb.rows} caption={tb.name} />
        ))}
      </div>
      <label className="mt-2 block text-xs text-sub" htmlFor={`sql-${ex.id}`}>
        {t('sandbox.query')}
      </label>
      <textarea
        id={`sql-${ex.id}`}
        className="code focus-ring mt-1 w-full rounded-md border border-control bg-surface p-2"
        dir="ltr"
        rows={Math.min(10, Math.max(3, sql.split('\n').length + 1))}
        spellCheck={false}
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        data-testid="sql-input"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <Btn variant="primary" onClick={run} disabled={busy} data-testid="sql-run">
          {busy ? t('sandbox.running') : t('sandbox.run')}
        </Btn>
        <Btn
          onClick={() => {
            setSql(sandboxStarter(ex.data));
            setOut(null);
            setCmp(null);
          }}
          disabled={busy}
        >
          {t('sandbox.reset')}
        </Btn>
        {reference && (
          <Btn onClick={compare} disabled={busy} data-testid="sql-compare">
            {t('sandbox.compare')}
          </Btn>
        )}
      </div>
      <div className="mt-2" aria-live="polite" data-testid="sql-result">
        {out?.ok === true && (
          <>
            <Grid
              columns={out.result.columns}
              rows={out.result.rows}
              caption={t('sandbox.rows', { n: out.result.rows.length, ms: out.result.ms })}
            />
            {out.result.truncated && <p className="text-xs text-sub">{t('sandbox.truncated', { n: MAX_ROWS })}</p>}
          </>
        )}
        {out?.ok === false && (
          <p className="text-sm text-red-700 dark:text-red-400" role="alert">
            {t(`sandbox.err.${out.code}`, { s: TIME_LIMIT_MS / 1000 })}
            {out.message && (
              <code className="ms-1 text-xs" dir="ltr">
                {out.message}
              </code>
            )}
          </p>
        )}
        {cmp && (
          <div className="mt-2" data-testid="sql-compare-result" data-reason={cmp.diff?.reason ?? ''}>
            {cmp.ref.ok ? (
              <Grid
                columns={cmp.ref.result.columns}
                rows={cmp.ref.result.rows}
                caption={t('sandbox.reference', { n: cmp.ref.result.rows.length })}
              />
            ) : (
              <p className="text-sm text-sub">{t(`sandbox.err.${cmp.ref.code}`, { s: TIME_LIMIT_MS / 1000 })}</p>
            )}
            {cmp.diff &&
              (cmp.diff.ok ? (
                <p className="mt-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">{t('lab.same')}</p>
              ) : (
                <>
                  <p className="mt-1 text-sm font-medium">
                    {t(`lab.diff.${cmp.diff.reason}`, {
                      cols: cmp.ref.ok ? cmp.ref.result.columns.length : 0,
                      row: cmp.diff.firstDiff + 1,
                    })}
                  </p>
                  {cmp.diff.missing.length > 0 && (
                    <Grid
                      columns={cmp.ref.ok ? cmp.ref.result.columns : []}
                      rows={cmp.diff.missing}
                      caption={t('lab.missing')}
                    />
                  )}
                  {cmp.diff.extra.length > 0 && out?.ok && (
                    <Grid columns={out.result.columns} rows={cmp.diff.extra} caption={t('lab.extra')} />
                  )}
                </>
              ))}
          </div>
        )}
      </div>
    </details>
  );
}
