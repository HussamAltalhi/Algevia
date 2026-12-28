// Routing (B11): Dijkstra and the distance-vector rounds of CS23, and the longest-prefix match over the addresses of ip.ts.
import { dijkstra, dvRounds, type Link } from '../engines/cs/p/routing.ts';
import { cidrOf, ipText, networkOf, type Cidr } from './ip.ts';
import { bad, latinDigits, ok, say, type Reader } from './read.ts';

export type { Link };
export const MAX_ROUTERS = 8;
export interface Net {
  n: number;
  links: Link[];
}
const items = (text: string) =>
  latinDigits(text)
    .split(/[,;\n،؛]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** "R1-R2 7, R2-R3 3": undirected links with costs 1 to 99 between the routers R1 to R8. */
export const readNet: Reader<Net> = (text) => {
  if (text.length > 1000) return bad('labs.err.long', { n: 1000 });
  const parts = items(text);
  if (!parts.length) return bad('labs.err.empty');
  const links = new Map<string, Link>();
  for (const [i, x] of parts.entries()) {
    const m = /^R?([1-8])\s*-\s*R?([1-8])\s+([1-9]\d?)$/i.exec(x);
    if (!m || m[1] === m[2])
      return say(
        `Link ${i + 1} cannot be read. Write it like R1-R2 7: two routers from R1 to R8 and a cost from 1 to 99.`,
        `تعذّرت قراءة الوصلة رقم ${i + 1}. اكتبها مثل \u2066R1-R2 7\u2069: موجِّهان من R1 إلى R8 وتكلفة من 1 إلى 99.`,
      );
    const [a, b] = [Number(m[1]), Number(m[2])].sort((p, q) => p - q);
    if (links.has(`${a}-${b}`))
      return say(`The link R${a}–R${b} is given twice.`, `الوصلة \u2066R${a}–R${b}\u2069 مذكورة مرتين.`);
    links.set(`${a}-${b}`, [a, b, Number(m[3])]);
  }
  const all = [...links.values()].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return ok({ n: Math.max(...all.map((l) => l[1])), links: all });
};

export { dijkstra };
export interface DvRun {
  /** rounds[k][i][j]: what router i knows about j after k exchanges (indices from 1) */
  rounds: number[][][];
  /** the first round after which nothing changes */
  stable: number;
}
export function distanceVectors(net: Net): DvRun {
  // a cheapest path has at most n - 1 links and round k knows the paths of k + 1 links
  const rounds = dvRounds(net.n, net.links, Math.max(1, net.n - 1));
  const same = (k: number) => rounds[k].every((r, i) => r.every((x, j) => x === rounds[k - 1][i][j]));
  const stable = rounds.findIndex((_, k) => k > 0 && same(k)) - 1;
  return { rounds: rounds.slice(0, stable + 2), stable };
}
/** The neighbours through which router i reaches j at the lowest cost with the final vectors, all that are equally good. */
export function viaOf(net: Net, D: number[][], i: number, j: number): number[] {
  if (i === j || D[i][j] === Infinity) return [];
  return net.links
    .flatMap(([a, b, c]) => (a === i ? [[b, c]] : b === i ? [[a, c]] : []))
    .filter(([v, c]) => c + D[v][j] === D[i][j])
    .map(([v]) => v)
    .sort((p, q) => p - q);
}

// ---------------------------------------------------------------- longest prefix
export interface Route extends Cidr {
  hop: string;
}
export const MAX_ROUTES = 12;
/** One entry per line: "10.20.0.0/16 R2". */
export const readRoutes: Reader<Route[]> = (text) => {
  if (text.length > 1000) return bad('labs.err.long', { n: 1000 });
  const parts = items(text);
  if (!parts.length) return bad('labs.err.empty');
  if (parts.length > MAX_ROUTES)
    return say(
      `At most ${MAX_ROUTES} entries; there are ${parts.length}.`,
      `الحد الأقصى ${MAX_ROUTES} مدخلًا، والموجود ${parts.length}.`,
    );
  const out: Route[] = [];
  for (const [i, x] of parts.entries()) {
    const m = /^(\S+)\s+([A-Za-z0-9]{1,8})$/.exec(x);
    const c = m && cidrOf(m[1]);
    if (!m || !c)
      return say(
        `Entry ${i + 1} cannot be read. Write it like 10.20.0.0/16 R2.`,
        `تعذّرت قراءة المدخل رقم ${i + 1}. اكتبه مثل \u206610.20.0.0/16 R2\u2069.`,
      );
    const net = networkOf(c.ip, c.prefix);
    if (net !== c.ip)
      return say(
        `Entry ${i + 1}: the host bits are not 0. The network is ${ipText(net)}/${c.prefix}.`,
        `المدخل رقم ${i + 1}: ليست بتات المضيف كلها 0. الشبكة هي \u2066${ipText(net)}/${c.prefix}\u2069.`,
      );
    if (out.some((r) => r.ip === c.ip && r.prefix === c.prefix))
      return say(
        `The network ${ipText(net)}/${c.prefix} is given twice.`,
        `الشبكة \u2066${ipText(net)}/${c.prefix}\u2069 مذكورة مرتين.`,
      );
    out.push({ ...c, hop: m[2] });
  }
  return ok(out);
};
export interface Match {
  match: boolean[];
  /** index of the entry used, or -1: the packet is dropped */
  best: number;
}
export function longestPrefix(dest: number, routes: Route[]): Match {
  const match = routes.map((r) => networkOf(dest, r.prefix) === r.ip);
  let best = -1;
  routes.forEach((r, i) => {
    if (match[i] && (best < 0 || r.prefix > routes[best].prefix)) best = i;
  });
  return { match, best };
}
