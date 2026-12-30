// B15: patterns against words and texts with an own linear matcher, and the automaton behind a small pattern.
import { useMemo } from 'react';
import { dfaAsNfa, MAX_NFA } from '../../../labs/automata.ts';
import { bad, ok, say, type Reader } from '../../../labs/read.ts';
import {
  automatonOf,
  findAll,
  LIMITS,
  matchWord,
  MAX_CLASSES,
  MAX_SETS,
  patternReader,
  smallest,
} from '../../../labs/regex.ts';
import { bi, DataTable, FixInput, Note, panel, Result, Text, TextField, useBi, useField } from '../kit.tsx';
import { AutomatonView } from '../cs2.tsx';

/** Rows in the list of matches; the text marks all of them. */
const LISTED = 100;
const WORDS = { count: 10, length: 40 };
/** One word per line; ε stands for the empty word, blank lines do not count. */
const wordsReader: Reader<string[]> = (text) => {
  const ls = text.split('\n').filter((l) => l !== '');
  if (!ls.length) return bad('labs.err.empty');
  if (ls.length > WORDS.count || ls.some((l) => [...l].length > WORDS.length))
    return say(
      `Enter at most ${WORDS.count} words of at most ${WORDS.length} characters.`,
      `أدخل ${WORDS.count} كلمات على الأكثر، ولا يزيد طول الكلمة على ${WORDS.length} رمزًا.`,
    );
  return ok(ls.map((l) => (l === 'ε' ? '' : l)));
};
const textReader: Reader<string> = (text) =>
  [...text].length > LIMITS.text ? bad('labs.err.long', { n: LIMITS.text }) : ok(text);

