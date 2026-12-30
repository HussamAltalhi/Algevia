// B11: codes that find and repair errors, routing tables, forwarding by the longest prefix, Go-Back-N and the segments of
// a TCP connection. Everything is a simulation inside the page: nothing is ever sent.
import { useMemo, useState, type ReactNode } from 'react';
import { tcpSegs } from '../../../engines/cs/p/protocols.ts';
import {
  bitReader,
  checkPositions,
  crcDivide,
  generatorReader,
  hammingCheck,
  hammingData,
  hammingEncode,
  parityBit,
  parityCount,
  type CrcDivision,
} from '../../../labs/checks.ts';
import { bits32, ipText, readIpv4 } from '../../../labs/ip.ts';
import {
  dijkstra,
  distanceVectors,
  longestPrefix,
  MAX_ROUTERS,
  readNet,
  readRoutes,
  viaOf,
  type Net,
} from '../../../labs/routes.ts';
import { gbnTrace, transmissions, type GbnEvent, type GbnStep } from '../../../labs/window.ts';
import type { Bi } from '../../../learn/types.ts';
import { Btn } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { Alert, TableFrame } from '../../parts.tsx';
import { BitParts, ltr, Messages, Mono, NetGraph, type Message } from '../cs3.tsx';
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

const SIMULATED = bi('Simulation only: no request leaves this page.', 'محاكاة فقط: لا يخرج أي طلب من هذه الصفحة.');

// ---------------------------------------------------------------- checksums
type Code = 'parity' | 'hamming' | 'crc';
const CODES: { id: Code; title: Bi }[] = [
  { id: 'parity', title: bi('Parity bit', 'بت التكافؤ') },
  { id: 'hamming', title: bi('Hamming code', 'شيفرة هامنغ') },
  { id: 'crc', title: bi('CRC', 'CRC (فحص التكرار الدوري)') },
];
const DATA_BITS = { parity: bitReader(1, 16), hamming: bitReader(1, 11), crc: bitReader(1, 16) };
/** With one bit or none there is nothing to add: only the value. */
const xorTex = (bits: number[]) => `${bits.length > 1 ? `${bits.join(' \\oplus ')} = ` : ''}${parityBit(bits)}`;

