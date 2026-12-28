// IPv4 and IPv6 addresses (B11, E05): reading, network and broadcast, a plan of subnets of different sizes (VLSM), and
// IPv6 text after RFC 5952. IPv4 numbers go through the functions of the CS07 engine.
import { fromInt, maskInt, toInt } from '../engines/cs/systems.ts';
import { bad, latinDigits, ok, say, type Read, type Reader } from './read.ts';

export interface Cidr {
  /** the address as a whole number below 2^32 */
  ip: number;
  prefix: number;
}
export const ipText = (ip: number) => fromInt(ip).join('.');
/** Four decimal numbers of at most three digits; a leading zero is refused, because some programs read it as octal. */
export function ipv4(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) < 256)) return null;
  return toInt(parts.map(Number));
}
export function cidrOf(text: string): Cidr | null {
  const m = /^([\d.]{7,15})\/(\d{1,2})$/.exec(text);
  const ip = m && ipv4(m[1]);
  return m && ip !== null && Number(m[2]) <= 32 ? { ip, prefix: Number(m[2]) } : null;
}
export const networkOf = (ip: number, prefix: number) => ip - (ip % 2 ** (32 - prefix));

const LTR = (s: string) => `\u2066${s}\u2069`;
export const readIpv4: Reader<number> = (text) => {
  if (text.length > 100) return bad('labs.err.long', { n: 100 });
  const s = latinDigits(text).trim();
  if (!s) return bad('labs.err.empty');
  const ip = ipv4(s);
  return ip === null
    ? say(
        'Enter four numbers from 0 to 255 without leading zeros, for example 192.0.2.77.',
        `أدخل أربعة أعداد من 0 إلى 255 دون أصفار في أولها، مثل ${LTR('192.0.2.77')}.`,
      )
    : ok(ip);
};
/** A network whose host bits are 0, such as 192.168.10.0/24. */
export const readNetwork: Reader<Cidr> = (text) => {
  if (text.length > 100) return bad('labs.err.long', { n: 100 });
  const s = latinDigits(text).trim();
  if (!s) return bad('labs.err.empty');
  const c = cidrOf(s);
  if (!c)
    return say(
      'Enter a network with its prefix length, for example 192.168.10.0/24.',
      `أدخل شبكة مع طول بادئتها، مثل ${LTR('192.168.10.0/24')}.`,
    );
  const net = networkOf(c.ip, c.prefix);
  return net === c.ip
    ? ok(c)
    : say(
        `The host bits are not 0. The network of this address is ${ipText(net)}/${c.prefix}.`,
        `ليست بتات المضيف كلها 0. شبكة هذا العنوان هي ${LTR(`${ipText(net)}/${c.prefix}`)}.`,
      );
};

export interface Subnet {
  mask: number;
  network: number;
  broadcast: number;
  size: number;
  /** addresses that a device can have: two fewer than the size, but 2 in a /31 (RFC 3021) and 1 in a /32 */
  hosts: number;
  first: number;
  last: number;
}
export function subnetOf(ip: number, prefix: number): Subnet {
  const size = 2 ** (32 - prefix);
  const network = networkOf(ip, prefix);
  const broadcast = network + size - 1;
  const small = prefix >= 31;
  return {
    mask: maskInt(prefix),
    network,
    broadcast,
    size,
    hosts: small ? size : size - 2,
    first: small ? network : network + 1,
    last: small ? broadcast : broadcast - 1,
  };
}
export const bits32 = (ip: number) => ip.toString(2).padStart(32, '0');

export type Kind4 =
  'private' | 'loopback' | 'linkLocal' | 'documentation' | 'multicast' | 'thisNet' | 'reserved' | 'other';
const KINDS4: [string, Kind4][] = [
  ['0.0.0.0/8', 'thisNet'],
  ['10.0.0.0/8', 'private'],
  ['127.0.0.0/8', 'loopback'],
  ['169.254.0.0/16', 'linkLocal'],
  ['172.16.0.0/12', 'private'],
  ['192.168.0.0/16', 'private'],
  ['192.0.2.0/24', 'documentation'],
  ['198.51.100.0/24', 'documentation'],
  ['203.0.113.0/24', 'documentation'],
  ['224.0.0.0/4', 'multicast'],
  ['240.0.0.0/4', 'reserved'],
];
/** The best-known special blocks (RFC 1918, 5735, 5737); "other" is every address outside them. */
export function kind4(ip: number): { kind: Kind4; block: string } {
  const hit = KINDS4.find(([b]) => {
    const c = cidrOf(b)!;
    return networkOf(ip, c.prefix) === c.ip;
  });
  return hit ? { kind: hit[1], block: hit[0] } : { kind: 'other', block: '' };
}

