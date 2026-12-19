// Algevia 3.5 Release P (D-78): CS24 network protocols — TCP connections, pipelining, DNS, HTTP and congestion control.
// Levels: 1 the segments of a TCP connection (three-way handshake, optional data, four-segment teardown) put in order
// from their flags and sequence/acknowledgement numbers (order); 2 sequence and acknowledgement numbers of a short
// exchange with given segment lengths (table of numbers); 3 stop-and-wait or sliding-window link utilisation and
// throughput as exact rationals (number); 4 iterative DNS resolution in order (order) or HTTP status codes matched to
// their standard reason phrases (match); 5 the TCP congestion window over rounds with slow start, a threshold and loss
// events, Tahoe or Reno under stated rules (table of numbers).
// verify() works another way: the TCP order is replayed through a two-endpoint TCP state machine that checks every
// sequence and acknowledgement number, the numbers of level 2 are prefix sums, utilisation is recomputed in integer
// bits and microseconds, the DNS order is replayed by a resolver that may only ask a server it has learnt, and the
// congestion window is simulated acknowledgement by acknowledgement.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise, GenOptions, Step } from '../../../core/types.ts';
import { Rat } from '../../../core/rational.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { listTex, matchAnswer, orderAnswer, tableAnswer, type ChoiceOption, type TableCell } from '../forms.ts';

type Side = 'C' | 'S';
export type ProtoData =
  | { kind: 'tcp'; x: number; y: number; closer: Side; data: number; shown: number[] }
  | { kind: 'seqAck'; x: number; y: number; segs: [Side, number][] }
  | { kind: 'saw'; L: number; R: number; rtt: number }
  | { kind: 'winUtil' | 'throughput'; L: number; R: number; rtt: number; W: number }
  | { kind: 'dns'; host: string; domain: string; tld: string; cache: number; ip: string; shown: number[] }
  | { kind: 'http'; codes: number[]; right: number[] }
  | { kind: 'cwnd'; variant: 'tahoe' | 'reno'; ss: number; m: number; events: [number, 'td' | 'to'][] };

const SUB: Record<ProtoData['kind'], string> = {
  tcp: 'tcpSegments',
  seqAck: 'seqAck',
  saw: 'stopAndWait',
  winUtil: 'windowUtil',
  throughput: 'throughput',
  dns: 'dnsResolution',
  http: 'httpStatus',
  cwnd: 'congestion',
};
const stack = (parts: string[]) => `\\begin{array}{c}${parts.join(' \\\\[4pt] ')}\\end{array}`;
const sd = (s: Side) => `\\mathrm{${s}}`;
const other = (s: Side): Side => (s === 'C' ? 'S' : 'C');
const numCell = (v: number | string): TableCell => ({ a: { t: 'num', d: 1, c: [String(v), '0', '0', '0'] } });
const ratAnswer = (r: Rat) => ({
  latex: r.tex(),
  plainText: r.toString(),
  value: { form: { t: 'num', d: 1, c: [r.toString(), '0', '0', '0'] } },
});

// ---------------------------------------------------------------- level 1: TCP segments
interface Seg {
  from: Side;
  flags: string;
  seq: number;
  ack?: number;
  len: number;
}
/** The segments of a connection opened by C, with `data` bytes from the side that does not close, closed by closer. */
export function tcpSegs(x: number, y: number, closer: Side, data: number): Seg[] {
  const segs: Seg[] = [
    { from: 'C', flags: 'SYN', seq: x, len: 0 },
    { from: 'S', flags: 'SYN+ACK', seq: y, ack: x + 1, len: 0 },
    { from: 'C', flags: 'ACK', seq: x + 1, ack: y + 1, len: 0 },
  ];
  const next: Record<Side, number> = { C: x + 1, S: y + 1 };
  const A = closer;
  const B = other(A);
  if (data) {
    segs.push({ from: B, flags: 'ACK', seq: next[B], ack: next[A], len: data });
    next[B] += data;
  }
  segs.push({ from: A, flags: 'FIN+ACK', seq: next[A], ack: next[B], len: 0 });
  segs.push({ from: B, flags: 'ACK', seq: next[B], ack: next[A] + 1, len: 0 });
  segs.push({ from: B, flags: 'FIN+ACK', seq: next[B], ack: next[A] + 1, len: 0 });
  segs.push({ from: A, flags: 'ACK', seq: next[A] + 1, ack: next[B] + 1, len: 0 });
  return segs;
}
const flagsTex = (f: string) =>
  f
    .split('+')
    .map((x) => `\\mathtt{${x}}`)
    .join('{+}');
