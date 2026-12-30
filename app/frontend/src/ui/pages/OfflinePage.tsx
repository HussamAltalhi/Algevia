// Offline content (Algevia 4.0 Release Z, G07): what is stored on this device and what can be downloaded — lessons by
// domain and subject, exercises by category, the fonts for printing. Nothing is downloaded without a click, and removing
// never touches personal records: they are not in these caches (docs/OFFLINE_OPERATION.md).
import '../../i18n/offline.strings.ts';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight, Trash2 } from 'lucide-react';
import {
  categoryStates,
  DATA_CACHE,
  DATASETS,
  datasetsOf,
  loadAllRoots,
  storedExerciseBytes,
} from '../../data/corpus.ts';
import { canStore, sumStates, together, useDownloads, type Pack, type PackState } from '../../data/packs.ts';
import { loadIndex, removeAllLessons, storedLessonBytes, useLoaded } from '../../learn/content.ts';
import { PRINT_FONT_BYTES, printFontState, removePrintFonts, storePrintFonts } from '../../pdf/font-files.ts';
import { Btn, Card, formatBytes, useT } from '../kit.tsx';
import { categoryPack, domainPack, PackControls, runRemoval, subjectPack, useLearnStates } from '../offline.tsx';
import { SHELL_TEXT, useOfflineShell } from '../offlineShell.ts';
import { askConfirm } from '../overlay.tsx';
import { Alert, Loading, PageHeader } from '../parts.tsx';

type States = Record<string, PackState>;

function Row({ pack, state, label }: { pack: Pack; state?: PackState; label?: ReactNode }) {
  return (
    <li className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line/60 py-1 text-sm first:border-t-0">
      <span className="min-w-0 flex-[1_1_10rem]">{label ?? pack.name}</span>
      <PackControls pack={pack} state={state} />
    </li>
  );
}
/** A pack and the parts it consists of; the parts are shown on request. */
function Group({
  pack,
  state,
  parts,
  states,
  whole = true,
}: {
  pack: Pack;
  state?: PackState;
  parts: Pack[];
  states: States | null;
  /** false: the list of its parts could not be read completely, so it is never called complete, or downloaded as a whole */
  whole?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-t border-line py-1.5 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="focus-ring flex min-h-9 min-w-0 flex-[1_1_10rem] items-center gap-1.5 rounded text-start font-medium"
        >
          <ChevronRight
            size={16}
            aria-hidden
            className={`shrink-0 text-sub transition-transform ${open ? 'rotate-90' : 'rtl:rotate-180'}`}
          />
          {pack.name}
        </button>
        <PackControls
          pack={pack}
          state={!whole && state?.status === 'current' ? { ...state, status: 'part' } : state}
          only={whole ? undefined : 'remove'}
        />
      </div>
      {open && (
        <ul className="ms-2 mt-1 border-s border-line ps-4">
          {parts.map((p) => (
            <Row key={p.id} pack={p} state={states?.[p.id]} label={<Label pack={p} />} />
          ))}
        </ul>
      )}
    </li>
  );
}
const Label = ({ pack }: { pack: Pack }) =>
  /^CS?\d/.test(pack.id) ? (
    <>
      <code className="me-2 text-xs text-sub">{pack.id}</code>
      {pack.name}
    </>
  ) : (
    pack.name
  );