// ---------------------------------------------------------------- a plan of subnets
export interface Need {
  name: string;
  hosts: number;
}
export const MAX_NEEDS = 16;
/** One subnet per line: a name and the number of hosts. */
export const readNeeds: Reader<Need[]> = (text) => {
  if (text.length > 1000) return bad('labs.err.long', { n: 1000 });
  const rows = latinDigits(text)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!rows.length) return bad('labs.err.empty');
  if (rows.length > MAX_NEEDS)
    return say(
      `At most ${MAX_NEEDS} subnets; there are ${rows.length}.`,
      `الحد الأقصى ${MAX_NEEDS} شبكة فرعية، والموجود ${rows.length}.`,
    );
  const out: Need[] = [];
  for (const [i, r] of rows.entries()) {
    const m = /^(.{1,24}?)[\s:,،]+(\d{1,8})$/u.exec(r);
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 2 ** 24)
      return say(
        `Line ${i + 1} cannot be read. Write a name of at most 24 characters and the number of hosts from 1 to 16777216, for example: Office 50.`,
        `تعذّرت قراءة السطر ${i + 1}. اكتب اسمًا لا يزيد على 24 حرفًا ثم عدد المضيفين من 1 إلى 16777216، مثل: المكتب 50.`,
      );
    out.push({ name: m[1], hosts: Number(m[2]) });
  }
  return ok(out);
};
export interface Placed extends Need {
  /** line in the list as typed */
  row: number;
  hostBits: number;
  prefix: number;
  size: number;
  start: number;
}
export interface Plan {
  placed: Placed[];
  /** the first subnet for which no room is left, if any */
  failed: Omit<Placed, 'start'> | null;
  /** first address after the last subnet placed */
  end: number;
  free: Cidr[];
  /** addresses that all blocks together would take */
  wanted: number;
}
/** The smallest h with 2^h − 2 ≥ hosts. */
export const hostBitsFor = (hosts: number) => {
  let h = 2;
  while (2 ** h - 2 < hosts) h++;
  return h;
};
/** A range of addresses as the fewest blocks that begin at multiples of their size. */
export function blocksOf(from: number, to: number): Cidr[] {
  const out: Cidr[] = [];
  for (let at = from; at < to;) {
    let size = 1;
    while (size < 2 ** 32 && at % (size * 2) === 0 && at + size * 2 <= to) size *= 2;
    out.push({ ip: at, prefix: 32 - Math.log2(size) });
    at += size;
  }
  return out;
}
/** Largest block first: then every block begins at a multiple of its own size and no gap appears. */
export function plan(net: Cidr, needs: Need[]): Plan {
  const all = needs.map((n, row) => {
    const hostBits = hostBitsFor(n.hosts);
    return { ...n, row, hostBits, prefix: 32 - hostBits, size: 2 ** hostBits };
  });
  const order = [...all].sort((x, y) => y.size - x.size || x.row - y.row);
  const limit = net.ip + 2 ** (32 - net.prefix);
  const placed: Placed[] = [];
  let end = net.ip;
  let failed: Plan['failed'] = null;
  for (const x of order) {
    if (end + x.size > limit) {
      failed = x;
      break;
    }
    placed.push({ ...x, start: end });
    end += x.size;
  }
  return { placed, failed, end, free: blocksOf(end, limit), wanted: all.reduce((s, x) => s + x.size, 0) };
}

// ---------------------------------------------------------------- IPv6
export interface Cidr6 {
  ip: bigint;
  prefix: number;
}
const FORM6 = () =>
  say(
    'Enter an IPv6 address with a prefix length, for example 2001:db8::1/64: up to eight groups of hexadecimal digits, and :: at most once.',
    `أدخل عنوان IPv6 مع طول البادئة، مثل ${LTR('2001:db8::1/64')}: ثماني مجموعات على الأكثر من الأرقام الست عشرية، و${LTR('::')} مرة واحدة على الأكثر.`,
  );
