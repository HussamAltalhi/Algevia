// B13: finite automata from a typed table, made deterministic and minimal; pushdown automata and Turing machines.
import { useMemo, useState } from 'react';
import { pdaDiagram, PDAS, tmDiagram, TMS, type Pda, type Tm, type TmConf } from '../../../engines/cs/p/automata2.ts';
import {
  acceptsNfa,
  alphabetReader,
  determinise,
  fsmOf,
  HALTS,
  dfaAsNfa,
  difference,
  EPS,
  isDeterministic,
  machine,
  MAX_STATES,
  MAX_WORD,
  members,
  minimiseDfa,
  PDA_LIMIT,
  pdaDeterministic,
  pdaReader,
  pdaText,
  runNfa,
  runPda,
  runTm,
  stateSet,
  targetsReader,
  tapeOf,
  TM_LIMIT,
  tmReader,
  tmText,
  wordReader,
  type Nfa,
} from '../../../labs/automata.ts';
import { bad, latinDigits, ok, say, type Reader } from '../../../labs/read.ts';
import type { Bi } from '../../../learn/types.ts';
import { Field, Select } from '../../kit.tsx';
import { FieldError, TableFrame } from '../../parts.tsx';
import AutomatonTool from '../../viz/AutomatonTool.tsx';
import {
  bi,
  Choice,
  DataTable,
  FixInput,
  Note,
  panel,
  Result,
  StepPlayer,
  Text,
  TextField,
  useBi,
  useField,
  useProblem,
} from '../kit.tsx';
import { AutomatonView, Drawing } from '../cs2.tsx';

const YES = bi('accepted', 'مقبولة');
const NO = bi('rejected', 'مرفوضة');
const Code = ({ s }: { s: string }) => (
  <bdi dir="ltr" className="font-mono">
    {s}
  </bdi>
);

// ------------------------------------------------------------------ edit and convert
interface EditStart {
  syms: string;
  start: number;
  accept: number[];
  /** a row for every state: the cells of the symbols, then ε */
  rows: string[][];
  word: string;
  view: View;
}
type View = 'run' | 'subsets' | 'minimal';
/** "0 1|2|;1||" : states separated by semicolons, cells by bars, the last cell for ε. */
const table = (s: string) => s.split(';').map((r) => r.split('|').map((c) => c.trim()));

