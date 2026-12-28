// Laboratories and tools of batch cs3 (Algevia 4.0 Release W): operating systems (B10), networks (B11), number systems (E03),
// subnets (E05) and text encodings (E09). Every module is compared with something independent of it: the engines that
// verify the exercises, brute force, JavaScript's own conversions, or values computed once with Python 3.12
// (ipaddress, struct, decimal).
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Rat } from '../../src/core/rational.ts';
import { Rng } from '../../src/core/rng.ts';
import type { Difficulty, Exercise } from '../../src/core/types.ts';
import { schedEngine, tickSchedule, type SchedData } from '../../src/engines/cs/algorithms.ts';
import { faultsFifo, faultsLru, faultsMin, memoryEngine, type MemData } from '../../src/engines/cs/memory.ts';
import { networkEngine, simulateGbn, type NetData } from '../../src/engines/cs/network.ts';
import { routingEngine, type Link, type RouteData } from '../../src/engines/cs/p/routing.ts';
import { safeOrders, syncEngine, type SyncData } from '../../src/engines/cs/p/synchronisation.ts';
import { bitsEngine, netEngine, type BitsData, type NetData as SubnetData } from '../../src/engines/cs/systems.ts';
import { baseEngine, type BaseData } from '../../src/engines/math/numbers.ts';
import type { CategoryEngine } from '../../src/engines/math/common.ts';
import { checkRequest, needOf, safety } from '../../src/labs/bankers.ts';
import {
  addSigned,
  decimalText,
  digitValue,
  expand,
  expansionText,
  floatBits,
  FORMATS,
  numeralReader,
  pattern,
  range,
  readDecimal,
  scientificTex,
  signedReader,
  signedValue,
  toFloat,
} from '../../src/labs/bases.ts';
import {
  base64,
  base64Groups,
  fromUtf8,
  hexText,
  percentText,
  readBase64,
  readHex,
  readPercent,
  readText,
  textOf,
  utf8,
  utf8Of,
  visibleCount,
} from '../../src/labs/bytes.ts';
import {
  bitReader,
  crcDivide,
  generatorReader,
  hammingCheck,
  hammingData,
  hammingEncode,
  parityBit,
  parityCount,
} from '../../src/labs/checks.ts';
import {
  blocksOf,
  cidrOf,
  fullText6,
  ipText,
  ipv4,
  ipv6,
  kind4,
  kind6,
  mappedText6,
  networkOf,
  plan,
  readIpv4,
  readIpv6,
  readNeeds,
  readNetwork,
  shortText6,
  subnet6,
  subnetOf,
} from '../../src/labs/ip.ts';
import { anomalies, faultCount, pageSteps, POLICIES, translate } from '../../src/labs/paging.ts';
import type { Reader } from '../../src/labs/read.ts';
import { dijkstra, distanceVectors, longestPrefix, readNet, readRoutes, viaOf } from '../../src/labs/routes.ts';
import { decisions, measures, METHODS, timeline, type Job, type Method } from '../../src/labs/schedule.ts';
import { gbnTrace, transmissions } from '../../src/labs/window.ts';
import { tcpSegs } from '../../src/engines/cs/p/protocols.ts';
import { setSettings } from '../../src/settings/store.ts';
import type { Panel } from '../../src/ui/labs/kit.tsx';
import networks from '../../src/ui/labs/items/networks.tsx';
import numbers from '../../src/ui/labs/items/number-converter.tsx';
import operatingSystems from '../../src/ui/labs/items/operating-systems.tsx';
import subnets from '../../src/ui/labs/items/subnet-calculator.tsx';
import encodings from '../../src/ui/labs/items/text-encoding.tsx';

// the hook has no value for a server; here a panel is drawn once, as text
vi.mock('../../src/settings/store.ts', async (original) => {
  const store = await original<typeof import('../../src/settings/store.ts')>();
  return { ...store, useSettings: () => store.getSettings() };
});

/** Published exercises of one subcategory, made by the engine that also wrote the data set. */
function exercises(engine: CategoryEngine, level: Difficulty, n: number, seed: string): Exercise[] {
  const rng = new Rng(`labs-cs3-${seed}`);
  const out: Exercise[] = [];
  for (let k = 0; out.length < n && k < 100 * n; k++) {
    const d = engine.generate(rng, { difficulty: level } as never);
    if (d) out.push(d as unknown as Exercise);
  }
  expect(out).toHaveLength(n);
  return out;
}
const seqOf = (ex: Exercise) => (ex.answer.value as { sequence: number[] }).sequence;
const valOf = (ex: Exercise) => (ex.answer.value as { value: number }).value;
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const good = <T>(read: Reader<T>, text: string): T => {
  const r = read(text);
  if (!r.ok) throw new Error(`refused: ${text}`);
  return r.value;
};
const bits = (s: string) => [...s].map(Number);