const segOption = (s: Seg): ChoiceOption => ({
  tex: `[${sd(s.from)}{\\to}${sd(other(s.from))}]\\ ${flagsTex(s.flags)},\\ \\mathit{seq} = ${s.seq}${s.ack !== undefined ? `,\\ \\mathit{ack} = ${s.ack}` : ''}${s.len ? `,\\ \\mathit{len} = ${s.len}` : ''}`,
  text: `[${s.from}→${other(s.from)}] ${s.flags}, seq=${s.seq}${s.ack !== undefined ? `, ack=${s.ack}` : ''}${s.len ? `, len=${s.len}` : ''}`,
});
/** A random arrangement of 0..n-1 that is not the identity. */
function shownOrder(rng: Rng, n: number): number[] {
  for (;;) {
    const p = rng.shuffle(Array.from({ length: n }, (_, i) => i));
    if (p.some((v, i) => v !== i)) return p;
  }
}
/** items shown as shown[i] = true position; the answer lists, first to last, the shown index of each true position */
const orderFromShown = (shown: number[]) => shown.map((_, j) => shown.indexOf(j));

function tcp(rng: Rng): Draft {
  const x = rng.int(100, 9000);
  const y = rng.int(100, 9000);
  const closer: Side = rng.bool() ? 'C' : 'S';
  const data = rng.bool(0.5) ? rng.int(1, 146) * 10 : 0;
  const segs = tcpSegs(x, y, closer, data);
  const shown = shownOrder(rng, segs.length);
  const items = shown.map((j) => segOption(segs[j]));
  const answer = orderAnswer(items, orderFromShown(shown));
  const A = closer;
  const B = other(A);
  const fin = segs[data ? 4 : 3];
  const finB = segs[data ? 6 : 5];
  const steps: Step[] = [
    {
      k: 'proto.open',
      p: { x, y },
      tex: `\\mathtt{SYN}\\ (\\mathit{seq} = ${x}) \\Rightarrow \\mathit{ack} = ${x} + 1 = ${x + 1};\\quad \\mathtt{SYN}{+}\\mathtt{ACK}\\ (\\mathit{seq} = ${y}) \\Rightarrow \\mathit{ack} = ${y} + 1 = ${y + 1}`,
    },
  ];
  if (data) {
    const s = segs[3];
    steps.push({
      k: 'proto.data',
      p: { side: B, len: data },
      tex: `${sd(B)} \\to ${sd(A)}{:}\\ \\mathit{seq} = ${s.seq},\\ \\mathit{len} = ${data} \\Rightarrow \\mathit{ack} = ${s.seq} + ${data} = ${s.seq + data}`,
    });
  }
  steps.push({
    k: 'proto.close',
    p: { side: A },
    tex: `${sd(A)}{:}\\ \\mathtt{FIN}\\ (\\mathit{seq} = ${fin.seq}) \\Rightarrow \\mathit{ack} = ${fin.seq + 1};\\quad ${sd(B)}{:}\\ \\mathtt{ACK},\\ \\mathtt{FIN}\\ (\\mathit{seq} = ${finB.seq}) \\Rightarrow \\mathit{ack} = ${finB.seq + 1}`,
  });
  steps.push({ k: 'result', tex: answer.latex });
  return {
    subcategory: SUB.tcp,
    difficulty: 1,
    question: {
      latex: listTex(items),
      plainText: items.map((o) => o.text).join(' | '),
      instructionKey: `q.proto.${SUB.tcp}`,
    },
    data: { kind: 'tcp', x, y, closer, data, shown } satisfies ProtoData,
    answer,
    solutionSteps: steps,
    canonical: `tcp|${x}|${y}|${closer}|${data}`,
    handwritingCells: segs.length * 4,
  };
}