/** The value of an IPv6 address, or null. The last two groups may be written as an IPv4 address. */
export function ipv6(text: string): bigint | null {
  if (text.length > 45) return null;
  let s = text.toLowerCase();
  if (s.includes('.')) {
    const cut = s.lastIndexOf(':');
    const v4 = ipv4(s.slice(cut + 1));
    if (cut < 0 || v4 === null) return null;
    s = `${s.slice(0, cut + 1)}${Math.floor(v4 / 65536).toString(16)}:${(v4 % 65536).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const [head, tail] = [halves[0], halves[1] ?? ''].map((h) => (h === '' ? [] : h.split(':')));
  if (![...head, ...tail].every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  return [...head, ...Array<string>(missing).fill('0'), ...tail].reduce((v, g) => v * 65536n + BigInt(`0x${g}`), 0n);
}
export const readIpv6: Reader<Cidr6> = (text): Read<Cidr6> => {
  if (text.length > 200) return bad('labs.err.long', { n: 200 });
  const s = latinDigits(text).trim();
  if (!s) return bad('labs.err.empty');
  if (s.includes('%'))
    return say(
      'Leave out the zone, the part from % on: it names a network card of one device and is not part of the address.',
      'احذف المنطقة، أي الجزء الذي يبدأ بالعلامة %: فهي تسمّي بطاقة شبكة في جهاز واحد وليست جزءًا من العنوان.',
    );
  const m = /^([0-9a-f:.]+)(?:\/(\d{1,3}))?$/i.exec(s);
  const ip = m && ipv6(m[1]);
  if (!m || ip === null) return FORM6();
  const prefix = m[2] === undefined ? 128 : Number(m[2]);
  return prefix > 128
    ? say('The prefix length must be between 0 and 128.', 'يجب أن يكون طول البادئة بين 0 و128.')
    : ok({ ip: ip as bigint, prefix });
};
export const groups6 = (ip: bigint) =>
  Array.from({ length: 8 }, (_, i) => Number((ip >> BigInt(112 - 16 * i)) & 0xffffn));
export const fullText6 = (ip: bigint) =>
  groups6(ip)
    .map((g) => g.toString(16).padStart(4, '0'))
    .join(':');
/** RFC 5952: small letters, no leading zeros, and :: for the longest run of at least two zero groups, the first one
 *  when several are equally long. */
export function shortText6(ip: bigint): string {
  const g = groups6(ip);
  let [at, len] = [0, 1];
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > len) [at, len] = [i, j - i];
  }
  const hex = g.map((x) => x.toString(16));
  return len < 2 ? hex.join(':') : `${hex.slice(0, at).join(':')}::${hex.slice(at + len).join(':')}`;
}
/** An IPv4 address inside ::ffff:0:0/96 with its last part written as IPv4, as RFC 5952 recommends in section 5. */
export const mappedText6 = (ip: bigint) => `::ffff:${ipText(Number(ip & 0xffffffffn))}`;
export interface Subnet6 {
  first: bigint;
  last: bigint;
  /** number of addresses */
  size: bigint;
  /** number of /64 networks inside; null when the prefix is longer than 64 */
  nets64: bigint | null;
}
export function subnet6(ip: bigint, prefix: number): Subnet6 {
  const size = 1n << BigInt(128 - prefix);
  const first = ip - (ip % size);
  return { first, last: first + size - 1n, size, nets64: prefix <= 64 ? 1n << BigInt(64 - prefix) : null };
}
export type Kind6 =
  | 'unspecified'
  | 'loopback'
  | 'mapped'
  | 'linkLocal'
  | 'uniqueLocal'
  | 'multicast'
  | 'documentation'
  | 'global'
  | 'other';
const KINDS6: [string, Kind6][] = [
  ['::/128', 'unspecified'],
  ['::1/128', 'loopback'],
  ['::ffff:0:0/96', 'mapped'],
  ['fe80::/10', 'linkLocal'],
  ['fc00::/7', 'uniqueLocal'],
  ['ff00::/8', 'multicast'],
  ['2001:db8::/32', 'documentation'],
  ['3fff::/20', 'documentation'],
  ['2000::/3', 'global'],
];
/** The type by prefix (RFC 4291, 4193, 3849, 9637); the first block that fits, the smaller ones first. */
export function kind6(ip: bigint): { kind: Kind6; block: string } {
  const hit = KINDS6.find(([b]) => {
    const [a, p] = b.split('/');
    return subnet6(ip, Number(p)).first === ipv6(a);
  });
  return hit ? { kind: hit[1], block: hit[0] } : { kind: 'other', block: '' };
}