const V4: [string, string, string, string, number][] = [
  ['172.28.31.101/0', '0.0.0.0', '0.0.0.0', '255.255.255.255', 4294967294],
  ['192.168.46.87/1', '128.0.0.0', '128.0.0.0', '255.255.255.255', 2147483646],
  ['192.168.250.98/2', '192.0.0.0', '192.0.0.0', '255.255.255.255', 1073741822],
  ['192.168.247.49/3', '224.0.0.0', '192.0.0.0', '223.255.255.255', 536870910],
  ['172.20.115.25/4', '240.0.0.0', '160.0.0.0', '175.255.255.255', 268435454],
  ['10.127.61.94/5', '248.0.0.0', '8.0.0.0', '15.255.255.255', 134217726],
  ['192.168.114.194/6', '252.0.0.0', '192.0.0.0', '195.255.255.255', 67108862],
  ['172.22.238.142/7', '254.0.0.0', '172.0.0.0', '173.255.255.255', 33554430],
  ['10.15.243.228/8', '255.0.0.0', '10.0.0.0', '10.255.255.255', 16777214],
  ['172.27.221.19/9', '255.128.0.0', '172.0.0.0', '172.127.255.255', 8388606],
  ['10.65.175.239/10', '255.192.0.0', '10.64.0.0', '10.127.255.255', 4194302],
  ['10.65.61.237/11', '255.224.0.0', '10.64.0.0', '10.95.255.255', 2097150],
  ['192.168.109.193/12', '255.240.0.0', '192.160.0.0', '192.175.255.255', 1048574],
  ['10.85.13.141/13', '255.248.0.0', '10.80.0.0', '10.87.255.255', 524286],
  ['172.16.215.106/14', '255.252.0.0', '172.16.0.0', '172.19.255.255', 262142],
  ['172.20.254.105/15', '255.254.0.0', '172.20.0.0', '172.21.255.255', 131070],
  ['10.79.90.85/16', '255.255.0.0', '10.79.0.0', '10.79.255.255', 65534],
  ['10.66.115.30/17', '255.255.128.0', '10.66.0.0', '10.66.127.255', 32766],
  ['192.168.74.88/18', '255.255.192.0', '192.168.64.0', '192.168.127.255', 16382],
  ['10.109.53.193/19', '255.255.224.0', '10.109.32.0', '10.109.63.255', 8190],
  ['192.168.89.83/20', '255.255.240.0', '192.168.80.0', '192.168.95.255', 4094],
  ['172.17.97.186/21', '255.255.248.0', '172.17.96.0', '172.17.103.255', 2046],
  ['172.30.102.93/22', '255.255.252.0', '172.30.100.0', '172.30.103.255', 1022],
  ['192.168.143.17/23', '255.255.254.0', '192.168.142.0', '192.168.143.255', 510],
  ['10.14.28.242/24', '255.255.255.0', '10.14.28.0', '10.14.28.255', 254],
  ['172.30.102.144/25', '255.255.255.128', '172.30.102.128', '172.30.102.255', 126],
  ['172.30.235.189/26', '255.255.255.192', '172.30.235.128', '172.30.235.191', 62],
  ['192.168.103.51/27', '255.255.255.224', '192.168.103.32', '192.168.103.63', 30],
  ['10.74.11.133/28', '255.255.255.240', '10.74.11.128', '10.74.11.143', 14],
  ['172.26.216.1/29', '255.255.255.248', '172.26.216.0', '172.26.216.7', 6],
  ['10.135.176.157/30', '255.255.255.252', '10.135.176.156', '10.135.176.159', 2],
  ['172.23.201.80/31', '255.255.255.254', '172.23.201.80', '172.23.201.81', 2],
  ['10.230.199.217/32', '255.255.255.255', '10.230.199.217', '10.230.199.217', 1],
];
const V6: [string, string, string, string, string][] = [
  [
    '2001:0db8:0000:d169:0000:0000:0000:0017',
    '2001:db8:0:d169::17/87',
    '2001:db8:0:d169::',
    '2001:db8:0:d169:0:1ff:ffff:ffff',
    '2199023255552',
  ],
  [
    '2001:0db8:0058:0000:0058:a2de:0000:0000',
    '2001:db8:58:0:58:a2de::/12',
    '2000::',
    '200f:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '83076749736557242056487941267521536',
  ],
  ['2001:0db8:0000:0000:0000:0000:0000:00c5', '2001:db8::c5/119', '2001:db8::', '2001:db8::1ff', '512'],
  [
    '2001:0db8:0000:4df3:0001:008b:0001:0029',
    '2001:db8:0:4df3:1:8b:1:29/84',
    '2001:db8:0:4df3:1::',
    '2001:db8:0:4df3:1:fff:ffff:ffff',
    '17592186044416',
  ],
  [
    '2001:0db8:0000:0035:9b7a:0000:1a8d:54eb',
    '2001:db8:0:35:9b7a:0:1a8d:54eb/128',
    '2001:db8:0:35:9b7a:0:1a8d:54eb',
    '2001:db8:0:35:9b7a:0:1a8d:54eb',
    '1',
  ],
  [
    '2001:0db8:91a7:0000:0000:e832:15c2:0000',
    '2001:db8:91a7::e832:15c2:0/1',
    '::',
    '7fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '170141183460469231731687303715884105728',
  ],
  [
    '2001:0db8:0066:0000:0000:0000:0000:00c4',
    '2001:db8:66::c4/77',
    '2001:db8:66::',
    '2001:db8:66:0:7:ffff:ffff:ffff',
    '2251799813685248',
  ],
  [
    '2001:0db8:0001:0000:0000:0000:0001:0001',
    '2001:db8:1::1:1/24',
    '2001:d00::',
    '2001:dff:ffff:ffff:ffff:ffff:ffff:ffff',
    '20282409603651670423947251286016',
  ],
  [
    '2001:0db8:0000:0000:0000:0000:0000:0001',
    '2001:db8::1/48',
    '2001:db8::',
    '2001:db8:0:ffff:ffff:ffff:ffff:ffff',
    '1208925819614629174706176',
  ],
  [
    '2001:0db8:0001:0000:0000:0000:b71d:0000',
    '2001:db8:1::b71d:0/1',
    '::',
    '7fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '170141183460469231731687303715884105728',
  ],
  [
    '2001:0db8:0000:0000:0001:0000:0000:b9a7',
    '2001:db8::1:0:0:b9a7/109',
    '2001:db8:0:0:1::',
    '2001:db8::1:0:7:ffff',
    '524288',
  ],
  [
    '2001:0db8:0000:0000:0000:0000:0001:0029',
    '2001:db8::1:29/11',
    '2000::',
    '201f:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '166153499473114484112975882535043072',
  ],
  [
    '2001:0db8:674f:b33a:0001:0000:009d:0000',
    '2001:db8:674f:b33a:1:0:9d:0/122',
    '2001:db8:674f:b33a:1:0:9d:0',
    '2001:db8:674f:b33a:1:0:9d:3f',
    '64',
  ],
  [
    '2001:0db8:00eb:0043:0000:00f1:0043:f26f',
    '2001:db8:eb:43:0:f1:43:f26f/70',
    '2001:db8:eb:43::',
    '2001:db8:eb:43:3ff:ffff:ffff:ffff',
    '288230376151711744',
  ],
  [
    '2001:0db8:0000:00e3:0001:00c5:561a:9560',
    '2001:db8:0:e3:1:c5:561a:9560/46',
    '2001:db8::',
    '2001:db8:3:ffff:ffff:ffff:ffff:ffff',
    '4835703278458516698824704',
  ],
  [
    '2001:0db8:0000:0000:0076:001d:0000:f5da',
    '2001:db8::76:1d:0:f5da/65',
    '2001:db8::',
    '2001:db8::7fff:ffff:ffff:ffff',
    '9223372036854775808',
  ],
  [
    '2001:0db8:0001:0000:0000:3e7c:005f:075c',
    '2001:db8:1::3e7c:5f:75c/45',
    '2001:db8::',
    '2001:db8:7:ffff:ffff:ffff:ffff:ffff',
    '9671406556917033397649408',
  ],
  [
    '2001:0db8:0000:0000:0001:a846:f992:589a',
    '2001:db8::1:a846:f992:589a/16',
    '2001::',
    '2001:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '5192296858534827628530496329220096',
  ],
  [
    '2001:0db8:0001:0000:4dd3:0000:af39:3561',
    '2001:db8:1:0:4dd3:0:af39:3561/72',
    '2001:db8:1:0:4d00::',
    '2001:db8:1:0:4dff:ffff:ffff:ffff',
    '72057594037927936',
  ],
  [
    '2001:0db8:0087:166a:0000:0001:0031:0000',
    '2001:db8:87:166a:0:1:31:0/126',
    '2001:db8:87:166a:0:1:31:0',
    '2001:db8:87:166a:0:1:31:3',
    '4',
  ],
  [
    '2001:0db8:0028:0000:0000:0000:0000:0000',
    '2001:db8:28::/98',
    '2001:db8:28::',
    '2001:db8:28::3fff:ffff',
    '1073741824',
  ],
  [
    '2001:0db8:0089:0000:0000:0000:0001:0000',
    '2001:db8:89::1:0/20',
    '2001::',
    '2001:fff:ffff:ffff:ffff:ffff:ffff:ffff',
    '324518553658426726783156020576256',
  ],
  [
    '2001:0db8:0001:0000:00fc:0000:3e2b:0000',
    '2001:db8:1:0:fc:0:3e2b:0/86',
    '2001:db8:1:0:fc::',
    '2001:db8:1:0:fc:3ff:ffff:ffff',
    '4398046511104',
  ],
  [
    '2001:0db8:0000:0071:0000:0000:0000:0000',
    '2001:db8:0:71::/0',
    '::',
    'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '340282366920938463463374607431768211456',
  ],
  [
    '2001:0db8:00a3:0001:ce9b:0000:0000:374d',
    '2001:db8:a3:1:ce9b::374d/70',
    '2001:db8:a3:1:cc00::',
    '2001:db8:a3:1:cfff:ffff:ffff:ffff',
    '288230376151711744',
  ],
  [
    '2001:0db8:0000:0000:008d:0000:0000:0001',
    '2001:db8::8d:0:0:1/81',
    '2001:db8:0:0:8d::',
    '2001:db8::8d:7fff:ffff:ffff',
    '140737488355328',
  ],
  [
    '0000:0000:0000:0000:0000:0000:0000:0000',
    '::/0',
    '::',
    'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '340282366920938463463374607431768211456',
  ],
  ['0000:0000:0000:0000:0000:0000:0000:0001', '::1/128', '::1', '::1', '1'],
  [
    '2001:0db8:0000:0001:0001:0001:0001:0001',
    '2001:db8:0:1:1:1:1:1/64',
    '2001:db8:0:1::',
    '2001:db8:0:1:ffff:ffff:ffff:ffff',
    '18446744073709551616',
  ],
  [
    '2001:0db8:0000:0000:0001:0000:0000:0001',
    '2001:db8::1:0:0:1/48',
    '2001:db8::',
    '2001:db8:0:ffff:ffff:ffff:ffff:ffff',
    '1208925819614629174706176',
  ],
  [
    '2001:0000:0000:0001:0000:0000:0000:0001',
    '2001:0:0:1::1/61',
    '2001::',
    '2001::7:ffff:ffff:ffff:ffff',
    '147573952589676412928',
  ],
  [
    'fe80:0000:0000:0000:01ff:fe23:4567:890a',
    'fe80::1ff:fe23:4567:890a/10',
    'fe80::',
    'febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '332306998946228968225951765070086144',
  ],
];
const FREE: [string, string, string[]][] = [
  [
    '192.168.224.98',
    '192.168.255.255',
    [
      '192.168.224.98/31',
      '192.168.224.100/30',
      '192.168.224.104/29',
      '192.168.224.112/28',
      '192.168.224.128/25',
      '192.168.225.0/24',
      '192.168.226.0/23',
      '192.168.228.0/22',
      '192.168.232.0/21',
      '192.168.240.0/20',
    ],
  ],
  [
    '10.103.75.161',
    '10.103.75.255',
    [
      '10.103.75.161/32',
      '10.103.75.162/31',
      '10.103.75.164/30',
      '10.103.75.168/29',
      '10.103.75.176/28',
      '10.103.75.192/26',
    ],
  ],
  [
    '192.168.186.59',
    '192.168.186.255',
    ['192.168.186.59/32', '192.168.186.60/30', '192.168.186.64/26', '192.168.186.128/25'],
  ],
  [
    '192.168.131.89',
    '192.168.255.255',
    [
      '192.168.131.89/32',
      '192.168.131.90/31',
      '192.168.131.92/30',
      '192.168.131.96/27',
      '192.168.131.128/25',
      '192.168.132.0/22',
      '192.168.136.0/21',
      '192.168.144.0/20',
      '192.168.160.0/19',
      '192.168.192.0/18',
    ],
  ],
  ['192.168.43.246', '192.168.43.255', ['192.168.43.246/31', '192.168.43.248/29']],
  [
    '10.160.141.126',
    '10.160.191.255',
    ['10.160.141.126/31', '10.160.141.128/25', '10.160.142.0/23', '10.160.144.0/20', '10.160.160.0/19'],
  ],
  [
    '172.18.120.96',
    '172.18.127.255',
    ['172.18.120.96/27', '172.18.120.128/25', '172.18.121.0/24', '172.18.122.0/23', '172.18.124.0/22'],
  ],
  [
    '192.168.142.152',
    '192.168.191.255',
    [
      '192.168.142.152/29',
      '192.168.142.160/27',
      '192.168.142.192/26',
      '192.168.143.0/24',
      '192.168.144.0/20',
      '192.168.160.0/19',
    ],
  ],
  [
    '172.29.147.171',
    '172.29.255.255',
    [
      '172.29.147.171/32',
      '172.29.147.172/30',
      '172.29.147.176/28',
      '172.29.147.192/26',
      '172.29.148.0/22',
      '172.29.152.0/21',
      '172.29.160.0/19',
      '172.29.192.0/18',
    ],
  ],
  ['172.18.219.136', '172.18.219.159', ['172.18.219.136/29', '172.18.219.144/28']],
];
const PY_FLOATS: [string, string, string, string][] = [
  ['0.1', '3fb999999999999a', '3dcccccd', '0.100000001490116119384765625'],
  ['0.2', '3fc999999999999a', '3e4ccccd', '0.20000000298023223876953125'],
  ['0.3', '3fd3333333333333', '3e99999a', '0.300000011920928955078125'],
  ['1', '3ff0000000000000', '3f800000', '1'],
  ['-1', 'bff0000000000000', 'bf800000', '-1'],
  ['0.5', '3fe0000000000000', '3f000000', '0.5'],
  ['3.14159265358979', '400921fb54442d11', '40490fdb', '3.1415927410125732421875'],
  ['16777217', '4170000010000000', '4b800000', '16777216'],
  ['9007199254740993', '4340000000000000', '5a000000', '9007199254740992'],
  [
    '1e-45',
    '3696d601ad376ab9',
    '00000001',
    '0.00000000000000000000000000000000000000000000140129846432481707092372958328991613128026194187651577175706828388979108268586060148663818836212158203125',
  ],
  ['1e-46', '366244ce242c5561', '00000000', '0'],
  [
    '1.4e-45',
    '369ff868bf4d956a',
    '00000001',
    '0.00000000000000000000000000000000000000000000140129846432481707092372958328991613128026194187651577175706828388979108268586060148663818836212158203125',
  ],
  ['7e-46', '368ff868bf4d956a', '00000000', '0'],
  ['2.4703282292062328e-324', '0000000000000001', '00000000', '0'],
  ['2.4703282292062327e-324', '0000000000000000', '00000000', '0'],
  ['5e-324', '0000000000000001', '00000000', '0'],
  ['1e308', '7fe1ccf385ebc8a0', '7f800000', ''],
  ['1.8e308', '7ff0000000000000', '7f800000', ''],
  ['3.4028235e38', '47efffffe54daff8', '7f7fffff', '340282346638528859811704183484516925440'],
  ['3.4028236e38', '47effffff514a7bc', '7f800000', ''],
  [
    '1.17549435e-38',
    '380fffffff9fdba8',
    '00800000',
    '0.000000000000000000000000000000000000011754943508222875079687365372222456778186655567720875215087517062784172594547271728515625',
  ],
  ['2.2250738585072014e-308', '0010000000000000', '00000000', '0'],
  ['2.2250738585072011e-308', '000fffffffffffff', '00000000', '0'],
  ['-6.5e-3', 'bf7a9fbe76c8b439', 'bbd4fdf4', '-0.00650000013411045074462890625'],
  ['123456789.125', '419d6f3454800000', '4ceb79a3', '123456792'],
  ['0.1e1', '3ff0000000000000', '3f800000', '1'],
  ['65504', '40effc0000000000', '477fe000', '65504'],
  ['1e22', '4480f0cf064dd592', '64078678', '9999999778196308361216'],
  ['1e23', '44b52d02c7e14af6', '65a96816', '99999997781963083612160'],
];

