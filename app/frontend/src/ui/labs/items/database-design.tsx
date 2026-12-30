// B07: functional dependencies, decomposition with its two tests, and an entity–relationship schema with its relations.
import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  attrsReader,
  bcnf,
  candidateKeys,
  chase,
  closure,
  closureSteps,
  fdsReader,
  fdTex,
  isBcnf,
  MAX_ATTRS,
  minimalCover,
  NAMES,
  names,
  normalForm,
  partsReader,
  preservation,
  setTex,
  synthesis,
  type ChaseStep,
  type CoverStep,
  type Fd,
  type FormResult,
  type SplitStep,
} from '../../../labs/dependencies.ts';
import {
  MAX_ENTS,
  MAX_RELS,
  MM,
  ratioText,
  readEr,
  relationText,
  type EntText,
  type ErResult,
  type ErText,
  type Relation,
  type RelText,
} from '../../../labs/er.ts';
import type { Bi } from '../../../learn/types.ts';
import { Btn, Field, IconBtn, Select } from '../../kit.tsx';
import { MathTex } from '../../math.tsx';
import { FieldError, TableFrame } from '../../parts.tsx';
import { CodeNotes, Heading, Verdict, Ltr } from '../cs1.tsx';
import {
  bi,
  Choice,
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

const fdList = (fds: Fd[]) => (fds.length ? fds.map((f) => `${fdTex(f)}`).join(',\\quad ') : '\\varnothing');
const rel = (m: number, i?: number) => `R${i === undefined ? '' : `_{${i + 1}}`}(${[...names(m)].join(', ')})`;

/** Number of attributes and the dependencies: the input of the first two panels. */
function useSchema(start: { n: number; fds: string }) {
  const [n, setN] = useState(start.n);
  const f = useField(start.fds, fdsReader(n));
  return { n, setN, f };
}
function SchemaFields({ s }: { s: ReturnType<typeof useSchema> }) {
  const w = useBi();
  return (
    <>
      <IntField
        label={w(bi('Attributes, from A on', 'عدد السمات بدءًا من A'))}
        value={s.n}
        onChange={s.setN}
        lo={2}
        hi={MAX_ATTRS}
        testId="attr-count"
      />
      <TextField
        label={w(bi('Functional dependencies', 'الاعتماديات الوظيفية'))}
        f={s.f}
        testId="fds"
        multiline
        className="grow basis-64"
      />
    </>
  );
}

// ---------------------------------------------------------------- dependencies
interface DepStart {
  n: number;
  fds: string;
  x: string;
}
const COVER_SAY: Record<CoverStep['k'], Bi> = {
  split: bi('Write one attribute on every right side:', 'اكتب سمة واحدة في كل طرف أيمن:'),
  reduce: bi('The left side can be shorter, because ${x}^{+} = {c}$:', 'يمكن تقصير الطرف الأيسر لأن ${x}^{+} = {c}$:'),
  same: bi('It stands in the list twice; one is enough:', 'مكررة في القائمة، وتكفي واحدة:'),
  drop: bi(
    'It follows from the others, because without it ${x}^{+} = {c}$. Leave it out:',
    'تنتج من غيرها، لأن ${x}^{+} = {c}$ من دونها. احذفها:',
  ),
  cover: bi('Minimal cover:', 'الغطاء الأصغري:'),
};
const NF_NAME = ['', '1NF', '2NF', '3NF', 'BCNF'];
function NfReason({ r }: { r: FormResult }) {
  if (!r.why)
    return (
      <Text
        b={bi(
          'The left side of every non-trivial dependency is a superkey.',
          'الطرف الأيسر في كل اعتمادية غير بديهية مفتاح فائق.',
        )}
      />
    );
  const p = { f: fdTex(r.why), l: names(r.why.l), r: names(r.why.r), k: r.key ? names(r.key) : '' };
  return (
    <Text
      p={p}
      b={
        r.nf === 1
          ? bi(
              'Not 2NF: ${f}$ holds, ${l}$ is only a part of the key ${k}$, and ${r}$ is not a prime attribute.',
              'ليست في 2NF: تتحقق ${f}$، و${l}$ جزء فقط من المفتاح ${k}$، و${r}$ ليست سمة أولية.',
            )
          : r.nf === 2
            ? bi(
                'Not 3NF: ${f}$ holds, ${l}$ is not a superkey, and ${r}$ is not a prime attribute.',
                'ليست في 3NF: تتحقق ${f}$، و${l}$ ليس مفتاحًا فائقًا، و${r}$ ليست سمة أولية.',
              )
            : bi(
                'Not BCNF: ${f}$ holds and ${l}$ is not a superkey. It is in 3NF because ${r}$ is a prime attribute.',
                'ليست في BCNF: تتحقق ${f}$ و${l}$ ليس مفتاحًا فائقًا. وهي في 3NF لأن ${r}$ سمة أولية.',
              )
      }
    />
  );
}
function Dependencies({ start }: { start: DepStart }) {
  const w = useBi();
  const s = useSchema(start);
  const x = useField(start.x, attrsReader(s.n));
  const { n, f } = s;
  const all = (1 << n) - 1;
  const fds = f.value;
  const keys = fds && candidateKeys(n, fds);
  const nf = fds && keys && normalForm(n, fds, keys);
  const clo = fds && x.value !== null ? { c: closure(x.value, fds), steps: closureSteps(x.value, fds) } : null;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start gap-3">
        <SchemaFields s={s} />
        <TextField label={w(bi('Closure of', 'انغلاق'))} f={x} testId="closure-of" className="w-32" />
      </div>
      {fds && keys && nf ? (
        <>
          <section className="flex flex-col gap-2">
            <Heading b={bi('Closure', 'الانغلاق')} />
            {clo && x.value !== null ? (
              <>
                <ol className="flex flex-col gap-1 text-sm" data-testid="closure-steps">
                  <li>
                    <Text b={bi('Start with ${x}$.', 'ابدأ بالمجموعة ${x}$.')} p={{ x: setTex(x.value) }} />
                  </li>
                  {clo.steps.map((q, i) => (
                    <li key={i}>
                      <Text
                        b={bi('${f}$ applies: ${c}$', 'تنطبق ${f}$: ${c}$')}
                        p={{ f: fdTex(q.f), c: setTex(q.c) }}
                      />
                    </li>
                  ))}
                </ol>
                <Result
                  label={w(bi('Closure', 'الانغلاق'))}
                  kind="exact"
                  tex={`${names(x.value)}^{+} = ${setTex(clo.c)}`}
                  testId="closure"
                />
                <Note>
                  <Text
                    b={
                      clo.c === all
                        ? keys.includes(x.value)
                          ? bi('All attributes: a candidate key.', 'كل السمات: هذا مفتاح مرشح.')
                          : bi(
                              'All attributes: a superkey, but a part of it is enough.',
                              'كل السمات: هذا مفتاح فائق، لكن يكفي جزء منه.',
                            )
                        : bi('Not all attributes: no superkey.', 'ليست كل السمات: ليس مفتاحًا فائقًا.')
                    }
                  />
                </Note>
              </>
            ) : (
              <FixInput />
            )}
          </section>
          <section className="flex flex-col gap-2">
            <Heading b={bi('Keys and normal form', 'المفاتيح والصيغة المعيارية')} />
            <Result
              label={w(bi('All candidate keys ({n})', 'كل المفاتيح المرشحة ({n})'), { n: keys.length })}
              kind="exact"
              testId="keys"
            >
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {keys.map((k) => (
                  <MathTex key={k} tex={setTex(k)} />
                ))}
              </span>
            </Result>
            <Result
              label={w(bi('Prime attributes', 'السمات الأولية'))}
              kind="exact"
              tex={setTex(keys.reduce((m, k) => m | k, 0))}
              testId="prime"
            />
            <Result
              label={w(bi('Highest normal form up to BCNF', 'أعلى صيغة معيارية حتى BCNF'))}
              kind="exact"
              testId="nf"
            >
              <strong dir="ltr">{NF_NAME[nf.nf]}</strong>
            </Result>
            <p className="max-w-prose text-sm" data-testid="nf-why">
              <NfReason r={nf} />
            </p>
          </section>
          <section className="flex flex-col gap-2">
            <Heading b={bi('Minimal cover', 'الغطاء الأصغري')} />
            <ol className="flex flex-col gap-2 text-sm" data-testid="cover">
              {minimalCover(fds).steps.map((q, i) => {
                const p =
                  q.k === 'reduce'
                    ? { x: names(q.after.l), c: setTex(q.c) }
                    : q.k === 'drop'
                      ? { x: names(q.f.l), c: setTex(q.c) }
                      : undefined;
                const tex =
                  q.k === 'reduce'
                    ? `${fdTex(q.before)} \\;\\Rightarrow\\; ${fdTex(q.after)}`
                    : 'fds' in q
                      ? null
                      : fdTex(q.f);
                return (
                  <li key={i} className="flex min-w-0 flex-col gap-0.5">
                    <Text b={COVER_SAY[q.k]} p={p} />
                    {tex ? <MathTex tex={tex} /> : <FdChips fds={'fds' in q ? q.fds : []} />}
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}
/** Dependencies side by side, free to wrap. */
const FdChips = ({ fds }: { fds: Fd[] }) => (
  <span dir="ltr" className="flex w-fit max-w-full flex-wrap gap-x-4 gap-y-1">
    {fds.length ? fds.map((f, i) => <MathTex key={i} tex={fdTex(f)} />) : <MathTex tex="\varnothing" />}
  </span>
);

// ---------------------------------------------------------------- decomposition
type Way = '3nf' | 'bcnf' | 'own';
interface SplitStart {
  n: number;
  fds: string;
  way: Way;
  parts: string;
}
function SplitSay({ s }: { s: SplitStep }) {
  switch (s.k) {
    case 'cover':
      return (
        <>
          <Text b={bi('Start from the minimal cover:', 'ابدأ من الغطاء الأصغري:')} />
          <FdChips fds={s.fds} />
        </>
      );
    case 'relation':
      return (
        <Text
          b={bi('The left side ${l}$ gives the relation ${r}$.', 'يعطي الطرف الأيسر ${l}$ الجدول ${r}$.')}
          p={{ l: names(s.from[0].l), r: rel(s.set) }}
        />
      );
    case 'inside':
      return (
        <Text
          b={bi('${r}$ is contained in ${o}$: leave it out.', 'الجدول ${r}$ محتوى في ${o}$: احذفه.')}
          p={{ r: rel(s.set), o: rel(s.other) }}
        />
      );
    case 'key':
      return (
        <Text
          b={bi(
            'No relation contains a candidate key: add one with a key, ${r}$.',
            'لا يحوي أي جدول مفتاحًا مرشحًا: أضف جدولًا من مفتاح، وهو ${r}$.',
          )}
          p={{ r: rel(s.set) }}
        />
      );
    case 'hasKey':
      return (
        <Text
          b={bi(
            '${r}$ contains the candidate key ${k}$, so no further relation is needed.',
            'يحوي ${r}$ المفتاح المرشح ${k}$، فلا حاجة إلى جدول آخر.',
          )}
          p={{ r: rel(s.set), k: names(s.key) }}
        />
      );
    case 'violates':
      return (
        <Text
          b={bi(
            '${r}$ is not in BCNF: ${f}$ holds, but ${l}$ is not a superkey there. Split into ${a}$ and ${b}$.',
            'الجدول ${r}$ ليس في BCNF: تتحقق ${f}$، لكن ${l}$ ليس مفتاحًا فائقًا فيه. قسّمه إلى ${a}$ و${b}$.',
          )}
          p={{ r: rel(s.set), f: fdTex(s.f), l: names(s.f.l), a: rel(s.s1), b: rel(s.s2) }}
        />
      );
    case 'bcnf':
      return <Text b={bi('${r}$ is in BCNF.', 'الجدول ${r}$ في BCNF.')} p={{ r: rel(s.set) }} />;
  }
}
function ChaseSay({ s }: { s: ChaseStep }) {
  return s.f && s.pair ? (
    <Text
      b={bi(
        'Rows ${x}$ and ${y}$ agree on ${l}$. By ${f}$ they must agree on ${r}$ as well.',
        'يتفق الصفان ${x}$ و${y}$ في ${l}$. وبحسب ${f}$ يجب أن يتفقا في ${r}$ أيضًا.',
      )}
      p={{ x: s.pair[0] + 1, y: s.pair[1] + 1, l: names(s.f.l), r: names(s.f.r), f: fdTex(s.f) }}
    />
  ) : (
    <Text
      b={bi(
        'One row for every part: `a` where the part has the attribute, otherwise a symbol of its own.',
        'صف لكل جزء: `a` حيث يحوي الجزء السمة، وإلا فرمز خاص به.',
      )}
    />
  );
}
function Decomposition({ start }: { start: SplitStart }) {
  const w = useBi();
  const s = useSchema(start);
  const [way, setWay] = useState(start.way);
  const own = useField(start.parts, partsReader(s.n));
  const { n } = s;
  const fds = s.f.value;
  const made = fds && way !== 'own' ? (way === '3nf' ? synthesis(n, fds) : bcnf(n, fds)) : null;
  const parts = made ? made.parts : own.value;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start gap-3">
        <SchemaFields s={s} />
        <Choice
          label={w(bi('Method', 'الطريقة'))}
          value={way}
          onChange={setWay}
          options={[
            { id: '3nf', title: bi('3NF by synthesis', 'التركيب إلى 3NF') },
            { id: 'bcnf', title: bi('BCNF by splitting', 'التقسيم إلى BCNF') },
            { id: 'own', title: bi('My own parts', 'أجزاء من اختياري') },
          ]}
          testId="split-way"
        />
        {way === 'own' && (
          <TextField label={w(bi('Parts', 'الأجزاء'))} f={own} testId="parts-input" className="grow basis-48" />
        )}
      </div>
      {fds && parts ? (
        <>
          {made && (
            <section className="flex flex-col gap-2">
              <Heading b={bi('Steps', 'الخطوات')} />
              <ol className="flex flex-col gap-2 text-sm" data-testid="split-steps">
                {made.steps.map((q, i) => (
                  <li key={i} className="min-w-0">
                    <SplitSay s={q} />
                  </li>
                ))}
              </ol>
            </section>
          )}
          <DataTable
            label={w(bi('The relations', 'الجداول'))}
            testId="parts"
            head={[w(bi('Relation', 'الجدول')), 'BCNF']}
            rows={parts.map((p, i) => [
              <MathTex key="r" tex={rel(p, i)} />,
              w(isBcnf(p, fds) ? bi('yes', 'نعم') : bi('no', 'لا')),
            ])}
          />
          <Tests n={n} fds={fds} parts={parts} />
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}
function Tests({ n, fds, parts }: { n: number; fds: Fd[]; parts: number[] }) {
  const w = useBi();
  const c = chase(n, fds, parts);
  const kept = preservation(fds, parts);
  const lost = kept.filter((x) => !x.ok);
  return (
    <>
      <section className="flex flex-col gap-2">
        <Heading b={bi('Is the join lossless? The chase', 'هل الربط غير فاقد؟ خوارزمية المطاردة (chase)')} />
        <Verdict good={c.lossless} testId="lossless">
          <Text
            b={
              c.lossless
                ? bi(
                    'Lossless: row ${r}$ consists of `a` only, so joining the parts gives back exactly the original rows.',
                    'غير فاقد: الصف ${r}$ كله `a`، فربط الأجزاء يعيد الصفوف الأصلية بالضبط.',
                  )
                : bi(
                    'Lossy: no row becomes `a` throughout. Joining the parts can give rows that were never there.',
                    'فاقد: لا يصبح أي صف كله `a`. وقد يعطي ربط الأجزاء صفوفًا لم تكن موجودة.',
                  )
            }
            p={{ r: c.row + 1 }}
          />
        </Verdict>
        <StepPlayer key={`${fdList(fds)}|${parts.join()}|${n}`} count={c.steps.length}>
          {(i) => {
            const q = c.steps[i];
            return (
              <>
                <p className="min-h-12 text-sm" data-testid="chase-say">
                  <ChaseSay s={q} />
                </p>
                <DataTable
                  label={w(bi('Table of the chase', 'جدول المطاردة'))}
                  testId="chase"
                  head={['', ...[...NAMES.slice(0, n)]]}
                  rows={q.rows.map((r, k) => [
                    <MathTex key="n" tex={rel(parts[k], k)} />,
                    ...r.map((v, j) => {
                      const now = i > 0 && c.steps[i - 1].rows[k][j] !== v;
                      const tex = v === 0 ? 'a' : `b_{${v}}`;
                      return <MathTex key={j} tex={now ? `\\boxed{${tex}}` : tex} />;
                    }),
                  ])}
                  mark={(k) => !!q.pair?.includes(k)}
                />
              </>
            );
          }}
        </StepPlayer>
        <Note>
          <Text b={bi('A frame marks what has just changed.', 'يحيط إطار بما تغيّر الآن.')} />
        </Note>
      </section>
      <section className="flex flex-col gap-2">
        <Heading b={bi('Are the dependencies preserved?', 'هل حُفظت الاعتماديات؟')} />
        <Verdict good={!lost.length} testId="preserved">
          <Text
            b={
              lost.length
                ? bi(
                    'Not all of them: checking these needs a join: ${f}$.',
                    'لم تُحفظ كلها: يحتاج فحص هذه إلى ربط الجداول: ${f}$.',
                  )
                : bi('Every dependency can be checked without a join.', 'يمكن فحص كل اعتمادية دون ربط الجداول.')
            }
            p={{ f: fdList(lost.map((x) => x.f)) }}
          />
        </Verdict>
        {kept.length > 0 && (
          <DataTable
            label={w(bi('What each left side reaches inside the parts', 'ما يصل إليه كل طرف أيسر داخل الأجزاء'))}
            testId="preservation"
            head={[
              w(bi('Dependency', 'الاعتمادية')),
              w(bi('Reached within the parts', 'ما يُبلغ داخل الأجزاء')),
              w(bi('Preserved', 'محفوظة')),
            ]}
            rows={kept.map((x) => [
              <MathTex key="f" tex={fdTex(x.f)} />,
              <MathTex key="z" tex={setTex(x.z)} />,
              w(x.ok ? bi('yes', 'نعم') : bi('no', 'لا')),
            ])}
          />
        )}
      </section>
    </>
  );
}

// ---------------------------------------------------------------- entity–relationship schema
const MM_NAME: Record<string, Bi> = {
  '01': bi('0 or 1', '0 أو 1'),
  '11': bi('exactly 1', '1 بالضبط'),
  '0N': bi('any number', 'أي عدد'),
  '1N': bi('1 or more', '1 أو أكثر'),
};
const FROM: Record<Relation['from'], Bi> = {
  strong: bi('Entity type', 'نوع كيان'),
  weak: bi('Weak entity type: its key contains the key of the owner', 'نوع كيان ضعيف: يدخل مفتاح المالك في مفتاحه'),
  bridge: bi('M:N relationship: a relation of its own', 'ارتباط \u2066M:N\u2069: له جدول خاص'),
  multi: bi('Multivalued attribute: a relation of its own', 'سمة متعددة القيم: لها جدول خاص'),
};
function Txt({
  label,
  value,
  onChange,
  testId,
  max = 60,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  testId: string;
  max?: number;
}) {
  return (
    <Field label={label} className="min-w-0">
      <input
        type="text"
        dir="ltr"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        maxLength={max}
        value={value}
        data-testid={testId}
        onChange={(e) => onChange(e.target.value)}
        className="focus-ring w-full min-w-0 rounded-md border border-control bg-surface px-2 py-1.5 font-mono text-sm"
      />
    </Field>
  );
}
function Pick({
  label,
  value,
  onChange,
  options,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
  testId: string;
}) {
  return (
    <Field label={label} className="min-w-0">
      <Select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}>
        {options.map(([id, title]) => (
          <option key={id} value={id}>
            {title}
          </option>
        ))}
      </Select>
    </Field>
  );
}
interface Draft {
  ents: (EntText & { id: string })[];
  rels: RelText[];
}
const numbered = (t: ErText): Draft => {
  const id = (name: string) => (name ? String(t.ents.findIndex((e) => e.name === name) + 1) : '');
  return {
    ents: t.ents.map((e, i) => ({ ...e, id: String(i + 1), owner: id(e.owner) })),
    rels: t.rels.map((q) => ({ ...q, l: id(q.l), r: id(q.r) })),
  };
};
/** The schema with names; '?' stands for an entity type that was removed. */
const withNames = (t: Draft): ErText => {
  const name = (id: string) => t.ents.find((e) => e.id === id)?.name.trim() ?? '?';
  return {
    ents: t.ents.map((e) => ({ ...e, owner: e.owner && name(e.owner) })),
    rels: t.rels.map((q) => ({ ...q, l: name(q.l), r: name(q.r) })),
  };
};
function ErEditor({ start }: { start: ErText }) {
  const w = useBi();
  // owner, l and r hold the number of an entity type while it is edited: a name may be empty or doubled for a moment
  const [t, setT] = useState(() => numbered(start));
  const r = useMemo(() => readEr(withNames(t)), [t]);
  const ent = (i: number, p: Partial<EntText>) =>
    setT({ ...t, ents: t.ents.map((e, j) => (j === i ? { ...e, ...p } : e)) });
  const relSet = (i: number, p: Partial<RelText>) =>
    setT({ ...t, rels: t.rels.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  const strong = t.ents.filter((e) => !e.owner).map((e) => e.id);
  const free = (base: string, taken: string[]) => {
    for (let i = 1; ; i++) if (!taken.includes(`${base}${i}`)) return `${base}${i}`;
  };
  const taken = [...t.ents.map((e) => e.name), ...t.rels.map((q) => q.name)];
  const nameOf = (id: string) => t.ents.find((e) => e.id === id)?.name.trim() || '–';
  const ends = (now: string): [string, string][] =>
    [...new Set([...strong, now])].map((id): [string, string] => [id, nameOf(id)]);
  const mm = MM.map((m): [string, string] => [m, w(MM_NAME[m])]);
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        <Heading b={bi('Entity types', 'أنواع الكيانات')} />
        {t.ents.map((e, i) => (
          <fieldset key={e.id} className="min-w-0 rounded-md border border-line p-3" data-testid={`ent-${i}`}>
            <legend className="px-1 text-sm" dir="ltr">
              {e.name || '–'}
            </legend>
            <div className="grid grid-cols-2 items-end gap-2 lg:grid-cols-5">
              <Txt
                label={w(bi('Name', 'الاسم'))}
                value={e.name}
                onChange={(name) => ent(i, { name })}
                testId={`ent-${i}-name`}
                max={15}
              />
              <Txt
                label={w(e.owner ? bi('Partial key', 'المفتاح الجزئي') : bi('Key', 'المفتاح'))}
                value={e.key}
                onChange={(key) => ent(i, { key })}
                testId={`ent-${i}-key`}
                max={15}
              />
              <Txt
                label={w(bi('Other attributes', 'سمات أخرى'))}
                value={e.attrs}
                onChange={(attrs) => ent(i, { attrs })}
                testId={`ent-${i}-attrs`}
              />
              <Txt
                label={w(bi('Multivalued attributes', 'سمات متعددة القيم'))}
                value={e.multi}
                onChange={(multi) => ent(i, { multi })}
                testId={`ent-${i}-multi`}
              />
              <div className="col-span-2 flex items-end gap-2 lg:col-span-1">
                <Pick
                  label={w(bi('Weak, owned by', 'ضعيف، ومالكه'))}
                  value={e.owner}
                  onChange={(owner) => ent(i, { owner })}
                  options={[['', w(bi('not weak', 'ليس ضعيفًا'))], ...ends(e.owner).filter(([x]) => x && x !== e.id)]}
                  testId={`ent-${i}-owner`}
                />
                <IconBtn
                  label={w(bi('Remove {n}', 'احذف {n}'), { n: e.name })}
                  onClick={() => setT({ ...t, ents: t.ents.filter((_, j) => j !== i) })}
                  disabled={t.ents.length < 2}
                  data-testid={`ent-${i}-remove`}
                >
                  <Trash2 size={16} aria-hidden />
                </IconBtn>
              </div>
            </div>
          </fieldset>
        ))}
        <div>
          <Btn
            onClick={() =>
              setT({
                ...t,
                ents: [
                  ...t.ents,
                  { ...E(free('Entity', taken), 'id'), id: String(Math.max(...t.ents.map((e) => Number(e.id))) + 1) },
                ],
              })
            }
            disabled={t.ents.length >= MAX_ENTS}
            data-testid="ent-add"
          >
            <Plus size={14} aria-hidden /> {w(bi('Entity type', 'نوع كيان'))}
          </Btn>
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <Heading b={bi('Relationships', 'الارتباطات')} />
        {t.rels.map((q, i) => (
          <fieldset key={i} className="min-w-0 rounded-md border border-line p-3" data-testid={`rel-${i}`}>
            <legend className="px-1 text-sm" dir="ltr">
              {q.name || '–'}
            </legend>
            <div className="grid grid-cols-2 items-end gap-2">
              <Pick
                label={w(bi('First entity type', 'نوع الكيان الأول'))}
                value={q.l}
                onChange={(l) => relSet(i, { l })}
                options={ends(q.l)}
                testId={`rel-${i}-l`}
              />
              <Pick
                label={w(bi('Each {e} takes part', 'مشاركة كل {e}'), { e: nameOf(q.l) })}
                value={q.lm}
                onChange={(lm) => relSet(i, { lm })}
                options={mm}
                testId={`rel-${i}-lm`}
              />
              <Pick
                label={w(bi('Second entity type', 'نوع الكيان الثاني'))}
                value={q.r}
                onChange={(x) => relSet(i, { r: x })}
                options={ends(q.r)}
                testId={`rel-${i}-r`}
              />
              <Pick
                label={w(bi('Each {e} takes part', 'مشاركة كل {e}'), { e: nameOf(q.r) })}
                value={q.rm}
                onChange={(rm) => relSet(i, { rm })}
                options={mm}
                testId={`rel-${i}-rm`}
              />
              <Txt
                label={w(bi('Name', 'الاسم'))}
                value={q.name}
                onChange={(name) => relSet(i, { name })}
                testId={`rel-${i}-name`}
                max={15}
              />
              <div className="flex items-end gap-2">
                <Txt
                  label={w(bi('Attributes', 'السمات'))}
                  value={q.attrs}
                  onChange={(attrs) => relSet(i, { attrs })}
                  testId={`rel-${i}-attrs`}
                />
                <IconBtn
                  label={w(bi('Remove {n}', 'احذف {n}'), { n: q.name })}
                  onClick={() => setT({ ...t, rels: t.rels.filter((_, j) => j !== i) })}
                  data-testid={`rel-${i}-remove`}
                >
                  <Trash2 size={16} aria-hidden />
                </IconBtn>
              </div>
            </div>
          </fieldset>
        ))}
        <div>
          <Btn
            onClick={() =>
              setT({
                ...t,
                rels: [
                  ...t.rels,
                  { name: free('link', taken), l: strong[0], r: strong[1], lm: '0N', rm: '0N', attrs: '' },
                ],
              })
            }
            disabled={t.rels.length >= MAX_RELS || strong.length < 2}
            data-testid="rel-add"
          >
            <Plus size={14} aria-hidden /> {w(bi('Relationship', 'ارتباط'))}
          </Btn>
        </div>
      </section>
      {r.ok ? (
        <ErOutput r={r} />
      ) : (
        <>
          <FieldError testId="er-error">{w(r.say)}</FieldError>
          <FixInput />
        </>
      )}
    </div>
  );
}
function ErOutput({ r }: { r: Extract<ErResult, { ok: true }> }) {
  const w = useBi();
  return (
    <>
      <section className="flex flex-col gap-2">
        <Heading b={bi('Drawing', 'الرسم')} />
        <ErDrawing d={r.data} />
        <Note>
          <Text
            b={bi(
              'Boxes are entity types, diamonds are relationships. The key is underlined, `*` marks a multivalued attribute, and double lines mark weak entity types. `(min,max)` at a box says how often each of its entities takes part.',
              'المستطيلات أنواع كيانات والمعيّنات ارتباطات. المفتاح تحته خط، و`*` تدل على سمة متعددة القيم، والخطوط المزدوجة على كيان ضعيف. وتبيّن `(min,max)` عند المستطيل عدد مرات مشاركة كل كيان منه.',
            )}
          />
        </Note>
      </section>
      <section className="flex flex-col gap-2">
        <Heading b={bi('Relational schema', 'المخطط العلائقي')} />
        <CodeNotes
          label={w(bi('The relations that follow', 'الجداول الناتجة'))}
          testId="er-relations"
          items={r.relations.map((x) => ({
            code: (
              <>
                {x.name}(
                {x.attrs.map((a, i) => (
                  <span key={i}>
                    {i > 0 && ', '}
                    <span className={a.pk ? 'underline underline-offset-4' : ''}>{a.n}</span>
                    {a.ref && <span className="text-sub"> → {a.ref}</span>}
                  </span>
                ))}
                )
              </>
            ),
            note: w(FROM[x.from]),
          }))}
        />
        <Note>
          <Text
            b={bi(
              'Primary keys are underlined; an arrow names the relation a foreign key points to.',
              'المفاتيح الأساسية تحتها خط، ويسمّي السهم الجدول الذي يشير إليه المفتاح الأجنبي.',
            )}
          />
        </Note>
        {r.data.rels.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm" data-testid="er-reasons">
            {r.data.rels.map((q, i) => (
              <li key={q.n}>
                <Text
                  b={
                    ratioText(q) === 'M:N'
                      ? bi(
                          '`{n}` is `M:N`: neither side can hold the other key, so it gets a relation of its own.',
                          'الارتباط `{n}` هو `M:N`: لا يستطيع أي طرف حمل مفتاح الآخر، فله جدول خاص.',
                        )
                      : ratioText(q) === '1:1'
                        ? bi(
                            '`{n}` is `1:1`: `{h}` holds the foreign key, and no value may occur twice in that column.',
                            'الارتباط `{n}` هو `1:1`: يحمل `{h}` المفتاح الأجنبي، ولا يجوز أن تتكرر أي قيمة في عموده.',
                          )
                        : bi(
                            '`{n}` is `{r}`: `{h}` holds the foreign key, because each of its entities has at most one partner.',
                            'الارتباط `{n}` هو `{r}`: يحمل `{h}` المفتاح الأجنبي، لأن لكل كيان فيه شريكًا واحدًا على الأكثر.',
                          )
                  }
                  p={{ n: q.n, r: ratioText(q), h: r.holder[i] }}
                />
              </li>
            ))}
          </ul>
        )}
        <CopyBtn text={r.relations.map(relationText).join('\n')} testId="er-copy" />
      </section>
    </>
  );
}

const [BW, HEAD, LINE, GAP, DW, DH] = [150, 24, 17, 26, 62, 22];
/** Entity types on both sides, relationships in the middle: nothing can lie on top of anything else. */
function ErDrawing({ d }: { d: Extract<ErResult, { ok: true }>['data'] }) {
  const w = useBi();
  const boxes = [
    ...d.ents.map((e) => ({ n: e.n, lines: [e.k, ...e.a, ...e.mv.map((m) => `${m} *`)], weak: false })),
    ...d.weak.map((e) => ({ n: e.n, lines: [e.k, ...e.a], weak: true })),
  ];
  const height = (b: (typeof boxes)[number]) => HEAD + LINE * b.lines.length + 8;
  const y = [6, 6];
  const at = new Map<string, { x: number; y: number; h: number; side: number }>();
  for (const b of boxes) {
    const side = y[0] <= y[1] ? 0 : 1;
    at.set(b.n, { x: side ? 524 : 6, y: y[side], h: height(b), side });
    y[side] += height(b) + GAP;
  }
  const mid = (n: string) => at.get(n)!.y + at.get(n)!.h / 2;
  const links = [
    ...d.rels.map((r) => ({
      n: r.n,
      a: r.a,
      weak: false,
      ends: [
        { e: r.l, mm: r.lm },
        { e: r.r, mm: r.rm },
      ],
    })),
    ...d.weak.map((e) => ({
      n: '',
      a: [] as string[],
      weak: true,
      ends: [
        { e: e.o, mm: '0N' },
        { e: e.n, mm: '11' },
      ],
    })),
  ].sort((p, q) => mid(p.ends[0].e) + mid(p.ends[1].e) - mid(q.ends[0].e) - mid(q.ends[1].e));
  const each = 2 * DH + 32;
  const H = Math.max(y[0], y[1], links.length * each + 12) - GAP + 20;
  const top = Math.max(6, (H - links.length * each) / 2);
  // every line gets a place of its own on the side of its box
  const used = new Map<string, number>();
  const total = new Map<string, number>();
  for (const l of links) for (const q of l.ends) total.set(q.e, (total.get(q.e) ?? 0) + 1);
  const label = w(bi('Entity types: {e}. Relationships: {r}.', 'أنواع الكيانات: {e}. الارتباطات: {r}.'), {
    e: boxes.map((b) => `${b.n} (${b.lines.join(', ')})`).join('; '),
    r:
      links
        .map((l) => `${l.ends.map((q) => `${q.e} (${q.mm[0]},${q.mm[1]})`).join(` – ${l.n || '='} – `)}`)
        .join('; ') || '–',
  });
  const line = 'rgb(var(--control))';
  return (
    <Ltr>
      <TableFrame label={label}>
        <svg
          viewBox={`0 0 680 ${H}`}
          width={680}
          height={H}
          className="max-w-none"
          style={{ direction: 'ltr' }}
          role="img"
          aria-label={label}
          data-testid="er-drawing"
        >
          {links.map((l, i) => {
            const cy = top + i * each + DH + 4;
            return (
              <g key={i}>
                {l.ends.map((q, k) => {
                  const b = at.get(q.e)!;
                  const nth = (used.get(q.e) ?? 0) + 1;
                  used.set(q.e, nth);
                  const [x1, y1] = [b.side ? b.x : b.x + BW, b.y + (b.h * nth) / (total.get(q.e)! + 1)];
                  const x2 = b.side ? 340 + DW : 340 - DW;
                  const off = l.weak && k === 1 ? [-1.8, 1.8] : [0];
                  return (
                    <g key={k}>
                      {off.map((o) => (
                        <line key={o} x1={x1} y1={y1 + o} x2={x2} y2={cy + o} stroke={line} strokeWidth={1.4} />
                      ))}
                      <text
                        x={x1 + (x2 - x1) * 0.28}
                        y={y1 + (cy - y1) * 0.28 - 4}
                        textAnchor="middle"
                        fontSize={12}
                        fill="rgb(var(--ink))"
                        stroke="rgb(var(--surface))"
                        strokeWidth={3}
                        paintOrder="stroke"
                      >
                        ({q.mm[0]},{q.mm[1]})
                      </text>
                    </g>
                  );
                })}
                <polygon
                  points={`${340 - DW},${cy} 340,${cy - DH} ${340 + DW},${cy} 340,${cy + DH}`}
                  fill="rgb(var(--muted))"
                  stroke="rgb(var(--sub))"
                />
                {l.weak && (
                  <polygon
                    points={`${340 - DW + 9},${cy} 340,${cy - DH + 4} ${340 + DW - 9},${cy} 340,${cy + DH - 4}`}
                    fill="none"
                    stroke="rgb(var(--sub))"
                  />
                )}
                <text
                  x={340}
                  y={cy + 4}
                  textAnchor="middle"
                  fontSize={l.n.length > 10 ? 10 : 12}
                  fill="rgb(var(--ink))"
                >
                  {l.n}
                </text>
                {l.a.length > 0 && (
                  <text x={340} y={cy + DH + 13} textAnchor="middle" fontSize={11} fill="rgb(var(--sub))">
                    {l.a.join(', ')}
                  </text>
                )}
              </g>
            );
          })}
          {boxes.map((b) => {
            const p = at.get(b.n)!;
            return (
              <g key={b.n}>
                <rect x={p.x} y={p.y} width={BW} height={p.h} fill="rgb(var(--surface))" stroke="rgb(var(--ink))" />
                {b.weak && (
                  <rect x={p.x + 3} y={p.y + 3} width={BW - 6} height={p.h - 6} fill="none" stroke="rgb(var(--ink))" />
                )}
                <text
                  x={p.x + BW / 2}
                  y={p.y + 17}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={700}
                  fill="rgb(var(--ink))"
                >
                  {b.n}
                </text>
                <line x1={p.x} x2={p.x + BW} y1={p.y + HEAD} y2={p.y + HEAD} stroke={line} />
                {b.lines.map((a, i) => (
                  <text
                    key={a}
                    x={p.x + 10}
                    y={p.y + HEAD + 15 + LINE * i}
                    fontSize={12}
                    fill="rgb(var(--ink))"
                    textDecoration={i === 0 ? 'underline' : undefined}
                  >
                    {a}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>
      </TableFrame>
    </Ltr>
  );
}

const E = (name: string, key: string, attrs = '', multi = '', owner = ''): EntText => ({
  name,
  key,
  attrs,
  multi,
  owner,
});
const K = (name: string, l: string, lm: string, r: string, rm: string, attrs = ''): RelText => ({
  name,
  l,
  r,
  lm,
  rm,
  attrs,
});
const WRITE = bi(
  'Write dependencies like `AB -> C, C -> DE`, separated by commas or lines.',
  'اكتب الاعتماديات هكذا: `AB -> C, C -> DE`، تفصل بينها فواصل أو أسطر.',
);
export default [
  panel<DepStart>({
    id: 'dependencies',
    title: bi('Dependencies', 'الاعتماديات'),
    how: [
      WRITE,
      bi(
        'Try sets of attributes in the closure: a set that reaches everything is a superkey.',
        'جرّب مجموعات من السمات في الانغلاق: المجموعة التي تبلغ كل السمات مفتاح فائق.',
      ),
      bi(
        'Remove one dependency and see how keys and normal form change.',
        'احذف اعتمادية وانظر كيف تتغير المفاتيح والصيغة المعيارية.',
      ),
    ],
    exact: bi(
      'Every set of attributes is tried, so no key is missed. At most 8 attributes and 12 dependencies. The first normal form is taken for granted. Another minimal cover can be equally right.',
      'تُجرَّب كل مجموعات السمات، فلا يفوت أي مفتاح. الحد 8 سمات و12 اعتمادية. والصيغة المعيارية الأولى مفترضة. وقد يوجد غطاء أصغري آخر صحيح أيضًا.',
    ),
    presets: [
      { title: bi('Transitive', 'اعتمادية متعدية'), start: { n: 5, fds: 'A -> BC, C -> D, D -> E', x: 'C' } },
      { title: bi('Partial', 'اعتمادية جزئية'), start: { n: 5, fds: 'AB -> C, A -> D, B -> E', x: 'AB' } },
      { title: bi('Several keys', 'عدة مفاتيح'), start: { n: 4, fds: 'AB -> C, C -> D, D -> A', x: 'BD' } },
      {
        title: bi('Superfluous parts', 'أجزاء زائدة'),
        start: { n: 5, fds: 'A -> B, AB -> C, A -> C, C -> DE, D -> E', x: 'A' },
      },
    ],
    View: Dependencies,
  }),
  panel<SplitStart>({
    id: 'decomposition',
    title: bi('Decomposition', 'التفكيك'),
    how: [
      WRITE,
      bi(
        'Compare the two methods, or enter parts of your own such as `ABC, CD`.',
        'قارن بين الطريقتين، أو أدخل أجزاء من اختيارك مثل `ABC, CD`.',
      ),
      bi(
        'Then read both tests: is the join lossless, and can every dependency be checked inside one part?',
        'ثم اقرأ الاختبارين: هل الربط غير فاقد؟ وهل يمكن فحص الاعتماديات داخل الأجزاء؟',
      ),
    ],
    exact: bi(
      'Both tests are complete for functional dependencies. The splitting into BCNF depends on the order of the dependencies; other correct results exist.',
      'الاختباران تامّان للاعتماديات الوظيفية. ويتوقف التقسيم إلى BCNF على ترتيب الاعتماديات، وتوجد نتائج أخرى صحيحة.',
    ),
    presets: [
      {
        title: bi('3NF', 'الصيغة 3NF'),
        start: { n: 5, fds: 'A -> BC, C -> D, D -> E', way: '3nf', parts: 'ABC, CD, DE' },
      },
      {
        title: bi('BCNF loses a dependency', 'BCNF تفقد اعتمادية'),
        start: { n: 3, fds: 'AB -> C, C -> B', way: 'bcnf', parts: 'AC, BC' },
      },
      {
        title: bi('Key added', 'إضافة مفتاح'),
        start: { n: 5, fds: 'A -> B, C -> D', way: '3nf', parts: 'AB, CD, ACE' },
      },
      {
        title: bi('Lossy parts', 'أجزاء فاقدة'),
        start: { n: 4, fds: 'A -> B, C -> D', way: 'own', parts: 'AB, BC, CD' },
      },
    ],
    View: Decomposition,
  }),
  panel<ErText>({
    id: 'er',
    title: bi('ER drawing', 'رسم الكيانات والارتباطات'),
    how: [
      bi(
        'Change entity types, attributes and relationships. Separate attributes by commas.',
        'غيّر أنواع الكيانات والسمات والارتباطات. وافصل بين السمات بفواصل.',
      ),
      bi(
        'Change how often an entity takes part and see where the foreign key goes.',
        'غيّر عدد مرات المشاركة وانظر أين يذهب المفتاح الأجنبي.',
      ),
    ],
    exact: bi(
      'The usual mapping rules. For `1:1` the side that must take part holds the key; if both or neither must, either side could, and one is chosen. At most 6 entity types and 6 relationships between two different entity types; relationships of an entity type with itself, of three types, or with a weak type are not covered.',
      'قواعد التحويل المعتادة. وفي `1:1` يحمل المفتاحَ الطرفُ الملزم بالمشاركة، وإذا كان الطرفان ملزمين أو غير ملزمين جاز أي منهما، ويُختار هنا أحدهما. الحد 6 أنواع كيانات و6 ارتباطات بين نوعين مختلفين، ولا يشمل ذلك ارتباط النوع بنفسه، ولا الارتباط الثلاثي، ولا الارتباط بنوع ضعيف.',
    ),
    presets: [
      {
        title: bi('Garden club', 'نادي بستنة'),
        start: {
          ents: [E('Member', 'mid', 'name', 'phone'), E('Plot', 'pno', 'area'), E('Plant', 'code', 'title')],
          rels: [K('tends', 'Member', '0N', 'Plot', '11', 'since'), K('grows', 'Plot', '0N', 'Plant', '0N', 'amount')],
        },
      },
      {
        title: bi('Weak entity type', 'نوع كيان ضعيف'),
        start: { ents: [E('Building', 'bno', 'street'), E('Room', 'number', 'seats', '', 'Building')], rels: [] },
      },
      {
        title: bi('One to one', 'واحد إلى واحد'),
        start: {
          ents: [E('Museum', 'mno', 'city'), E('Guide', 'gno', 'name')],
          rels: [K('directs', 'Guide', '01', 'Museum', '11', 'since')],
        },
      },
      {
        title: bi('Two between the same', 'ارتباطان بين النوعين نفسيهما'),
        start: {
          ents: [E('Ship', 'sno', 'name'), E('Port', 'code', 'city')],
          rels: [K('home', 'Ship', '11', 'Port', '0N'), K('visits', 'Ship', '0N', 'Port', '0N', 'day')],
        },
      },
    ],
    View: ErEditor,
  }),
];