// ---------------------------------------------------------------- level 2: sequence and acknowledgement numbers
function seqAck(rng: Rng): Draft | null {
  const x = rng.int(100, 9000);
  const y = rng.int(100, 9000);
  const m = rng.int(4, 6);
  const segs: [Side, number][] = Array.from({ length: m }, () => [
    rng.bool() ? 'C' : 'S',
    rng.bool(0.25) ? 0 : rng.int(1, 146) * 10,
  ]);
  if (!segs.some(([s]) => s === 'C') || !segs.some(([s]) => s === 'S')) return null;
  if (segs.filter(([, l]) => l > 0).length < 2) return null;
  const next: Record<Side, number> = { C: x + 1, S: y + 1 };
  const rowsTex = segs.map(([s], i) => `${i + 1}\\ (${sd(s)} \\to ${sd(other(s))})`);
  const cells: TableCell[][] = [];
  const text: string[] = [];
  const steps: Step[] = [
    {
      k: 'proto.isn',
      tex: `\\mathit{next}_{\\mathrm{C}} = ${x} + 1 = ${x + 1},\\quad \\mathit{next}_{\\mathrm{S}} = ${y} + 1 = ${y + 1}`,
    },
  ];
  const pairs: string[] = [];
  segs.forEach(([s, len], i) => {
    const seq = next[s];
    const ack = next[other(s)];
    cells.push([{ g: String(len) }, numCell(seq), numCell(ack)]);
    text.push(String(seq), String(ack));
    pairs.push(`(${seq}, ${ack})`);
    next[s] += len;
    steps.push({
      k: len ? 'proto.segment' : 'proto.pureAck',
      p: { i: i + 1 },
      tex: `\\mathit{seq} = \\mathit{next}_{${sd(s)}} = ${seq},\\ \\mathit{ack} = \\mathit{next}_{${sd(other(s))}} = ${ack}${len ? `;\\quad \\mathit{next}_{${sd(s)}} = ${seq} + ${len} = ${seq + len}` : ''}`,
    });
  });
  steps.push({ k: 'result', tex: pairs.join(',\\; ') });
  const cols = ['\\mathit{len}', '\\mathit{seq}', '\\mathit{ack}'];
  const qTable = `\\begin{array}{cccc} & ${cols.join(' & ')} \\\\ ${segs.map(([, len], i) => `${rowsTex[i]} & ${len} & ? & ?`).join(' \\\\ ')}\\end{array}`;
  return {
    subcategory: SUB.seqAck,
    difficulty: 2,
    question: {
      latex: stack([
        `\\mathrm{C} \\to \\mathrm{S}{:}\\ \\mathtt{SYN},\\ \\mathit{seq} = ${x}`,
        `\\mathrm{S} \\to \\mathrm{C}{:}\\ \\mathtt{SYN}{+}\\mathtt{ACK},\\ \\mathit{seq} = ${y},\\ \\mathit{ack} = ${x + 1}`,
        `\\mathrm{C} \\to \\mathrm{S}{:}\\ \\mathtt{ACK},\\ \\mathit{seq} = ${x + 1},\\ \\mathit{ack} = ${y + 1}`,
        qTable,
      ]),
      plainText: `ISN C = ${x}, ISN S = ${y}; ${segs.map(([s, l], i) => `${i + 1}: ${s}→${other(s)} len=${l}`).join(', ')}`,
      instructionKey: `q.proto.${SUB.seqAck}`,
    },
    data: { kind: 'seqAck', x, y, segs } satisfies ProtoData,
    answer: tableAnswer(cols, rowsTex, cells, text),
    solutionSteps: steps,
    canonical: `seqAck|${x}|${y}|${segs.map((s) => s.join(':')).join(',')}`,
    handwritingCells: steps.length * 6,
  };
}