// ------------------------------------------------------------------ B10
const randomJobs = (rng: Rng, n: number, maxA = 12): Job[] =>
  Array.from({ length: n }, () => ({ a: rng.int(0, maxA), b: rng.int(1, 9), p: rng.int(1, 4) }));
/** One time unit at a time: the most urgent ready process, chosen anew at every tick or only when the processor is free. */
function tickPriority(jobs: Job[], preemptive: boolean): number[] {
  const rem = jobs.map((j) => j.b);
  const done = jobs.map(() => 0);
  let cur = -1;
  for (let t = 0; rem.some((r) => r > 0); t++) {
    if (cur >= 0 && rem[cur] === 0) cur = -1;
    if (preemptive || cur < 0) {
      cur = -1;
      jobs.forEach((j, i) => {
        if (j.a > t || !rem[i]) return;
        const c = jobs[cur];
        if (cur < 0 || j.p < c.p || (j.p === c.p && j.a < c.a)) cur = i;
      });
    }
    if (cur < 0) continue;
    rem[cur]--;
    if (!rem[cur]) done[cur] = t + 1;
  }
  return done;
}
describe('operating systems: scheduling', () => {
  it('has the total waiting time of the exercises of CS06', () => {
    for (const level of [1, 2, 3, 4, 5] as Difficulty[])
      for (const ex of exercises(schedEngine, level, 25, `sched${level}`)) {
        const d = ex.data as SchedData;
        const jobs = d.procs.map((p) => ({ ...p, p: 1 }));
        expect(sum(measures(jobs, timeline(d.kind, jobs, d.q ?? 1)).wait)).toBe(valOf(ex));
      }
  });
  it('agrees with simulations that advance one time unit at a time, with up to 8 processes', () => {
    const rng = new Rng('labs-cs3-ticks');
    for (let k = 0; k < 200; k++) {
      const jobs = randomJobs(rng, rng.int(1, 8), k % 4 ? 12 : 40);
      const q = rng.int(1, 5);
      for (const m of METHODS) {
        const got = measures(jobs, timeline(m, jobs, q));
        if (m === 'prio' || m === 'prioP') expect(got.done).toEqual(tickPriority(jobs, m === 'prioP'));
        else expect(got.wait).toEqual(tickSchedule({ kind: m, procs: jobs, q }));
        expect(got.avg.wait.eq(Rat.of(sum(got.wait), jobs.length))).toBe(true);
        expect(got.turnaround.every((x, i) => x === got.wait[i] + jobs[i].b && got.response[i] <= got.wait[i])).toBe(
          true,
        );
      }
    }
  });
  it('the decisions cover the time line, and the process chosen is the first by the rule', () => {
    const rng = new Rng('labs-cs3-decisions');
    for (let k = 0; k < 200; k++) {
      const jobs = randomJobs(rng, rng.int(1, 8));
      const q = rng.int(1, 4);
      for (const m of METHODS) {
        const ds = decisions(m, jobs, q);
        // rebuilt from the decisions alone, with an explicit queue for round robin
        const queue: number[] = [];
        const seen = new Set<number>();
        const admit = (t: number) =>
          jobs
            .map((j, i) => [j.a, i + 1])
            .filter(([a, i]) => a <= t && !seen.has(i))
            .sort((x, y) => x[0] - y[0] || x[1] - y[1])
            .forEach(([, i]) => (seen.add(i), queue.push(i)));
        const rem = jobs.map((j) => j.b);
        let t = 0;
        for (const d of ds) {
          expect(d.t).toBe(t);
          expect(d.rem).toEqual(rem);
          admit(t);
          const ready = jobs.map((_, i) => i + 1).filter((i) => jobs[i - 1].a <= t && rem[i - 1] > 0);
          expect([...d.queue, ...(d.run ? [d.run] : [])].sort()).toEqual(ready.sort());
          if (d.run && m === 'rr') {
            expect([d.run, ...d.queue]).toEqual(queue);
            queue.shift();
          }
          const cost: Record<Method, (i: number) => number> = {
            fcfs: (i) => jobs[i - 1].a,
            sjf: (i) => jobs[i - 1].b,
            srtf: (i) => rem[i - 1],
            rr: () => 0,
            prio: (i) => jobs[i - 1].p,
            prioP: (i) => jobs[i - 1].p,
          };
          expect(d.queue.every((i) => cost[m](d.run) <= cost[m](i))).toBe(true);
          if (d.run) rem[d.run - 1] -= d.end - d.t;
          t = d.end;
          if (m === 'rr' && d.run) {
            admit(t);
            if (rem[d.run - 1] > 0) queue.push(d.run);
          }
        }
        expect(rem.every((r) => r === 0)).toBe(true);
      }
    }
  });
});