/** The word on the line. Every bit is a button; a flipped one gets a thick border and a cross below. */
function LineBits({ word, flips, toggle }: { word: number[]; flips: Set<number>; toggle: (i: number) => void }) {
  const w = useBi();
  return (
    <ol className="flex w-fit flex-wrap gap-1" dir="ltr" data-testid="line-bits">
      {word.map((b, i) => (
        <li key={i} className="flex flex-col items-center text-xs text-sub">
          <span>{i + 1}</span>
          <button
            type="button"
            aria-pressed={flips.has(i)}
            aria-label={w(bi('Bit {i}: {b}. Flip it', 'البت {i}: {b}. اقلبه'), {
              i: i + 1,
              b: b ^ Number(flips.has(i)),
            })}
            onClick={() => toggle(i)}
            data-testid={`flip-${i + 1}`}
            className={`focus-ring h-9 w-9 rounded-md border bg-surface font-mono text-base text-ink hover:bg-muted ${flips.has(i) ? 'border-2 border-danger font-semibold' : 'border-control'}`}
          >
            {b ^ Number(flips.has(i))}
          </button>
          <span className="h-4 font-semibold text-danger" aria-hidden>
            {flips.has(i) ? '×' : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The division written out as on paper; `upTo` subtractions are shown. */
function Division({ d, gen, upTo, label }: { d: CrcDivision; gen: number[]; upTo: number; label: string }) {
  const n = d.start.length;
  return (
    <TableFrame label={label}>
      <pre className="w-fit p-1 font-mono text-sm leading-5" dir="ltr" data-testid="crc-division">
        {[
          <span key="s">{`${d.start.join('')}\n`}</span>,
          ...d.rows.slice(0, upTo).map((r, i) => (
            <span key={i} className={i === upTo - 1 ? 'font-semibold' : 'text-sub'}>
              {`${' '.repeat(r.at)}${gen.join('')}\n${'-'.repeat(n)}\n${r.after.join('')}\n`}
            </span>
          )),
        ]}
      </pre>
    </TableFrame>
  );
}

function CrcView({ sent, received, gen }: { sent: number[]; received: number[]; gen: number[] }) {
  const w = useBi();
  const [side, setSide] = useState<'sender' | 'receiver'>('sender');
  const r = gen.length - 1;
  const d = crcDivide(side === 'sender' ? [...sent.slice(0, -r), ...Array<number>(r).fill(0)] : received, gen);
  return (
    <>
      <Choice
        label={w(bi('Show the division of', 'اعرض القسمة عند'))}
        value={side}
        onChange={setSide}
        options={[
          { id: 'sender', title: bi('the sender', 'المرسل') },
          { id: 'receiver', title: bi('the receiver', 'المستقبل') },
        ]}
        testId="crc-side"
        className="w-fit"
      />
      <StepPlayer key={d.start.join('') + gen.join('') + side} count={d.rows.length + 1}>
        {(i) => (
          <>
            <p className="text-sm" data-testid="crc-step">
              <Text
                b={
                  i > 0
                    ? bi(
                        'Write the generator below the first 1 that is left, at place {at}, and take the XOR.',
                        'اكتب المولّد تحت أول 1 متبقٍّ، أي في الموضع {at}، ثم احسب XOR.',
                      )
                    : side === 'sender'
                      ? bi(
                          'The generator has {k} bits, so the sender appends {r} zeros to the data.',
                          'في المولّد {k} من البتات، لذلك يلحق المرسل {r} من الأصفار بالبيانات.',
                        )
                      : bi(
                          'The receiver divides the whole word that arrived, check bits included.',
                          'يقسم المستقبل الكلمة الواصلة كلها، ومعها بتات الفحص.',
                        )
                }
                p={{ at: i ? d.rows[i - 1].at + 1 : 0, k: gen.length, r }}
              />
            </p>
            <Division d={d} gen={gen} upTo={i} label={w(bi('Division without carries', 'القسمة دون حمل'))} />
            {i === d.rows.length && (
              <p className="text-sm">
                <Text
                  b={bi(
                    'No 1 is left before the last {r} places: the remainder is `{x}`.',
                    'لم يبقَ 1 قبل آخر {r} من المواضع، فالباقي هو `{x}`.',
                  )}
                  p={{ r, x: d.rem.join('') }}
                />
              </p>
            )}
          </>
        )}
      </StepPlayer>
    </>
  );
}

function HammingView({ sent, received, checks }: { sent: number[]; received: number[]; checks: number }) {
  const w = useBi();
  const h = hammingCheck(received, checks);
  return (
    <>
      <DataTable
        label={w(bi('The checks', 'الفحوص'))}
        testId="hamming-checks"
        head={[
          w(bi('Bit', 'البت')),
          w(bi('Positions covered', 'المواضع المشمولة')),
          w(bi('Sender', 'المرسل')),
          w(bi('Receiver', 'المستقبل')),
        ]}
        mark={(j) => h.s[j] === 1}
        rows={h.s.map((_, j) => {
          const at = checkPositions(sent.length, j);
          return [
            <MathTex key="p" tex={`p_{${1 << j}}`} />,
            at.join(', '),
            <MathTex
              key="s"
              tex={`p_{${1 << j}} = ${xorTex(at.filter((p) => p !== 1 << j).map((p) => sent[p - 1]))}`}
            />,
            <MathTex key="r" tex={`s_{${1 << j}} = ${xorTex(at.map((p) => received[p - 1]))}`} />,
          ];
        })}
      />
      <Result label={w(bi('Syndrome', 'المتلازمة'))} kind="exact" testId="hamming-syndrome">
        <MathTex tex={`(${[...h.s].reverse().join('')})_2 = ${h.position}`} />
      </Result>
      {h.fixed && (
        <p className="text-sm">
          <Text
            b={
              h.position
                ? bi(
                    'The receiver flips bit {p} and reads the data `{d}`.',
                    'يقلب المستقبل البت {p} ويقرأ البيانات `{d}`.',
                  )
                : bi(
                    'Every check gives 0: the receiver changes nothing and reads the data `{d}`.',
                    'ناتج كل فحص 0، فلا يغيّر المستقبل شيئًا ويقرأ البيانات `{d}`.',
                  )
            }
            p={{ p: h.position, d: hammingData(h.fixed).join('') }}
          />
        </p>
      )}
    </>
  );
}

const VERDICT = {
  clean: bi('Nothing was changed, and the receiver finds no error.', 'لم يتغير شيء، ولا يجد المستقبل خطأً.'),
  found: bi(
    'The receiver notices the error and asks for the word again.',
    'يكتشف المستقبل الخطأ ويطلب الكلمة من جديد.',
  ),
  missed: bi(
    'The word was changed, but the receiver notices nothing. This code cannot find this pattern of errors.',
    'تغيّرت الكلمة، لكن المستقبل لا يلاحظ شيئًا. لا تكشف هذه الشيفرة هذا النمط من الأخطاء.',
  ),
  repaired: bi('The receiver finds the wrong bit and repairs it.', 'يجد المستقبل البت الخاطئ ويصححه.'),
  spoiled: bi(
    'More than one bit was changed. The receiver “repairs” the wrong place and takes a wrong word for the right one.',
    'تغيّر أكثر من بت واحد، فيصحّح المستقبل موضعًا غير صحيح ويقبل كلمة خاطئة على أنها صحيحة.',
  ),
  noPlace: bi(
    'The syndrome names a position that the word does not have. The receiver sees that more than one bit is wrong.',
    'تشير المتلازمة إلى موضع غير موجود في الكلمة، فيعرف المستقبل أن أكثر من بت واحد خاطئ.',
  ),
};
interface CheckStart {
  code: Code;
  data: string;
  gen: string;
  /** places flipped on the line, from 1 */
  flips: number[];
}
function Checks({ start }: { start: CheckStart }) {
  const w = useBi();
  const [code, setCode] = useState(start.code);
  const data = useField(start.data, DATA_BITS[code]);
  const gen = useField(start.gen, generatorReader);
  const word = useMemo(() => {
    const d = data.value;
    if (!d) return null;
    if (code === 'parity') return [...d, parityBit(d)];
    if (code === 'hamming') return hammingEncode(d);
    return gen.value && [...d, ...crcDivide([...d, ...gen.value.slice(1).map(() => 0)], gen.value).rem];
    // the readers give a new array on every call: the texts say when the values change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, data.text, gen.text]);
  // flipped places belong to one word; another word arrives unchanged
  const id = `${code}|${word?.join('')}`;
  const [flipped, setFlipped] = useState<{ id: string | null; at: number[] }>({
    id: null,
    at: start.flips.map((p) => p - 1),
  });
  const [first] = useState(id);
  const at = flipped.id === id || (flipped.id === null && first === id) ? flipped.at : [];
  const flips = new Set(at);
  const toggle = (i: number) => setFlipped({ id, at: flips.has(i) ? at.filter((x) => x !== i) : [...at, i] });
  const received = word?.map((b, i) => b ^ Number(flips.has(i)));

  const verdict = (): keyof typeof VERDICT => {
    if (!flips.size) return 'clean';
    if (code === 'parity') return parityBit(received!) ? 'found' : 'missed';
    if (code === 'crc') return crcDivide(received!, gen.value!).rem.includes(1) ? 'found' : 'missed';
    const h = hammingCheck(received!, parityCount(data.value!.length));
    if (!h.fixed) return 'noPlace';
    if (h.position === 0) return 'missed';
    return h.fixed.join('') === word!.join('') ? 'repaired' : 'spoiled';
  };
  const v = word ? verdict() : 'clean';
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Choice
          label={w(bi('Method', 'الطريقة'))}
          value={code}
          onChange={setCode}
          options={CODES}
          testId="code-method"
        />
        <TextField label={w(bi('Data bits', 'بتات البيانات'))} f={data} testId="code-data" className="w-56" />
        {code === 'crc' && (
          <TextField label={w(bi('Generator', 'المولّد'))} f={gen} testId="code-gen" className="w-56" />
        )}
      </div>
      {word && received ? (
        <>
          <Result label={w(bi('Word sent', 'الكلمة المرسلة'))} kind="exact" testId="code-word">
            <Mono>{word.join('')}</Mono>
          </Result>
          <Note>
            <Text
              b={
                code === 'parity'
                  ? bi('The last bit makes the number of ones even.', 'يجعل البت الأخير عدد الآحاد زوجيًا.')
                  : code === 'hamming'
                    ? bi(
                        'The check bits stand at the positions {l}; the data fill the other positions.',
                        'تقع بتات الفحص في المواضع {l}، وتملأ البيانات بقية المواضع.',
                      )
                    : bi('The last {r} bits are the remainder of the division.', 'آخر {r} من البتات هي باقي القسمة.')
              }
              p={{
                r: gen.value ? gen.value.length - 1 : 0,
                l: ltr([1, 2, 4, 8].filter((x) => x <= word.length).join(', ')),
              }}
            />
          </Note>
          <div className="flex flex-col gap-1">
            <span className="text-sm text-sub">
              {w(bi('On the line: press a bit to flip it', 'على الخط: اضغط بتًا لتقلبه'))}
            </span>
            <LineBits word={word} flips={flips} toggle={toggle} />
          </div>
          <Alert
            tone={
              v === 'clean' || v === 'repaired' ? 'success' : v === 'missed' || v === 'spoiled' ? 'warning' : 'info'
            }
            testId="code-verdict"
          >
            {w(VERDICT[v])}
          </Alert>
          {code === 'parity' && (
            <p className="text-sm">
              <Text
                b={bi('The receiver takes the XOR of all bits: ${x}$', 'يحسب المستقبل XOR لكل البتات: ${x}$')}
                p={{ x: xorTex(received) }}
              />
            </p>
          )}
          {code === 'hamming' && (
            <HammingView sent={word} received={received} checks={parityCount(data.value!.length)} />
          )}
          {code === 'crc' && (
            <>
              <Note>
                <Text
                  b={bi(
                    'With this generator the receiver notices every pattern of errors whose span, from the first to the last wrong bit, is at most {r}. Longer patterns can slip through.',
                    'بهذا المولّد يكتشف المستقبل كل نمط أخطاء لا يزيد امتداده، من أول بت خاطئ إلى آخره، على {r}. وقد تفلت منه أنماط أطول.',
                  )}
                  p={{ r: gen.value!.length - 1 }}
                />
              </Note>
              <CrcView sent={word} received={received} gen={gen.value!} />
            </>
          )}
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- routing
const R = (i: number) => `R${i}`;
const cost = (d: number) => (d === Infinity ? '∞' : String(d));
const edge = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
const graphLabel = bi(
  'The network as a drawing; the links with their costs stand in the field above',
  'رسم الشبكة، والوصلات مع تكاليفها في الحقل أعلاه',
);

function HopNote() {
  const w = useBi();
  return (
    <Note>
      {w(
        bi(
          'Several next hops in one cell are equally good; ∞ means that no path exists.',
          'القفزات المتعددة في خلية واحدة متساوية في الجودة، ومعنى ∞ أنه لا يوجد مسار.',
        ),
      )}
    </Note>
  );
}
function LinkState({ net, s }: { net: Net; s: number }) {
  const w = useBi();
  const { settles } = dijkstra(net.n, net.links, s);
  const others = Array.from({ length: net.n }, (_, i) => i + 1).filter((v) => v !== s);
  return (
    <StepPlayer key={JSON.stringify([net, s])} count={settles.length + 1}>
      {(i) => {
        const seen = settles.slice(0, i);
        const x = seen[i - 1];
        return (
          <>
            <p className="text-sm" data-testid="route-step">
              <Text
                b={
                  x
                    ? bi(
                        'The smallest cost not yet fixed is {d}: `{v}` is fixed. The path reaches it through `{u}`, and the next hop from `{s}` is `{h}`.',
                        'أصغر تكلفة لم تُثبَّت بعد هي {d}، فيُثبَّت `{v}`. يصل المسار إليه عبر `{u}`، والقفزة التالية من `{s}` هي `{h}`.',
                      )
                    : bi(
                        'Start at `{s}` with cost 0. All other costs are still open.',
                        'ابدأ من `{s}` بتكلفة 0. وكل التكاليف الأخرى ما زالت مفتوحة.',
                      )
                }
                p={{ s: R(s), d: x?.d ?? 0, v: R(x?.v ?? s), u: R(x?.u ?? s), h: R(x?.h ?? s) }}
              />
            </p>
            <NetGraph
              n={net.n}
              links={net.links}
              hot={new Set(seen.map((q) => edge(q.u, q.v)))}
              done={new Set([s, ...seen.map((q) => q.v)])}
              label={w(graphLabel)}
            />
            <DataTable
              label={w(
                bi(
                  'Costs at every choice; an asterisk marks the router that is fixed',
                  'التكاليف عند كل اختيار، وتدل النجمة على الموجِّه الذي يُثبَّت',
                ),
              )}
              testId="route-costs"
              head={[w(bi('Fixed', 'يُثبَّت')), ...others.map(R)]}
              mark={(k) => k === i - 1}
              rows={seen.map((q, k) => [
                R(q.v),
                ...others.map((v) => {
                  if (v === q.v) return <strong key={v}>{`${q.d}*`}</strong>;
                  if (seen.slice(0, k).some((z) => z.v === v)) return '–';
                  return cost(q.cand.find(([c]) => c === v)?.[1] ?? Infinity);
                }),
              ])}
            />
            {i === settles.length && (
              <>
                <DataTable
                  label={w(bi('Forwarding table of {s}', 'جدول التمرير في {s}'), { s: R(s) })}
                  testId="route-table"
                  head={[w(bi('Destination', 'الوجهة')), w(bi('Cost', 'التكلفة')), w(bi('Next hop', 'القفزة التالية'))]}
                  rows={others.map((v) => {
                    const q = settles.find((z) => z.v === v);
                    return [R(v), cost(q?.d ?? Infinity), q ? q.hs.map(R).join(' / ') : '–'];
                  })}
                />
                <HopNote />
              </>
            )}
          </>
        );
      }}
    </StepPlayer>
  );
}

function DistanceVector({ net, s }: { net: Net; s: number }) {
  const w = useBi();
  const { rounds, stable } = distanceVectors(net);
  const all = Array.from({ length: net.n }, (_, i) => i + 1);
  return (
    <StepPlayer key={JSON.stringify([net, s])} count={rounds.length}>
      {(k) => {
        const D = rounds[k];
        const changed = (i: number, j: number) => k > 0 && D[i][j] !== rounds[k - 1][i][j];
        return (
          <>
            <p className="text-sm" data-testid="route-step">
              <Text
                b={
                  k === 0
                    ? bi(
                        'At the start every router knows only its own links.',
                        'في البداية لا يعرف كل موجِّه إلا وصلاته المباشرة.',
                      )
                    : k > stable
                      ? bi(
                          'Round {k}: nothing changes any more. The tables are complete.',
                          'الجولة {k}: لم يعد شيء يتغير، فقد اكتملت الجداول.',
                        )
                      : bi(
                          'Round {k}: every router receives the vectors of its neighbours and keeps the cheapest way, $D_x(y) = \\min_v (c(x, v) + D_v(y))$. An asterisk marks what changed.',
                          'الجولة {k}: يتسلم كل موجِّه متجهات جيرانه ويحتفظ بأرخص طريق، $D_x(y) = \\min_v (c(x, v) + D_v(y))$. وتدل النجمة على ما تغيّر.',
                        )
                }
                p={{ k }}
              />
            </p>
            <NetGraph
              n={net.n}
              links={net.links}
              hot={new Set(net.links.filter((l) => l[0] === s || l[1] === s).map((l) => edge(l[0], l[1])))}
              done={new Set([s])}
              label={w(graphLabel)}
            />
            <DataTable
              label={w(bi('Distance vectors: one row per router', 'متجهات المسافة: صف لكل موجِّه'))}
              testId="route-vectors"
              head={[w(bi('From \\ to', 'من \\ إلى')), ...all.map(R)]}
              mark={(i) => i + 1 === s}
              rows={all.map((i) => [
                R(i),
                ...all.map((j) => (changed(i, j) ? <strong key={j}>{`${cost(D[i][j])}*`}</strong> : cost(D[i][j]))),
              ])}
            />
            {k === rounds.length - 1 && (
              <>
                <DataTable
                  label={w(bi('Forwarding table of {s}', 'جدول التمرير في {s}'), { s: R(s) })}
                  testId="route-table"
                  head={[w(bi('Destination', 'الوجهة')), w(bi('Cost', 'التكلفة')), w(bi('Next hop', 'القفزة التالية'))]}
                  rows={all
                    .filter((j) => j !== s)
                    .map((j) => [R(j), cost(D[s][j]), viaOf(net, D, s, j).map(R).join(' / ') || '–'])}
                />
                <HopNote />
              </>
            )}
          </>
        );
      }}
    </StepPlayer>
  );
}

type Algorithm = 'ls' | 'dv';
const ALGORITHMS: { id: Algorithm; title: Bi }[] = [
  { id: 'ls', title: bi('Link state (Dijkstra)', 'حالة الوصلة (دايكسترا)') },
  { id: 'dv', title: bi('Distance vector', 'متجه المسافة') },
];
function Routing({ start }: { start: { net: string; s: number; by: Algorithm } }) {
  const w = useBi();
  const net = useField(start.net, readNet);
  const [s0, setS] = useState(start.s);
  const [by, setBy] = useState(start.by);
  const n = net.value?.n ?? MAX_ROUTERS;
  const s = Math.min(s0, n);
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={w(bi('Links with their costs, for example R1-R2 7', 'الوصلات مع تكاليفها، مثل {x}'), {
          x: ltr('R1-R2 7'),
        })}
        f={net}
        testId="route-net"
        multiline
      />
      <div className="flex flex-wrap items-start gap-4">
        <Choice
          label={w(bi('Algorithm', 'الخوارزمية'))}
          value={by}
          onChange={setBy}
          options={ALGORITHMS}
          testId="route-by"
        />
        <Choice
          label={w(bi('Table of router', 'جدول الموجِّه'))}
          value={String(s)}
          onChange={(v) => setS(Number(v))}
          options={Array.from({ length: n }, (_, i) => ({ id: String(i + 1), title: bi(R(i + 1), R(i + 1)) }))}
          testId="route-source"
        />
      </div>
      {net.value ? (
        by === 'ls' ? (
          <LinkState net={net.value} s={s} />
        ) : (
          <DistanceVector net={net.value} s={s} />
        )
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- longest prefix
function Forwarding({ start }: { start: { dest: string; routes: string } }) {
  const w = useBi();
  const dest = useField(start.dest, readIpv4);
  const routes = useField(start.routes, readRoutes);
  const r = dest.value !== null && routes.value ? longestPrefix(dest.value, routes.value) : null;
  const list = routes.value ?? [];
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={w(bi('Destination of the packet', 'وجهة الحزمة'))}
        f={dest}
        testId="lpm-dest"
        className="w-56"
      />
      <TextField
        label={w(bi('Table: a network and a next hop on every line', 'الجدول: شبكة وقفزة تالية في كل سطر'))}
        f={routes}
        testId="lpm-routes"
        multiline
      />
      {r && dest.value !== null ? (
        <>
          <DataTable
            label={w(bi('Every entry compared with the destination', 'مقارنة كل مدخل بالوجهة'))}
            testId="lpm-table"
            mark={(i) => i === r.best}
            head={[
              w(bi('Entry', 'المدخل')),
              w(bi('Fits', 'يطابق')),
              w(bi('Next hop', 'القفزة التالية')),
              w(bi('Bits of the network', 'بتات الشبكة')),
            ]}
            rows={list.map((x, i) => [
              <Mono key="n" whole>{`${ipText(x.ip)}/${x.prefix}`}</Mono>,
              r.match[i] ? w(bi('✓ yes', '✓ نعم')) : w(bi('✗ no', '✗ لا')),
              x.hop,
              <BitParts key="b" whole bits={bits32(x.ip)} cut={x.prefix} />,
            ])}
          />
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-sub">{w(bi('Bits of the destination', 'بتات الوجهة'))}</span>
            <BitParts bits={bits32(dest.value)} cut={r.best < 0 ? 0 : list[r.best].prefix} />
          </div>
          <Result label={w(bi('Decision', 'القرار'))} kind="exact" testId="lpm-result">
            <Text
              b={
                r.best < 0
                  ? bi(
                      'No entry fits and there is no default route: the packet is dropped.',
                      'لا يطابق أي مدخل ولا يوجد مسار افتراضي، فتُسقَط الحزمة.',
                    )
                  : bi(
                      'The longest prefix that fits is `/{p}`: the packet goes to `{h}`.',
                      'أطول بادئة مطابقة هي `/{p}`، فتذهب الحزمة إلى `{h}`.',
                    )
              }
              p={{ p: r.best < 0 ? 0 : list[r.best].prefix, h: r.best < 0 ? '' : list[r.best].hop }}
            />
          </Result>
          <Note>
            <Text
              b={bi(
                'The underlined bits are the prefix; only they are compared. The order of the lines does not matter. `0.0.0.0/0` fits every address: it is the default route.',
                'البتات المسطّرة هي البادئة، وهي وحدها التي تُقارَن. ولا أهمية لترتيب الأسطر. ويطابق `0.0.0.0/0` كل عنوان، فهو المسار الافتراضي.',
              )}
            />
          </Note>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Go-Back-N
const EVENT: Record<string, Bi> = {
  ok: bi('Frame {f} is sent and arrives in order.', 'يُرسَل الإطار {f} ويصل في ترتيبه.'),
  lost: bi('Frame {f} is sent and lost on the way.', 'يُرسَل الإطار {f} ويضيع في الطريق.'),
  discarded: bi(
    'Frame {f} is sent and arrives, but an earlier frame is missing: the receiver throws it away.',
    'يُرسَل الإطار {f} ويصل، لكن إطارًا قبله مفقود، فيهمله المستقبل.',
  ),
  ack: bi('The acknowledgement of frame {f} arrives: the window moves on.', 'يصل إقرار الإطار {f}، فتتحرك النافذة.'),
  timeout: bi(
    'No acknowledgement comes for frame {f}: the timer expires. The sender goes back and sends again from frame {f}.',
    'لا يأتي إقرار للإطار {f}، فتنتهي المهلة. يرجع المرسل ويعيد الإرسال بدءًا من الإطار {f}.',
  ),
};
const eventText = (e: GbnEvent) => EVENT[e.k === 'send' ? e.fate : e.k];
const DRAWN = 12;
const FRAME_STATE = {
  acked: { mark: '✓', cls: 'bg-muted border-control' },
  way: { mark: '→', cls: 'bg-accent/15 border-accent border-2' },
  free: { mark: '○', cls: 'bg-surface border-accent border-dashed' },
  wait: { mark: '', cls: 'bg-surface border-line text-sub' },
};
function WindowRow({ n, size, step }: { n: number; size: number; step: GbnStep }) {
  const w = useBi();
  const state = (f: number): keyof typeof FRAME_STATE =>
    f < step.base ? 'acked' : f < step.next ? 'way' : f < step.base + size ? 'free' : 'wait';
  const names: Record<keyof typeof FRAME_STATE, string> = {
    acked: w(bi('acknowledged', 'وصل إقراره')),
    way: w(bi('sent, no acknowledgement yet', 'أُرسل ولم يصل إقراره')),
    free: w(bi('may be sent now', 'يجوز إرساله الآن')),
    wait: w(bi('outside the window', 'خارج النافذة')),
  };
  return (
    <div className="flex flex-col gap-1.5">
      <ol className="flex w-fit flex-wrap gap-1" dir="ltr" data-testid="gbn-window">
        {Array.from({ length: n }, (_, i) => i + 1).map((f) => (
          <li key={f} className="flex flex-col items-center text-xs">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded border text-sm tabular-nums ${FRAME_STATE[state(f)].cls}`}
              aria-label={`${f}: ${names[state(f)]}`}
              role="img"
            >
              {f}
            </span>
            <span aria-hidden className="h-4">
              {FRAME_STATE[state(f)].mark}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-sub">
        {(['acked', 'way', 'free'] as const).map((k) => `${FRAME_STATE[k].mark} ${names[k]}`).join(' · ')}
      </p>
    </div>
  );
}
function SlidingWindow({ start }: { start: { n: number; size: number; lost: number[] } }) {
  const w = useBi();
  const [n, setN] = useState(start.n);
  const [size, setSize] = useState(start.size);
  const [chosen, setChosen] = useState(start.lost);
  const lost = chosen.filter((f) => f <= n).sort((a, b) => a - b);
  const steps = gbnTrace(n, size, new Set(lost));
  const total = transmissions(steps);
  const message = (e: GbnEvent): Message =>
    e.k === 'send'
      ? {
          dir: 'right',
          text: w(bi('frame {f}', 'إطار {f}'), { f: e.f }),
          lost: e.fate === 'lost',
          dropped: e.fate === 'discarded',
        }
      : e.k === 'ack'
        ? { dir: 'left', text: w(bi('ACK {f}', 'إقرار {f}'), { f: e.f }) }
        : { dir: 'here', text: w(bi('timer of frame {f} expires', 'تنتهي مهلة الإطار {f}'), { f: e.f }) };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <IntField
          label={w(bi('Number of frames', 'عدد الإطارات'))}
          value={n}
          onChange={setN}
          lo={1}
          hi={12}
          testId="gbn-n"
        />
        <IntField
          label={w(bi('Window size', 'حجم النافذة'))}
          value={size}
          onChange={setSize}
          lo={1}
          hi={8}
          testId="gbn-w"
        />
      </div>
      <fieldset>
        <legend className="mb-1 text-sm text-sub">
          {w(bi('Lost when sent for the first time', 'يضيع عند إرساله أول مرة'))}
        </legend>
        <div className="flex w-fit flex-wrap gap-1" dir="ltr">
          {Array.from({ length: n }, (_, i) => i + 1).map((f) => (
            <Btn
              key={f}
              aria-pressed={lost.includes(f)}
              aria-label={w(bi('Lose frame {f}', 'أضِع الإطار {f}'), { f })}
              onClick={() => setChosen(lost.includes(f) ? lost.filter((x) => x !== f) : [...lost, f])}
              data-testid={`gbn-lose-${f}`}
              className={lost.includes(f) ? 'border-2 border-danger font-semibold' : ''}
            >
              {lost.includes(f) ? `${f} ×` : f}
            </Btn>
          ))}
        </div>
      </fieldset>
      <StepPlayer key={`${n}|${size}|${lost.join()}`} count={steps.length}>
        {(i) => (
          <>
            <p className="text-sm" data-testid="gbn-event">
              {w(eventText(steps[i].e), { f: steps[i].e.f })}
            </p>
            <WindowRow n={n} size={size} step={steps[i]} />
            <Messages
              left={w(bi('Sender', 'المرسل'))}
              right={w(bi('Receiver', 'المستقبل'))}
              rows={steps.slice(Math.max(0, i + 1 - DRAWN), i + 1).map((s) => message(s.e))}
              label={w(
                bi(
                  'The last events as arrows; the table below has all of them',
                  'آخر الأحداث على شكل أسهم، وفي الجدول أدناه كلها',
                ),
              )}
              testId="gbn-drawing"
            />
            <Note>
              {w(
                bi(
                  'A cross marks a frame that is lost, a bar one that the receiver throws away.',
                  'تدل علامة × على إطار ضائع، ويدل الخط العرضي في آخر السهم على إطار يهمله المستقبل.',
                ),
              )}
            </Note>
            {i >= DRAWN && (
              <Note>{w(bi('The drawing shows the last {k} events.', 'يعرض الرسم آخر {k} حدثًا.'), { k: DRAWN })}</Note>
            )}
          </>
        )}
      </StepPlayer>
      <Result label={w(bi('Frames sent in total', 'مجموع الإطارات المرسلة'))} kind="simulated" testId="gbn-total">
        <MathTex tex={`${n} + ${total - n} = ${total}`} />
      </Result>
      <Note>
        <Text
          b={bi(
            '${n}$ frames had to arrive, and ${x}$ were sent again.',
            'كان يجب أن يصل ${n}$ من الإطارات، وأُعيد إرسال ${x}$.',
          )}
          p={{ n, x: total - n }}
        />
      </Note>
      <details>
        <summary className="focus-ring cursor-pointer text-sm">
          {w(bi('All events as a table', 'كل الأحداث في جدول'))}
        </summary>
        <div className="mt-2">
          <DataTable
            label={w(bi('All events', 'كل الأحداث'))}
            ltr={false}
            testId="gbn-table"
            head={['#', w(bi('Event', 'الحدث')), w(bi('Window after it', 'النافذة بعده'))]}
            rows={steps.map((s, i) => [
              i + 1,
              w(eventText(s.e), { f: s.e.f }),
              s.base > n ? '–' : ltr(`${s.base}–${Math.min(n, s.base + size - 1)}`),
            ])}
          />
        </div>
      </details>
    </div>
  );
}

// ---------------------------------------------------------------- TCP
type Side = 'C' | 'S';
const SIDE: Record<Side, Bi> = { C: bi('Client', 'العميل'), S: bi('Server', 'الخادم') };
type TcpSeg = ReturnType<typeof tcpSegs>[number];
/** What the segment says; the side stands in front of the sentence. */
const segText = (s: TcpSeg): Bi =>
  s.flags === 'SYN'
    ? bi(
        'I want to open a connection and count my bytes from {seq}. SYN itself uses up one number.',
        'أريد فتح اتصال وأعدّ بايتاتي بدءًا من {seq}. وتستهلك SYN نفسها رقمًا واحدًا.',
      )
    : s.flags === 'SYN+ACK'
      ? bi(
          'Agreed. I count from {seq}, and the next number I expect from you is {ack}.',
          'موافق. أعدّ بدءًا من {seq}، والرقم التالي الذي أنتظره منك هو {ack}.',
        )
      : s.flags === 'FIN+ACK'
        ? bi(
            'I have nothing more to send. FIN uses up the number {seq}.',
            'ليس لدي ما أرسله بعد الآن. وتستهلك FIN الرقم {seq}.',
          )
        : s.len === 1
          ? bi('Here is one byte with the number {seq}.', 'هذا بايت واحد رقمه {seq}.')
          : s.len
            ? bi(
                'Here are {len} bytes with the numbers {seq} to {end}.',
                'هذه {len} من البايتات أرقامها من {seq} إلى {end}.',
              )
            : bi(
                'Everything before {ack} has arrived; the next number I expect is {ack}.',
                'وصل كل ما قبل {ack}، والرقم التالي الذي أنتظره هو {ack}.',
              );
function Tcp({ start }: { start: { x: number; y: number; data: number; closer: Side } }) {
  const w = useBi();
  const [x, setX] = useState(start.x);
  const [y, setY] = useState(start.y);
  const [data, setData] = useState(start.data);
  const [closer, setCloser] = useState(start.closer);
  const segs = tcpSegs(x, y, closer, data);
  const phase = (i: number): Bi =>
    i < 3
      ? bi('Opening: three-way handshake', 'الفتح: المصافحة الثلاثية')
      : i < segs.length - 4
        ? bi('Data', 'البيانات')
        : bi('Closing', 'الإغلاق');
  const fields = (s: TcpSeg) =>
    [`seq=${s.seq}`, ...(s.ack === undefined ? [] : [`ack=${s.ack}`]), ...(s.len ? [`len=${s.len}`] : [])].join(' ');
  const sentence = (s: TcpSeg): ReactNode => (
    <Text b={segText(s)} p={{ seq: s.seq, ack: s.ack ?? 0, len: s.len, end: s.seq + s.len - 1 }} />
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <IntField
          label={w(bi('First number of the client', 'الرقم الأول للعميل'))}
          value={x}
          onChange={setX}
          lo={0}
          hi={9999}
          testId="tcp-x"
        />
        <IntField
          label={w(bi('First number of the server', 'الرقم الأول للخادم'))}
          value={y}
          onChange={setY}
          lo={0}
          hi={9999}
          testId="tcp-y"
        />
        <Choice
          label={w(bi('Who closes first', 'من يغلق أولًا'))}
          value={closer}
          onChange={setCloser}
          options={[
            { id: 'C', title: SIDE.C },
            { id: 'S', title: SIDE.S },
          ]}
          testId="tcp-closer"
        />
        <IntField
          label={w(bi('Bytes sent by the other side', 'البايتات التي يرسلها الطرف الآخر'))}
          value={data}
          onChange={setData}
          lo={0}
          hi={1460}
          testId="tcp-data"
        />
      </div>
      <StepPlayer key={`${x}|${y}|${data}|${closer}`} count={segs.length}>
        {(i) => (
          <>
            <p className="text-sm" data-testid="tcp-step">
              <strong>{w(phase(i))}.</strong> {w(SIDE[segs[i].from])}: {sentence(segs[i])}
            </p>
            <Messages
              left={w(SIDE.C)}
              right={w(SIDE.S)}
              rows={segs.slice(0, i + 1).map((s) => ({
                dir: s.from === 'C' ? ('right' as const) : ('left' as const),
                text: `${s.flags} ${fields(s)}`,
              }))}
              label={w(
                bi(
                  'The segments so far as arrows; the table has the same numbers',
                  'القطع حتى الآن على شكل أسهم، وفي الجدول الأرقام نفسها',
                ),
              )}
              testId="tcp-drawing"
            />
          </>
        )}
      </StepPlayer>
      <DataTable
        label={w(bi('All segments', 'كل القطع'))}
        testId="tcp-table"
        head={['#', w(bi('From', 'من')), 'flags', 'seq', 'ack', 'len']}
        rows={segs.map((s, i) => [i + 1, w(SIDE[s.from]), s.flags, s.seq, s.ack ?? '–', s.len])}
      />
      <Note>
        <Text
          b={bi(
            '`seq` numbers the first byte of the segment; `ack` is the next number that its sender expects.',
            'يرقّم `seq` أول بايت في القطعة، أما `ack` فهو الرقم التالي الذي ينتظره مرسلها.',
          )}
        />
      </Note>
    </div>
  );
}

// ---------------------------------------------------------------- the panels
const withNote = (en: string, ar: string) => bi(`${SIMULATED.en} ${en}`, `${SIMULATED.ar} ${ar}`);
const OFFICE = 'R1-R2 4, R1-R3 1, R2-R3 2, R2-R4 5, R3-R4 8, R4-R5 3';
export default [
  panel<CheckStart>({
    id: 'checksums',
    title: bi('Error detection', 'كشف الأخطاء'),
    how: [
      bi('Choose a method and enter the data bits.', 'اختر طريقة وأدخل بتات البيانات.'),
      bi('Press bits on the line to flip them, as a fault would.', 'اضغط بتات على الخط لتقلبها كما يفعل خلل حقيقي.'),
      bi('Read what the receiver notices, and what it cannot notice.', 'اقرأ ما يكتشفه المستقبل وما لا يستطيع كشفه.'),
    ],
    exact: withNote(
      'All bits are exact. These codes find accidental errors; they give no protection against someone who changes a message on purpose.',
      'كل البتات تامة. وتكشف هذه الشيفرات الأخطاء العارضة، ولا تحمي ممن يغيّر الرسالة عمدًا.',
    ),
    presets: [
      {
        title: bi('Hamming: one error', 'هامنغ: خطأ واحد'),
        start: { code: 'hamming', data: '1011', gen: '10011', flips: [6] },
      },
      {
        title: bi('Hamming: two errors', 'هامنغ: خطآن'),
        start: { code: 'hamming', data: '1011', gen: '10011', flips: [3, 6] },
      },
      {
        title: bi('Parity: two errors', 'التكافؤ: خطآن'),
        start: { code: 'parity', data: '1100101', gen: '1011', flips: [2, 5] },
      },
      {
        title: bi('CRC: error found', 'CRC: خطأ مكتشَف'),
        start: { code: 'crc', data: '11010110', gen: '1011', flips: [4] },
      },
      {
        title: bi('CRC: error missed', 'CRC: خطأ غير مكتشَف'),
        start: { code: 'crc', data: '11010110', gen: '1011', flips: [3, 5, 6] },
      },
    ],
    View: Checks,
  }),
  panel<{ net: string; s: number; by: Algorithm }>({
    id: 'routing',
    title: bi('Routing', 'التوجيه'),
    how: [
      bi('Write the links of a network with up to 8 routers.', 'اكتب وصلات شبكة فيها 8 موجِّهات على الأكثر.'),
      bi(
        'Go through the choices or rounds and watch the table grow.',
        'انتقل بين الاختيارات أو الجولات وراقب نمو الجدول.',
      ),
      bi('Change the algorithm: the costs at the end are the same.', 'غيّر الخوارزمية: تبقى التكاليف في النهاية نفسها.'),
    ],
    exact: withNote(
      'The costs are exact. Simplified: links work in both directions at the same cost, all routers exchange their vectors at the same moment, and no link fails.',
      'التكاليف تامة. والتبسيط: تعمل الوصلات في الاتجاهين بالتكلفة نفسها، وتتبادل الموجِّهات متجهاتها في اللحظة نفسها، ولا تتعطل أي وصلة.',
    ),
    presets: [
      { title: bi('Five routers', 'خمسة موجِّهات'), start: { net: OFFICE, s: 1, by: 'ls' } },
      { title: bi('The same by vectors', 'الشبكة نفسها بالمتجهات'), start: { net: OFFICE, s: 1, by: 'dv' } },
      {
        title: bi('Two equal paths', 'مساران متساويان'),
        start: { net: 'R1-R2 2, R1-R3 2, R2-R4 3, R3-R4 3, R4-R5 1', s: 1, by: 'ls' },
      },
      { title: bi('A separate part', 'جزء منفصل'), start: { net: 'R1-R2 3, R2-R3 4, R4-R5 1', s: 1, by: 'ls' } },
      {
        title: bi('A long chain', 'سلسلة طويلة'),
        start: { net: 'R1-R2 1, R2-R3 1, R3-R4 1, R4-R5 1, R5-R6 1', s: 1, by: 'dv' },
      },
    ],
    View: Routing,
  }),
  panel<{ dest: string; routes: string }>({
    id: 'forwarding',
    title: bi('Longest prefix', 'أطول بادئة'),
    how: [
      bi('Enter the destination of a packet and a forwarding table.', 'أدخل وجهة حزمة وجدول تمرير.'),
      bi(
        'Compare the underlined bits: which entries fit, and which one wins?',
        'قارن البتات المسطّرة: أي المدخلات تطابق، وأيها يفوز؟',
      ),
    ],
    exact: withNote('The decision is exact for this table.', 'القرار تام لهذا الجدول.'),
    presets: [
      {
        title: bi('Three entries fit', 'ثلاثة مدخلات تطابق'),
        start: { dest: '10.20.37.5', routes: '0.0.0.0/0 R1\n10.0.0.0/8 R2\n10.20.32.0/19 R3\n10.20.64.0/19 R4' },
      },
      {
        title: bi('Only the default route', 'المسار الافتراضي فقط'),
        start: { dest: '198.51.100.9', routes: '0.0.0.0/0 R1\n10.0.0.0/8 R2\n192.168.4.0/22 R3' },
      },
      {
        title: bi('Dropped packet', 'حزمة مُسقَطة'),
        start: { dest: '172.16.9.1', routes: '172.16.0.0/21 R2\n192.168.0.0/16 R3' },
      },
    ],
    View: Forwarding,
  }),
  panel<{ n: number; size: number; lost: number[] }>({
    id: 'sliding-window',
    title: bi('Sliding window', 'النافذة المنزلقة'),
    how: [
      bi(
        'This is Go-Back-N: the receiver takes frames only in order.',
        'هذا هو Go-Back-N: لا يقبل المستقبل الإطارات إلا بالترتيب.',
      ),
      bi('Choose which frames are lost, then follow the events.', 'اختر الإطارات التي تضيع ثم تتبّع الأحداث.'),
      bi('Enlarge the window: what does one lost frame cost then?', 'كبّر النافذة: كم يكلّف ضياع إطار واحد عندئذ؟'),
    ],
    exact: withNote(
      'The counts are exact for this model: a chosen frame is lost once, acknowledgements are never lost, and the order on the line is kept. The receiver answers nothing when it throws a frame away; many real ones repeat the last acknowledgement. Real times are not shown.',
      'الأعداد تامة لهذا النموذج: يضيع الإطار المختار مرة واحدة، ولا تضيع الإقرارات، ويبقى الترتيب على الخط كما هو. ولا يرد المستقبل بشيء حين يهمل إطارًا، ويعيد كثير من المستقبلات الحقيقية آخر إقرار. ولا تظهر الأزمنة الحقيقية.',
    ),
    presets: [
      { title: bi('One frame lost', 'ضياع إطار واحد'), start: { n: 6, size: 3, lost: [3] } },
      { title: bi('Nothing lost', 'دون ضياع'), start: { n: 6, size: 3, lost: [] } },
      { title: bi('Stop and wait', 'التوقف والانتظار'), start: { n: 4, size: 1, lost: [2] } },
      { title: bi('Large window', 'نافذة كبيرة'), start: { n: 12, size: 8, lost: [2, 9] } },
    ],
    View: SlidingWindow,
  }),
  panel<{ x: number; y: number; data: number; closer: Side }>({
    id: 'tcp',
    title: bi('TCP connection', 'اتصال TCP'),
    how: [
      bi(
        'Go from segment to segment: opening, data, closing.',
        'انتقل من قطعة إلى قطعة: الفتح ثم البيانات ثم الإغلاق.',
      ),
      bi('Before each step, predict `seq` and `ack`.', 'توقّع قيمتي `seq` و`ack` قبل كل خطوة.'),
    ],
    exact: withNote(
      'The numbers are exact. Simplified: no segment is lost, and the first numbers are small; real ones are hard to guess, have 32 bits and go on at 0 after $2^{32} - 1$.',
      'الأرقام تامة. والتبسيط: لا تضيع أي قطعة، والأرقام الأولى صغيرة. أما الحقيقية فيصعب تخمينها وطولها 32 بتًا، وتعود إلى 0 بعد $2^{32} - 1$.',
    ),
    presets: [
      { title: bi('With data', 'مع بيانات'), start: { x: 100, y: 300, data: 50, closer: 'C' } },
      { title: bi('No data', 'دون بيانات'), start: { x: 5000, y: 8000, data: 0, closer: 'C' } },
      { title: bi('The server closes', 'الخادم يغلق'), start: { x: 710, y: 42, data: 1200, closer: 'S' } },
    ],
    View: Tcp,
  }),
];