// ---------------------------------------------------------------- level 3: utilisation and throughput
const SIZES = [250, 500, 1000, 1250, 1500, 2000, 4000, 5000, 8000];
const RATES = [1, 2, 4, 5, 8, 10, 16, 20, 25, 40, 50, 100];
function link(rng: Rng): Draft | null {
  const kind = rng.pick(['saw', 'winUtil', 'throughput'] as const);
  const L = rng.pick(SIZES);
  const R = rng.pick(RATES);
  const rtt = rng.int(1, 60);
  const W = rng.int(2, 16);
  const t = Rat.of(8 * L, 1000 * R); // ms
  const cyc = t.add(rtt);
  const steps: Step[] = [
    {
      k: 'proto.transTime',
      tex: `t = \\frac{8 \\cdot ${L}}{${R} \\cdot 10^{3}}\\ \\mathrm{ms} = ${t.tex()}\\ \\mathrm{ms}`,
    },
    {
      k: 'proto.cycle',
      tex: `t + \\mathit{RTT} = ${t.tex()} + ${rtt} = ${cyc.tex()}\\ \\mathrm{ms}`,
    },
  ];
  let ans: Rat;
  const head = [
    `L = ${L}\\ \\mathrm{B},\\quad R = ${R}\\ \\mathrm{Mbit/s},\\quad \\mathit{RTT} = ${rtt}\\ \\mathrm{ms}`,
  ];
  if (kind === 'saw') {
    ans = t.div(cyc);
    steps.push({ k: 'result', tex: `U = \\frac{t}{t + \\mathit{RTT}} = ${ans.tex()}` });
  } else {
    head[0] += `,\\quad W = ${W}`;
    const wt = t.mul(W);
    const ratio = wt.div(cyc);
    const U = ratio.cmp(1) > 0 ? Rat.ONE : ratio;
    if (ratio.cmp(1) >= 0 && rng.bool(0.75)) return null; // a full pipe now and then, not most of the time
    steps.push({ k: 'proto.window', tex: `W t = ${W} \\cdot ${t.tex()} = ${wt.tex()}\\ \\mathrm{ms}` });
    const uTex = `U = \\min\\left(1,\\ \\frac{W t}{t + \\mathit{RTT}}\\right) = \\min\\left(1,\\ ${ratio.tex()}\\right) = ${U.tex()}`;
    if (kind === 'winUtil') {
      ans = U;
      steps.push({ k: 'result', tex: uTex });
    } else {
      ans = U.mul(R);
      steps.push({ k: 'proto.util', tex: uTex });
      steps.push({ k: 'result', tex: `U \\cdot R = ${U.tex()} \\cdot ${R} = ${ans.tex()}\\ \\mathrm{Mbit/s}` });
    }
  }
  if (ans.d > 2000n || ans.n > 100000n) return null;
  const data: ProtoData = kind === 'saw' ? { kind, L, R, rtt } : { kind, L, R, rtt, W };
  return {
    subcategory: SUB[kind],
    difficulty: 3,
    question: {
      latex: stack(head),
      plainText: `L = ${L} B, R = ${R} Mbit/s, RTT = ${rtt} ms${kind === 'saw' ? '' : `, W = ${W}`}`,
      instructionKey: `q.proto.${SUB[kind]}`,
    },
    data,
    answer: ratAnswer(ans),
    solutionSteps: steps,
    canonical: `${kind}|${L}|${R}|${rtt}|${kind === 'saw' ? '' : W}`,
    handwritingCells: steps.length * 6,
  };
}

// ---------------------------------------------------------------- level 4: DNS and HTTP
const HOSTS = ['www', 'mail', 'api', 'docs', 'shop', 'news', 'blog', 'cdn'];
const DOMAINS = ['example', 'campus', 'library', 'museum', 'travel', 'garden', 'orbit', 'harbor', 'summit', 'meadow'];
const TLDS = ['org', 'net', 'com', 'edu', 'info', 'io'];
const NET = ['192.0.2', '198.51.100', '203.0.113'];
interface Msg {
  from: string;
  to: string;
  /** q: the query; ns: a referral to the servers of zone; a: the answer */
  what: 'q' | 'ns' | 'a';
  zone?: string;
}
/** The messages of an iterative resolution by the local resolver L for host H. cache 1: L knows the TLD's servers;
 * cache 2: L knows the domain's own (authoritative) servers. */
export function dnsMsgs(tld: string, zone: string, cache: number): Msg[] {
  const out: Msg[] = [{ from: 'H', to: 'L', what: 'q' }];
  if (cache < 1) out.push({ from: 'L', to: 'Root', what: 'q' }, { from: 'Root', to: 'L', what: 'ns', zone: tld });
  if (cache < 2) out.push({ from: 'L', to: 'TLD', what: 'q' }, { from: 'TLD', to: 'L', what: 'ns', zone });
  out.push(
    { from: 'L', to: 'Auth', what: 'q' },
    { from: 'Auth', to: 'L', what: 'a' },
    { from: 'L', to: 'H', what: 'a' },
  );
  return out;
}
const msgOption = (m: Msg, name: string, ip: string): ChoiceOption => ({
  tex: `[\\mathrm{${m.from}}{\\to}\\mathrm{${m.to}}]\\ ${m.what === 'q' ? `\\mathtt{${name}}\\ \\mathtt{A?}` : m.what === 'ns' ? `\\mathtt{NS}\\ \\mathtt{${m.zone}}` : `\\mathtt{A}\\ \\mathtt{${ip}}`}`,
  text: `[${m.from}→${m.to}] ${m.what === 'q' ? `${name} A?` : m.what === 'ns' ? `NS ${m.zone}` : `A ${ip}`}`,
});
function dns(rng: Rng): Draft {
  const host = rng.pick(HOSTS);
  const domain = rng.pick(DOMAINS);
  const tld = rng.pick(TLDS);
  const cache = rng.int(0, 2);
  const ip = `${rng.pick(NET)}.${rng.int(1, 254)}`;
  const zone = `${domain}.${tld}`;
  const name = `${host}.${zone}`;
  const msgs = dnsMsgs(tld, zone, cache);
  const shown = shownOrder(rng, msgs.length);
  const items = shown.map((j) => msgOption(msgs[j], name, ip));
  const answer = orderAnswer(items, orderFromShown(shown));
  const known = ['\\varnothing', `\\mathtt{NS}\\ \\mathtt{${tld}}`, `\\mathtt{NS}\\ \\mathtt{${zone}}`][cache];
  const chain = ['\\mathrm{Root}', '\\mathrm{TLD}', '\\mathrm{Auth}'].slice(cache);
  const steps: Step[] = [
    { k: 'proto.dnsCache', tex: known },
    { k: 'proto.dnsChain', tex: chain.join(' \\to ') },
    { k: 'result', tex: answer.latex },
  ];
  return {
    subcategory: SUB.dns,
    difficulty: 4,
    question: {
      latex: stack([`\\mathrm{L}{:}\\ ${known}`, listTex(items)]),
      plainText: `${name}; L knows ${['nothing', `NS ${tld}`, `NS ${zone}`][cache]}; ${items.map((o) => o.text).join(' | ')}`,
      instructionKey: `q.proto.${SUB.dns}`,
    },
    data: { kind: 'dns', host, domain, tld, cache, ip, shown } satisfies ProtoData,
    answer,
    solutionSteps: steps,
    canonical: `dns|${name}|${cache}`,
    handwritingCells: msgs.length * 3,
  };
}

