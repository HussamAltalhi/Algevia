// E05: one IPv4 network, a plan of subnets of different sizes (VLSM) and IPv6 prefixes.
import { Fragment, useState, type ReactNode } from 'react';
import {
  bits32,
  fullText6,
  groups6,
  ipText,
  kind4,
  kind6,
  mappedText6,
  plan,
  readIpv4,
  readIpv6,
  readNeeds,
  readNetwork,
  shortText6,
  subnet6,
  subnetOf,
  type Kind4,
  type Kind6,
} from '../../../labs/ip.ts';
import type { Bi } from '../../../learn/types.ts';
import { MathTex } from '../../math.tsx';
import { Alert } from '../../parts.tsx';
import { BitParts, Facts, ltr, Mono } from '../cs3.tsx';
import {
  bi,
  CopyBtn,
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

const count = (n: number | bigint) => n.toLocaleString('en-US');

// ---------------------------------------------------------------- one network
const KIND4: Record<Kind4, Bi> = {
  private: bi('private address, not forwarded on the Internet', 'عنوان خاص لا يُوجَّه على الإنترنت'),
  loopback: bi('loopback: the device itself', 'عنوان الاسترجاع: الجهاز نفسه'),
  linkLocal: bi('link-local, used without a server or manual setting', 'محلي للوصلة، يُستعمل دون خادم أو ضبط يدوي'),
  documentation: bi('reserved for examples in texts', 'محجوز للأمثلة في النصوص'),
  multicast: bi('multicast: a group of receivers', 'بث متعدد: مجموعة من المستقبلين'),
  thisNet: bi('“this network”, not a destination', '«هذه الشبكة»، ولا يصلح وجهة'),
  reserved: bi('reserved', 'محجوز'),
  other: bi('in none of the special blocks known here', 'خارج الكتل الخاصة المعروفة هنا'),
};
function One({ start }: { start: { ip: string; prefix: number } }) {
  const w = useBi();
  const ip = useField(start.ip, readIpv4);
  const [prefix, setPrefix] = useState(start.prefix);
  const row = (name: Bi, x: number): ReactNode[] => [
    w(name),
    <Mono key="t" whole>
      {ipText(x)}
    </Mono>,
    <BitParts key="b" whole bits={bits32(x)} cut={prefix} />,
  ];
  const s = ip.value === null ? null : subnetOf(ip.value, prefix);
  const kind = ip.value === null ? null : kind4(ip.value);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <TextField label={w(bi('IPv4 address', 'عنوان IPv4'))} f={ip} testId="ip4" className="w-56" />
        <IntField
          label={w(bi('Prefix length', 'طول البادئة'))}
          value={prefix}
          onChange={setPrefix}
          lo={0}
          hi={32}
          testId="ip4-prefix"
        />
      </div>
      {s && kind && ip.value !== null ? (
        <>
          <Result label={w(bi('Network', 'الشبكة'))} kind="exact" testId="ip4-network">
            <span className="flex flex-wrap items-center gap-3">
              <Mono>{`${ipText(s.network)}/${prefix}`}</Mono>
              <CopyBtn text={`${ipText(s.network)}/${prefix}`} testId="ip4-copy" />
            </span>
          </Result>
          <DataTable
            label={w(
              bi(
                'The addresses in binary; the network part is underlined',
                'العناوين بالنظام الثنائي، وجزء الشبكة مسطّر',
              ),
            )}
            testId="ip4-bits"
            head={['', w(bi('Decimal', 'عشري')), w(bi('Binary', 'ثنائي'))]}
            rows={[
              row(bi('Address', 'العنوان'), ip.value),
              row(bi('Mask', 'القناع'), s.mask),
              row(bi('Network address', 'عنوان الشبكة'), s.network),
              row(prefix < 31 ? bi('Broadcast', 'عنوان البث') : bi('Last address', 'آخر عنوان'), s.broadcast),
            ]}
          />
          <Facts
            testId="ip4-facts"
            rows={[
              [w(bi('First host', 'أول مضيف')), <Mono key="f">{ipText(s.first)}</Mono>],
              [w(bi('Last host', 'آخر مضيف')), <Mono key="l">{ipText(s.last)}</Mono>],
              [
                w(bi('Addresses in the block', 'عناوين الكتلة')),
                <MathTex key="s" tex={`2^{32-${prefix}} = ${s.size}`} />,
              ],
              [
                w(bi('Usable hosts', 'المضيفون الممكنون')),
                <MathTex key="h" tex={prefix < 31 ? `2^{${32 - prefix}} - 2 = ${s.hosts}` : String(s.hosts)} />,
              ],
              [
                w(bi('Kind of address', 'نوع العنوان')),
                <span key="k">
                  {w(KIND4[kind.kind])} {kind.block && <Mono>{kind.block}</Mono>}
                </span>,
              ],
            ]}
          />
          <Note testId="ip4-why">
            <Text
              b={
                prefix === 32
                  ? bi(
                      'A `/32` is a single address: no host bits are left. Such entries stand in routing tables and describe one device.',
                      'الشبكة `/32` عنوان واحد فقط، فلا تبقى بتات للمضيف. وتظهر مثل هذه المدخلات في جداول التوجيه لوصف جهاز واحد.',
                    )
                  : prefix === 31
                    ? bi(
                        'A `/31` has two addresses. On a link between two routers both are used (RFC 3021): there is no broadcast address.',
                        'في الشبكة `/31` عنوانان. ويُستعملان معًا على وصلة بين موجِّهين (RFC 3021)، فلا يوجد عنوان بث.',
                      )
                    : bi(
                        'With all host bits 0 the address names the network, with all host bits 1 it is the broadcast address. These two are not given to devices.',
                        'إذا كانت بتات المضيف كلها 0 دلّ العنوان على الشبكة، وإذا كانت كلها 1 كان عنوان البث. ولا يُعطى هذان العنوانان لأجهزة.',
                      )
              }
            />
          </Note>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- a plan
function Planner({ start }: { start: { net: string; needs: Bi } }) {
  const w = useBi();
  const net = useField(start.net, readNetwork);
  const needs = useField(w(start.needs), readNeeds);
  const r = net.value && needs.value ? plan(net.value, needs.value) : null;
  const steps = r ? r.placed.length + (r.failed ? 1 : 0) : 0;
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={w(bi('Network to divide', 'الشبكة المراد تقسيمها'))}
        f={net}
        testId="plan-net"
        className="w-56"
      />
      <TextField
        label={w(
          bi('Subnets: a name and the number of hosts on every line', 'الشبكات الفرعية: اسم وعدد المضيفين في كل سطر'),
        )}
        f={needs}
        testId="plan-needs"
        multiline
        dir="auto"
      />
      {r && net.value ? (
        <>
          <Note>
            {w(
              bi(
                'The largest block comes first. Then every block begins at a multiple of its own size, and no gap appears.',
                'تُوضع الكتلة الأكبر أولًا، فتبدأ كل كتلة عند مضاعف لحجمها ولا تنشأ فجوات.',
              ),
            )}
          </Note>
          <StepPlayer key={`${net.text}|${needs.text}`} count={steps}>
            {(i) => {
              const x = r.placed[i] ?? r.failed!;
              const at = r.placed[i]?.start;
              return (
                <>
                  <div className="text-sm" data-testid="plan-step">
                    <p>
                      <bdi className="font-semibold">{x.name}</bdi>:{' '}
                      <MathTex tex={`2^{${x.hostBits}} - 2 = ${x.size - 2} \\ge ${x.hosts}`} />
                    </p>
                    <p>
                      <Text
                        b={
                          at === undefined
                            ? bi(
                                'The block `/{p}` needs {s} addresses, but only {f} are left.',
                                'تحتاج الكتلة `/{p}` إلى {s} من العناوين، ولم يبقَ إلا {f}.',
                              )
                            : bi(
                                '{h} host bits are enough, so the prefix is $32 - {h} = {p}$. The block starts at `{a}`.',
                                'تكفي {h} من بتات المضيف، فالبادئة $32 - {h} = {p}$. وتبدأ الكتلة عند `{a}`.',
                              )
                        }
                        p={{
                          h: x.hostBits,
                          p: x.prefix,
                          s: x.size,
                          f: net.value!.ip + 2 ** (32 - net.value!.prefix) - r.end,
                          a: ipText(at ?? 0),
                        }}
                      />
                    </p>
                  </div>
                  <DataTable
                    label={w(bi('Subnets placed so far', 'الشبكات الفرعية الموضوعة حتى الآن'))}
                    testId="plan-table"
                    mark={(k) => k === i}
                    head={[
                      w(bi('Name', 'الاسم')),
                      w(bi('Network', 'الشبكة')),
                      w(bi('Hosts from – to', 'المضيفون من – إلى')),
                      w(bi('Broadcast', 'البث')),
                      { title: w(bi('Wanted', 'المطلوب')), num: true },
                      { title: w(bi('Possible', 'الممكن')), num: true },
                    ]}
                    rows={r.placed.slice(0, i + 1).map((q) => {
                      const s = subnetOf(q.start, q.prefix);
                      return [
                        <bdi key="n">{q.name}</bdi>,
                        <Mono key="a" whole>{`${ipText(q.start)}/${q.prefix}`}</Mono>,
                        <Mono key="h" whole>{`${ipText(s.first)} – ${ipText(s.last)}`}</Mono>,
                        <Mono key="b" whole>
                          {ipText(s.broadcast)}
                        </Mono>,
                        q.hosts,
                        s.hosts,
                      ];
                    })}
                  />
                </>
              );
            }}
          </StepPlayer>
          {r.failed ? (
            <Alert tone="warning" testId="plan-failed">
              <p>
                {w(
                  bi(
                    'The plan does not fit: {n} is the first subnet without room. All blocks together need {x} addresses, and the network has {y}.',
                    'لا تتسع الشبكة للخطة: {n} أول شبكة فرعية بلا مكان. تحتاج الكتل كلها إلى {x} من العناوين، وفي الشبكة {y}.',
                  ),
                  { n: `\u2068${r.failed.name}\u2069`, x: count(r.wanted), y: count(2 ** (32 - net.value.prefix)) },
                )}
              </p>
            </Alert>
          ) : (
            <Result label={w(bi('Still free', 'ما زال متاحًا'))} kind="exact" testId="plan-free">
              {r.free.length ? (
                <span className="flex flex-wrap gap-x-4">
                  {r.free.map((c) => (
                    <Mono key={c.ip} whole>{`${ipText(c.ip)}/${c.prefix}`}</Mono>
                  ))}
                </span>
              ) : (
                w(bi('Nothing: the network is used completely.', 'لا شيء، فالشبكة مستعملة كلها.'))
              )}
            </Result>
          )}
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- IPv6
/** An address that breaks into lines only after a colon. */
const Addr6 = ({ text, testId }: { text: string; testId?: string }) => (
  <bdi dir="ltr" className="font-mono text-sm" data-testid={testId}>
    {(text.match(/[^:]*:|[^:]+$/g) ?? []).map((g, i) => (
      <Fragment key={i}>
        {g}
        <wbr />
      </Fragment>
    ))}
  </bdi>
);
const KIND6: Record<Kind6, Bi> = {
  unspecified: bi('unspecified: “no address yet”', 'غير محدد: «لا عنوان بعد»'),
  loopback: bi('loopback: the device itself', 'عنوان الاسترجاع: الجهاز نفسه'),
  mapped: bi('an IPv4 address written as IPv6', 'عنوان IPv4 مكتوب بصورة IPv6'),
  linkLocal: bi('link-local: valid only on its own link', 'محلي للوصلة: صالح على وصلته فقط'),
  uniqueLocal: bi('unique local: for private networks', 'محلي فريد: للشبكات الخاصة'),
  multicast: bi('multicast: a group of receivers', 'بث متعدد: مجموعة من المستقبلين'),
  documentation: bi('reserved for examples in texts', 'محجوز للأمثلة في النصوص'),
  global: bi('global unicast', 'أحادي الوجهة عالمي'),
  other: bi('in none of the blocks known here', 'خارج الكتل المعروفة هنا'),
};
function Six({ start }: { start: string }) {
  const w = useBi();
  const f = useField(start, readIpv6);
  const x = f.value;
  const s = x && subnet6(x.ip, x.prefix);
  const kind = x && kind6(x.ip);
  const full = x ? fullText6(x.ip) : '';
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={w(bi('IPv6 address with prefix length', 'عنوان IPv6 مع طول البادئة'))}
        f={f}
        testId="ip6"
        className="w-full sm:w-96"
      />
      {x && s && kind ? (
        <>
          <Result label={w(bi('Short form (RFC 5952)', 'الصورة المختصرة (RFC 5952)'))} kind="exact" testId="ip6-short">
            <span className="flex flex-wrap items-center gap-3">
              <Addr6 text={shortText6(x.ip)} />
              <CopyBtn text={shortText6(x.ip)} testId="ip6-copy" />
            </span>
          </Result>
          {kind.kind === 'mapped' && (
            <p className="text-sm" data-testid="ip6-mapped">
              {w(
                bi(
                  'For an IPv4 address inside, RFC 5952 recommends to write the end as IPv4:',
                  'إذا كان في الداخل عنوان IPv4 توصي RFC 5952 بكتابة آخره بصورة IPv4:',
                ),
              )}{' '}
              <Mono>{mappedText6(x.ip)}</Mono>
            </p>
          )}
          <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm">
            <li>
              {w(bi('All eight groups with four digits each:', 'المجموعات الثماني كلها بأربعة أرقام لكل منها:'))}{' '}
              <Addr6 text={full} testId="ip6-full" />
            </li>
            <li>
              {w(bi('Leave out the zeros at the front of every group:', 'احذف الأصفار من أول كل مجموعة:'))}{' '}
              <Addr6
                text={groups6(x.ip)
                  .map((g) => g.toString(16))
                  .join(':')}
              />
            </li>
            <li>
              <Text
                b={
                  shortText6(x.ip).includes('::')
                    ? bi(
                        'Replace the longest run of zero groups by `::`. This is allowed once, and among equal runs the first one is taken.',
                        'ضع `::` مكان أطول تتابع من المجموعات الصفرية. يجوز ذلك مرة واحدة، وعند تساوي التتابعات يُؤخذ أولها.',
                      )
                    : bi(
                        'There are no two zero groups side by side, so `::` is not used.',
                        'لا توجد مجموعتان صفريتان متجاورتان، فلا يُستعمل `::`.',
                      )
                }
              />
            </li>
          </ol>
          <Facts
            testId="ip6-facts"
            rows={[
              [w(bi('Network', 'الشبكة')), <Addr6 key="n" text={`${shortText6(s.first)}/${x.prefix}`} />],
              [w(bi('First address', 'أول عنوان')), <Addr6 key="f" text={shortText6(s.first)} />],
              [w(bi('Last address', 'آخر عنوان')), <Addr6 key="l" text={shortText6(s.last)} />],
              [
                w(bi('Number of addresses', 'عدد العناوين')),
                <span key="s" className="flex flex-col items-start">
                  <MathTex tex={`2^{128-${x.prefix}} = 2^{${128 - x.prefix}}`} />
                  <Mono>{`= ${count(s.size)}`}</Mono>
                </span>,
              ],
              [
                w(bi('Networks of size /64 inside', 'الشبكات بحجم {x} داخلها'), { x: ltr('/64') }),
                s.nets64 === null ? (
                  w(bi('none: the block is smaller than a /64', 'لا يوجد: الكتلة أصغر من {x}'), { x: ltr('/64') })
                ) : (
                  <span key="k" className="flex flex-col items-start">
                    <MathTex tex={`2^{64-${x.prefix}} = 2^{${64 - x.prefix}}`} />
                    <Mono>{`= ${count(s.nets64)}`}</Mono>
                  </span>
                ),
              ],
              [
                w(bi('Kind of address', 'نوع العنوان')),
                <span key="t">
                  {w(KIND6[kind.kind])} {kind.block && <Mono>{kind.block}</Mono>}
                </span>,
              ],
            ]}
          />
          <Note>
            <Text
              b={bi(
                'IPv6 has no broadcast address. A usual subnet is a `/64`, whatever the number of devices.',
                'لا يوجد في IPv6 عنوان بث. والشبكة الفرعية المعتادة هي `/64` مهما كان عدد الأجهزة.',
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

const CALCULATION = bi(
  'Calculation only: nothing is looked up and no address is contacted.',
  'حساب فقط: لا يُستعلم عن شيء ولا يُتصل بأي عنوان.',
);
const exact = (en: string, ar: string) => bi(`${en} ${CALCULATION.en}`, `${ar} ${CALCULATION.ar}`);
export default [
  panel<{ ip: string; prefix: number }>({
    id: 'network',
    title: bi('One network', 'شبكة واحدة'),
    how: [
      bi('Enter an address and move the prefix length.', 'أدخل عنوانًا وحرّك طول البادئة.'),
      bi('Watch the border between network bits and host bits.', 'راقب الحد بين بتات الشبكة وبتات المضيف.'),
    ],
    exact: exact(
      'All values are exact. The kind of address comes from a short list of the best-known special blocks.',
      'كل القيم تامة. ويُؤخذ نوع العنوان من قائمة قصيرة لأشهر الكتل الخاصة.',
    ),
    presets: [
      { title: bi('Office network', 'شبكة مكتب'), start: { ip: '192.168.10.77', prefix: 26 } },
      { title: bi('Large block', 'كتلة كبيرة'), start: { ip: '10.45.200.3', prefix: 12 } },
      { title: bi('Two routers', 'موجِّهان'), start: { ip: '192.0.2.8', prefix: 31 } },
      { title: bi('One address', 'عنوان واحد'), start: { ip: '203.0.113.5', prefix: 32 } },
    ],
    View: One,
  }),
  panel<{ net: string; needs: Bi }>({
    id: 'plan',
    title: bi('Plan', 'خطة'),
    how: [
      bi('Enter a network and one line for every subnet.', 'أدخل شبكة وسطرًا لكل شبكة فرعية.'),
      bi('Follow how the blocks are placed, from the largest to the smallest.', 'تتبّع وضع الكتل من الأكبر إلى الأصغر.'),
    ],
    exact: exact(
      'The plan is exact. The smallest block given here is a `/30`; if a plan fails, no other order would make it fit.',
      'الخطة تامة. وأصغر كتلة تُعطى هنا هي `/30`. وإذا لم تتسع الشبكة للخطة فلن ينفع أي ترتيب آخر.',
    ),
    presets: [
      {
        title: bi('Small company', 'شركة صغيرة'),
        start: {
          net: '192.168.20.0/24',
          needs: bi('Office 50\nWorkshop 100\nServers 10\nLink 2', 'المكتب 50\nالورشة 100\nالخوادم 10\nالوصلة 2'),
        },
      },
      {
        title: bi('One host too many', 'مضيف واحد زائد'),
        start: {
          net: '192.168.20.0/24',
          needs: bi('Office 62\nWorkshop 63\nServers 60', 'المكتب 62\nالورشة 63\nالخوادم 60'),
        },
      },
      {
        title: bi('No room', 'لا مكان'),
        start: {
          net: '10.8.0.0/25',
          needs: bi('Lab A 60\nLab B 40\nPrinters 5', 'المختبر أ 60\nالمختبر ب 40\nالطابعات 5'),
        },
      },
    ],
    View: Planner,
  }),
  panel<string>({
    id: 'ipv6',
    title: bi('IPv6 prefix', 'بادئة IPv6'),
    how: [
      bi('Enter an address in any valid form.', 'أدخل عنوانًا بأي صورة صحيحة.'),
      bi(
        'Compare the long form, the short form and the size of the block.',
        'قارن الصورة الكاملة والصورة المختصرة وحجم الكتلة.',
      ),
    ],
    exact: exact(
      'All values are exact, however large they are. Without a prefix length, `/128` is taken.',
      'كل القيم تامة مهما كبرت. وإذا لم يُكتب طول البادئة أُخذ `/128`.',
    ),
    presets: [
      { title: bi('A site', 'موقع'), start: '2001:0db8:00a0:0:0:0:0:0001/48' },
      { title: bi('Two runs of zeros', 'تتابعان من الأصفار'), start: '2001:db8:0:0:1:0:0:1/64' },
      { title: bi('Link-local', 'محلي للوصلة'), start: 'fe80::1c2:3ff:fe04:506/10' },
      { title: bi('IPv4 inside', 'IPv4 في الداخل'), start: '::ffff:192.0.2.128/96' },
    ],
    View: Six,
  }),
];