const SYNTAX: [code: string, b: ReturnType<typeof bi>][] = [
  ['ab', bi('a, then b', 'a ثم b')],
  ['a|b', bi('a or b', 'a أو b')],
  ['a*   a+   a?', bi('any number of a, at least one, at most one', 'أي عدد من a، واحدة على الأقل، واحدة على الأكثر')],
  [
    'a{3}   a{2,}   a{2,5}',
    bi('exactly 3, at least 2, from 2 to 5 times', '3 مرات بالضبط، مرتان على الأقل، من 2 إلى 5 مرات'),
  ],
  ['(ab)*', bi('brackets: the repetition belongs to the whole group', 'الأقواس: يخص التكرار المجموعة كلها')],
  ['.', bi('any character except a line break', 'أي رمز ما عدا فاصل الأسطر')],
  ['[a-f0-9]   [^a-f]', bi('one character of the class, or one outside it', 'رمز واحد من الصنف، أو رمز من خارجه')],
  [
    '\\d   \\w   \\s',
    bi(
      'a digit 0–9; a Latin letter, digit or _; a space, tab or line break. The opposite: `\\D`, `\\W`, `\\S`',
      'رقم من 0 إلى 9؛ حرف لاتيني أو رقم أو _؛ مسافة أو جدولة أو فاصل أسطر. وعكسها: `\\D` و`\\W` و`\\S`',
    ),
  ],
  ['^   $', bi('the start and the end of the text', 'بداية النص ونهايته')],
  ['\\*   \\.   \\\\', bi('the sign itself', 'الرمز نفسه')],
];
const DIFFERENT = [
  bi(
    'A match is as long as possible: `a|ab` finds `ab`. Most programming languages take the first alternative that fits and find `a`.',
    'التطابق هو الأطول الممكن: يجد `a|ab` الجزء `ab`. أما معظم لغات البرمجة فتأخذ أول خيار يصلح وتجد `a`.',
  ),
  bi(
    'There are no back-references (`\\1`) and no look-ahead (`(?=…)`): the first are not regular, and both are left out here.',
    'لا توجد إحالات إلى ما سبق (`\\1`) ولا نظر إلى الأمام (`(?=…)`): الأولى ليست منتظمة، وكلتاهما متروكة هنا.',
  ),
  bi(
    'Two repetitions in a row are refused. Elsewhere `a+?` takes as few characters as possible and `a++` gives none of them back.',
    'يُرفض تكراران متتاليان. وفي غير هذا المكان يأخذ `a+?` أقل عدد ممكن من الرموز، ولا يعيد `a++` شيئًا مما أخذه.',
  ),
  bi(
    'Upper and lower case are different, and `^` and `$` mean the whole text, not each line.',
    'يُفرَّق بين الحروف الكبيرة والصغيرة، ويخص `^` و`$` النص كله لا كل سطر.',
  ),
  bi(
    'For a given pattern the work for one word grows in proportion to its length. Matchers that try one way after another can need exponential time for `(a*)*b`.',
    'يتناسب العمل لكلمة واحدة مع طولها ما دام النمط نفسه. أما الأدوات التي تجرّب طريقًا بعد آخر فقد تحتاج إلى زمن أسّي مع `(a*)*b`.',
  ),
];
function Help() {
  const w = useBi();
  return (
    <details>
      <summary className="focus-ring w-fit cursor-pointer rounded text-sm font-medium" data-testid="regex-help">
        {w(bi('Syntax and differences from programming languages', 'الصيغة والفرق عن لغات البرمجة'))}
      </summary>
      <div className="mt-2 flex flex-col gap-3">
        <DataTable
          label={w(bi('Syntax', 'الصيغة'))}
          ltr={false}
          head={[w(bi('Pattern', 'النمط')), w(bi('Meaning', 'المعنى'))]}
          rows={SYNTAX.map(([c, b]) => [
            <code key="c" dir="ltr" className="whitespace-pre">
              {c}
            </code>,
            <Text key="b" b={b} />,
          ])}
        />
        <ul className="flex max-w-prose list-disc flex-col gap-1 ps-5 text-sm">
          {DIFFERENT.map((b, i) => (
            <li key={i}>
              <Text b={b} />
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

interface MatchStart {
  pattern: string;
  words: string;
  text: string;
}
function MatchView({ start }: { start: MatchStart }) {
  const w = useBi();
  const p = useField(start.pattern, patternReader);
  const words = useField(start.words, wordsReader);
  const text = useField(start.text, textReader);
  const whole = useMemo(
    () => (p.value && words.value ? words.value.map((x) => matchWord(p.value!.program, x)) : null),
    [p.value, words.value],
  );
  const found = useMemo(
    () => (p.value && text.value !== null ? findAll(p.value.program, text.value) : null),
    [p.value, text.value],
  );
  const chars = [...(text.value ?? '')];
  const pieces: { s: string; hit?: number }[] = [];
  let at = 0;
  found?.hits.forEach((h, k) => {
    if (h.from > at) pieces.push({ s: chars.slice(at, h.from).join('') });
    pieces.push({ s: chars.slice(h.from, h.to).join(''), hit: k + 1 });
    at = h.to;
  });
  if (at < chars.length) pieces.push({ s: chars.slice(at).join('') });
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Pattern', 'النمط'))} f={p} testId="regex" />
      <Help />
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">{w(bi('Whole words', 'كلمات كاملة'))}</h2>
        <TextField
          label={w(bi('One word per line; ε is the empty word', 'كلمة في كل سطر، وتعني ε الكلمة الخالية'))}
          f={words}
          testId="regex-words"
          multiline
        />
        {p.value && whole && words.value ? (
          <>
            <DataTable
              label={w(bi('Whole words', 'كلمات كاملة'))}
              testId="regex-table"
              ltr={false}
              head={[
                w(bi('Word', 'الكلمة')),
                w(bi('Does the pattern describe it?', 'هل يصفها النمط؟')),
                { title: w(bi('Steps', 'الخطوات')), num: true },
              ]}
              rows={words.value.map((x, i) => [
                <bdi key="w" className="whitespace-pre font-mono">
                  {x || 'ε'}
                </bdi>,
                whole[i].accepted ? w(bi('✓ yes', '✓ نعم')) : w(bi('✗ no', '✗ لا')),
                whole[i].visits,
              ])}
            />
            <Note testId="regex-steps">
              <Text
                b={bi(
                  'A step enters one state of the automaton, which has {n} states here. For a word of length $n$ there are at most {n} · ($n$ + 1) steps.',
                  'الخطوة دخول حالة واحدة من الأوتوماتا، وعدد حالاته هنا {n}. ولا يزيد عدد الخطوات لكلمة طولها $n$ على \u2066{n} · ($n$ + 1)\u2069.',
                )}
                p={{ n: p.value.program.nodes.length }}
              />
            </Note>
          </>
        ) : (
          <FixInput />
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">{w(bi('Search in a text', 'بحث في نص'))}</h2>
        <TextField label={w(bi('Text', 'النص'))} f={text} testId="regex-text" multiline dir="auto" />
        {p.value && found ? (
          <>
            <Result
              label={w(bi('Matches: {n}', 'عدد التطابقات: {n}'), { n: found.hits.length })}
              kind="exact"
              testId="regex-found"
            >
              <p
                dir="auto"
                className="max-w-full whitespace-pre-wrap break-words rounded bg-muted/50 p-2 font-mono text-sm"
              >
                {pieces.map((x, i) =>
                  x.hit ? (
                    <mark key={i} className="rounded border-b-2 border-accent bg-accent/20 text-ink">
                      {x.s}
                      <sub className="select-none text-[10px] text-sub">{x.hit}</sub>
                    </mark>
                  ) : (
                    <span key={i}>{x.s}</span>
                  ),
                )}
              </p>
            </Result>
            {found.stoppedAt !== null && (
              <p className="text-sm text-warning" data-testid="regex-stopped">
                <Text
                  b={bi(
                    'The search stopped at its limit of {m} steps; the text from position {p} on was not searched to the end.',
                    'توقف البحث عند حده، وهو {m} خطوة، ولم يُبحث في النص حتى نهايته بدءًا من الموضع {p}.',
                  )}
                  p={{ m: LIMITS.visits, p: found.stoppedAt }}
                />
              </p>
            )}
            {found.hits.length > 0 && (
              <div
                className="max-h-72 overflow-y-auto"
                tabIndex={0}
                role="region"
                aria-label={w(bi('List of matches', 'قائمة التطابقات'))}
              >
                <DataTable
                  label={w(bi('List of matches', 'قائمة التطابقات'))}
                  testId="regex-hits"
                  ltr={false}
                  head={[
                    { title: w(bi('No.', 'الرقم')), num: true },
                    { title: w(bi('Begins at', 'يبدأ عند')), num: true },
                    { title: w(bi('Length', 'الطول')), num: true },
                    w(bi('Text', 'النص')),
                  ]}
                  rows={found.hits.slice(0, LISTED).map((h, k) => [
                    k + 1,
                    h.from,
                    h.to - h.from,
                    <bdi key="t" className="whitespace-pre-wrap font-mono">
                      {chars.slice(h.from, h.to).join('')}
                    </bdi>,
                  ])}
                />
              </div>
            )}
            {found.hits.length > LISTED && (
              <Note testId="regex-listed">
                <Text
                  b={bi(
                    'The list shows the first {n} matches; all of them are marked in the text.',
                    'تعرض القائمة أول {n} تطابق، أما النص ففيه كل التطابقات معلَّمة.',
                  )}
                  p={{ n: LISTED }}
                />
              </Note>
            )}
          </>
        ) : (
          <FixInput />
        )}
      </section>
    </div>
  );
}

function AutomatonPanel({ start }: { start: string }) {
  const w = useBi();
  const p = useField(start, patternReader);
  const r = useMemo(() => {
    if (!p.value) return null;
    const a = automatonOf(p.value.program);
    if (!a.ok) return a;
    return { ...a, min: smallest(a.nfa, a.kinds) };
  }, [p.value]);
  const WHY = {
    states: bi(
      'This pattern needs {n} states; the drawing is limited to {m}. It can still be used in “Match”.',
      'يحتاج هذا النمط إلى {n} حالة، والحد هنا {m}. ولا يزال صالحًا في عرض «المطابقة».',
    ),
    classes: bi(
      'This pattern tells {n} kinds of characters apart; the table is limited to {c}.',
      'يفرّق هذا النمط بين {n} من أصناف الرموز، وحد الجدول {c}.',
    ),
    edge: bi(
      'An automaton always reads the whole word, so leave out `^` and `$` here.',
      'يقرأ الأوتوماتا الكلمة كلها دائمًا، فاحذف `^` و`$` هنا.',
    ),
  };
  return (
    <div className="flex flex-col gap-4">
      <TextField label={w(bi('Pattern', 'النمط'))} f={p} testId="regex" />
      <Help />
      {!r ? (
        <FixInput />
      ) : !r.ok ? (
        <p className="text-sm text-warning" role="status" data-testid="regex-too-big">
          <Text b={WHY[r.why]} p={{ n: r.n, m: MAX_NFA, c: MAX_CLASSES }} />
        </p>
      ) : (
        <>
          <Result
            label={w(
              bi(
                'Nondeterministic automaton with ε-moves: {n} states',
                'أوتوماتا غير حتمي مع حركات ε، وعدد حالاته {n}',
              ),
              {
                n: r.nfa.n,
              },
            )}
            kind="exact"
            testId="regex-nfa"
          >
            <AutomatonView
              a={r.nfa}
              testId="nfa-table"
              label={w(bi('Nondeterministic automaton', 'أوتوماتا غير حتمي'))}
            />
          </Result>
          {r.min ? (
            <Result
              label={w(
                bi(
                  'Smallest deterministic automaton: {n} states (subset construction: {k})',
                  'أصغر أوتوماتا حتمي، وعدد حالاته {n} (وبعد إنشاء المجموعات الجزئية {k})',
                ),
                { n: r.min.dfa.delta.length, k: r.min.sets },
              )}
              kind="exact"
              testId="regex-dfa"
            >
              <AutomatonView
                a={dfaAsNfa(r.min.dfa)}
                testId="min-table"
                label={w(bi('Smallest deterministic automaton', 'أصغر أوتوماتا حتمي'))}
              />
            </Result>
          ) : (
            <p className="text-sm text-warning" role="status" data-testid="regex-many-sets">
              <Text
                b={bi(
                  'The subset construction stopped at its limit of {k} sets, so the deterministic automaton is not shown.',
                  'توقف إنشاء المجموعات الجزئية عند حده، وهو {k} مجموعة، ولذلك لا يظهر الأوتوماتا الحتمي.',
                )}
                p={{ k: MAX_SETS }}
              />
            </p>
          )}
          <Note>
            <Text
              b={bi(
                'A word with any character that has no column is rejected. `Σ` stands for every character.',
                'تُرفض كل كلمة فيها رمز ليس له عمود. ويعني `Σ` كل الرموز.',
              )}
            />
          </Note>
        </>
      )}
    </div>
  );
}

export default [
  panel<MatchStart>({
    id: 'match',
    title: bi('Match', 'المطابقة'),
    how: [
      bi(
        'Write a pattern and see which words it describes from beginning to end.',
        'اكتب نمطًا وانظر أي الكلمات يصفها من أولها إلى آخرها.',
      ),
      bi(
        'Below, the same pattern searches a text from its beginning: each match starts as early as possible and is then as long as possible.',
        'وفي الأسفل يبحث النمط نفسه في نص من أوله: يبدأ كل تطابق في أبكر موضع ممكن، ثم يكون الأطول الممكن.',
      ),
      bi('Find a pattern that accepts all your words but no other.', 'ابحث عن نمط يقبل كل كلماتك ولا يقبل غيرها.'),
    ],
    exact: bi(
      'The answers are exact. Positions count characters from 0; an accent or vowel mark typed separately is a character of its own. Empty matches in a text are not listed. The browser’s own matcher is not used.',
      'الإجابات تامة. تُعدّ المواضع بالرموز بدءًا من 0، وكل حركة تشكيل رمز مستقل. ولا تُذكر التطابقات الخالية في النص. ولا يُستعمل محرك المتصفح.',
    ),
    presets: [
      {
        title: bi('Ends in ab', 'تنتهي بـ \u2066ab\u2069'),
        start: { pattern: '(a|b)*ab', words: 'ab\nbbab\naba\nε', text: 'aab ba abab' },
      },
      {
        title: bi('Dates', 'تواريخ'),
        start: {
          pattern: '\\d{4}-\\d{2}-\\d{2}',
          words: '2031-04-09\n2031-4-9\n31-04-2031',
          text: 'Open from 2031-04-09 to 2031-05-30, closed on 2031-05-01.',
        },
      },
      {
        title: bi('Whole numbers', 'أعداد صحيحة'),
        start: { pattern: '[+-]?\\d+', words: '-17\n+4\n4-2\n3.5', text: 'x = -17, y = 4 and z = +250' },
      },
      {
        title: bi('Very slow in many tools', 'بطيء جدًا في أدوات كثيرة'),
        start: { pattern: '(a*)*b', words: `${'a'.repeat(30)}\n${'a'.repeat(30)}b`, text: `${'a'.repeat(60)}!` },
      },
    ],
    View: MatchView,
  }),
  panel<string>({
    id: 'automaton',
    title: bi('Automaton', 'الأوتوماتا'),
    how: [
      bi(
        'Every pattern becomes an automaton with ε-moves, piece by piece (Thompson’s construction).',
        'يتحول كل نمط إلى أوتوماتا مع حركات ε، جزءًا بعد جزء (إنشاء تومسون).',
      ),
      bi(
        'Compare it with the smallest deterministic automaton of the same language.',
        'قارنه بأصغر أوتوماتا حتمي للغة نفسها.',
      ),
      bi(
        'Two patterns describe the same words exactly when their smallest automata agree.',
        'يصف نمطان الكلمات نفسها إذا وفقط إذا تطابق أصغر أوتوماتا لكل منهما.',
      ),
    ],
    exact: bi(
      `Small patterns only: at most ${MAX_NFA} states and ${MAX_CLASSES} kinds of characters. The subset construction stops at ${MAX_SETS} sets. Characters that are never told apart share a column.`,
      `للأنماط الصغيرة فقط: ${MAX_NFA} حالة و${MAX_CLASSES} أصناف من الرموز على الأكثر. ويتوقف إنشاء المجموعات الجزئية عند ${MAX_SETS} مجموعة. والرموز التي لا يُفرَّق بينها تشترك في عمود.`,
    ),
    presets: [
      { title: bi('Ends in ab', 'تنتهي بـ \u2066ab\u2069'), start: '(a|b)*ab' },
      { title: bi('Even number of a', 'عدد زوجي من \u2066a\u2069'), start: '(b*ab*a)*b*' },
      { title: bi('Classes of characters', 'أصناف الرموز'), start: '[+-]?\\d+' },
      { title: bi('Two or three', 'مرتان أو ثلاث'), start: '(ab){2,3}' },
    ],
    View: AutomatonPanel,
  }),
];
