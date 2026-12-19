// Algevia 3.1 Release K (D-73): the local SQL sandbox under an SQL exercise (CS03, CS10). The learner can run their own
// SELECT against the exercise's synthetic tables; the query runs in a throw-away in-memory database in a worker and
// never touches the device's results, the private cloud database or the network. It is a tool to explore, not an
// answer check: the answer field stays the only assessed input.
import { useState } from 'react';
import type { Exercise } from '../core/types.ts';
import { runSandbox, type SandboxOutcome } from '../sandbox/client.ts';
import { MAX_ROWS, sandboxStarter, sandboxTables, TIME_LIMIT_MS, type SandboxTable } from '../sandbox/sql.ts';
import { Btn, useT } from './kit.tsx';

function Grid({ columns, rows, caption }: { columns: string[]; rows: (number | string | null)[][]; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="code mt-1 border-collapse text-xs" dir="ltr">
        <caption className="text-start text-xs text-sub">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i} className="border border-line px-2 py-0.5 text-start font-semibold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className="border border-line px-2 py-0.5">
                  {v === null ? 'NULL' : String(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SqlSandbox({ ex }: { ex: Exercise }) {
  const t = useT();
  const tables: SandboxTable[] | null = sandboxTables(ex.category, ex.data);
  const [sql, setSql] = useState(() => sandboxStarter(ex.data));
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<SandboxOutcome | null>(null);
  if (!tables) return null;
  const run = async () => {
    setBusy(true);
    setOut(await runSandbox(tables, sql));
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
          }}
          disabled={busy}
        >
          {t('sandbox.reset')}
        </Btn>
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
      </div>
    </details>
  );
}