/** Standard reason phrases (RFC 9110; 429 from RFC 6585). */
export const PHRASES: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  206: 'Partial Content',
  301: 'Moved Permanently',
  302: 'Found',
  303: 'See Other',
  304: 'Not Modified',
  307: 'Temporary Redirect',
  308: 'Permanent Redirect',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  415: 'Unsupported Media Type',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};
const CODES = Object.keys(PHRASES).map(Number);
const codeOpt = (c: number): ChoiceOption => ({ tex: `\\mathtt{${c}}`, text: String(c) });
const phraseOpt = (c: number): ChoiceOption => ({ tex: `\\text{${PHRASES[c]}}`, text: PHRASES[c] });
function http(rng: Rng): Draft {
  const pool = rng.shuffle([...CODES]);
  const n = rng.int(4, 5);
  const codes = pool.slice(0, n).sort((a, b) => a - b);
  const right = rng.shuffle(pool.slice(0, n + 2));
  const left = codes.map(codeOpt);
  const rightOpts = right.map(phraseOpt);
  const answer = matchAnswer(
    left,
    rightOpts,
    codes.map((c) => right.indexOf(c)),
  );
  const steps: Step[] = codes.map((c) => ({
    k: `proto.class${Math.floor(c / 100)}`,
    tex: `\\mathtt{${c}} \\to \\text{${PHRASES[c]}}`,
  }));
  steps.push({ k: 'result', tex: answer.latex });
  const numbered = `\\begin{array}{l}${left.map((o, i) => `${i + 1}.\\; ${o.tex}`).join(' \\\\ ')}\\end{array}`;
  return {
    subcategory: SUB.http,
    difficulty: 4,
    question: {
      latex: `\\begin{array}{cc}${numbered} & ${listTex(rightOpts)}\\end{array}`,
      plainText: `${codes.join(', ')}; ${right.map((c) => PHRASES[c]).join(', ')}`,
      instructionKey: `q.proto.${SUB.http}`,
    },
    data: { kind: 'http', codes, right } satisfies ProtoData,
    answer,
    solutionSteps: steps,
    canonical: `http|${codes.join(',')}|${[...right].sort((a, b) => a - b).join(',')}`,
    handwritingCells: n * 2,
  };
}