export default function OfflinePage() {
  const t = useT();
  const { revision } = useDownloads();
  const shell = useOfflineShell();
  const index = useLoaded('index', loadIndex);
  const roots = useLoaded('roots', loadAllRoots);
  const x = index.state === 'ready' ? index.value : null;
  const r = roots.state === 'ready' ? roots.value : null;
  const learn = useLearnStates(x);
  const [data, setData] = useState<States | null>(null);
  const [fonts, setFonts] = useState<PackState>();
  const [bytes, setBytes] = useState<number>();
  const [space, setSpace] = useState<{ usage: number; quota: number } | null>(null);
  const [usable, setUsable] = useState(true);
  useEffect(() => void canStore().then(setUsable), []);
  useEffect(() => {
    let alive = true;
    if (r) void categoryStates(r.flatMap((m) => m.categories.map((c) => c.id))).then((s) => alive && setData(s));
    return () => {
      alive = false;
    };
  }, [r, revision]);
  useEffect(() => {
    let alive = true;
    void Promise.all([printFontState(), storedLessonBytes(x), storedExerciseBytes()]).then(
      ([s, lessons, exercises]) => {
        if (!alive) return;
        setFonts(s);
        setBytes(s.bytes + lessons + exercises);
      },
    );
    void navigator.storage?.estimate?.().then(
      (e) => alive && setSpace(e.usage && e.quota ? { usage: e.usage, quota: e.quota } : null),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [x, revision]);

  const domains = (x?.domains ?? []).flatMap((d) => {
    const subjects = d.subjects.filter((s) => s.topics.some((q) => q.lessons.length));
    return subjects.length
      ? [{ pack: domainPack(t, x!, d), parts: subjects.map((s) => subjectPack(t, x!, d, s)) }]
      : [];
  });
  const kinds = (['math', 'cs'] as const).flatMap((k) => {
    const roots = (r ?? []).filter((m) => (m.kind === 'domain') === (k === 'cs'));
    const parts = roots.flatMap((m) => m.categories.map((c) => categoryPack(t, c)));
    const pack = together(`all-${k}`, t(k === 'cs' ? 'nav.cs' : 'nav.mathematics'), parts);
    return parts.length ? [{ pack, parts, whole: roots.length === datasetsOf(k) }] : [];
  });
  const stateOf = (id: string): PackState | undefined => learn?.[id] ?? data?.[id];
  const newer = [...domains, ...kinds].flatMap((g) => g.parts).filter((p) => stateOf(p.id)?.status === 'outdated');
  const fontPack: Pack = {
    id: 'print-fonts',
    name: t('off.fonts'),
    bytes: PRINT_FONT_BYTES,
    store: storePrintFonts,
    remove: removePrintFonts,
  };
  const everything: Pack = {
    id: 'everything',
    name: t('off.downloads'),
    bytes: bytes ?? 0,
    parts: ['updates', fontPack.id, ...[...domains, ...kinds].flatMap((g) => [g.pack, ...g.parts]).map((p) => p.id)],
    store: () => Promise.resolve(),
    remove: async () => {
      await removeAllLessons();
      await caches.delete(DATA_CACHE);
      await removePrintFonts();
    },
  };
  const removeAll = () =>
    void askConfirm({
      title: t('off.removeAll'),
      body: t('off.removeAll.body', { size: formatBytes(everything.bytes) }),
      action: t('off.removeAll'),
    }).then((yes) => (yes ? runRemoval(t, everything) : undefined));

  const head = <PageHeader route="offline" title={t('nav.offline')} intro={t('off.always')} />;
  const unread = (list: string, retry: () => void) => (
    <Alert tone="warning">
      <p>{t(list)}</p>
      <Btn onClick={retry} className="mt-2">
        {t('error.page.retry')}
      </Btn>
    </Alert>
  );
  if (!usable)
    return (
      <div className="flex flex-col gap-4">
        {head}
        <Alert tone="warning">{t('off.none')}</Alert>
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      {head}
      {newer.length > 0 && (
        <Alert tone="info" testId="offline-updates">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span>{t('off.updates.n', { n: newer.length })}</span>
            <PackControls
              pack={together('updates', t('off.updates'), newer)}
              state={{ ...sumStates(newer.map((p) => stateOf(p.id)!)), status: 'outdated' }}
              only="store"
            />
          </div>
        </Alert>
      )}
      <Card title={t('off.device')}>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-sub">{t('dash.offline')}</dt>
            <dd data-testid="offline-status">{t(SHELL_TEXT[shell])}</dd>
          </div>
          <div>
            <dt className="text-sub">{t('off.downloads')}</dt>
            <dd className="tabular-nums" data-testid="offline-bytes" data-bytes={bytes}>
              {bytes === undefined ? '…' : formatBytes(bytes)}
            </dd>
          </div>
          {space && (
            <div>
              <dt className="text-sub">{t('off.storage')}</dt>
              <dd className="tabular-nums">
                {t('off.of', { size: formatBytes(space.usage), quota: formatBytes(space.quota) })}
              </dd>
            </div>
          )}
        </dl>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Btn onClick={removeAll} disabled={!bytes} data-testid="offline-remove-all">
            <Trash2 size={14} aria-hidden /> {t('off.removeAll')}
          </Btn>
          <span className="text-sm text-sub">{t('off.safe')}</span>
        </div>
      </Card>
      <Card title={t('off.lessons')}>
        {index.state === 'loading' ? (
          <Loading lines={4} />
        ) : index.state === 'failed' ? (
          unread('off.nolist.lessons', index.retry)
        ) : (
          <ul data-testid="offline-lessons">
            {domains.map((d) => (
              <Group key={d.pack.id} pack={d.pack} state={learn?.[d.pack.id]} parts={d.parts} states={learn} />
            ))}
          </ul>
        )}
      </Card>
      <Card title={t('off.exercises')}>
        {roots.state === 'loading' ? (
          <Loading lines={2} />
        ) : roots.state === 'failed' ? (
          unread('off.nolist', roots.retry)
        ) : (
          <>
            {roots.value.length < DATASETS && unread('off.nolist', roots.retry)}
            <ul data-testid="offline-exercises">
              {kinds.map((k) => (
                <Group
                  key={k.pack.id}
                  pack={k.pack}
                  state={data ? sumStates(k.parts.map((p) => data[p.id]).filter(Boolean)) : undefined}
                  parts={k.parts}
                  states={data}
                  whole={k.whole}
                />
              ))}
            </ul>
          </>
        )}
      </Card>
      <Card title={t('off.fonts')} actions={<PackControls pack={fontPack} state={fonts} />}>
        {null}
      </Card>
    </div>
  );
}