describe('operating systems: memory', () => {
  it('counts the faults of the exercises and of three independent methods', () => {
    const rng = new Rng('labs-cs3-pages');
    for (let k = 0; k < 150; k++) {
      const refs = Array.from({ length: rng.int(1, 14) }, () => rng.int(0, 5));
      const frames = rng.int(1, 5);
      expect(POLICIES.map((p) => faultCount(p, refs, frames))).toEqual([
        faultsFifo(refs, frames),
        faultsLru(refs, frames),
        faultsMin(refs, frames),
      ]);
      for (const p of POLICIES) {
        const steps = pageSteps(p, refs, frames);
        expect(steps.filter((s) => s.fault)).toHaveLength(faultCount(p, refs, frames));
        steps.forEach((s, t) => {
          expect(s.slots[s.slot]).toBe(refs[t]);
          if (s.out === null) return;
          // the page that leaves has the smallest load or use time, or the latest next use
          const x = s.looked.map((v) => v ?? Infinity);
          expect(x[s.slot]).toBe(p === 'opt' ? Math.max(...x) : Math.min(...x));
        });
      }
    }
    for (const level of [3, 4, 5] as Difficulty[])
      for (const ex of exercises(memoryEngine, level, 10, `mem${level}`)) {
        const d = ex.data as MemData;
        expect(faultCount(d.kind as 'fifo', d.refs!, d.frames!)).toBe(valOf(ex));
      }
  });
  it("shows Belady's anomaly for FIFO and never for LRU or the optimal policy", () => {
    const refs = [3, 2, 1, 0, 3, 2, 4, 3, 2, 1, 0, 4];
    const row = (p: 'fifo' | 'lru' | 'opt') => [1, 2, 3, 4, 5, 6].map((f) => faultCount(p, refs, f));
    expect(row('fifo').slice(2, 4)).toEqual([9, 10]);
    expect(anomalies(row('fifo'))).toEqual([3]);
    const rng = new Rng('labs-cs3-belady');
    for (let k = 0; k < 100; k++) {
      const r = Array.from({ length: 14 }, () => rng.int(0, 5));
      for (const p of ['lru', 'opt'] as const)
        expect(anomalies([1, 2, 3, 4, 5, 6].map((f) => faultCount(p, r, f)))).toEqual([]);
    }
  });
  it('translates addresses as the exercises do', () => {
    for (const ex of exercises(memoryEngine, 2, 40, 'translate')) {
      const d = ex.data as MemData;
      const x = translate(d.addr!, d.size!, d.table!);
      expect(x.physical).toBe(valOf(ex));
      expect(x.page * d.size! + x.offset).toBe(d.addr);
    }
    expect(translate(300, 256, [4, null])).toMatchObject({ page: 1, offset: 44, frame: null, physical: null });
  });
});

describe("operating systems: banker's algorithm", () => {
  it('finds a safe order exactly when one exists, for 1 to 4 kinds of resources', () => {
    const rng = new Rng('labs-cs3-banker');
    const seen = new Set<boolean>();
    for (let k = 0; k < 200; k++) {
      const [n, m] = [rng.int(1, 5), rng.int(1, 4)];
      const grid = (hi: number) => Array.from({ length: n }, () => Array.from({ length: m }, () => rng.int(0, hi)));
      const alloc = grid(3);
      const need = grid(5);
      const avail = Array.from({ length: m }, () => rng.int(0, 4));
      expect(
        needOf(
          alloc,
          alloc.map((r, i) => r.map((x, j) => x + need[i][j])),
        ),
      ).toEqual(need);
      const run = safety(alloc, need, avail);
      const all = safeOrders(alloc, need, avail);
      seen.add(run.safe);
      expect(run.safe).toBe(all.length > 0);
      if (run.safe) expect(all).toContainEqual(run.seq);
    }
    expect(seen.size).toBe(2);
  });
  it('answers requests as the exercises do', () => {
    const order = ['grant', 'error', 'wait', 'unsafe'];
    const seen = new Set<string>();
    for (const ex of exercises(syncEngine, 5, 150, 'requests')) {
      const d = ex.data as Extract<SyncData, { kind: 'banker' }>;
      if (d.kind !== 'banker' || !d.req) continue;
      const r = checkRequest(d.alloc, needOf(d.alloc, d.max), d.avail, d.req[0], d.req[1]);
      expect(order.indexOf(r.outcome)).toBe((ex.answer.value as unknown as { form: { k: number } }).form.k);
      seen.add(r.outcome);
    }
    expect(seen.size).toBeGreaterThan(2);
  });
});

// ------------------------------------------------------------------ B11
/** Remainder over GF(2) with whole numbers, written independently of the engine. */
function polyRem(word: number[], gen: number[]): number {
  const g = gen.reduce((v, b) => v * 2n + BigInt(b), 0n);
  const top = BigInt(gen.length - 1);
  let r = 0n;
  for (const b of word) {
    r = (r << 1n) | BigInt(b);
    if ((r >> top) & 1n) r ^= g;
  }
  return Number(r);
}
describe('networks: checksums', () => {
  it('divides as the exercises do, and gives the true remainder for any received word', () => {
    for (const ex of exercises(networkEngine, 4, 40, 'crc')) {
      const d = ex.data as NetData;
      expect(crcDivide([...d.msg!, ...Array(d.gen!.length - 1).fill(0)], d.gen!).rem).toEqual(seqOf(ex));
    }
    const rng = new Rng('labs-cs3-crc');
    for (let k = 0; k < 300; k++) {
      const gen = [1, ...Array.from({ length: rng.int(0, 7) }, () => rng.int(0, 1)), 1];
      const word = Array.from({ length: gen.length + rng.int(0, 16) }, () => rng.int(0, 1));
      const d = crcDivide(word, gen);
      expect(parseInt(d.rem.join(''), 2)).toBe(polyRem(word, gen));
      // every line is the line before it plus the generator at the stated place
      let line = word;
      for (const r of d.rows) {
        expect(line[r.at]).toBe(1);
        line = line.map((b, i) => b ^ (gen[i - r.at] ?? 0));
        expect(r.after).toEqual(line);
      }
      const sent = [...word.slice(0, word.length - gen.length + 1)];
      const frame = [...sent, ...crcDivide([...sent, ...Array(gen.length - 1).fill(0)], gen).rem];
      expect(crcDivide(frame, gen).rem.every((b) => b === 0)).toBe(true);
      const at = rng.int(0, frame.length - 1);
      expect(
        crcDivide(
          frame.map((b, i) => (i === at ? b ^ 1 : b)),
          gen,
        ).rem.some((b) => b === 1),
      ).toBe(true);
    }
  });
  it('corrects every single wrong bit of a Hamming code with 1 to 11 data bits', () => {
    const rng = new Rng('labs-cs3-hamming');
    for (let m = 1; m <= 11; m++)
      for (let k = 0; k < 6; k++) {
        const data = Array.from({ length: m }, () => rng.int(0, 1));
        const code = hammingEncode(data);
        expect(hammingData(code)).toEqual(data);
        expect(hammingCheck(code, parityCount(m)).position).toBe(0);
        code.forEach((_, i) => {
          const r = hammingCheck(
            code.map((b, j) => (j === i ? b ^ 1 : b)),
            parityCount(m),
          );
          expect(r.position).toBe(i + 1);
          expect(r.fixed).toEqual(code);
        });
      }
    for (const ex of exercises(networkEngine, 3, 20, 'syndrome')) {
      const w = (ex.data as NetData).bits!;
      expect(hammingCheck(w, w.length === 7 ? 3 : 4).position).toBe(valOf(ex));
    }
  });
  it('one parity bit notices an odd number of flips only', () => {
    const w = bits('1010001');
    const sent = [...w, parityBit(w)];
    expect(sent.join('')).toBe('10100011');
    expect(parityBit(bits('10010011'))).toBe(0);
    expect(parityBit(bits('10010001'))).toBe(1);
  });
});