// ---------------------------------------------------------------- level 5: congestion window
const evTex = (e: 'td' | 'to') => (e === 'td' ? '3\\,\\mathrm{dupACK}' : '\\mathrm{timeout}');
const evText = (e: 'td' | 'to') => (e === 'td' ? '3 dupACK' : 'timeout');
/** Round-by-round: cwnd of rounds 1..m and the threshold in force during each round. */
export function cwndRounds(d: Extract<ProtoData, { kind: 'cwnd' }>) {
  const cw = [0, 1];
  const ssOf = [0, d.ss];
  let ss = d.ss;
  for (let r = 1; r < d.m; r++) {
    const ev = d.events.find(([q]) => q === r)?.[1];
    const c = cw[r];
    let nx: number;
    if (ev) {
      ss = Math.max(Math.floor(c / 2), 2);
      nx = ev === 'to' || d.variant === 'tahoe' ? 1 : ss;
    } else nx = c < ss ? Math.min(2 * c, ss) : c + 1;
    cw.push(nx);
    ssOf.push(ss);
  }
  return { cw, ssOf };
}
function congestion(rng: Rng): Draft | null {
  const variant = rng.bool() ? 'reno' : 'tahoe';
  const ss = rng.int(4, 16);
  const m = rng.int(10, 15);
  const e1 = rng.int(4, m - 2);
  const events: [number, 'td' | 'to'][] = [[e1, rng.bool(0.6) ? 'td' : 'to']];
  if (rng.bool(0.5)) {
    if (e1 + 3 > m - 1) return null;
    events.push([rng.int(e1 + 3, m - 1), rng.bool(0.5) ? 'td' : 'to']);
  }
  const d: Extract<ProtoData, { kind: 'cwnd' }> = { kind: 'cwnd', variant, ss, m, events };
  const { cw, ssOf } = cwndRounds(d);
  const evOf = (r: number) => events.find(([q]) => q === r)?.[1];
  const rowsTex = Array.from({ length: m }, (_, i) => {
    const e = evOf(i + 1);
    return e ? `${i + 1}\\ (${evTex(e)})` : String(i + 1);
  });
  const cells: TableCell[][] = rowsTex.map((_, i) => [i === 0 ? { g: '1' } : numCell(cw[i + 1])]);
  const text = cw.slice(2).map(String);
  const steps: Step[] = [];
  for (let r = 1; r < m; r++) {
    const e = evOf(r);
    const c = cw[r];
    if (e) {
      const toOne = e === 'to' || variant === 'tahoe';
      steps.push({
        k: e === 'td' ? 'proto.dupAck' : 'proto.timeout',
        p: { r },
        tex: `\\mathit{ssthresh} = \\max\\left(\\left\\lfloor ${c}/2 \\right\\rfloor, 2\\right) = ${ssOf[r + 1]},\\quad \\mathit{cwnd}_{${r + 1}} = ${toOne ? '1' : `\\mathit{ssthresh} = ${cw[r + 1]}`}`,
      });
    } else if (c < ssOf[r])
      steps.push({
        k: 'proto.slowStart',
        p: { r },
        tex: `\\mathit{cwnd}_{${r + 1}} = \\min(2 \\cdot ${c}, ${ssOf[r]}) = ${cw[r + 1]}`,
      });
    else
      steps.push({
        k: 'proto.avoidance',
        p: { r },
        tex: `\\mathit{cwnd}_{${r + 1}} = ${c} + 1 = ${cw[r + 1]}`,
      });
  }
  steps.push({ k: 'result', tex: `\\mathit{cwnd} = (${cw.slice(1).join(', ')})` });
  const qTable = `\\begin{array}{cc} & \\mathit{cwnd} \\\\ ${rowsTex.map((r, i) => `${r} & ${i === 0 ? '1' : '?'}`).join(' \\\\ ')}\\end{array}`;
  return {
    subcategory: SUB.cwnd,
    difficulty: 5,
    question: {
      latex: stack([
        `\\mathrm{TCP\\ ${variant === 'reno' ? 'Reno' : 'Tahoe'}},\\quad \\mathit{cwnd}_{1} = 1,\\quad \\mathit{ssthresh} = ${ss}`,
        qTable,
      ]),
      plainText: `TCP ${variant === 'reno' ? 'Reno' : 'Tahoe'}, cwnd1 = 1, ssthresh = ${ss}, rounds 1–${m}; ${events.map(([r, e]) => `round ${r}: ${evText(e)}`).join(', ')}`,
      instructionKey: `q.proto.${SUB.cwnd}`,
    },
    data: d,
    answer: tableAnswer(['\\mathit{cwnd}'], rowsTex, cells, text),
    solutionSteps: steps,
    canonical: `cwnd|${variant}|${ss}|${m}|${events.map((e) => e.join(':')).join(',')}`,
    handwritingCells: m * 3,
  };
}

const LEVELS: Record<Difficulty, (rng: Rng) => Draft | null> = {
  1: tcp,
  2: seqAck,
  3: link,
  4: (rng) => (rng.bool() ? dns(rng) : http(rng)),
  5: congestion,
};

// ---------------------------------------------------------------- verify
type St = string;
/** Replays segments (from item texts) through both endpoints; true when every number and state change is legal and
 * the connection ends closed on both sides. */
