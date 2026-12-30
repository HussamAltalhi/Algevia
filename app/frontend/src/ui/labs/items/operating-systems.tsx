// B10: CPU scheduling, page replacement, address translation, the banker's algorithm and semaphores, one decision at a time.
import { useMemo, useState } from 'react';
import type { Rat } from '../../../core/rational.ts';
import { semaphoreRun } from '../../../engines/cs/p/synchronisation.ts';
import { checkRequest, needOf, safety, type Outcome } from '../../../labs/bankers.ts';
import { anomalies, faultCount, pageSteps, POLICIES, translate, type Policy } from '../../../labs/paging.ts';
import { bad, int, intList, latinDigits, ok, say, type Reader } from '../../../labs/read.ts';
import { decisions, measures, METHODS, timeline, type Job, type Method, type Seg } from '../../../labs/schedule.ts';
import type { Bi } from '../../../learn/types.ts';
import { Btn, useT } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { Alert, ChartFrame } from '../../parts.tsx';
import { BitParts, Current, GridField, ltr, Mono, useFollow, useGrid, type GridColumn } from '../cs3.tsx';
import {
  bi,
  Choice,
  DataTable,
  FixInput,
  IntField,
  Note,
  panel,
  Result,
  StepPlayer,
  Text,
  TextField,
  useBi,
  useField,
} from '../kit.tsx';

// ---------------------------------------------------------------- scheduling
const METHOD: Record<Method, Bi> = {
  fcfs: bi('First come, first served (FCFS)', 'الأسبق وصولًا يُخدم أولًا (FCFS)'),
  sjf: bi('Shortest job first (SJF)', 'أقصر مهمة أولًا (SJF)'),
  srtf: bi('Shortest remaining time first (SRTF)', 'أقصر زمن متبقٍّ أولًا (SRTF)'),
  rr: bi('Round robin (RR)', 'التناوب الدوري (RR)'),
  prio: bi('Priority without preemption', 'الأولوية دون مقاطعة'),
  prioP: bi('Priority with preemption', 'الأولوية مع المقاطعة'),
};
const RULE: Record<Method, Bi> = {
  fcfs: bi('The process that arrived first runs until it ends.', 'تعمل العملية الأسبق وصولًا حتى تنتهي.'),
  sjf: bi(
    'Among the processes present, the one with the shortest burst runs until it ends.',
    'من بين العمليات الحاضرة تعمل ذات أقصر مدة تنفيذ حتى تنتهي.',
  ),
  srtf: bi(
    'The process with the least remaining time runs; an arrival can interrupt it.',
    'تعمل العملية ذات أقل زمن متبقٍّ، وقد تقاطعها عملية واصلة.',
  ),
  rr: bi(
    'The front of the queue runs for at most one time slice, then joins the end. An arrival at that moment goes first.',
    'تعمل مقدمة الطابور شريحة زمنية واحدة على الأكثر، ثم تنضم إلى آخره. والعملية الواصلة في تلك اللحظة تدخل قبلها.',
  ),
  prio: bi(
    'The process with the smallest priority number runs until it ends.',
    'تعمل العملية ذات أصغر رقم أولوية حتى تنتهي.',
  ),
  prioP: bi(
    'The process with the smallest priority number runs; an arrival with a smaller number interrupts it.',
    'تعمل العملية ذات أصغر رقم أولوية، وتقاطعها عملية واصلة رقمها أصغر.',
  ),
};
const JOB_COLS: GridColumn[] = [
  { title: bi('Arrival', 'الوصول'), lo: 0, hi: 40 },
  { title: bi('Burst', 'مدة التنفيذ'), lo: 1, hi: 20 },
  { title: bi('Priority', 'الأولوية'), lo: 0, hi: 99 },
];
/** With two decimals: "=" when they are the whole value, otherwise "≈". */
const ratTex = (r: Rat) =>
  r.isInt() ? r.tex() : `${r.tex()} ${100n % r.d === 0n ? '=' : '\\approx'} ${r.toNumber().toFixed(2)}`;
const names = (xs: number[]) => xs.map((i) => `P${i}`).join(', ');