function Edit({ start }: { start: EditStart }) {
  const w = useBi();
  const problem = useProblem();
  const alphabet = useField(start.syms, alphabetReader);
  const [rows, setRows] = useState(start.rows);
  const [first, setFirst] = useState(start.start);
  const [accept, setAccept] = useState(start.accept);
  const [view, setView] = useState<View>(start.view);
  const n = rows.length;
  const syms = alphabet.value;
  const width = syms ? syms.length + 1 : 0;
  // the last cell of a row is ε; the cells of new symbols start empty
  const cell = (q: number, j: number) =>
    j === width - 1 ? rows[q][rows[q].length - 1] : (rows[q].slice(0, -1)[j] ?? '');
  const put = (q: number, j: number, s: string) =>
    setRows(rows.map((r, k) => (k === q ? Array.from({ length: width }, (_, i) => (i === j ? s : cell(q, i))) : r)));
  const cells = syms ? rows.map((_, q) => Array.from({ length: width }, (_, j) => targetsReader(n)(cell(q, j)))) : [];
  const wrong = cells.flat().find((c) => !c.ok);
  const a: Nfa | null = useMemo(() => {
    if (!syms) return null;
    const trans: Nfa['trans'] = [];
    for (let q = 0; q < rows.length; q++) {
      const own = rows[q].slice(0, -1);
      for (let j = 0; j <= syms.length; j++) {
        const r = targetsReader(rows.length)(j === syms.length ? rows[q][rows[q].length - 1] : (own[j] ?? ''));
        if (!r.ok) return null;
        for (const t of r.value) trans.push([q, j === syms.length ? EPS : String(j), t]);
      }
    }
    return { n: rows.length, start: first, accept, syms, trans };
  }, [syms, rows, first, accept]);
  const resize = (k: number) => {
    setRows(Array.from({ length: k }, (_, q) => rows[q] ?? rows[0].map(() => '')));
    setFirst(Math.min(first, k - 1));
    setAccept(accept.filter((q) => q < k));
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <TextField label={w(bi('Alphabet', 'الأبجدية'))} f={alphabet} testId="aut-alphabet" className="w-32" />
        <Field label={w(bi('Number of states', 'عدد الحالات'))}>
          <Select value={n} onChange={(e) => resize(Number(e.target.value))} data-testid="aut-n">
            {Array.from({ length: MAX_STATES }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </Select>
        </Field>
        <Field label={w(bi('Start state', 'حالة البداية'))}>
          <Select value={first} onChange={(e) => setFirst(Number(e.target.value))} data-testid="aut-start">
            {rows.map((_, q) => (
              <option key={q} value={q}>
                q{q}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {syms && (
        <div className="flex min-w-0 flex-col gap-1">
          <TableFrame label={w(bi('Transition table to edit', 'جدول الانتقالات للتحرير'))}>
            <table dir="ltr" className="text-sm" data-testid="aut-table">
              <thead>
                <tr>
                  <th scope="col" className="px-2 py-1 font-medium" dir="auto">
                    {w(bi('State', 'الحالة'))}
                  </th>
                  <th scope="col" className="px-2 py-1 font-medium" dir="auto">
                    {w(bi('Accepts', 'قبول'))}
                  </th>
                  {[...syms, 'ε'].map((s) => (
                    <th key={s} scope="col" className="px-2 py-1 font-mono font-medium">
                      {s}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((_, q) => (
                  <tr key={q}>
                    <th scope="row" className="whitespace-nowrap px-2 py-0.5 font-mono font-medium">
                      {q === first ? '→' : ''}q{q}
                    </th>
                    <td className="px-2 text-center">
                      <input
                        type="checkbox"
                        checked={accept.includes(q)}
                        aria-label={w(bi('q{q} is an accepting state', '\u2066q{q}\u2069 حالة قبول'), { q })}
                        data-testid={`accept-${q}`}
                        onChange={() =>
                          setAccept(
                            accept.includes(q) ? accept.filter((x) => x !== q) : [...accept, q].sort((x, y) => x - y),
                          )
                        }
                      />
                    </td>
                    {Array.from({ length: width }, (_, j) => (
                      <td key={j} className="p-0.5">
                        <input
                          type="text"
                          value={cell(q, j)}
                          maxLength={40}
                          spellCheck={false}
                          autoCapitalize="off"
                          autoComplete="off"
                          aria-label={w(bi('From q{q} with {s}', 'من \u2066q{q}\u2069 مع {s}'), {
                            q,
                            s: syms[j] ?? 'ε',
                          })}
                          aria-invalid={!cells[q][j].ok}
                          data-testid={`cell-${q}-${j}`}
                          onChange={(e) => put(q, j, e.target.value)}
                          className={`focus-ring h-9 w-20 rounded-md border bg-surface px-1 text-center font-mono text-sm ${cells[q][j].ok ? 'border-control' : 'border-danger'}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
          {wrong && !wrong.ok && <FieldError testId="aut-table-error">{problem(wrong.problem)}</FieldError>}
        </div>
      )}
      {a ? (
        <>
          <p className="text-sm" data-testid="aut-kind">
            <Text
              b={
                isDeterministic(a)
                  ? bi(
                      'Deterministic: exactly one next state for every state and symbol.',
                      'حتمي: حالة تالية واحدة بالضبط لكل حالة ورمز.',
                    )
                  : bi(
                      'Nondeterministic: some cell has no next state or several, or there are ε-moves.',
                      'غير حتمي: في إحدى الخانات عدة حالات تالية أو لا شيء، أو توجد حركات ε.',
                    )
              }
            />
          </p>
          <Drawing d={fsmOf(a)} />
          <Choice<View>
            label={w(bi('What to do', 'ماذا تريد؟'))}
            value={view}
            onChange={setView}
            testId="aut-view"
            className="max-w-sm"
            options={[
              { id: 'run', title: bi('Run a word', 'تمرير كلمة') },
              {
                id: 'subsets',
                title: bi('Make it deterministic (subset construction)', 'تحويله إلى حتمي (إنشاء المجموعات الجزئية)'),
              },
              { id: 'minimal', title: bi('Make it as small as possible', 'تصغيره إلى أقل عدد من الحالات') },
            ]}
          />
          {view === 'run' && <RunWord key={a.syms.join()} a={a} word={start.word} />}
          {view === 'subsets' && <SubsetSteps a={a} />}
          {view === 'minimal' && <MinimalSteps a={a} />}
        </>
      ) : (
        <FixInput />
      )}
    </div>
  );
}

function RunWord({ a, word }: { a: Nfa; word: string }) {
  const w = useBi();
  const read = useMemo(() => wordReader(a.syms), [a.syms]);
  const f = useField([...word].every((c) => a.syms.includes(c)) ? word : '', read);
  const run = f.value && runNfa(a, f.value);
  return (
    <>
      <TextField label="w =" f={f} testId="aut-word" className="max-w-xs" />
      {f.value && run ? (
        <>
          <StepPlayer key={JSON.stringify([a, f.value])} count={run.length}>
            {(i) => {
              const { moved, set } = run[i];
              const grown = moved !== set;
              return (
                <>
                  <p dir="ltr" className="font-mono text-lg" data-testid="aut-read">
                    {f.value!.length ? (
                      f.value!.map((s, k) => (
                        <span key={k} className={k === i - 1 ? 'font-bold underline' : k < i ? 'text-sub' : ''}>
                          {a.syms[s]}
                        </span>
                      ))
                    ) : (
                      <span>ε</span>
                    )}
                  </p>
                  <div className="flex flex-col gap-1 text-sm" data-testid="aut-set">
                    <p>
                      {i === 0 ? (
                        <Text b={bi('Before the first symbol:', 'قبل الرمز الأول:')} />
                      ) : (
                        <Text b={bi('After reading `{s}`:', 'بعد قراءة `{s}`:')} p={{ s: a.syms[f.value![i - 1]] }} />
                      )}{' '}
                      <Code s={stateSet(members(moved))} />
                    </p>
                    {grown && (
                      <p>
                        <Text b={bi('With the ε-moves:', 'ومع حركات ε:')} /> <Code s={stateSet(members(set))} />
                      </p>
                    )}
                    {!set && (
                      <p>
                        <Text b={bi('No state is left: every run has died.', 'لم تبق أي حالة: انقطعت كل المسارات.')} />
                      </p>
                    )}
                  </div>
                </>
              );
            }}
          </StepPlayer>
          <Result label={w(bi('The word is', 'الكلمة'))} kind="exact" testId="aut-verdict">
            <strong>{w(acceptsNfa(a, run[run.length - 1].set) ? YES : NO)}</strong>{' '}
            <Text
              className="text-sm text-sub"
              b={
                acceptsNfa(a, run[run.length - 1].set)
                  ? bi('(the last set holds an accepting state)', '(تحوي المجموعة الأخيرة حالة قبول)')
                  : bi('(the last set holds no accepting state)', '(لا تحوي المجموعة الأخيرة أي حالة قبول)')
              }
            />
          </Result>
        </>
      ) : (
        <FixInput />
      )}
    </>
  );
}

function SubsetSteps({ a }: { a: Nfa }) {
  const w = useBi();
  const s = useMemo(() => determinise(a), [a]);
  const sets = s.sets.map((m) => stateSet(members(m)));
  return (
    <>
      <StepPlayer key={JSON.stringify(a)} count={s.sets.length}>
        {(i) => {
          // the sets known before this row was worked out
          const known = Math.max(0, ...s.dfa.delta.slice(0, i).flat());
          const fresh = [...new Set(s.dfa.delta[i])].filter((t) => t > known);
          return (
            <>
              <p className="max-w-prose text-sm" data-testid="subset-step">
                <Text b={bi('Row of the set', 'صف المجموعة')} /> <Code s={sets[i]} />
                {': '}
                {fresh.length ? (
                  <>
                    <Text b={bi('new sets:', 'مجموعات جديدة:')} />{' '}
                    {fresh.map((t) => (
                      <span key={t} className="me-2 inline-block">
                        <Code s={sets[t]} />
                      </span>
                    ))}
                  </>
                ) : (
                  <Text b={bi('no new set.', 'لا مجموعة جديدة.')} />
                )}
              </p>
              <DataTable
                label={w(bi('Subset construction', 'إنشاء المجموعات الجزئية'))}
                testId="subset-table"
                head={['', w(bi('Set of states', 'مجموعة الحالات')), ...a.syms]}
                rows={s.sets
                  .slice(0, i + 1)
                  .map((_, k) => [
                    `${k === 0 ? '→' : ''}q${k}${s.dfa.accept.includes(k) ? '*' : ''}`,
                    sets[k],
                    ...s.dfa.delta[k].map((t) => sets[t]),
                  ])}
                mark={(k) => k === i}
              />
            </>
          );
        }}
      </StepPlayer>
      <Result
        label={w(bi('Deterministic automaton: {n} states', 'الأوتوماتا الحتمي، وعدد حالاته {n}'), { n: s.sets.length })}
        kind="exact"
        testId="subset-result"
      >
        <AutomatonView
          a={dfaAsNfa(s.dfa)}
          testId="dfa-table"
          label={w(bi('Deterministic automaton', 'الأوتوماتا الحتمي'))}
          extra={{ title: w(bi('Set', 'المجموعة')), cells: sets }}
        />
      </Result>
    </>
  );
}

function MinimalSteps({ a }: { a: Nfa }) {
  const w = useBi();
  const r = useMemo(() => {
    // a deterministic automaton keeps its own names; any other is made deterministic first
    const own = isDeterministic(a) && a.start === 0;
    const s = determinise(a);
    const dfa = own ? { syms: a.syms, accept: a.accept, delta: Array.from({ length: a.n }, (_, q) => a.syms.map((_, j) => a.trans.find((t) => t[0] === q && t[1] === String(j))![2])) } : s.dfa; // prettier-ignore
    const m = minimiseDfa(dfa);
    return { own, dfa, m, same: difference(s.dfa, m.dfa) === null, sets: s.sets };
  }, [a]);
  const { m } = r;
  const name = (c: number[]) => stateSet(c);
  return (
    <>
      {!r.own && (
        <Note>
          <Text
            b={bi(
              'First comes the subset construction: the states are the sets below, numbered in the order in which they appear.',
              'تُنشأ أولًا المجموعات الجزئية: الحالات هي المجموعات التالية مرقّمة بترتيب ظهورها.',
            )}
          />{' '}
          <Code s={r.sets.map((x, k) => `q${k}=${stateSet(members(x))}`).join('  ')} />
        </Note>
      )}
      {m.removed.length > 0 && (
        <p className="text-sm" data-testid="min-removed">
          <Text
            b={bi('No word reaches these states, so they are left out:', 'لا تصل أي كلمة إلى هذه الحالات، فتُحذف:')}
          />{' '}
          <Code s={stateSet(m.removed)} />
        </p>
      )}
      <StepPlayer key={JSON.stringify(a)} count={m.rounds.length}>
        {(i) => (
          <>
            <p className="max-w-prose text-sm" data-testid="min-step">
              {i === 0 ? (
                <Text
                  b={bi(
                    'Start: accepting states and the others can never be merged.',
                    'البداية: لا يمكن أبدًا دمج حالة قبول مع حالة ليست حالة قبول.',
                  )}
                />
              ) : m.rounds[i].splits.length ? (
                <Text
                  b={bi(
                    'A group is split when one symbol leads from it into different groups:',
                    'تُقسم المجموعة إذا نقل رمز واحد حالاتها إلى مجموعات مختلفة:',
                  )}
                />
              ) : (
                <Text
                  b={bi(
                    'No symbol separates anything any more: every group becomes one state.',
                    'لم يعد أي رمز يفرّق شيئًا: تصبح كل مجموعة حالة واحدة.',
                  )}
                />
              )}
            </p>
            {m.rounds[i].splits.length > 0 && (
              <ul className="flex list-disc flex-col gap-1 ps-5 text-sm">
                {m.rounds[i].splits.map((s) => (
                  <li key={s.p}>
                    <Text
                      b={bi(
                        '`{s}` leads from q{p} to q{x} and from q{q} to q{y}, which are already separated.',
                        'ينقل `{s}` الحالة \u2066q{p}\u2069 إلى \u2066q{x}\u2069 والحالة \u2066q{q}\u2069 إلى \u2066q{y}\u2069، وهما مفترقتان من قبل.',
                      )}
                      p={{
                        s: r.dfa.syms[s.sym],
                        p: s.p,
                        q: s.q,
                        x: r.dfa.delta[s.p][s.sym],
                        y: r.dfa.delta[s.q][s.sym],
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
            <p className="text-sm">
              <Text b={bi('Groups:', 'المجموعات:')} />{' '}
              <bdi dir="ltr" className="font-mono" data-testid="min-groups">
                {m.rounds[i].classes.map(name).join('  ')}
              </bdi>
            </p>
          </>
        )}
      </StepPlayer>
      <Result
        label={w(bi('Smallest deterministic automaton: {n} states', 'أصغر أوتوماتا حتمي، وعدد حالاته {n}'), {
          n: m.dfa.delta.length,
        })}
        kind="exact"
        testId="min-result"
      >
        <AutomatonView
          a={dfaAsNfa(m.dfa)}
          testId="min-table"
          label={w(bi('Smallest deterministic automaton', 'أصغر أوتوماتا حتمي'))}
          extra={{ title: w(bi('Merged from', 'دُمجت من')), cells: m.members.map(name) }}
        />
        {r.same && (
          <Text
            className="text-sm text-sub"
            b={bi(
              'Checked: no word is treated differently. All pairs of states that both automata reach with the same word agree.',
              'جرى التحقق: لا كلمة يختلف فيها الحكم. فكل حالتين يصل إليهما الأوتوماتان بالكلمة نفسها متفقتان.',
            )}
          />
        )}
      </Result>
    </>
  );
}

// ------------------------------------------------------------------ pushdown automata
interface PdaStart {
  rules: string;
  accept: string;
  word: string;
}
const inputReader: Reader<string> = (text) => {
  const s = latinDigits(text).replace(/[\sε]+/g, '');
  if (text.length > MAX_WORD) return bad('labs.err.long', { n: MAX_WORD });
  if (s.includes('e'))
    return say(
      'In the rules e means ε, so a word cannot contain it. Use another letter.',
      'يعني \u2066e\u2069 في القواعد ε، فلا يمكن أن يرد في الكلمة. استعمل حرفًا آخر.',
    );
  return /^[a-z0-9]*$/.test(s)
    ? ok(s)
    : say('Use small Latin letters and digits only.', 'استعمل الحروف اللاتينية الصغيرة والأرقام فقط.');
};
const acceptReader = targetsReader(10);
const SHOWN = 12;
const TOP = 16;
function Verdict({ b, sure, testId }: { b: Bi; sure: boolean; testId: string }) {
  const w = useBi();
  return (
    <p className={`text-sm font-semibold ${sure ? '' : 'text-warning'}`} data-testid={testId} data-sure={sure}>
      {w(b)}
    </p>
  );
}
function Pushdown({ start }: { start: PdaStart }) {
  const w = useBi();
  const rules = useField(start.rules, pdaReader);
  const accept = useField(start.accept, acceptReader);
  const word = useField(start.word, inputReader);
  const r = useMemo(
    () => (rules.value && accept.value && word.value !== null ? runPda(rules.value, accept.value, word.value) : null),
    [rules.value, accept.value, word.value],
  );
  const input = word.value ?? '';
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={w(
          bi(
            'Rules: state, read, top of the stack, new state, push',
            'القواعد: الحالة، المقروء، قمة المكدس، الحالة الجديدة، ما يُدفع',
          ),
        )}
        f={rules}
        testId="pda-rules"
        multiline
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label={w(bi('Accepting states', 'حالات القبول'))} f={accept} testId="pda-accept" />
        <TextField label="w =" f={word} testId="pda-word" />
      </div>
      {rules.value && accept.value && r ? (
        <>
          <Verdict
            testId="pda-verdict"
            sure={r.verdict !== 'limit'}
            b={
              r.verdict === 'accept'
                ? bi(
                    'Accepted: the whole word is read and the state is accepting.',
                    'مقبولة: قُرئت الكلمة كلها والحالة حالة قبول.',
                  )
                : r.verdict === 'reject'
                  ? bi('Rejected: no possible run accepts the word.', 'مرفوضة: لا يوجد مسار يقبل الكلمة.')
                  : bi(
                      `No decision: the search stopped at its limit of ${PDA_LIMIT.configurations} configurations or a stack of ${PDA_LIMIT.stack} symbols. This is not a rejection.`,
                      `لا حكم: توقف البحث عند حده، وهو ${PDA_LIMIT.configurations} هيئة أو مكدس من ${PDA_LIMIT.stack} رمز. وليس هذا رفضًا.`,
                    )
            }
          />
          {!pdaDeterministic(rules.value) && (
            <Note testId="pda-guess">
              <Text
                b={bi(
                  'These rules leave a choice, so all runs are searched. Shown is an accepting run or, if there is none, one that reads furthest.',
                  'تترك هذه القواعد مجالًا للاختيار، فيُبحث في كل المسارات. ويُعرض مسار مقبول، أو أبعد المسارات قراءةً إن لم يوجد.',
                )}
              />
            </Note>
          )}
          <StepPlayer key={JSON.stringify([rules.value, accept.value, input])} count={r.path.length}>
            {(i) => {
              const from = Math.max(0, i + 1 - SHOWN);
              return (
                <>
                  <DataTable
                    label={w(bi('Configurations', 'الهيئات'))}
                    testId="pda-run"
                    head={[
                      { title: w(bi('Move', 'الحركة')), num: true },
                      w(bi('State', 'الحالة')),
                      w(bi('Input left', 'المدخل المتبقي')),
                      w(bi('Stack, top first', 'المكدس بدءًا من القمة')),
                    ]}
                    rows={r.path.slice(from, i + 1).map((c, k) => [
                      from + k,
                      `q${c.s}`,
                      <code key="i">{input.slice(c.i) || 'ε'}</code>,
                      <code key="s" className="break-all">
                        {c.st.length > TOP ? `${c.st.slice(0, TOP)}… (${c.st.length})` : c.st || 'ε'}
                      </code>,
                    ])}
                    mark={(k) => from + k === i}
                  />
                  {from > 0 && (
                    <Note>
                      <Text
                        b={bi('Only the last {n} configurations are shown.', 'تظهر آخر {n} هيئة فقط.')}
                        p={{ n: SHOWN }}
                      />
                    </Note>
                  )}
                </>
              );
            }}
          </StepPlayer>
          <Drawing d={pdaDrawing(rules.value, accept.value)} />
          <Note>
            <Text
              b={bi(
                'An arrow `a,Z/AZ` reads `a`, takes `Z` from the stack and pushes `AZ`. An arrow with many rules shows only what they read.',
                'يعني السهم `a,Z/AZ`: اقرأ `a` وأزل `Z` من المكدس وادفع `AZ`. والسهم الذي يحمل قواعد كثيرة لا يُظهر إلا المقروء.',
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
const pdaDrawing = (trans: Pda['trans'], accept: number[]) => {
  const states = 1 + Math.max(...trans.flatMap((t) => [t[0], t[3]]), ...accept);
  return pdaDiagram({ states, accept, trans, alpha: '', member: () => false, sample: () => '' });
};

// ------------------------------------------------------------------ Turing machines
interface TmStart {
  rules: string;
  word: string;
}
const tapeReader: Reader<string> = (text) => {
  const s = latinDigits(text).replace(/\s+/g, '');
  if (text.length > MAX_WORD) return bad('labs.err.long', { n: MAX_WORD });
  return /^[a-zA-Z0-9_#$]*$/.test(s)
    ? ok(s)
    : say('Use Latin letters, digits, # and _ only.', 'استعمل الحروف اللاتينية والأرقام و# و_ فقط.');
};
const HALF = 3;
function Tape({ c }: { c: TmConf }) {
  const w = useBi();
  const used = c.tape.flatMap((x, i) => (x === '_' ? [] : [i - c.off]));
  const [lo, hi] = [Math.min(c.head - 1, ...used), Math.max(c.head + 1, ...used)];
  const [from, to] = [Math.max(lo, c.head - HALF), Math.min(hi, c.head + HALF)];
  const cells = Array.from({ length: to - from + 1 }, (_, k) => from + k);
  return (
    <>
      <DataTable
        label={w(bi('Tape', 'الشريط'))}
        testId="tm-tape"
        head={[w(bi('Cell', 'الخانة')), ...cells.map(String)]}
        rows={[
          [w(bi('Symbol', 'الرمز')), ...cells.map((k) => (k === c.head ? <strong key={k} className="rounded border-2 border-accent px-1">{c.tape[k + c.off] ?? '_'}</strong> : (c.tape[k + c.off] ?? '_')))], // prettier-ignore
          [w(bi('Head', 'الرأس')), ...cells.map((k) => (k === c.head ? '▲' : ''))],
        ]}
      />
      {(from > lo || to < hi) && (
        <Note>
          <Text b={bi('The tape goes on beyond the cells shown.', 'يمتد الشريط أبعد من الخانات المعروضة.')} />
        </Note>
      )}
    </>
  );
}
function Turing({ start }: { start: TmStart }) {
  const w = useBi();
  const rules = useField(start.rules, tmReader);
  const word = useField(start.word, tapeReader);
  const r = useMemo(
    () => (rules.value && word.value !== null ? runTm(rules.value, word.value) : null),
    [rules.value, word.value],
  );
  const last = r?.run[r.run.length - 1];
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label={w(
          bi(
            'Rules: state, read, new state, write, L or R',
            'القواعد: الحالة، المقروء، الحالة الجديدة، المكتوب، L أو R',
          ),
        )}
        f={rules}
        testId="tm-rules"
        multiline
      />
      <TextField
        label={w(bi('Tape at the start, from cell 0', 'الشريط عند البداية من الخانة 0'))}
        f={word}
        testId="tm-word"
        className="max-w-xs"
      />
      {rules.value && r && last ? (
        <>
          <Verdict testId="tm-verdict" sure={r.verdict !== 'limit'} b={TM_SAYS[r.verdict]} />
          {r.verdict !== 'limit' && (
            <p className="text-sm" data-testid="tm-result">
              <Text
                b={bi('Moves: {n}. Tape at the end:', 'عدد الحركات: {n}. الشريط في النهاية:')}
                p={{ n: r.run.length - 1 }}
              />{' '}
              <Code s={tapeOf(last) || w(bi('empty', 'خالٍ'))} />
            </p>
          )}
          <StepPlayer key={JSON.stringify([rules.value, word.value])} count={r.run.length}>
            {(i) => {
              const c = r.run[i];
              const x = c.tape[c.head + c.off] ?? '_';
              const rule = rules.value!.find((t) => t[0] === c.s && t[1] === x);
              return (
                <>
                  <p className="text-sm" data-testid="tm-state">
                    <Text b={bi('State', 'الحالة')} /> <Code s={c.s} />
                    {' · '}
                    {rule ? (
                      <>
                        <Text b={bi('next rule', 'القاعدة التالية')} /> <Code s={rule.join(' ')} />
                      </>
                    ) : (
                      <Text
                        b={
                          HALTS.includes(c.s)
                            ? bi('the machine has halted', 'توقفت الآلة')
                            : bi('no rule applies', 'لا تنطبق أي قاعدة')
                        }
                      />
                    )}
                  </p>
                  <Tape c={c} />
                </>
              );
            }}
          </StepPlayer>
          <Drawing d={tmDrawing(rules.value)} />
          <Note>
            <Text
              b={bi(
                'An arrow `1/0R` reads `1`, writes `0` and moves right; “…” stands for further rules. A double circle marks `qa` and `qh`.',
                'يعني السهم `1/0R`: اقرأ `1` واكتب `0` وتحرك إلى اليمين. وتعني «…» قواعد أخرى. والدائرة المزدوجة للحالتين `qa` و`qh`.',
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
/** At most three rules on an arrow; all of them stand in the field above. */
const tmDrawing = (trans: Tm['trans']) => {
  const d = tmDiagram(machine(trans));
  const short = (s: string) => (s.split(',').length > 3 ? `${s.split(',').slice(0, 3).join(',')},…` : s);
  return { ...d, edges: d.edges.map(([p, q, s]): (typeof d.edges)[number] => [p, q, short(s)]) };
};
const TM_SAYS: Record<ReturnType<typeof runTm>['verdict'], Bi> = {
  accept: bi('Accepted: the machine halts in qa.', 'مقبولة: تتوقف الآلة في \u2066qa\u2069.'),
  reject: bi('Rejected: the machine halts in qr.', 'مرفوضة: تتوقف الآلة في \u2066qr\u2069.'),
  halt: bi(
    'The machine halts in qh; the result is on the tape.',
    'تتوقف الآلة في \u2066qh\u2069، والنتيجة على الشريط.',
  ),
  stuck: bi(
    'Not accepted: the machine stops because no rule applies.',
    'غير مقبولة: تتوقف الآلة لأنه لا تنطبق أي قاعدة.',
  ),
  limit: bi(
    `No decision after ${TM_LIMIT} moves: the machine may halt later or never. This is not a rejection.`,
    `لا حكم بعد ${TM_LIMIT} حركة: قد تتوقف الآلة لاحقًا وقد لا تتوقف أبدًا. وليس هذا رفضًا.`,
  ),
};

const EPS_NOTE = bi(
  'Write `ε` (or `e`, or `-`) for nothing read or nothing pushed. The run starts in `q0` with `Z` on the stack.',
  'اكتب `ε` (أو `e` أو `-`) إذا لم يُقرأ شيء أو لم يُدفع شيء. ويبدأ المسار في `q0` وعلى المكدس `Z`.',
);
const mirror = [
  'q0 a Z q0 AZ', 'q0 b Z q0 BZ', 'q0 a A q0 AA', 'q0 a B q0 AB', 'q0 b A q0 BA', 'q0 b B q0 BB',
  'q0 ε A q1 A', 'q0 ε B q1 B', 'q1 a A q1 ε', 'q1 b B q1 ε', 'q1 ε Z q2 Z',
].join('\n'); // prettier-ignore
export default [
  panel<{ id: string; w: string }>({
    id: 'dfa',
    title: bi('Deterministic automaton', 'الأوتوماتا الحتمي'),
    how: [
      bi('Choose a machine and type a word of `a` and `b`.', 'اختر آلة واكتب كلمة من `a` و`b`.'),
      bi(
        'Move the slider: each symbol moves the machine along one arrow. Only the last state decides.',
        'حرّك شريط التمرير: ينقل كل رمز الآلة على سهم واحد. والحالة الأخيرة وحدها هي التي تحسم.',
      ),
    ],
    exact: bi('The run follows the drawn arrows exactly.', 'يتبع المسار الأسهم المرسومة تمامًا.'),
    presets: [
      { title: bi('Ends in ab', 'تنتهي بـ \u2066ab\u2069'), start: { id: 'endsAb', w: 'abab' } },
      { title: bi('Even number of a', 'عدد زوجي من \u2066a\u2069'), start: { id: 'evenA', w: 'abba' } },
      { title: bi('Contains aa', 'تحوي \u2066aa\u2069'), start: { id: 'containsAa', w: 'abaab' } },
      {
        title: bi('Passes acceptance, ends outside', 'تمر بالقبول وتنتهي خارجه'),
        start: { id: 'lengthMod3', w: 'abba' },
      },
    ],
    View: AutomatonTool,
  }),
  panel<EditStart>({
    id: 'convert',
    title: bi('Edit and convert', 'التحرير والتحويل'),
    how: [
      bi(
        'Write the next states into the cells: `q0 q2` for two, nothing for none. The last column holds ε-moves.',
        'اكتب الحالات التالية في الخانات: `q0 q2` لحالتين، واترك الخانة فارغة إن لم توجد. وفي العمود الأخير حركات ε.',
      ),
      bi(
        'Run a word, then make the automaton deterministic, then as small as possible.',
        'مرّر كلمة، ثم حوّل الأوتوماتا إلى حتمي، ثم صغّره إلى أقل عدد من الحالات.',
      ),
      bi('Change one cell and see how many states the result needs.', 'غيّر خانة واحدة وانظر كم حالة تحتاج النتيجة.'),
    ],
    exact: bi(
      'Up to 8 states and 4 symbols; every reachable set of states is built, never more than 256. Every state needs a next state for every symbol, so a trap (such as ∅) is counted too.',
      'حتى 8 حالات و4 رموز؛ وتُنشأ كل مجموعات الحالات التي يمكن بلوغها، وهي 256 على الأكثر. ولكل حالة حالة تالية مع كل رمز، ولذلك تُعدّ المصيدة أيضًا (مثل ∅).',
    ),
    presets: [
      {
        title: bi('Second to last is a', 'قبل الأخير \u2066a\u2069'),
        start: { syms: 'ab', start: 0, accept: [2], rows: table('q0 q1|q0|;q2|q2|;||'), word: 'abab', view: 'run' },
      },
      {
        title: bi('With ε-moves', 'مع حركات ε'),
        start: { syms: 'ab', start: 0, accept: [2], rows: table('q0||q1;|q1|q2;q2||'), word: 'aabba', view: 'subsets' },
      },
      {
        title: bi('Two states too many', 'حالتان زائدتان'),
        start: {
          syms: 'ab',
          start: 0,
          accept: [2, 4],
          rows: table('q1|q3|;q2|q3|;q2|q2|;q4|q1|;q4|q4|'),
          word: 'aab',
          view: 'minimal',
        },
      },
      {
        title: bi('Many sets', 'مجموعات كثيرة'),
        start: {
          syms: 'ab',
          start: 0,
          accept: [3],
          rows: table('q0 q1|q0|;q2|q2|;q3|q3|;||'),
          word: 'babb',
          view: 'subsets',
        },
      },
    ],
    View: Edit,
  }),
  panel<PdaStart>({
    id: 'pushdown',
    title: bi('Pushdown automaton', 'أوتوماتا المكدس'),
    how: [
      bi(
        'One rule per line: `q0 a Z q0 AZ` means: in `q0`, read `a`, take `Z` from the stack, push `AZ` (`A` on top), go to `q0`.',
        'قاعدة في كل سطر: تعني `q0 a Z q0 AZ`: في `q0` اقرأ `a` وأزل `Z` من المكدس وادفع `AZ` (`A` في القمة) وانتقل إلى `q0`.',
      ),
      EPS_NOTE,
      bi('Add one symbol to the word and see where the run ends.', 'أضف رمزًا إلى الكلمة وانظر أين ينتهي المسار.'),
    ],
    exact: bi(
      `All runs are searched. The search stops after ${PDA_LIMIT.configurations} configurations or at a stack of ${PDA_LIMIT.stack} symbols and then gives no verdict.`,
      `يُبحث في كل المسارات. ويتوقف البحث بعد ${PDA_LIMIT.configurations} هيئة أو عند مكدس من ${PDA_LIMIT.stack} رمز، ولا يعطي عندئذ حكمًا.`,
    ),
    presets: [
      {
        title: bi('As many b as a', 'عدد b يساوي عدد a'),
        start: { rules: pdaText(PDAS.P1.trans), accept: 'q2', word: 'aabb' },
      },
      {
        title: bi('Nested pairs', 'أزواج متداخلة'),
        start: { rules: pdaText(PDAS.P4.trans), accept: 'q0', word: 'aababb' },
      },
      {
        title: bi('Mirror image, guessing the middle', 'صورة معكوسة مع تخمين الوسط'),
        start: { rules: mirror, accept: 'q2', word: 'abba' },
      },
      {
        title: bi('The stack grows for ever', 'مكدس ينمو بلا نهاية'),
        start: { rules: 'q0 ε Z q0 ZZ', accept: 'q1', word: 'a' },
      },
    ],
    View: Pushdown,
  }),
  panel<TmStart>({
    id: 'turing',
    title: bi('Turing machine', 'آلة تورنغ'),
    how: [
      bi(
        'One rule per line: `q0 1 q1 0 R` means: in `q0`, read `1`, write `0`, move right, go to `q1`. The blank is `_`.',
        'قاعدة في كل سطر: تعني `q0 1 q1 0 R`: في `q0` اقرأ `1` واكتب `0` وتحرك إلى اليمين وانتقل إلى `q1`. والفراغ هو `_`.',
      ),
      bi(
        'The run starts in `q0` at cell 0. `qa` accepts, `qr` rejects, `qh` halts with a result.',
        'يبدأ المسار في `q0` عند الخانة 0. وتعني `qa` القبول و`qr` الرفض و`qh` التوقف مع نتيجة.',
      ),
      bi(
        'Change one rule and find out whether the machine still halts.',
        'غيّر قاعدة واحدة وانظر هل لا تزال الآلة تتوقف.',
      ),
    ],
    exact: bi(
      `The run stops after ${TM_LIMIT} moves. Whether a machine would halt later cannot be decided in general.`,
      `يتوقف التشغيل بعد ${TM_LIMIT} حركة. ولا توجد طريقة عامة تقرر هل كانت الآلة ستتوقف لاحقًا.`,
    ),
    presets: [
      {
        title: bi('Add 1 to a binary number', 'إضافة 1 إلى عدد ثنائي'),
        start: { rules: tmText(TMS.T1.trans), word: '1011' },
      },
      { title: bi('Even number of ones', 'عدد زوجي من الآحاد'), start: { rules: tmText(TMS.T6.trans), word: '10110' } },
      {
        title: bi('Join two groups of ones', 'ضم مجموعتين من الآحاد'),
        start: { rules: tmText(TMS.T3.trans), word: '110111' },
      },
      {
        title: bi('Never halts', 'لا تتوقف أبدًا'),
        start: { rules: 'q0 0 q0 0 R\nq0 _ q0 _ R\nq0 1 qa 1 R', word: '000' },
      },
    ],
    View: Turing,
  }),
];
