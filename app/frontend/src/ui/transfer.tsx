// Import of an exported workspace (Algevia 4.0 Release Z, G02): what the file holds is shown first, and only then written.
// Loaded when a file is chosen, because its checks need the puzzle engines.
import '../i18n/notes.strings.ts';
import { useEffect, useState } from 'react';
import { ImportError, readFileText } from '../data/io.ts';
import { listItems } from '../learning/store.ts';
import {
  applyTransfer,
  planTransfer,
  readWorkspace,
  TRANSFER_KINDS,
  type Fate,
  type TransferFile,
  type TransferPlan,
} from '../learning/transfer.ts';
import { Btn, useT } from './kit.tsx';
import { Alert, Loading, TableFrame } from './parts.tsx';

const FATES: Fate[] = ['new', 'updated', 'same', 'older'];
type Read = { file: TransferFile; plan: TransferPlan } | { error: string; params: Record<string, string | number> };

export default function Transfer({ file, onDone }: { file: File; onDone: (imported: number | null) => void }) {
  const t = useT();
  const [got, setGot] = useState<Read | null>(null);
  const [state, setState] = useState<'shown' | 'busy' | 'failed'>('shown');
  useEffect(() => {
    let alive = true;
    void (async (): Promise<Read> => {
      try {
        const x = readWorkspace(await readFileText(file));
        return { file: x, plan: planTransfer(x.items, await listItems()) };
      } catch (e) {
        const known = e instanceof ImportError;
        return { error: `tr.error.${known ? e.code : 'read'}`, params: known ? e.params : {} };
      }
    })().then((r) => alive && setGot(r));
    return () => {
      alive = false;
    };
  }, [file]);
  if (!got) return <Loading lines={2} />;
  const cancel = <Btn onClick={() => onDone(null)}>{t('practice.cancel')}</Btn>;
  if ('error' in got)
    return (
      <div className="flex flex-col items-start gap-2">
        <Alert tone="danger" testId="transfer-error">
          {t(got.error, got.params)}
        </Alert>
        {cancel}
      </div>
    );
  const { put, counts } = got.plan;
  return (
    <div className="flex flex-col items-start gap-3" data-testid="transfer">
      <TableFrame label={t('tr.title')}>
        <table className="text-sm">
          <thead>
            <tr className="border-b border-line text-start">
              <th scope="col" className="py-1 pe-4 text-start font-medium">
                {t('tr.kind')}
              </th>
              {FATES.map((f) => (
                <th key={f} scope="col" className="px-3 py-1 text-end font-medium">
                  {t(`tr.${f}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TRANSFER_KINDS.filter((k) => counts[k]).map((k) => (
              <tr key={k} className="border-b border-line" data-kind={k}>
                <th scope="row" className="py-1 pe-4 text-start font-normal">
                  {t(`tr.kind.${k}`)}
                </th>
                {FATES.map((f) => (
                  <td key={f} className="px-3 py-1 text-end tabular-nums" data-fate={f}>
                    {counts[k]![f] || '–'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      {got.file.refused > 0 && <Alert tone="warning">{t('tr.refused', { n: got.file.refused })}</Alert>}
      <p className="text-sm text-sub">{t(put.length ? 'tr.rule' : 'tr.nothing')}</p>
      {state === 'failed' && <Alert tone="danger">{t('tr.error.save')}</Alert>}
      <div className="flex flex-wrap gap-2">
        {put.length > 0 && (
          <Btn
            variant="primary"
            disabled={state === 'busy'}
            onClick={() => {
              setState('busy');
              void applyTransfer(got.file.items).then(
                (p) => onDone(p.put.length),
                () => setState('failed'),
              );
            }}
            data-testid="transfer-go"
          >
            {t('tr.go', { n: put.length })}
          </Btn>
        )}
        {cancel}
      </div>
    </div>
  );
}