function Gantt({ segs, now, label }: { segs: Seg[]; now: number; label: string }) {
  const w = useBi();
  const current = useFollow<SVGGElement>(now);
  const end = segs[segs.length - 1].e;
  // the time line with its gaps, for the table and for a screen reader
  const idle = w(bi('idle', 'خامل'));
  const parts = segs.flatMap((s, i) => {
    const before = segs[i - 1]?.e ?? 0;
    return [...(s.s > before ? [{ name: idle, s: before, e: s.s }] : []), { name: `P${s.p}`, s: s.s, e: s.e }];
  });
  const unit = end <= 30 ? 22 : end <= 80 ? 12 : 6;
  const x = (t: number) => 12 + t * unit;
  // a number is left out where it would touch the one before it; the table has all of them
  const marks: { t: number; text: boolean }[] = [];
  let last = -100;
  for (const t of [...new Set([0, ...segs.flatMap((s) => [s.s, s.e])])]) {
    const text = x(t) - last >= 16;
    if (text) last = x(t);
    marks.push({ t, text });
  }
  return (
    <ChartFrame
      label={label}
      table={() => ({
        head: [w(bi('Process', 'العملية')), w(bi('From', 'من')), w(bi('To', 'إلى'))],
        rows: parts.map((x) => [x.name, x.s, x.e]),
      })}
    >
      <div className="focus-ring overflow-x-auto" tabIndex={0} role="region" aria-label={label} dir="ltr">
        <svg
          width={x(end) + 14}
          height={62}
          role="img"
          aria-label={parts.map((x) => `${x.name}: ${x.s}–${x.e}`).join(', ')}
          data-testid="gantt"
        >
          <rect
            x={x(0)}
            y={8}
            width={end * unit}
            height={30}
            fill="none"
            stroke="rgb(var(--control))"
            strokeDasharray="3 3"
          />
          {segs.map((s, i) => {
            const on = now >= s.s && now < s.e;
            return (
              <g key={i} ref={on ? current : undefined}>
                <rect
                  x={x(s.s)}
                  y={on ? 4 : 8}
                  width={(s.e - s.s) * unit}
                  height={on ? 34 : 30}
                  className={on ? 'fill-accent' : 'fill-muted'}
                  stroke="rgb(var(--ink))"
                />
                {(s.e - s.s) * unit >= 18 && (
                  <text
                    x={x((s.s + s.e) / 2)}
                    y={27}
                    textAnchor="middle"
                    className={`text-[12px] font-semibold ${on ? 'fill-accent-ink' : 'fill-ink'}`}
                  >{`P${s.p}`}</text>
                )}
              </g>
            );
          })}
          {marks.map(({ t, text }) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={38} y2={43} stroke="rgb(var(--sub))" />
              {text && (
                <text x={x(t)} y={56} textAnchor="middle" className="fill-sub text-[11px]">
                  {t}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    </ChartFrame>
  );
}

interface SchedStart {
  method: Method;
  q: number;
  jobs: [number, number, number][];
}
function Scheduling({ start }: { start: SchedStart }) {
  const w = useBi();
  const [method, setMethod] = useState(start.method);
  const [q, setQ] = useState(start.q);
  const g = useGrid(start.jobs, JOB_COLS);
  const key = JSON.stringify(g.value);
  const r = useMemo(() => {
    const rows = JSON.parse(key) as number[][] | null;
    if (!rows) return null;
    const jobs: Job[] = rows.map(([a, b, p]) => ({ a, b, p }));
    const segs = timeline(method, jobs, q);
    return {
      jobs,
      segs,
      steps: decisions(method, jobs, q, segs),
      m: measures(jobs, segs),
      all: METHODS.map((x) => measures(jobs, timeline(x, jobs, q))),
    };
  }, [key, method, q]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Choice
          label={w(bi('Method', 'الاستراتيجية'))}
          value={method}
          onChange={setMethod}
          options={METHODS.map((id) => ({ id, title: METHOD[id] }))}
          testId="sched-method"
        />
        <IntField
          label={w(bi('Time slice q (round robin)', 'الشريحة الزمنية q (التناوب الدوري)'))}
          value={q}
          onChange={setQ}
          lo={1}
          hi={20}
          testId="sched-q"
        />
      </div>
      <GridField
        label={w(bi('Processes', 'العمليات'))}
        g={g}
        cols={JOB_COLS}
        rowName={(i) => `P${i + 1}`}
        fresh={[0, 3, 1]}
        testId="job"
      />
      <Note>
        <Text b={RULE[method]} />
      </Note>
      {r ? (
        <>
          <StepPlayer key={`${key}|${method}|${q}`} count={r.steps.length}>
            {(i) => {
              const d = r.steps[i];
              const p = { t: d.t, p: d.run, e: d.end };
              return (
                <>
                  <Gantt segs={r.segs} now={d.t} label={w(bi('Time line (Gantt chart)', 'الخط الزمني (مخطط غانت)'))} />
                  <p className="text-sm" data-testid="sched-decision">
                    <Text
                      b={
                        d.run === 0
                          ? bi(
                              'Time {t}: nothing is ready. The processor is idle until {e}.',
                              'اللحظة {t}: لا توجد عملية جاهزة، فيبقى المعالج خاملًا حتى اللحظة {e}.',
                            )
                          : d.keeps
                            ? bi(
                                'Time {t}: `P{p}` keeps the processor, until {e}.',
                                'اللحظة {t}: تحتفظ `P{p}` بالمعالج حتى اللحظة {e}.',
                              )
                            : bi(
                                'Time {t}: `P{p}` gets the processor, until {e}.',
                                'اللحظة {t}: تحصل `P{p}` على المعالج حتى اللحظة {e}.',
                              )
                      }
                      p={p}
                    />
                  </p>
                  <p className="text-sm">
                    <span className="text-sub">
                      {w(bi('Still waiting, next one first:', 'ما زالت تنتظر، والتالية أولًا:'))}
                    </span>{' '}
                    {d.queue.length ? (
                      <Mono testId="sched-queue">{names(d.queue)}</Mono>
                    ) : (
                      <span data-testid="sched-queue">{w(bi('none', 'لا توجد'))}</span>
                    )}
                  </p>
                  <DataTable
                    label={w(bi('Remaining time', 'الزمن المتبقي'))}
                    head={[w(bi('Process', 'العملية')), ...r.jobs.map((_, k) => `P${k + 1}`)]}
                    rows={[[w(bi('Remaining time', 'الزمن المتبقي')), ...d.rem]]}
                  />
                </>
              );
            }}
          </StepPlayer>
          <DataTable
            label={w(bi('Times of the processes', 'أزمنة العمليات'))}
            testId="sched-times"
            head={[
              w(bi('Process', 'العملية')),
              { title: w(bi('Completion', 'الاكتمال')), num: true },
              { title: w(bi('Turnaround', 'الزمن الكلي')), num: true },
              { title: w(bi('Waiting', 'الانتظار')), num: true },
              { title: w(bi('First response', 'أول استجابة')), num: true },
            ]}
            rows={r.jobs.map((_, k) => [`P${k + 1}`, r.m.done[k], r.m.turnaround[k], r.m.wait[k], r.m.response[k]])}
          />
          <Result label={w(bi('Average waiting time', 'متوسط زمن الانتظار'))} kind="exact" testId="sched-average">
            <MathTex tex={ratTex(r.m.avg.wait)} />
          </Result>
          <Note>
            <Text
              b={bi(
                'Turnaround = completion − arrival; waiting = turnaround − burst; first response = first start − arrival.',
                'الزمن الكلي = الاكتمال − الوصول، والانتظار = الزمن الكلي − مدة التنفيذ، وأول استجابة = أول بداية − الوصول.',
              )}
            />
          </Note>
          <h2 className="text-sm font-semibold">
            {w(bi('The methods compared (averages)', 'مقارنة الاستراتيجيات (متوسطات)'))}
          </h2>
          <DataTable
            label={w(bi('The methods compared (averages)', 'مقارنة الاستراتيجيات (متوسطات)'))}
            testId="sched-compare"
            ltr={false}
            mark={(k) => METHODS[k] === method}
            head={[
              w(bi('Method', 'الاستراتيجية')),
              { title: w(bi('Waiting', 'الانتظار')), num: true },
              { title: w(bi('Turnaround', 'الزمن الكلي')), num: true },
              { title: w(bi('First response', 'أول استجابة')), num: true },
              { title: w(bi('Changes of process', 'مرات التبديل')), num: true },
            ]}
            rows={r.all.map((m, k) => [
              w(METHOD[METHODS[k]]),
              <Mono key="w">{m.avg.wait.toString()}</Mono>,
              <Mono key="t">{m.avg.turnaround.toString()}</Mono>,
              <Mono key="r">{m.avg.response.toString()}</Mono>,
              m.switches,
            ])}
          />
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- page replacement
const POLICY: Record<Policy, Bi> = {
  fifo: bi('First in, first out (FIFO)', 'الأسبق تحميلًا تخرج أولًا (FIFO)'),
  lru: bi('Least recently used (LRU)', 'الأقدم استعمالًا تخرج أولًا (LRU)'),
  opt: bi('Optimal (looks into the future)', 'المثلى (تعرف المستقبل)'),
};
const LOOKED: Record<Policy, Bi> = {
  fifo: bi('Loaded at access', 'حُمّلت عند الوصول'),
  lru: bi('Last used at access', 'آخر استعمال عند الوصول'),
  opt: bi('Next used at access', 'الاستعمال القادم عند الوصول'),
};
const REFS = intList(1, 40, 0, 99);
const FRAMES = [1, 2, 3, 4, 5, 6, 7];
interface PageStart {
  refs: string;
  frames: number;
  policy: Policy;
}
function Paging({ start }: { start: PageStart }) {
  const w = useBi();
  const refs = useField(start.refs, REFS);
  const [frames, setFrames] = useState(start.frames);
  const [policy, setPolicy] = useState(start.policy);
  const key = refs.value?.join(' ') ?? '';
  const r = useMemo(() => {
    if (!key) return null;
    const xs = key.split(' ').map(Number);
    return {
      steps: pageSteps(policy, xs, frames),
      counts: POLICIES.map((p) => FRAMES.map((f) => faultCount(p, xs, f))),
    };
  }, [key, frames, policy]);
  const odd = r ? anomalies(r.counts[0]) : [];
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={w(bi('Pages in the order of access', 'الصفحات بترتيب الوصول إليها'))}
        f={refs}
        testId="page-refs"
      />
      <div className="flex flex-wrap items-start gap-4">
        <Choice
          label={w(bi('Policy', 'الاستراتيجية'))}
          value={policy}
          onChange={setPolicy}
          options={POLICIES.map((id) => ({ id, title: POLICY[id] }))}
          testId="page-policy"
        />
        <IntField
          label={w(bi('Frames', 'الإطارات'))}
          value={frames}
          onChange={setFrames}
          lo={1}
          hi={7}
          testId="page-frames"
        />
      </div>
      {r ? (
        <>
          <StepPlayer key={`${key}|${frames}|${policy}`} count={r.steps.length}>
            {(i) => {
              const s = r.steps[i];
              return (
                <>
                  <p className="text-sm" data-testid="page-step">
                    <Text
                      b={
                        !s.fault
                          ? bi(
                              'Access {i}: page {p} is in frame {f}. No fault.',
                              'الوصول {i}: الصفحة {p} موجودة في الإطار {f}. لا يقع خطأ.',
                            )
                          : s.out === null
                            ? bi(
                                'Access {i}: page fault. Page {p} goes into the empty frame {f}.',
                                'الوصول {i}: خطأ صفحة. توضع الصفحة {p} في الإطار الفارغ {f}.',
                              )
                            : bi(
                                'Access {i}: page fault. Page {o} leaves frame {f} and page {p} takes its place.',
                                'الوصول {i}: خطأ صفحة. تخرج الصفحة {o} من الإطار {f} وتحل محلها الصفحة {p}.',
                              )
                      }
                      p={{ i: i + 1, p: s.page, f: s.slot + 1, o: s.out ?? 0 }}
                    />
                  </p>
                  <DataTable
                    label={w(
                      bi(
                        'Frames after every access; an asterisk marks a page fault',
                        'الإطارات بعد كل وصول، وتدل النجمة على خطأ صفحة',
                      ),
                    )}
                    testId="page-table"
                    head={[w(bi('Page', 'الصفحة')), ...r.steps.map((x) => String(x.page))]}
                    rows={[
                      ...Array.from({ length: frames }, (_, k) => [
                        `${w(bi('Frame', 'الإطار'))} ${k + 1}`,
                        ...r.steps.map((x, t) =>
                          t > i || x.slots[k] < 0 ? (
                            ''
                          ) : t === i && x.slot === k ? (
                            <Current key={t} at={t}>
                              {x.slots[k]}
                            </Current>
                          ) : (
                            x.slots[k]
                          ),
                        ),
                      ]),
                      [w(bi('Fault', 'خطأ')), ...r.steps.map((x, t) => (t <= i && x.fault ? '*' : ''))],
                    ]}
                  />
                  {s.looked.length > 0 && (
                    <DataTable
                      label={w(bi('Why this page leaves', 'لماذا تخرج هذه الصفحة'))}
                      mark={(k) => k === s.slot}
                      head={[w(bi('Frame', 'الإطار')), w(bi('Page', 'الصفحة')), w(LOOKED[policy])]}
                      rows={s.looked.map((v, k) => [
                        k + 1,
                        r.steps[i - 1].slots[k],
                        v ?? w(bi('never again', 'لن تُطلب ثانية')),
                      ])}
                    />
                  )}
                </>
              );
            }}
          </StepPlayer>
          <Result label={w(bi('Page faults', 'أخطاء الصفحات'))} kind="exact" testId="page-faults">
            <MathTex tex={String(r.steps.filter((s) => s.fault).length)} />
          </Result>
          <h2 className="text-sm font-semibold">
            {w(bi('Page faults by number of frames', 'أخطاء الصفحات بحسب عدد الإطارات'))}
          </h2>
          <DataTable
            label={w(bi('Page faults by number of frames', 'أخطاء الصفحات بحسب عدد الإطارات'))}
            testId="page-compare"
            ltr={false}
            mark={(k) => POLICIES[k] === policy}
            head={[w(bi('Frames', 'الإطارات')), ...FRAMES.map((f) => ({ title: f, num: true }))]}
            rows={POLICIES.map((p, k) => [w(POLICY[p]), ...r.counts[k]])}
          />
          <Note testId="belady">
            {odd.length ? (
              <Text
                b={bi(
                  "Belady's anomaly: with FIFO, {b} frames give {y} faults, but {a} frames give only {x}.",
                  'شذوذ بيلادي: مع FIFO يكون عدد الأخطاء {y} إذا كان عدد الإطارات {b}، ولا يكون إلا {x} إذا كان عددها {a}.',
                )}
                p={{ a: odd[0], b: odd[0] + 1, x: r.counts[0][odd[0] - 1], y: r.counts[0][odd[0]] }}
              />
            ) : (
              <Text
                b={bi(
                  'For these accesses more frames never give more faults (checked for 1 to 7 frames). FIFO does not guarantee this; LRU and the optimal policy do.',
                  'مع عمليات الوصول هذه لا تزيد الإطارات الإضافية الأخطاء أبدًا (فُحص ذلك من 1 إلى 7 إطارات). لا تضمن FIFO ذلك، وتضمنه LRU والاستراتيجية المثلى.',
                )}
              />
            )}
          </Note>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- address translation
const SIZES = [16, 64, 256, 1024, 4096];
/** Frames of pages 0, 1, 2, …; "-" is a page that is not in memory. */
const readTable: Reader<(number | null)[]> = (text) => {
  if (text.length > 200) return bad('labs.err.long', { n: 200 });
  const parts = latinDigits(text)
    .split(/[\s,;،؛]+/)
    .filter(Boolean);
  if (!parts.length) return bad('labs.err.empty');
  if (parts.length > 16) return bad('labs.err.count', { lo: 1, hi: 16, n: parts.length });
  if (!parts.every((x) => x === '-' || (/^\d{1,2}$/.test(x) && Number(x) < 64)))
    return say(
      'Write a frame number from 0 to 63 for every page, or - for a page that is not in memory.',
      `اكتب لكل صفحة رقم إطار من 0 إلى 63، أو العلامة ${ltr('-')} لصفحة ليست في الذاكرة.`,
    );
  const used = parts.filter((x) => x !== '-').map(Number);
  if (new Set(used).size !== used.length) return say('Two pages have the same frame.', 'لصفحتين الإطار نفسه.');
  return ok(parts.map((x) => (x === '-' ? null : Number(x))));
};
interface AddrStart {
  size: number;
  addr: string;
  table: string;
}
function Address({ start }: { start: AddrStart }) {
  const w = useBi();
  const [size, setSize] = useState(start.size);
  const table = useField(start.table, readTable);
  const pages = table.value?.length ?? 16;
  const read = useMemo<Reader<number>>(
    () => (s) => {
      const r = int(0, 65535)(s);
      return r.ok && r.value >= pages * size
        ? say(
            `This address lies outside: with ${pages} pages of ${size} bytes the last address is ${pages * size - 1}.`,
            `هذا العنوان خارج النطاق: عدد الصفحات ${pages} وحجم كل منها ${size} بايت، فآخر عنوان هو ${pages * size - 1}.`,
          )
        : r;
    },
    [pages, size],
  );
  const addr = useField(start.addr, read);
  const x = table.value && addr.value !== null ? translate(addr.value, size, table.value) : null;
  const bits = x ? addr.value!.toString(2).padStart(x.pageBits + x.offsetBits, '0') : '';
  const frameBits = Math.max(x?.pageBits ?? 1, ...(table.value ?? []).map((f) => (f ?? 0).toString(2).length));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Choice
          label={w(bi('Page size in bytes', 'حجم الصفحة بالبايت'))}
          value={String(size)}
          onChange={(v) => setSize(Number(v))}
          options={SIZES.map((s) => ({ id: String(s), title: bi(String(s), String(s)) }))}
          testId="addr-size"
        />
        <TextField label={w(bi('Logical address', 'العنوان المنطقي'))} f={addr} testId="addr-in" className="w-56" />
      </div>
      <TextField
        label={w(bi('Page table: frames of pages 0, 1, 2, …', 'جدول الصفحات: إطارات الصفحات 0 و1 و2 وما بعدها'))}
        f={table}
        testId="addr-table"
      />
      {x && table.value ? (
        <>
          <DataTable
            label={w(bi('Page table', 'جدول الصفحات'))}
            mark={(i) => i === x.page}
            head={[w(bi('Page', 'الصفحة')), w(bi('Frame', 'الإطار'))]}
            rows={table.value.map((f, i) => [i, f ?? w(bi('not in memory', 'ليست في الذاكرة'))])}
          />
          <ol className="flex list-decimal flex-col gap-3 ps-5 text-sm">
            <li>
              <Text b={bi('Divide by the page size:', 'اقسم على حجم الصفحة:')} />{' '}
              <MathTex tex={`${addr.value} = ${x.page} \\cdot ${size} + ${x.offset}`} />
              <br />
              <Text b={bi('Page {p}, offset {o}.', 'الصفحة {p} والإزاحة {o}.')} p={{ p: x.page, o: x.offset }} />
            </li>
            <li>
              <Text
                b={bi(
                  'In binary no division is needed: the last {k} bits are the offset, the underlined bits before them the page number.',
                  'لا حاجة إلى القسمة في النظام الثنائي: آخر {k} من البتات هي الإزاحة، والبتات المسطّرة قبلها هي رقم الصفحة.',
                )}
                p={{ k: x.offsetBits }}
              />
              <div>
                <BitParts bits={bits} cut={x.pageBits} group={64} />
              </div>
            </li>
            <li>
              {x.physical === null ? (
                <Text
                  b={bi(
                    'Page {p} is not in memory: a page fault. The operating system must load it first.',
                    'الصفحة {p} ليست في الذاكرة: خطأ صفحة. على نظام التشغيل أن يحمّلها أولًا.',
                  )}
                  p={{ p: x.page }}
                />
              ) : (
                <>
                  <Text
                    b={bi(
                      'The page table gives frame {f}. Its number replaces the page number; the offset stays.',
                      'يعطي جدول الصفحات الإطار {f}. يحل رقمه محل رقم الصفحة، وتبقى الإزاحة.',
                    )}
                    p={{ f: x.frame! }}
                  />
                  <div>
                    <BitParts
                      bits={x.physical.toString(2).padStart(frameBits + x.offsetBits, '0')}
                      cut={frameBits}
                      group={64}
                    />
                  </div>
                </>
              )}
            </li>
          </ol>
          <Result label={w(bi('Physical address', 'العنوان الفعلي'))} kind="exact" testId="addr-out">
            {x.physical === null ? (
              <Text b={bi('none: page fault', 'لا يوجد: خطأ صفحة')} />
            ) : (
              <MathTex tex={`${x.frame} \\cdot ${size} + ${x.offset} = ${x.physical}`} />
            )}
          </Result>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- banker's algorithm
const RES = ['A', 'B', 'C'];
const OUTCOME: Record<Outcome, Bi> = {
  grant: bi('Grant it now: the new state is safe.', 'يُلبّى الطلب الآن: الحالة الجديدة آمنة.'),
  error: bi(
    'Error: the process asks for more than its declared maximum allows.',
    'خطأ: تطلب العملية أكثر مما يسمح به حدّها الأقصى المعلن.',
  ),
  wait: bi('Wait: this much is not available now.', 'تنتظر العملية: هذا القدر غير متاح الآن.'),
  unsafe: bi('Wait: the new state would be unsafe.', 'تنتظر العملية: ستكون الحالة الجديدة غير آمنة.'),
};
const BANK_COLS: GridColumn[] = [
  ...RES.map((r) => ({ title: bi(`${r} held`, `المحجوز ${r}`), lo: 0, hi: 20 })),
  ...RES.map((r) => ({ title: bi(`${r} max.`, `الأقصى ${r}`), lo: 0, hi: 20 })),
];
const VEC = intList(3, 3, 0, 40);
interface BankStart {
  rows: number[][];
  avail: string;
  who: number;
  req: string;
  /** the question asked first; without it, whether the state is safe */
  ask?: 'request';
}
function SafetySteps({ run }: { run: ReturnType<typeof safety> }) {
  const t = useT();
  return (
    <StepPlayer key={JSON.stringify(run.steps)} count={run.steps.length}>
      {(i) => (
        <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm" data-testid="bank-steps">
          {run.steps.slice(0, i + 1).map((s, k) => (
            <li key={k} className={k === i ? '' : 'text-sub'}>
              {t(`step.${s.k}`, s.p as Record<string, string | number> | undefined)}
              {s.tex && (
                <div className="overflow-x-auto overflow-y-hidden">
                  <MathTex tex={s.tex} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </StepPlayer>
  );
}
function Banker({ start }: { start: BankStart }) {
  const w = useBi();
  const g = useGrid(start.rows, BANK_COLS);
  const avail = useField(start.avail, VEC);
  const req = useField(start.req, VEC);
  const [who, setWho] = useState(start.who);
  const [what, setWhat] = useState<'state' | 'request'>(start.ask ?? 'state');
  const alloc = g.value?.map((r) => r.slice(0, 3)) ?? null;
  const need =
    alloc && g.value
      ? needOf(
          alloc,
          g.value.map((r) => r.slice(3)),
        )
      : null;
  const over = need ? need.findIndex((r) => r.some((x) => x < 0)) : -1;
  const p = Math.min(who, g.text.length - 1);
  const state = alloc && need && avail.value && over < 0 ? { alloc, need, avail: avail.value } : null;
  const run = state && safety(state.alloc, state.need, state.avail);
  const check = state && req.value ? checkRequest(state.alloc, state.need, state.avail, p, req.value) : null;
  return (
    <div className="flex flex-col gap-4">
      <GridField
        label={w(
          bi(
            'Processes: what each holds and the most it may need',
            'العمليات: ما تحجزه كل منها وأقصى ما قد تحتاج إليه',
          ),
        )}
        g={g}
        cols={BANK_COLS}
        rowName={(i) => `P${i}`}
        fresh={[0, 0, 0, 1, 1, 1]}
        max={6}
        testId="bank"
      />
      {over >= 0 && (
        <Alert tone="danger">
          <span data-testid="bank-over">
            {w(bi('P{i} holds more than its maximum.', 'تحجز P{i} أكثر من حدّها الأقصى.'), { i: over })}
          </span>
        </Alert>
      )}
      <TextField
        label={w(bi('Available: A, B, C', 'المتاح: A ثم B ثم C'))}
        f={avail}
        testId="bank-avail"
        className="w-56"
      />
      {state && run ? (
        <>
          <DataTable
            label={w(bi('Need = maximum − held', 'الاحتياج = الحد الأقصى − المحجوز'))}
            head={[w(bi('Need', 'الاحتياج')), ...RES.map((x) => ({ title: x, num: true }))]}
            rows={state.need.map((r, i) => [`P${i}`, ...r])}
          />
          <Choice
            label={w(bi('Question', 'السؤال'))}
            value={what}
            onChange={setWhat}
            options={[
              { id: 'state', title: bi('Is this state safe?', 'هل هذه الحالة آمنة؟') },
              { id: 'request', title: bi('May a request be granted?', 'هل يجوز تلبية طلب؟') },
            ]}
            testId="bank-what"
            className="w-fit"
          />
          {what === 'state' ? (
            <>
              <SafetySteps run={run} />
              <Result label={w(bi('State', 'الحالة'))} kind="exact" testId="bank-state">
                {run.safe ? (
                  <>
                    <Text
                      b={bi(
                        'Safe. One order in which all can finish:',
                        'آمنة. وهذا ترتيب تستطيع به العمليات كلها أن تنتهي:',
                      )}
                    />{' '}
                    <MathTex tex={run.seq.map((i) => `P_{${i}}`).join(',\\; ')} />
                  </>
                ) : (
                  <Text
                    b={bi(
                      'Unsafe. No order is guaranteed any more. This need not be a deadlock.',
                      'غير آمنة. لم يعد هناك ترتيب مضمون. وليس هذا استعصاءً بالضرورة.',
                    )}
                  />
                )}
              </Result>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-start gap-4">
                <Choice
                  label={w(bi('Process', 'العملية'))}
                  value={String(p)}
                  onChange={(v) => setWho(Number(v))}
                  options={g.text.map((_, i) => ({ id: String(i), title: bi(`P${i}`, `P${i}`) }))}
                  testId="bank-who"
                />
                <TextField
                  label={w(bi('Request: A, B, C', 'الطلب: A ثم B ثم C'))}
                  f={req}
                  testId="bank-req"
                  className="w-56"
                />
              </div>
              {check ? (
                <>
                  {check.after && (
                    <>
                      <Note>
                        <Text
                          b={bi(
                            'The request is allowed and available. Pretend it was granted: available is then ${v}$. Is that state safe?',
                            'الطلب مسموح والموارد متاحة. افترض تلبيته، فيصبح المتاح ${v}$. هل تلك الحالة آمنة؟',
                          )}
                          p={{ v: `(${check.after.avail.join(', ')})` }}
                        />
                      </Note>
                      <SafetySteps run={check.after.run} />
                    </>
                  )}
                  <Result label={w(bi('Decision', 'القرار'))} kind="exact" testId="bank-decision">
                    <Text b={OUTCOME[check.outcome]} />
                  </Result>
                </>
              ) : (
                <FixInput />
              )}
            </>
          )}
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- semaphore
type Op = [number, 'w' | 's'];
const MAX_OPS = 30;
const opName = ([p, o]: Op) => `P${p}: ${o === 'w' ? 'wait(S)' : 'signal(S)'}`;
function Semaphore({ start }: { start: { s: number; ops: Op[] } }) {
  const t = useT();
  const w = useBi();
  const [s0, setS0] = useState(start.s);
  const [ops, setOps] = useState(start.ops);
  // a smaller start value can block a process earlier: only the operations that are still possible are shown
  let used = ops.length;
  while (!semaphoreRun(s0, ops.slice(0, used))) used--;
  const done = ops.slice(0, used);
  const run = semaphoreRun(s0, done)!;
  return (
    <div className="flex flex-col gap-4">
      <IntField
        label={w(bi('Start value of S', 'القيمة الابتدائية للسيمافور S'))}
        value={s0}
        onChange={setS0}
        lo={0}
        hi={5}
        testId="sem-start"
      />
      <div className="no-print flex flex-col gap-2">
        {[1, 2, 3, 4].map((p) => (
          <div key={p} className="flex flex-wrap items-center gap-2">
            {(['w', 's'] as const).map((o) => (
              <Btn
                key={o}
                onClick={() => setOps([...done, [p, o]])}
                disabled={run.q.includes(p) || done.length >= MAX_OPS}
                data-testid={`sem-${o}-${p}`}
              >
                <Mono>{opName([p, o])}</Mono>
              </Btn>
            ))}
            {run.q.includes(p) && <span className="text-sm text-warning">{w(bi('blocked', 'محجوبة'))}</span>}
          </div>
        ))}
        <Btn className="w-fit" onClick={() => setOps(done.slice(0, -1))} disabled={!done.length} data-testid="sem-undo">
          {w(bi('Undo the last operation', 'التراجع عن آخر خطوة'))}
        </Btn>
      </div>
      {done.length >= MAX_OPS && (
        <Note>
          {w(bi('The list is full: {n} operations at most.', 'امتلأت القائمة: الحد الأقصى {n} خطوة.'), { n: MAX_OPS })}
        </Note>
      )}
      {used < ops.length && (
        <Note testId="sem-cut">
          {w(
            bi(
              'With this start value a blocked process would have to act. The operations from number {n} on are left out.',
              'مع هذه القيمة الابتدائية كان على عملية محجوبة أن تتصرف. لذلك حُذفت الخطوات ابتداءً من رقم {n}.',
            ),
            { n: used + 1 },
          )}
        </Note>
      )}
      <Result label={w(bi('Value and queue now', 'القيمة والطابور الآن'))} kind="exact" testId="sem-state">
        <MathTex tex={`S = ${run.s},\\quad Q = [${run.q.map((p) => `P_{${p}}`).join(', ')}]`} />
      </Result>
      {done.length > 0 && (
        <DataTable
          label={w(bi('What happened', 'ما حدث'))}
          ltr={false}
          testId="sem-log"
          head={['#', w(bi('Operation', 'الخطوة')), w(bi('Effect', 'الأثر'))]}
          rows={run.steps.map((s, i) => [
            i + 1,
            <Mono key="o" whole>
              {opName(done[i])}
            </Mono>,
            <span key="e" className="flex flex-col gap-0.5">
              <span>{t(`step.${s.k}`, s.p as Record<string, string | number>)}</span>
              <MathTex tex={s.tex ?? ''} />
            </span>,
          ])}
        />
      )}
    </div>
  );
}

export default [
  panel<SchedStart>({
    id: 'scheduling',
    title: bi('Scheduling', 'جدولة المعالج'),
    how: [
      bi(
        'Enter up to 8 processes. A smaller priority number is more urgent.',
        'أدخل 8 عمليات على الأكثر. رقم الأولوية الأصغر يعني أنها أكثر استعجالًا.',
      ),
      bi(
        'Move from decision to decision: who runs, and who still waits?',
        'انتقل من قرار إلى قرار: من يعمل، ومن ما زال ينتظر؟',
      ),
      bi(
        'Choose another method and compare the averages in the last table.',
        'اختر استراتيجية أخرى وقارن المتوسطات في الجدول الأخير.',
      ),
    ],
    exact: bi(
      'All times are exact. Simplified: one processor, no input or output, burst times known in advance, and changing the process costs no time. A tie goes to the earlier arrival, then to the smaller number.',
      'كل الأزمنة تامة. والتبسيط: معالج واحد، ولا إدخال ولا إخراج، ومدد التنفيذ معروفة مسبقًا، وتبديل العملية لا يستغرق زمنًا. وعند التعادل يُقدَّم الأسبق وصولًا ثم صاحب الرقم الأصغر.',
    ),
    presets: [
      {
        title: bi('Long job first', 'مهمة طويلة في المقدمة'),
        start: {
          method: 'fcfs',
          q: 2,
          jobs: [
            [0, 9, 3],
            [1, 2, 1],
            [2, 1, 4],
            [3, 4, 2],
          ],
        },
      },
      {
        title: bi('Preemption', 'مع المقاطعة'),
        start: {
          method: 'srtf',
          q: 2,
          jobs: [
            [0, 7, 2],
            [2, 4, 1],
            [4, 1, 3],
            [5, 4, 2],
          ],
        },
      },
      {
        title: bi('Round robin', 'التناوب الدوري'),
        start: {
          method: 'rr',
          q: 3,
          jobs: [
            [0, 8, 1],
            [1, 5, 2],
            [3, 2, 1],
            [6, 4, 3],
          ],
        },
      },
      {
        title: bi('Idle processor', 'معالج خامل'),
        start: {
          method: 'prioP',
          q: 2,
          jobs: [
            [1, 3, 2],
            [2, 2, 1],
            [9, 4, 3],
            [10, 2, 1],
          ],
        },
      },
    ],
    View: Scheduling,
  }),
  panel<PageStart>({
    id: 'page-replacement',
    title: bi('Page replacement', 'استبدال الصفحات'),
    how: [
      bi(
        'Enter the pages in the order in which the program uses them (up to 40 numbers).',
        'أدخل الصفحات بالترتيب الذي يستعملها به البرنامج (40 عددًا على الأكثر).',
      ),
      bi(
        'At every fault with full frames, look at the table that explains which page leaves.',
        'عند كل خطأ صفحة والإطارات ممتلئة انظر الجدول الذي يبيّن سبب خروج الصفحة.',
      ),
      bi('Add a frame. Do the faults always become fewer?', 'أضف إطارًا. هل تقل الأخطاء دائمًا؟'),
    ],
    exact: bi(
      'Counts are exact. All frames are empty at the start, and first accesses count as faults. If the optimal policy has a choice, it takes the frame with the smallest number.',
      'الأعداد تامة. تكون كل الإطارات فارغة في البداية، ويُحسب أول وصول إلى الصفحة خطأً. وإذا كان للاستراتيجية المثلى أكثر من خيار أخذت الإطار ذا الرقم الأصغر.',
    ),
    presets: [
      {
        title: bi('FIFO and LRU differ', 'اختلاف FIFO وLRU'),
        start: { refs: '4 1 6 1 2 1 4 6 1 2 5 1', frames: 3, policy: 'lru' },
      },
      {
        title: bi("Belady's anomaly", 'شذوذ بيلادي'),
        start: { refs: '3 2 1 0 3 2 4 3 2 1 0 4', frames: 4, policy: 'fifo' },
      },
      {
        title: bi('A loop too long', 'حلقة أطول من الذاكرة'),
        start: { refs: '1 2 3 4 1 2 3 4 1 2 3 4', frames: 3, policy: 'lru' },
      },
      { title: bi('Optimal', 'المثلى'), start: { refs: '7 2 5 2 3 7 5 2 3 7', frames: 3, policy: 'opt' } },
    ],
    View: Paging,
  }),
  panel<AddrStart>({
    id: 'address-translation',
    title: bi('Address translation', 'ترجمة العناوين'),
    how: [
      bi('Change the logical address by 1 and watch the offset.', 'غيّر العنوان المنطقي بمقدار 1 وراقب الإزاحة.'),
      bi(
        'Write `-` in the page table for a page that is not in memory.',
        'اكتب العلامة `-` في جدول الصفحات لصفحة ليست في الذاكرة.',
      ),
    ],
    exact: bi(
      'All values are exact. Simplified: one page table with one level, without access rights and without a cache for translations (TLB).',
      'كل القيم تامة. والتبسيط: جدول صفحات واحد من مستوى واحد، دون صلاحيات وصول ودون ذاكرة مخبئية للترجمة (TLB).',
    ),
    presets: [
      {
        title: bi('Page in memory', 'صفحة في الذاكرة'),
        start: { size: 256, addr: '700', table: '5 2 9 - 1 7' },
      },
      { title: bi('Page fault', 'خطأ صفحة'), start: { size: 256, addr: '800', table: '5 2 9 - 1 7' } },
      { title: bi('Last byte of a page', 'آخر بايت في الصفحة'), start: { size: 1024, addr: '2047', table: '3 6 0 4' } },
    ],
    View: Address,
  }),
  panel<BankStart>({
    id: 'bankers',
    title: bi("Banker's algorithm", 'خوارزمية المصرفي'),
    how: [
      bi(
        'Each row shows what a process holds and its declared maximum, for the resources A, B and C.',
        'يبيّن كل صف ما تحجزه العملية وحدّها الأقصى المعلن من الموارد A وB وC.',
      ),
      bi(
        'Step through the search for a process whose need is covered by what is available.',
        'تتبّع خطوات البحث عن عملية يغطي المتاحُ احتياجها.',
      ),
      bi('Then ask whether one more request may be granted.', 'ثم اسأل هل يجوز تلبية طلب آخر.'),
    ],
    exact: bi(
      'The answer is exact. Of several possible processes the one with the smallest number is taken; other safe orders may exist.',
      'الجواب تام. وإذا أمكن أكثر من عملية تؤخذ ذات الرقم الأصغر، وقد توجد ترتيبات آمنة أخرى.',
    ),
    presets: [
      {
        title: bi('Safe', 'آمنة'),
        start: {
          rows: [
            [1, 0, 2, 5, 2, 3],
            [2, 1, 0, 3, 2, 2],
            [0, 2, 1, 4, 3, 1],
            [1, 1, 1, 2, 1, 4],
          ],
          avail: '2 1 2',
          who: 1,
          req: '1 0 1',
        },
      },
      {
        title: bi('Unsafe', 'غير آمنة'),
        start: {
          rows: [
            [2, 0, 1, 5, 1, 3],
            [1, 1, 0, 4, 3, 1],
            [2, 1, 1, 4, 2, 4],
          ],
          avail: '1 1 1',
          who: 0,
          req: '1 0 0',
        },
      },
      {
        title: bi('Enough, yet wait', 'المتاح يكفي ومع ذلك تنتظر'),
        start: {
          rows: [
            [3, 0, 0, 7, 0, 0],
            [2, 0, 0, 5, 0, 0],
            [2, 0, 0, 8, 0, 0],
          ],
          avail: '3 0 0',
          who: 2,
          req: '1 0 0',
          ask: 'request',
        },
      },
    ],
    View: Banker,
  }),
  panel<{ s: number; ops: Op[] }>({
    id: 'semaphore',
    title: bi('Semaphore', 'السيمافور'),
    how: [
      bi(
        'Press the buttons in any order. `wait(S)` takes a permit or blocks the process; `signal(S)` gives one back or wakes the first in the queue.',
        'اضغط الأزرار بأي ترتيب. تأخذ `wait(S)` إذنًا أو تحجب العملية، وتعيد `signal(S)` إذنًا أو توقظ الأولى في الطابور.',
      ),
      bi('A blocked process cannot do anything until it is woken.', 'لا تستطيع العملية المحجوبة فعل شيء حتى توقَظ.'),
    ],
    exact: bi(
      'Exact for this model: the queue is first in, first out, a woken process receives the permit directly, and S is never negative.',
      'النتيجة تامة لهذا النموذج: يُخدم الطابور بترتيب الدخول، وتتسلم العملية الموقَظة الإذن مباشرة، ولا تصبح S سالبة أبدًا.',
    ),
    presets: [
      {
        title: bi('Two permits', 'إذنان'),
        start: {
          s: 2,
          ops: [
            [1, 'w'],
            [2, 'w'],
            [3, 'w'],
          ],
        },
      },
      {
        title: bi('One at a time', 'عملية واحدة كل مرة'),
        start: {
          s: 1,
          ops: [
            [1, 'w'],
            [2, 'w'],
            [1, 's'],
          ],
        },
      },
      {
        title: bi('Wait for a signal', 'انتظار إشارة'),
        start: {
          s: 0,
          ops: [
            [1, 'w'],
            [2, 's'],
          ],
        },
      },
    ],
    View: Semaphore,
  }),
];