export function tcpReplay(texts: string[]): boolean {
  const st: Record<Side, St> = { C: 'CLOSED', S: 'LISTEN' };
  const snd: Record<Side, number | null> = { C: null, S: null };
  const rcv: Record<Side, number | null> = { C: null, S: null };
  let finAcked: Record<Side, boolean> = { C: false, S: false };
  for (const t of texts) {
    const m = /^\[([CS])→([CS])\] ([A-Z+]+), seq=(\d+)(?:, ack=(\d+))?(?:, len=(\d+))?$/.exec(t);
    if (!m) return false;
    const P = m[1] as Side;
    const Q = m[2] as Side;
    const flags = m[3];
    const seq = Number(m[4]);
    const ack = m[5] === undefined ? null : Number(m[5]);
    const len = m[6] === undefined ? 0 : Number(m[6]);
    if (Q !== other(P)) return false;
    // sender side
    if (flags === 'SYN') {
      if (P !== 'C' || st.C !== 'CLOSED' || ack !== null || len) return false;
      snd.C = seq + 1;
      st.C = 'SYN-SENT';
    } else if (flags === 'SYN+ACK') {
      if (P !== 'S' || st.S !== 'SYN-RCVD' || snd.S !== null || ack !== rcv.S || len) return false;
      snd.S = seq + 1;
    } else {
      if (ack === null || seq !== snd[P] || ack !== rcv[P]) return false;
      if (flags === 'FIN+ACK') {
        if (len) return false;
        if (st[P] === 'ESTABLISHED') st[P] = 'FIN-WAIT-1';
        else if (st[P] === 'CLOSE-WAIT') st[P] = 'LAST-ACK';
        else return false;
        snd[P] = seq + 1;
      } else if (flags === 'ACK') {
        if (len && st[P] !== 'ESTABLISHED') return false;
        if (!['ESTABLISHED', 'CLOSE-WAIT', 'TIME-WAIT'].includes(st[P])) return false;
        snd[P] = seq + len;
      } else return false;
    }
    // receiver side
    if (flags === 'SYN') {
      if (st.S !== 'LISTEN') return false;
      rcv.S = seq + 1;
      st.S = 'SYN-RCVD';
      continue;
    }
    if (flags === 'SYN+ACK') {
      if (st.C !== 'SYN-SENT' || ack !== snd.C) return false;
      rcv.C = seq + 1;
      st.C = 'ESTABLISHED';
      continue;
    }
    if (seq !== rcv[Q]) return false;
    const ackedOwnFin = ack === snd[Q] && (st[Q] === 'FIN-WAIT-1' || st[Q] === 'LAST-ACK');
    if (flags === 'FIN+ACK') {
      rcv[Q] = seq + 1;
      if (st[Q] === 'ESTABLISHED') st[Q] = 'CLOSE-WAIT';
      else if (st[Q] === 'FIN-WAIT-2') st[Q] = 'TIME-WAIT';
      else return false;
    } else {
      rcv[Q] = seq + len;
      if (st[Q] === 'SYN-RCVD') {
        if (len || ack !== snd[Q]) return false;
        st[Q] = 'ESTABLISHED';
      } else if (ackedOwnFin) {
        st[Q] = st[Q] === 'FIN-WAIT-1' ? 'FIN-WAIT-2' : 'CLOSED';
        finAcked = { ...finAcked, [Q]: true };
      } else if (st[Q] !== 'ESTABLISHED' && st[Q] !== 'FIN-WAIT-1') return false;
    }
  }
  const ends = [st.C, st.S].sort().join(',');
  return (ends === 'CLOSED,TIME-WAIT' || ends === 'CLOSED,CLOSED') && (finAcked.C || finAcked.S);
}
/** Replays DNS messages: L may only ask a server it knows; a reply follows its query; H gets the answer last. */
export function dnsReplay(texts: string[], name: string, tld: string, zone: string, cache: number): boolean {
  const known = new Set(['Root', ...(cache >= 1 ? ['TLD'] : []), ...(cache >= 2 ? ['Auth'] : [])]);
  let asked: string | null = null;
  let hasAnswer = false;
  let started = false;
  for (const [i, t] of texts.entries()) {
    const m = /^\[(\w+)→(\w+)\] (.+)$/.exec(t);
    if (!m) return false;
    const [, from, to, body] = m;
    if (from === 'H') {
      if (i !== 0 || to !== 'L' || body !== `${name} A?`) return false;
      started = true;
    } else if (from === 'L' && to === 'H') {
      if (!hasAnswer || i !== texts.length - 1 || !body.startsWith('A ')) return false;
    } else if (from === 'L') {
      if (!started || asked || !known.has(to) || body !== `${name} A?`) return false;
      asked = to;
    } else {
      if (to !== 'L' || asked !== from) return false;
      asked = null;
      if (body === `NS ${tld}` && from === 'Root') known.add('TLD');
      else if (body === `NS ${zone}` && from === 'TLD') known.add('Auth');
      else if (body.startsWith('A ') && from === 'Auth') hasAnswer = true;
      else return false;
    }
  }
  return started && hasAnswer;
}
/** Acknowledgement-by-acknowledgement window: every ACK adds 1 in slow start (never past ssthresh) and 1/W in
 * congestion avoidance (W = window at the start of the round). Returns cwnd of rounds 1..m. */