describe('networks: routing', () => {
  const floyd = (n: number, links: Link[]) => {
    const D = Array.from({ length: n + 1 }, (_, i) =>
      Array.from({ length: n + 1 }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (const [a, b, c] of links) D[a][b] = D[b][a] = c;
    for (let m = 1; m <= n; m++)
      for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) D[i][j] = Math.min(D[i][j], D[i][m] + D[m][j]);
    return D;
  };
  it('both methods end with the costs of Floyd–Warshall, also when parts are not connected', () => {
    const rng = new Rng('labs-cs3-routes');
    for (let k = 0; k < 200; k++) {
      const n = rng.int(2, 8);
      const links: Link[] = [];
      for (let a = 1; a < n; a++)
        for (let b = a + 1; b <= n; b++) if (rng.bool(0.4)) links.push([a, b, rng.int(1, 99)]);
      if (!links.length) continue;
      const net = good(readNet, links.map(([a, b, c]) => `R${b}-R${a} ${c}`).join(', '));
      expect(net.links).toEqual(links);
      const want = floyd(net.n, links);
      const { rounds, stable } = distanceVectors(net);
      const last = rounds[rounds.length - 1];
      expect(rounds).toHaveLength(stable + 2);
      expect(last).toEqual(rounds[stable]);
      for (let i = 1; i <= net.n; i++) {
        expect(last[i].slice(1)).toEqual(want[i].slice(1));
        expect(dijkstra(net.n, links, i).dist.slice(1)).toEqual(want[i].slice(1));
        for (const s of dijkstra(net.n, links, i).settles) expect(viaOf(net, last, i, s.v)).toEqual(s.hs);
      }
    }
  });
  it('chooses the entry of the exercises, and that of a comparison of bit strings', () => {
    for (const ex of exercises(routingEngine, 1, 40, 'lpm')) {
      const d = ex.data as Extract<RouteData, { kind: 'lpm' }>;
      const routes = good(readRoutes, d.table.map(([net, len, hop]) => `${net}/${len} R${hop}`).join('\n'));
      const m = longestPrefix(ipv4(d.dest)!, routes);
      expect(m.best).toBe((ex.answer.value as unknown as { form: { k: number } }).form.k);
      const text = (ip: number) => ip.toString(2).padStart(32, '0');
      routes.forEach((r, i) =>
        expect(m.match[i]).toBe(text(r.ip).slice(0, r.prefix) === text(ipv4(d.dest)!).slice(0, r.prefix)),
      );
    }
    expect(longestPrefix(ipv4('192.0.2.1')!, good(readRoutes, '10.0.0.0/8 R1')).best).toBe(-1);
  });
});

describe('networks: CRC and TCP', () => {
  it('a CRC notices every pattern of errors that spans at most the degree of the generator', () => {
    for (const gen of ['11', '101', '1011', '11001', '100111']) {
      const g = bits(gen);
      const r = g.length - 1;
      const n = r + 6;
      for (let e = 1; e < 1 << r; e++)
        for (let shift = 0; shift + e.toString(2).length <= n; shift++) {
          const word = bits((e * 2 ** shift).toString(2).padStart(n, '0'));
          expect(crcDivide(word, g).rem, `${gen} ${word.join('')}`).toContain(1);
        }
      // one place longer: the generator itself slips through
      expect(crcDivide([...g, 0, 0], g).rem).not.toContain(1);
    }
  });
  it('TCP numbers: SYN and FIN use up one number each, and ack is the next byte expected', () => {
    for (const closer of ['C', 'S'] as const)
      for (const data of [0, 1, 1460]) {
        const next = { C: 9999, S: 0 };
        for (const s of tcpSegs(9999, 0, closer, data)) {
          expect(s.seq).toBe(next[s.from]);
          next[s.from] += s.len + (/SYN|FIN/.test(s.flags) ? 1 : 0);
          expect(s.ack).toBe(s.flags === 'SYN' ? undefined : next[s.from === 'C' ? 'S' : 'C']);
        }
        expect(next[closer]).toBe((closer === 'C' ? 9999 : 0) + 2);
        expect(next[closer === 'C' ? 'S' : 'C']).toBe((closer === 'C' ? 0 : 9999) + 2 + data);
      }
  });
});

describe('networks: Go-Back-N', () => {
  it('sends as often as the simulation of CS15 for every single loss', () => {
    for (let n = 1; n <= 12; n++)
      for (let w = 1; w <= 8; w++)
        for (let k = 1; k <= n; k++) expect(transmissions(gbnTrace(n, w, new Set([k])))).toBe(simulateGbn(n, w, k));
  });
  it('delivers every frame once and in order, whatever is lost', () => {
    const rng = new Rng('labs-cs3-gbn');
    let most = 0;
    for (let k = 0; k < 400; k++) {
      const [n, w] = [rng.int(1, 12), rng.int(1, 8)];
      const lost = new Set(Array.from({ length: n }, (_, i) => i + 1).filter(() => rng.bool(0.3)));
      const steps = gbnTrace(n, w, lost);
      most = Math.max(most, steps.length);
      const taken = steps.flatMap((s) => (s.e.k === 'send' && s.e.fate === 'ok' ? [s.e.f] : []));
      expect(taken).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      expect(steps.flatMap((s) => (s.e.k === 'ack' ? [s.e.f] : []))).toEqual(taken);
      expect(steps.every((s) => s.next - s.base <= w && s.base <= s.next)).toBe(true);
      expect(steps.filter((s) => s.e.k === 'send' && s.e.fate === 'lost')).toHaveLength(lost.size);
    }
    expect(most).toBeLessThan(150);
  });
});

// ------------------------------------------------------------------ E05
describe('subnet calculator', () => {
  it('gives the values of Python’s ipaddress for every prefix length', () => {
    for (const [text, mask, net, last, hosts] of V4) {
      const c = cidrOf(text)!;
      const s = subnetOf(c.ip, c.prefix);
      expect([ipText(s.mask), ipText(s.network), ipText(s.broadcast), s.hosts]).toEqual([mask, net, last, hosts]);
      expect(s.last - s.first + 1).toBe(s.hosts);
    }
  });
  it('gives the answers of the exercises of CS07', () => {
    for (const level of [1, 2, 3, 4, 5] as Difficulty[])
      for (const ex of exercises(netEngine, level, 30, `subnet${level}`)) {
        const d = ex.data as SubnetData;
        const ip = ipv4(d.ip.join('.'))!;
        const s = subnetOf(ip, d.prefix);
        const equal =
          d.kind === 'split' ? subnetOf(ip + (d.index! - 1) * (256 / d.parts!), 24 + Math.log2(d.parts!)) : s;
        const got = { network: s.network, broadcast: s.broadcast, lastHost: s.last, split: equal.broadcast }[d.kind];
        expect(ipText(got)).toBe(seqOf(ex).join('.'));
      }
  });
  it('explains /31 and /32: two and one usable addresses', () => {
    const f = (p: number) => subnetOf(ipv4('192.0.2.9')!, p);
    expect([f(30).hosts, f(31).hosts, f(32).hosts]).toEqual([2, 2, 1]);
    expect([ipText(f(31).first), ipText(f(31).last)]).toEqual(['192.0.2.8', '192.0.2.9']);
  });
  it('writes the free rest as Python summarises it', () => {
    for (const [from, to, want] of FREE)
      expect(blocksOf(ipv4(from)!, ipv4(to)! + 1).map((b) => `${ipText(b.ip)}/${b.prefix}`)).toEqual(want);
    expect(blocksOf(0, 2 ** 32)).toEqual([{ ip: 0, prefix: 0 }]);
  });
  it('plans subnets without overlap, at multiples of their size, and fails only when the sum is too large', () => {
    const rng = new Rng('labs-cs3-vlsm');
    const seen = new Set<boolean>();
    for (let k = 0; k < 300; k++) {
      const prefix = rng.int(18, 28);
      const net = { ip: networkOf(ipv4('10.0.0.0')! + rng.int(0, 2 ** 24 - 1), prefix), prefix };
      const size = 2 ** (32 - prefix);
      const needs = Array.from({ length: rng.int(1, 8) }, (_, i) => ({ name: `N${i}`, hosts: rng.int(1, size / 3) }));
      const p = plan(net, needs);
      const cost = (h: number) => [...Array(32).keys()].map((x) => 2 ** x).find((x) => x >= 4 && x - 2 >= h)!;
      const total = sum(needs.map((x) => cost(x.hosts)));
      seen.add(p.failed === null);
      expect(p.wanted).toBe(total);
      expect(p.failed === null).toBe(total <= size);
      const used = [...p.placed.map((x) => [x.start, x.size]), ...p.free.map((f) => [f.ip, 2 ** (32 - f.prefix)])].sort(
        (x, y) => x[0] - y[0],
      );
      let at = net.ip;
      for (const [start, len] of used) {
        expect(start).toBe(at);
        expect(start % len).toBe(0);
        at += len;
      }
      expect(at).toBe(net.ip + size);
      for (const x of p.placed) expect(subnetOf(x.start, x.prefix).hosts).toBeGreaterThanOrEqual(x.hosts);
    }
    expect(seen.size).toBe(2);
  });
  it('reads and writes IPv6 as Python does (RFC 5952)', () => {
    for (const [full, short, first, last, count] of V6) {
      const { ip, prefix } = good(readIpv6, short);
      expect(fullText6(ip)).toBe(full);
      expect(`${shortText6(ip)}/${prefix}`).toBe(short);
      expect(ipv6(full)).toBe(ip);
      const s = subnet6(ip, prefix);
      expect([shortText6(s.first), shortText6(s.last), String(s.size)]).toEqual([first, last, count]);
      expect(s.nets64).toBe(prefix <= 64 ? s.size / 2n ** 64n : null);
    }
    expect(shortText6(ipv6('2001:DB8:0:0:1:0:0:1')!)).toBe('2001:db8::1:0:0:1');
    expect(shortText6(ipv6('2001:db8:0:1:1:1:1:1')!)).toBe('2001:db8:0:1:1:1:1:1');
    expect(ipv6('::ffff:192.0.2.1')).toBe(ipv6('::ffff:c000:201'));
    const kinds = '::|::1|::ffff:c000:201|fe80::1|fd12::1|ff02::1|2001:db8::1|2600::1|4000::1'.split('|');
    expect(kinds.map((x) => kind6(ipv6(x)!).kind)).toEqual(
      'unspecified loopback mapped linkLocal uniqueLocal multicast documentation global other'.split(' '),
    );
    const four = '10.1.2.3 172.31.0.1 172.32.0.1 192.168.1.1 192.0.2.5 127.0.0.1 224.0.0.1'.split(' ');
    expect(four.map((x) => kind4(ipv4(x)!).kind)).toEqual(
      'private private other private documentation loopback multicast'.split(' '),
    );
  });
  it('writes an IPv4 address inside as RFC 5952 recommends, and explains a zone', () => {
    expect(mappedText6(good(readIpv6, '::ffff:c000:280').ip)).toBe('::ffff:192.0.2.128');
    const zone = readIpv6('fe80::1%eth0');
    expect(!zone.ok && 'say' in zone.problem && zone.problem.say.en).toContain('Leave out the zone');
  });
  it('refuses what is not an address', () => {
    for (const x of [
      '',
      '1.2.3',
      '1.2.3.256',
      '01.2.3.4',
      '1.2.3.4.5',
      '1.2.3.-4',
      'x',
      '1.2.3.4/33',
      '9'.repeat(10_000),
    ])
      expect([readIpv4(x).ok, readNetwork(x).ok], x).toEqual([false, false]);
    expect(readNetwork('192.168.10.1/24').ok).toBe(false);
    expect(good(readIpv4, '١٩٢.٠.٢.١')).toBe(ipv4('192.0.2.1'));
    const six = '|:|:::|1:2|1:2:3:4:5:6:7:8:9|1::2::3|12345::|g::|::1/129|1:2:3:4:5:6:7:8::|::1.2.3|fe80::1%eth0'.split(
      '|',
    );
    for (const x of [...six, ':'.repeat(10_000)]) expect(readIpv6(x).ok, x).toBe(false);
    for (const x of ['', 'Office', 'Office 0', 'Office -4', 'x 99999999', 'a 1\n'.repeat(17), 'a'.repeat(10_000)])
      expect(readNeeds(x).ok, x.slice(0, 20)).toBe(false);
    expect(good(readNeeds, 'قاعة أولى ٥٠\nOffice: 7')).toEqual([
      { name: 'قاعة أولى', hosts: 50 },
      { name: 'Office', hosts: 7 },
    ]);
  });
});

// ------------------------------------------------------------------ E03
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
describe('number systems', () => {
  it('returns to the same number from every base, with repeating digits', () => {
    const rng = new Rng('labs-cs3-bases');
    for (let k = 0; k < 1500; k++) {
      const base = rng.int(2, 36);
      const x = Rat.of(rng.int(-5000, 5000), rng.int(1, 40));
      const e = expand(x, base);
      expect(e.cut).toBe(false);
      expect(good(numeralReader(base), expansionText(e)).value.eq(x)).toBe(true);
      for (const d of e.divisions) expect(d.quotient * BigInt(base) + BigInt(d.digit)).toBe(d.value);
      for (const p of e.products) expect(p.part.mul(base).eq(p.rest.add(p.digit))).toBe(true);
    }
  });
  it('writes whole numbers as BigInt does and reads the exercises of C15', () => {
    const rng = new Rng('labs-cs3-int');
    for (let k = 0; k < 400; k++) {
      const v = BigInt(rng.int(0, 2 ** 31)) * BigInt(rng.int(1, 2 ** 31)) ** 2n;
      const base = rng.int(2, 36);
      expect(expand(Rat.of(v), base).int).toBe(v.toString(base).toUpperCase());
    }
    for (const level of [1, 2, 3, 4, 5] as Difficulty[])
      for (const ex of exercises(baseEngine, level, 20, `base${level}`)) {
        const d = ex.data as BaseData;
        expect(good(numeralReader(d.base), d.digits).value.eq(valOf(ex))).toBe(true);
      }
  });
  it('knows the usual cases and stops with a mark when the period is too long', () => {
    const f = (x: Rat, b: number) => expansionText(expand(x, b));
    expect(f(Rat.of(1, 10), 2)).toBe('0.0(0011)');
    expect(f(Rat.of(1, 3), 3)).toBe('0.1');
    expect(f(Rat.of(-255), 16)).toBe('-FF');
    expect(f(Rat.ZERO, 7)).toBe('0');
    // the period of 1/7 is shorter than the limit, that of 1/997 to base 10 is not
    expect(expand(Rat.of(1, 7), 10, 6)).toMatchObject({ rep: '142857', cut: false });
    expect(expand(Rat.of(1, 7), 10, 5)).toMatchObject({ rep: '', cut: true });
    expect(expand(Rat.of(1, 1009), 10)).toMatchObject({ cut: false, pre: '' });
    expect(expand(Rat.of(1, 983), 10).cut).toBe(true);
    expect(good(numeralReader(10), '0.(9)').value.eq(1)).toBe(true);
  });
  it('refuses digits outside the base', () => {
    for (const [t, b] of [
      ['2', 2],
      ['8', 8],
      ['G', 16],
      ['', 10],
      ['1.2.3', 10],
      ['0.(', 10],
      ['0.()', 10],
      ['--1', 10],
      ['1'.repeat(65), 10],
      ['1'.repeat(10_000), 10],
      ['سبعة', 10],
      ['.', 10],
    ] as const)
      expect(numeralReader(b)(t).ok, t.slice(0, 9)).toBe(false);
    expect(good(numeralReader(36), 'zz').value.eq(1295)).toBe(true);
    expect([...LETTERS].map(digitValue)).toEqual([...Array(36).keys()]);
  });
  it('two’s complement equals BigInt.asIntN for every width, and the exercises of CS01', () => {
    const rng = new Rng('labs-cs3-twos');
    for (let w = 4; w <= 32; w++)
      for (let k = 0; k < 40; k++) {
        const [lo, hi] = range(w);
        const pick = () => BigInt(rng.int(Number(lo), Number(hi)));
        const [x, y] = k ? [pick(), pick()] : [lo, lo];
        expect(signedValue(pattern(x, w))).toBe(x);
        const s = addSigned(x, y, w);
        expect(s.stored).toBe(BigInt.asIntN(w, x + y));
        expect(s.overflow).toBe(x + y < lo || x + y > hi);
        expect(s.carryOut).toBe(BigInt.asUintN(w, x) + BigInt.asUintN(w, y) >= 1n << BigInt(w));
        expect(s.true).toBe(x + y);
      }
    for (const ex of exercises(bitsEngine, 4, 40, 'signed')) {
      const d = ex.data as BitsData;
      expect(Number(signedValue(d.a.toString(2).padStart(d.width!, '0')))).toBe(valOf(ex));
    }
    for (const ex of exercises(bitsEngine, 5, 40, 'sub')) {
      const d = ex.data as BitsData;
      expect(Number(addSigned(BigInt(d.a), BigInt(-d.b!), 8).stored)).toBe(valOf(ex));
    }
    for (const t of ['128', '-129', '1.5', '', 'x', '9'.repeat(10_000)]) expect(signedReader(8)(t).ok).toBe(false);
  });
  const hexOf = (t: string, f: 'single' | 'double') => {
    const x = toFloat(good(readDecimal, t), FORMATS[f]);
    const b = floatBits(x, FORMATS[f]).join('');
    return {
      x,
      hex: BigInt(`0b${b}`)
        .toString(16)
        .padStart(b.length / 4, '0'),
    };
  };
  it('stores the bits that Python stores, single and double, with ties, subnormal numbers and infinity', () => {
    for (const [t, double, single, value] of PY_FLOATS) {
      expect(hexOf(t, 'double').hex, t).toBe(double);
      const s = hexOf(t, 'single');
      expect(s.hex, t).toBe(single);
      expect(s.x.stored ? decimalText(s.x.stored) : '', t).toBe(value);
    }
  });
  it('agrees with JavaScript for random decimals, and no neighbour is nearer', () => {
    const rng = new Rng('labs-cs3-float');
    const view = new DataView(new ArrayBuffer(8));
    for (let k = 0; k < 600; k++) {
      const t = `${rng.bool() ? '-' : ''}${rng.int(0, 99999)}.${rng.int(0, 2 ** 31)}e${rng.int(k % 2 ? -330 : -12, k % 2 ? 306 : 12)}`;
      view.setFloat64(0, Number(t));
      expect(hexOf(t, 'double').hex, t).toBe(view.getBigUint64(0).toString(16).padStart(16, '0'));
      const s = hexOf(t, 'single');
      const want = good(readDecimal, t).value;
      if (!s.x.stored) continue;
      const own = s.x.stored.sub(want).abs();
      const at = parseInt(s.hex, 16) & 0x7fffffff;
      for (const j of [at - 1, at + 1]) {
        if (j < 0 || j >= 0x7f800000) continue;
        view.setUint32(0, j);
        const near = good(readDecimal, String(view.getFloat32(0))).value;
        expect(near.sub(want.abs()).abs().cmp(own)).toBeGreaterThanOrEqual(0);
      }
    }
    for (const t of ['', '.', 'e5', '1e999', '1e401', '0x10', '1'.repeat(41), '1'.repeat(10_000), '١،٥'])
      expect(readDecimal(t).ok, t.slice(0, 9)).toBe(false);
    expect(good(readDecimal, '-٠٫٥').value.eq(Rat.of(-1, 2))).toBe(true);
    expect(hexOf('-0', 'single').hex).toBe('80000000');
  });
  it('writes decimals and powers of ten', () => {
    expect(decimalText(Rat.of(-1, 8))).toBe('-0.125');
    expect(decimalText(Rat.of(1200))).toBe('1200');
    expect(() => decimalText(Rat.of(1, 3))).toThrow();
    expect(scientificTex(Rat.of(1, 3))).toBe('3.3333 \\cdot 10^{-1}');
    expect(scientificTex(Rat.of(-99999999))).toBe('-1.0000 \\cdot 10^{8}');
    expect(scientificTex(Rat.of(5))).toBe('5.0000');
  });
});

// ------------------------------------------------------------------ E09
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
describe('text encodings', () => {
  it('has the bytes of TextEncoder for every kind of character', () => {
    const enc = new TextEncoder();
    const rng = new Rng('labs-cs3-utf8');
    const edge = [0, 0x7f, 0x80, 0x7ff, 0x800, 0xd7ff, 0xe000, 0xffff, 0x10000, 0x10ffff];
    for (let k = 0; k < 3000; k++) {
      const cp = edge[k] ?? rng.int(0, 0x10ffff);
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      const got = utf8Of(cp);
      expect(got.map((b) => b.byte)).toEqual([...enc.encode(String.fromCodePoint(cp))]);
      expect(parseInt(got.map((b) => b.data).join(''), 2)).toBe(cp);
    }
    expect(good(readText, 'سلام 👋🏽 e\u0301')).toHaveLength(10);
    expect(readText('a\ud83d').ok).toBe(false);
    for (const t of ['', 'x'.repeat(301), 'x'.repeat(10_000)]) expect(readText(t).ok).toBe(false);
  });
  it('accepts exactly the bytes that a strict TextDecoder accepts', () => {
    const dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    const rng = new Rng('labs-cs3-decode');
    const heads = [0x41, 0x80, 0xbf, 0xc0, 0xc1, 0xc3, 0xe0, 0xe2, 0xed, 0xef, 0xf0, 0xf4, 0xf5, 0xff];
    const seen = new Set<string>();
    for (let k = 0; k < 20_000; k++) {
      const b = Array.from({ length: rng.int(1, 5) }, (_, i) =>
        i && rng.bool(0.8) ? rng.int(0x80, 0xbf) : rng.pick(heads),
      );
      let want: string | null = null;
      try {
        want = dec.decode(new Uint8Array(b));
      } catch {
        // not UTF-8
      }
      const got = fromUtf8(b);
      seen.add(got.ok ? 'ok' : got.why);
      expect(got.ok ? textOf(got.cps) : null).toBe(want);
    }
    expect([...seen].sort()).toEqual(['cut', 'large', 'ok', 'overlong', 'start', 'surrogate']);
  });
  it('passes the test vectors of RFC 4648', () => {
    const v = [
      ['', ''],
      ['f', 'Zg=='],
      ['fo', 'Zm8='],
      ['foo', 'Zm9v'],
      ['foob', 'Zm9vYg=='],
      ['fooba', 'Zm9vYmE='],
      ['foobar', 'Zm9vYmFy'],
    ];
    for (const [plain, code] of v) {
      expect(base64(ascii(plain))).toBe(code);
      if (code) expect(good(readBase64, code)).toEqual(ascii(plain));
    }
    // section 9 of the RFC: 0x14fb9c03d97e and its beginnings
    expect(base64([0x14, 0xfb, 0x9c, 0x03, 0xd9, 0x7e])).toBe('FPucA9l+');
    expect(base64([0x14, 0xfb, 0x9c, 0x03, 0xd9])).toBe('FPucA9k=');
    expect(base64([0x14, 0xfb, 0x9c, 0x03])).toBe('FPucAw==');
    expect(base64([0x14, 0xfb, 0x9c, 0x03, 0xd9, 0x7e], true, false)).toBe('FPucA9l-');
    // section 10, base16
    expect(hexText(ascii('foobar'))).toBe('66 6F 6F 62 61 72');
    expect(good(readHex, '666F6f 626172')).toEqual(ascii('foobar'));
  });
  it('Base64 equals btoa for random bytes and returns to them in both alphabets', () => {
    const rng = new Rng('labs-cs3-b64');
    for (let k = 0; k < 500; k++) {
      const b = Array.from({ length: rng.int(1, 40) }, () => rng.int(0, 255));
      expect(base64(b)).toBe(btoa(String.fromCharCode(...b)));
      expect(base64Groups(b, false, true).flatMap((g) => g.bytes)).toEqual(b);
      expect(good(readBase64, base64(b))).toEqual(b);
      expect(good(readBase64, base64(b, true, false))).toEqual(b);
    }
  });
  it('says what is wrong with Base64, hexadecimal and percent-encoding', () => {
    for (const x of [
      '',
      '=',
      'A',
      'AAAAA',
      'Zg=',
      'Zg===',
      '====',
      'QUJD=',
      'QUJD====',
      'QQ======',
      'Z=g=',
      'Zh==',
      'a+b_',
      'Zm9v!',
      'سلام',
      'A'.repeat(10_000),
    ])
      expect(readBase64(x).ok, x.slice(0, 9)).toBe(false);
    expect(good(readBase64, 'Zm9v\n YmFy')).toEqual(ascii('foobar'));
    for (const x of ['', 'F', 'FG', '0x41', 'A'.repeat(10_000)]) expect(readHex(x).ok, x.slice(0, 9)).toBe(false);
    for (const x of ['', '%', '%4', '%G1', 'a b', 'س', 'A'.repeat(10_000)])
      expect(readPercent(x).ok, x.slice(0, 9)).toBe(false);
  });
  it('counts what a reader sees apart from the code points', () => {
    for (const [text, seen, cps] of [
      ['e\u0301', 1, 2],
      ['👍🏽', 1, 2],
      ['👩\u200d🔬', 1, 3],
      ['بَ', 1, 2],
      ['سلام', 4, 4],
    ] as const) {
      expect(visibleCount(text)).toBe(seen);
      expect(good(readText, text)).toHaveLength(cps);
    }
  });
  it('percent-encodes as RFC 3986 says', () => {
    // section 2.5 of the RFC: À becomes %C3%80 and ア becomes %E3%82%A2
    expect(percentText(utf8(good(readText, 'À')))).toBe('%C3%80');
    expect(percentText(utf8(good(readText, 'ア')))).toBe('%E3%82%A2');
    expect(percentText(ascii('AZaz09-._~'))).toBe('AZaz09-._~');
    const strict = (s: string) =>
      encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    for (const s of [':/?#[]@!$&\'()*+,;= %"<>', 'رياضيات 100%', 'a b+c', '👋🏽', '\u0000\n']) {
      const code = percentText(utf8(good(readText, s)));
      expect(code).toBe(strict(s));
      const back = fromUtf8(good(readPercent, code));
      expect(back.ok && textOf(back.cps)).toBe(s);
    }
    expect(good(readPercent, 'a+b%2b')).toEqual(ascii('a+b+'));
  });
});

// ------------------------------------------------------------------ the entries
const items: Record<string, Panel[]> = {
  'operating-systems': operatingSystems,
  networks,
  'subnet-calculator': subnets,
  'number-converter': numbers,
  'text-encoding': encodings,
};
const draw = (entry: string, id: string, start: unknown) =>
  renderToStaticMarkup(
    createElement(items[entry].find((p) => p.id === id)!.View as ComponentType<{ start: unknown }>, { start }),
  );
const ARABIC = /[\u0600-\u06ff]/;
// what a missing value or a template that was not filled in looks like on the page
const WRONG = /undefined|NaN|\[object|katex-error|>[^<]*\{[a-z]\w*\}/;
const plain = (html: string) =>
  html
    .replace(/<annotation.*?<\/annotation>/gs, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&');
/** The words of the element with a test id, without the marks that only direct the text. */
const shown = (html: string, id: string) => plain(html.split(`data-testid="${id}"`)[1]?.split('data-testid=')[0] ?? '');

describe('the entries of the batch', () => {
  it('have the panels asked for, with texts in both languages', () => {
    expect(Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.map((p) => p.id)]))).toEqual({
      'operating-systems': ['scheduling', 'page-replacement', 'address-translation', 'bankers', 'semaphore'],
      networks: ['checksums', 'routing', 'forwarding', 'sliding-window', 'tcp'],
      'subnet-calculator': ['network', 'plan', 'ipv6'],
      'number-converter': ['convert', 'twos-complement', 'floating-point'],
      'text-encoding': ['utf-8', 'base64', 'hex-percent'],
    });
    const names = new Set(['Base64']);
    for (const p of Object.values(items).flat()) {
      expect(p.presets.length, p.id).toBeGreaterThanOrEqual(2);
      expect(p.presets.length, p.id).toBeLessThanOrEqual(5);
      for (const b of [p.title, ...p.how, p.exact, ...p.presets.map((x) => x.title)]) {
        expect(b.en).not.toMatch(ARABIC);
        if (!names.has(b.ar)) expect(b.ar, b.en).toMatch(ARABIC);
      }
    }
    for (const p of items['text-encoding']) expect(p.exact.en).toContain('Encoding is not encryption');
    for (const p of items.networks) expect(p.exact.en).toContain('no request leaves this page');
  });
  it.each(['ar', 'en'] as const)('draw every example in %s', (language) => {
    setSettings({ language });
    for (const [entry, panels] of Object.entries(items))
      for (const p of panels)
        for (const x of p.presets) {
          const html = draw(entry, p.id, x.start);
          const at = `${entry} ${p.id} ${x.title.en}`;
          expect(WRONG.exec(html.replace(/<annotation.*?<\/annotation>/gs, ''))?.[0], at).toBeUndefined();
          expect(html, at).not.toContain('data-testid="fix-input"');
          if (language === 'ar') expect(plain(html), at).toMatch(ARABIC);
        }
  });
  it('show the results of the modules', () => {
    setSettings({ language: 'en' });
    const first = (entry: string, id: string, k = 0) => items[entry].find((p) => p.id === id)!.presets[k].start;
    const at = (entry: string, id: string, k: number, testId: string) =>
      shown(draw(entry, id, first(entry, id, k)), testId);
    expect(at('operating-systems', 'bankers', 2, 'bank-decision')).toMatch(/wait|safe/);
    expect(at('networks', 'checksums', 0, 'code-verdict')).toContain('repairs it');
    expect(at('networks', 'checksums', 1, 'code-verdict')).toContain('repairs” the wrong place');
    expect(at('networks', 'checksums', 2, 'code-verdict')).toContain('notices nothing');
    expect(at('networks', 'checksums', 3, 'code-verdict')).toContain('notices the error');
    expect(at('networks', 'checksums', 4, 'code-verdict')).toContain('notices nothing');
    expect(at('networks', 'forwarding', 0, 'lpm-result')).toMatch(/\/19.*R3/);
    expect(at('networks', 'forwarding', 1, 'lpm-result')).toMatch(/\/0.*R1/);
    expect(at('networks', 'forwarding', 2, 'lpm-result')).toContain('dropped');
    expect(at('subnet-calculator', 'network', 0, 'ip4-network')).toContain('192.168.10.64/26');
    expect(at('subnet-calculator', 'plan', 1, 'plan-free')).toContain('Nothing');
    expect(at('subnet-calculator', 'plan', 2, 'plan-failed')).toContain('Printers');
    expect(at('subnet-calculator', 'ipv6', 1, 'ip6-short')).toContain('2001:db8::1:0:0:1');
    expect(at('number-converter', 'convert', 0, 'base-out')).toContain('0.0(0011)');
    expect(at('number-converter', 'convert', 2, 'base-out')).toContain('BEEF');
    expect(at('number-converter', 'convert', 4, 'base-out')).toContain('…');
    expect(at('number-converter', 'twos-complement', 2, 'two-overflow')).toContain('Overflow');
    expect(at('number-converter', 'twos-complement', 3, 'two-overflow')).toContain('No overflow');
    expect(at('number-converter', 'floating-point', 0, 'float-hex')).toContain('3DCCCCCD');
    expect(at('number-converter', 'floating-point', 0, 'float-stored')).toContain('0.100000001490116119384765625');
    expect(at('number-converter', 'floating-point', 1, 'float-error')).toContain('exactly');
    expect(at('text-encoding', 'base64', 0, 'b64-out')).toContain('TWF0aHM=');
    expect(at('text-encoding', 'base64', 1, 'b64-out')).toContain('2LPZhNin2YU=');
    expect(at('text-encoding', 'base64', 2, 'b64-out')).toContain('YT9iPmN-fg==');
    expect(at('text-encoding', 'base64', 4, 'enc-text')).toContain('not UTF-8');
    expect(at('text-encoding', 'hex-percent', 0, 'hex-out')).toContain('x%20%26%20y%20%3D%2050%25');
  });
  it('the examples are what their titles say', () => {
    setSettings({ language: 'en' });
    const at = (entry: string, id: string, k: number, testId: string) =>
      shown(draw(entry, id, items[entry].find((p) => p.id === id)!.presets[k].start), testId);
    expect(at('operating-systems', 'bankers', 0, 'bank-state')).toContain('Safe. One order');
    expect(at('operating-systems', 'bankers', 1, 'bank-state')).toContain('Unsafe.');
    expect(at('operating-systems', 'bankers', 2, 'bank-decision')).toContain('the new state would be unsafe');
    expect(at('operating-systems', 'page-replacement', 1, 'belady')).toContain('4 frames give 10 faults');
    expect(at('operating-systems', 'address-translation', 1, 'addr-out')).toContain('page fault');
    expect(at('number-converter', 'floating-point', 4, 'float-kind')).toContain('subnormal');
  });
  it('mark a value as rounded only when it is, and never write an empty sum', () => {
    setSettings({ language: 'en' });
    const average = (jobs: number[][]) =>
      shown(draw('operating-systems', 'scheduling', { method: 'fcfs', q: 2, jobs }), 'sched-average');
    // waiting times 0 and 1: exactly 0.5; then 0, 1 and 1: two thirds
    expect(
      average([
        [0, 1, 0],
        [0, 1, 0],
      ]),
    ).toMatch(/=.*0\.50/s);
    expect(
      average([
        [0, 1, 0],
        [0, 1, 0],
      ]),
    ).not.toMatch(/≈/);
    expect(
      average([
        [0, 1, 0],
        [0, 1, 0],
        [1, 1, 0],
      ]),
    ).toMatch(/≈.*0\.67/s);
    const one = draw('networks', 'checksums', { code: 'hamming', data: '1', gen: '11', flips: [] });
    expect(shown(one, 'hamming-checks')).toContain('⊕');
    expect(shown(one, 'hamming-checks')).not.toMatch(/=\s*=/);
  });
  it('say that the processor is idle, and when a tiny number becomes 0', () => {
    setSettings({ language: 'en' });
    const html = draw('operating-systems', 'scheduling', {
      method: 'fcfs',
      q: 2,
      jobs: [
        [2, 1, 0],
        [5, 1, 0],
      ],
    });
    expect(html).toContain('aria-label="idle: 0–2, P1: 2–3, idle: 3–5, P2: 5–6"');
    const kind = (text: string) =>
      shown(draw('number-converter', 'floating-point', { text, format: 'single' }), 'float-kind');
    expect(kind('1e-50')).toContain('0 is stored');
    expect(kind('-0')).toContain('zero:');
  });
  it('survive hostile and extreme input in every field', () => {
    setSettings({ language: 'en' });
    const bad = [
      '',
      ' ',
      ',',
      '-',
      '.',
      '(',
      '9'.repeat(10_000),
      '('.repeat(10_000),
      '1/0',
      '<img src=x onerror=alert(1)>',
      '__proto__',
      '$x$ `y` {n}',
      '\u202e1',
      '\ud83d',
      'مرحبًا',
      '١٠',
    ];
    const sched = [0, 1, 0];
    for (const x of bad) {
      const out = [
        draw('operating-systems', 'page-replacement', { refs: x, frames: 3, policy: 'fifo' }),
        draw('networks', 'checksums', { code: 'parity', data: x, gen: x, flips: [1] }),
        draw('networks', 'checksums', { code: 'crc', data: '1011', gen: x, flips: [1] }),
        draw('networks', 'checksums', { code: 'hamming', data: x, gen: x, flips: [40] }),
        draw('networks', 'routing', { net: x, s: 8, by: 'ls' }),
        draw('networks', 'routing', { net: x, s: 8, by: 'dv' }),
        draw('networks', 'forwarding', { dest: x, routes: '0.0.0.0/0 R1' }),
        draw('networks', 'forwarding', { dest: '10.0.0.1', routes: x }),
        draw('subnet-calculator', 'network', { ip: x, prefix: 0 }),
        draw('subnet-calculator', 'plan', { net: x, needs: { en: 'A 5', ar: 'A 5' } }),
        draw('subnet-calculator', 'plan', { net: '10.0.0.0/8', needs: { en: x, ar: x } }),
        draw('subnet-calculator', 'ipv6', x),
        draw('number-converter', 'convert', { text: x, from: 36, to: 2 }),
        ...(['encode', 'decode', 'add'] as const).map((job) =>
          draw('number-converter', 'twos-complement', { job, bits: 4, a: x, b: '1', text: x }),
        ),
        draw('number-converter', 'floating-point', { text: x, format: 'double' }),
        draw('text-encoding', 'utf-8', x),
        ...(['encode', 'decode'] as const).flatMap((way) => [
          draw('text-encoding', 'base64', { way, text: x, code: x, abc: 'std' }),
          draw('text-encoding', 'hex-percent', { form: 'hex', way, text: x, hex: x, percent: x }),
          draw('text-encoding', 'hex-percent', { form: 'percent', way, text: x, hex: x, percent: x }),
        ]),
      ];
      for (const html of out) {
        expect(html).not.toContain('<img');
        expect(html).not.toMatch(/NaN|undefined/);
      }
    }
    // the ends of what the fields allow
    for (const html of [
      draw('operating-systems', 'scheduling', { method: 'rr', q: 1, jobs: Array(8).fill([40, 20, 99]) }),
      draw('operating-systems', 'scheduling', { method: 'srtf', q: 1, jobs: [sched] }),
      draw('subnet-calculator', 'network', { ip: '0.0.0.0', prefix: 0 }),
      draw('subnet-calculator', 'plan', { net: '10.1.2.3/32', needs: { en: 'A 16777216', ar: 'A 1' } }),
      draw('subnet-calculator', 'ipv6', '::/0'),
      draw('number-converter', 'convert', { text: 'Z'.repeat(64), from: 36, to: 2 }),
      draw('number-converter', 'convert', { text: '0', from: 2, to: 36 }),
      draw('number-converter', 'floating-point', { text: '9e400', format: 'double' }),
      draw('number-converter', 'floating-point', { text: '-0', format: 'single' }),
      draw('number-converter', 'floating-point', { text: '5e-324', format: 'double' }),
      draw('text-encoding', 'utf-8', '\u0000\u200f\u0301'),
      draw('text-encoding', 'base64', { way: 'encode', text: '👍'.repeat(300), code: 'QQ', abc: 'url' }),
      draw('networks', 'sliding-window', { n: 12, size: 8, lost: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }),
      draw('networks', 'tcp', { x: 9999, y: 0, data: 1460, closer: 'S' }),
      draw('networks', 'routing', { net: 'R7-R8 99', s: 1, by: 'ls' }),
    ]) {
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(html).not.toContain('data-testid="fix-input"');
    }
  });
  it('read bits and generators strictly', () => {
    expect(good(bitReader(1, 8), ' 10 1١٠ ')).toEqual([1, 0, 1, 1, 0]);
    expect(good(generatorReader, '10011')).toEqual([1, 0, 0, 1, 1]);
    for (const x of ['', '102', '1'.repeat(9), '1'.repeat(10_000), 'س']) expect(bitReader(1, 8)(x).ok).toBe(false);
    for (const x of ['1', '0', '10', '011', '1'.repeat(18)]) expect(generatorReader(x).ok, x).toBe(false);
  });
});
