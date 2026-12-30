// Truth table and circuit of a Boolean expression.
import { useMemo, useState } from 'react';
import { useT } from '../kit.tsx';
import { MathTex } from '../math.tsx';
import { BoolError, parseBool, truthTable } from '../../viz/models.ts';
import Circuit from './Circuit.tsx';
import { ExprInput, Note } from './controls.tsx';

export default function TruthTool({ start }: { start: { src: string } }) {
  const t = useT();
  const [src, setSrc] = useState(start.src);
  const res = useMemo(() => {
    try {
      const expr = parseBool(src);
      return { table: truthTable(expr), expr, error: '' };
    } catch (e) {
      if (e instanceof BoolError)
        return { table: null, expr: null, error: t('viz.disc.boolError', { pos: e.pos + 1 }) };
      throw e;
    }
  }, [src, t]);
  return (
    <div className="flex flex-col gap-2">
      <ExprInput label="F =" value={src} onChange={setSrc} error={res.error} testid="bool-f" />
      <Note>{t('viz.disc.boolSyntax')}</Note>
      {res.table && (
        <>
          <div className="overflow-x-auto" dir="ltr">
            <table className="text-sm tabular-nums" data-testid="truth-table">
              <thead>
                <tr className="border-b border-line">
                  <th className="px-2 text-sub">#</th>
                  {res.table.vars.map((v) => (
                    <th key={v} className="px-3">
                      {v}
                    </th>
                  ))}
                  <th className="px-3">F</th>
                </tr>
              </thead>
              <tbody>
                {res.table.rows.map((r) => (
                  <tr key={r.r} className={r.f ? 'bg-accent/10' : ''}>
                    <td className="px-2 text-sub">{r.r}</td>
                    {r.bits.map((b, i) => (
                      <td key={i} className="px-3 text-center">
                        {b}
                      </td>
                    ))}
                    <td className="px-3 text-center font-semibold">{r.f}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm" data-testid="minterms">
            {t('viz.disc.minterms', { n: res.table.minterms.length, total: res.table.rows.length })}{' '}
            <MathTex
              tex={res.table.minterms.length ? `F = \\textstyle\\sum m(${res.table.minterms.join(',')})` : 'F = 0'}
            />
          </p>
          {res.expr && <Circuit expr={res.expr} />}
        </>
      )}
    </div>
  );
}