function cwndPerAck(d: Extract<ProtoData, { kind: 'cwnd' }>): number[] {
  let cw = Rat.ONE;
  let ss = d.ss;
  const out = [1];
  for (let r = 1; r < d.m; r++) {
    const ev = d.events.find(([q]) => q === r);
    const W = cw;
    if (ev) {
      ss = Math.max(Math.floor(W.toNumber() / 2), 2);
      cw = ev[1] === 'to' || d.variant === 'tahoe' ? Rat.ONE : Rat.of(ss);
    } else {
      const slow = W.cmp(ss) < 0;
      for (let a = 0; a < W.toNumber(); a++) cw = slow ? (cw.cmp(ss) < 0 ? cw.add(1) : cw) : cw.add(Rat.of(1).div(W));
    }
    if (!cw.isInt()) return [];
    out.push(cw.toNumber());
  }
  return out;
}
const asked = (ex: Exercise) =>
  (ex.answer.value as { form: { cells: TableCell[][] } }).form.cells.flatMap((row) =>
    row.flatMap((c) => ('a' in c ? [c.a.t === 'num' ? c.a.c[0] : c.a.v] : [])),
  );
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function recheck(ex: Exercise): boolean {
  const d = ex.data as ProtoData;
  const f = (ex.answer.value as { form: Record<string, unknown> }).form;
  if (d.kind === 'tcp' || d.kind === 'dns') {
    const items = f.items as ChoiceOption[];
    const texts = (f.order as number[]).map((i) => items[i].text);
    if (items.length !== d.shown.length) return false;
    if (d.kind === 'tcp') return tcpReplay(texts);
    const zone = `${d.domain}.${d.tld}`;
    return texts.length === [8, 6, 4][d.cache] && dnsReplay(texts, `${d.host}.${zone}`, d.tld, zone, d.cache);
  }
  if (d.kind === 'seqAck') {
    // prefix sums: bytes each side sent before segment i
    const want = d.segs.flatMap(([s], i) => {
      const before = (side: Side) => d.segs.slice(0, i).reduce((acc, [q, l]) => acc + (q === side ? l : 0), 0);
      const isn = (side: Side) => (side === 'C' ? d.x : d.y) + 1;
      return [String(isn(s) + before(s)), String(isn(other(s)) + before(other(s)))];
    });
    return same(asked(ex), want);
  }
  if (d.kind === 'saw' || d.kind === 'winUtil' || d.kind === 'throughput') {
    // integers: bits per frame and microseconds; U = W·L·8 / (L·8 + R·RTT·1000) (R in bit/µs)
    const bitsPerFrame = BigInt(8 * d.L);
    const W = BigInt(d.kind === 'saw' ? 1 : d.W);
    const num = W * bitsPerFrame;
    const den = bitsPerFrame + BigInt(d.R) * BigInt(d.rtt) * 1000n;
    const cnum = num > den ? den : num;
    const got = Rat.parse((f.c as string[])[0]);
    const want = d.kind === 'throughput' ? Rat.of(cnum * BigInt(d.R), den) : Rat.of(cnum, den);
    return f.t === 'num' && f.d === 1 && got.eq(want);
  }
  if (d.kind === 'http') {
    const left = f.left as ChoiceOption[];
    const right = f.right as ChoiceOption[];
    const map = f.map as number[];
    return (
      left.length === d.codes.length &&
      left.every((o, i) => {
        const code = Number(o.text);
        const ph = right[map[i]].text;
        const owners = CODES.filter((c) => PHRASES[c] === ph);
        return owners.length === 1 && owners[0] === code && Math.floor(code / 100) === Math.floor(owners[0] / 100);
      })
    );
  }
  if (d.kind !== 'cwnd') return false;
  const cw = cwndPerAck(d);
  return cw.length === d.m && same(asked(ex), cw.slice(1).map(String));
}

export const protocolsEngine: CategoryEngine = {
  id: 'CS24',
  version: '1.0.0',
  subcategories: Object.values(SUB),
  generate(rng: Rng, opts: GenOptions) {
    return LEVELS[opts.difficulty](rng);
  },
  verify(ex: Exercise) {
    return runChecks('protocols-independent@1', [['recomputed', () => recheck(ex)]]);
  },
};
