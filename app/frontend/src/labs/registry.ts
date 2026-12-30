// Algevia 4.0 Release W (B01–B15, E01–E12, D-86): every laboratory and tool, with what it is for and where it belongs.
// The code of an entry is src/ui/labs/items/<id>.tsx, loaded when it is opened. Identifiers are permanent addresses
// (#/labs?l=<id>, #/tools?l=<id>).
import type { Bi } from '../learn/types.ts';

export type LabKind = 'lab' | 'tool';
export interface LabEntry {
  id: string;
  /** requirement of docs/ALGEVIA_4_REQUIREMENTS.md, or the decision an older one comes from */
  req: string;
  kind: LabKind;
  area: 'math' | 'cs';
  title: Bi;
  /** what the learner finds out here, one sentence */
  goal: Bi;
  lessons: string[];
  categories: string[];
  related: string[];
  /** the view that belongs to a lesson or a category, when it is not the first one */
  at: Record<string, string>;
  /** the page of the menu it has for itself; the others open on the pages of the laboratories and the tools */
  page?: 'viz';
}

const e = (
  req: string,
  id: string,
  area: 'math' | 'cs',
  title: [en: string, ar: string],
  goal: [en: string, ar: string],
  lessons: string,
  categories: string,
  related = '',
): LabEntry => {
  const at: Record<string, string> = {};
  // "eigenvalues@plane": the lesson opens this view
  const read = (list: string, start = '') =>
    list
      .split(' ')
      .filter(Boolean)
      .map((x) => {
        const [name, view] = x.split('@') as [string, string?];
        if (view) at[start + name] = view;
        return start + name;
      });
  return {
    id,
    req,
    kind: req[0] === 'E' ? 'tool' : 'lab',
    area,
    title: { en: title[0], ar: title[1] },
    goal: { en: goal[0], ar: goal[1] },
    lessons: read(lessons, 'les-'),
    categories: read(categories),
    related: read(related),
    at,
  };
};

export const LABS: LabEntry[] = [
  {
    ...e(
      'D-67',
      'functions',
      'math',
      ['Graphing & Visualisation', 'الرسوم البيانية والتمثيل'],
      [
        'Draw up to three functions, change their parameters and read roots, intersections and domains.',
        'ارسم حتى ثلاث دوال، وغيّر معاملاتها، واقرأ جذورها ونقاط تقاطعها ومجالاتها.',
      ],
      'linear-equation linear-equation-fractions linear-equation-brackets quadratic-equation exponents-logarithms trigonometry sequences-series complexity',
      'C04 C05 C06 C21 C25 C26 C29',
      'calculus numerical-methods',
    ),
    page: 'viz',
  },
  e(
    'B01',
    'linear-algebra',
    'math',
    ['Linear algebra', 'الجبر الخطي'],
    [
      'Follow every row operation of an elimination and see what a matrix does to the plane.',
      'تابع كل عملية صفية في الحذف، وانظر ماذا تفعل المصفوفة بالمستوى.',
    ],
    'gaussian-elimination gauss-jordan linear-system cramer@determinant det-2x2@determinant det-3x3@determinant eigenvalues@plane vector-triple-product@space rank-basis-orthogonality@space',
    'C08 C07 C03 C02@determinant C01-A@determinant C01-B@determinant C19@plane C11@space C36@space',
    'matrix-calculator',
  ),
  e(
    'B02',
    'calculus',
    'math',
    ['Calculus', 'التفاضل والتكامل'],
    [
      'Move a point, a step or a limit and watch the tangent, the sum and the polynomial follow.',
      'حرّك نقطة أو خطوة أو حدًا، وراقب كيف يتبعها المماس والمجموع وكثيرة الحدود.',
    ],
    'derivative integral@integral trigonometry gradient-descent',
    'C27 C28@integral C29',
    'functions numerical-integration numerical-methods',
  ),
  e(
    'B03',
    'statistics',
    'math',
    ['Statistics', 'الإحصاء'],
    [
      'Change one value and see which measures move; draw samples and see how far their means spread.',
      'غيّر قيمة واحدة وانظر أي المقاييس يتحرك، واسحب عينات وانظر كم تتباعد متوسطاتها.',
    ],
    'descriptive-statistics correlation-regression@regression regression-models@regression sampling-methods@sampling sampling-distribution@sampling confidence-intervals@sampling',
    'C24',
    'statistics-calculator probability',
  ),
  e(
    'B04',
    'probability',
    'math',
    ['Probability', 'الاحتمالات'],
    [
      'Compare exact probabilities with what a simulation gives, and see how evidence changes a probability.',
      'قارن الاحتمالات التامة بنتائج المحاكاة، وانظر كيف يغيّر الدليل الاحتمال.',
    ],
    'probability combinatorics hypothesis-testing@distributions interpreting-results@bayes classification-metrics@bayes',
    'C23 C18',
    'statistics',
  ),
  e(
    'B05',
    'algorithms',
    'cs',
    ['Algorithms step by step', 'الخوارزميات خطوة بخطوة'],
    [
      'Watch sorting, searching and graph algorithms work on your own input and count their steps.',
      'شاهد خوارزميات الفرز والبحث والمخططات تعمل على مدخلاتك، وعُدّ خطواتها.',
    ],
    'sorting-searching graph-algorithms@graph graph-theory@graph complexity state-space-search@graph heuristic-search@graph',
    'CS04 CS20@graph CS11 C35@graph',
    'data-structures complexity-analyzer',
  ),
  e(
    'B06',
    'data-structures',
    'cs',
    ['Data structures', 'هياكل البيانات'],
    [
      'Insert and remove values and see the rule each structure keeps after every operation.',
      'أدخل القيم واحذفها، وانظر القاعدة التي تحافظ عليها كل بنية بعد كل عملية.',
    ],
    'data-structures indexing@avl',
    'CS05',
    'algorithms',
  ),
  e(
    'B07',
    'database-design',
    'cs',
    ['Database design', 'تصميم قواعد البيانات'],
    [
      'Give functional dependencies and see closures, keys, the normal form and a decomposition that loses nothing.',
      'اكتب الاعتماديات الوظيفية وانظر الانغلاقات والمفاتيح والصيغة المعيارية وتفكيكًا لا يفقد شيئًا.',
    ],
    'functional-dependencies normalisation@decomposition er-model@er',
    'CS12 CS17 CS18',
    'sql',
  ),
  e(
    'B08',
    'sql',
    'cs',
    ['SQL practice', 'التدريب على SQL'],
    [
      'Write your own queries on small made-up databases and see how the database answers them.',
      'اكتب استعلاماتك على قواعد بيانات صغيرة مصطنعة، وانظر كيف تجيب عنها قاعدة البيانات.',
    ],
    'sql-select sql-writing-queries sql-advanced sql-recursive sql-analytics-patterns query-tuning',
    'CS03 CS10 CS19',
    'database-design',
  ),
  e(
    'B09',
    'digital-logic',
    'cs',
    ['Digital logic', 'المنطق الرقمي'],
    [
      'Build a circuit from an expression, simplify it on a Karnaugh map and add numbers with gates.',
      'ابنِ دائرة من تعبير، وبسّطه بمخطط كارنوف، واجمع الأعداد بالبوابات.',
    ],
    'logic-circuits boolean-algebra@karnaugh binary-arithmetic@adders',
    'CS02 C33@karnaugh CS01@adders',
    'boolean-expressions truth-table',
  ),
  e(
    'B10',
    'operating-systems',
    'cs',
    ['Operating systems', 'أنظمة التشغيل'],
    [
      'Schedule processes, replace pages and check whether a state is safe, one decision at a time.',
      'جدول العمليات، واستبدل الصفحات، وافحص هل الحالة آمنة، قرارًا بعد قرار.',
    ],
    'cpu-scheduling memory-management@page-replacement synchronisation-deadlock@bankers processes-threads',
    'CS06 CS13 CS21 CS22',
  ),
  e(
    'B11',
    'networks',
    'cs',
    ['Networks', 'الشبكات'],
    [
      'Protect a message with a checksum, damage it, and follow a packet through routing tables.',
      'احمِ رسالة بمجموع اختباري، ثم أفسدها، وتابع حزمة عبر جداول التوجيه.',
    ],
    'error-detection routing@routing network-protocols@tcp subnetting@forwarding',
    'CS07 CS15 CS23 CS24',
    'subnet-calculator',
  ),
  e(
    'B12',
    'optimization',
    'math',
    ['Optimisation', 'الأمثلية'],
    [
      'See why a linear programme has its best value in a corner, and how a step size decides about descent.',
      'انظر لماذا تقع القيمة المثلى للبرنامج الخطي في رأس من رؤوس منطقته، وكيف يحسم حجم الخطوة مصير الانحدار.',
    ],
    'linear-programming gradient-descent@descent',
    'C30',
    'numerical-methods',
  ),
  e(
    'B13',
    'automata',
    'cs',
    ['Automata', 'الأوتوماتا'],
    [
      'Edit an automaton, run words through it, make it deterministic and as small as possible.',
      'حرّر أوتوماتا، ومرّر فيه كلمات، واجعله حتميًا وبأقل عدد من الحالات.',
    ],
    'finite-automata formal-languages pushdown-turing@pushdown',
    'CS08 CS25 CS26',
    'regular-expressions',
  ),
  e(
    'B14',
    'numerical-methods',
    'math',
    ['Numerical methods', 'الطرق العددية'],
    [
      'Compare how fast methods approach a zero, and when they fail.',
      'قارن سرعة اقتراب الطرق من صفر الدالة، ومتى تفشل.',
    ],
    'numerical-methods gauss-seidel@gauss-seidel derivative',
    'C31 C12@gauss-seidel',
    'numerical-integration calculus',
  ),
  e(
    'B15',
    'regular-expressions',
    'cs',
    ['Regular expressions', 'التعابير النمطية'],
    [
      'Write a pattern, see which words it accepts and which automaton stands behind it.',
      'اكتب نمطًا، وانظر أي الكلمات يقبلها وأي أوتوماتا يقف وراءه.',
    ],
    'formal-languages finite-automata@automaton',
    'CS26 CS08@automaton',
    'automata',
  ),
  e(
    'E01',
    'scientific-calculator',
    'math',
    ['Scientific calculator', 'الآلة الحاسبة العلمية'],
    [
      'Calculate exactly with fractions, roots and complex numbers; decimals are marked as rounded.',
      'احسب بدقة تامة بالكسور والجذور والأعداد المركبة، والأعداد العشرية المقرّبة معلَّمة.',
    ],
    'linear-equation-fractions complex-numbers exponents-logarithms trigonometry',
    'C05 C22 C25 C29',
    'number-converter',
  ),
  e(
    'E02',
    'matrix-calculator',
    'math',
    ['Matrix calculator', 'حاسبة المصفوفات'],
    [
      'Add, multiply and invert matrices of fractions, with exact results.',
      'اجمع مصفوفات الكسور واضربها واحسب معكوسها بنتائج تامة.',
    ],
    'matrix-notation matrix-equality matrix-equation cofactor-matrix@one matrix-polynomial det-3x3@one',
    'C09 C10@one C13 C14',
    'linear-algebra',
  ),
  e(
    'E03',
    'number-converter',
    'cs',
    ['Number-system converter', 'محوّل أنظمة العدّ'],
    [
      'Convert whole numbers and fractions between bases 2 to 36 and see each division.',
      'حوّل الأعداد الصحيحة والكسور بين الأساسات من 2 إلى 36، وانظر كل قسمة.',
    ],
    'number-bases binary-arithmetic@twos-complement',
    'C15 CS01',
    'text-encoding',
  ),
  e(
    'E04',
    'statistics-calculator',
    'math',
    ['Statistics calculator', 'حاسبة الإحصاء'],
    [
      'Get the measures of your own data as exact fractions, each with its formula.',
      'احصل على مقاييس بياناتك كسورًا تامة، ومع كل مقياس قانونه.',
    ],
    'descriptive-statistics exploratory-analysis chart-communication@frequencies',
    'C24',
    'statistics',
  ),
  e(
    'E05',
    'subnet-calculator',
    'cs',
    ['Subnet calculator', 'حاسبة الشبكات الفرعية'],
    [
      'Split an IPv4 network by host counts and read the parts of an IPv6 prefix.',
      'قسّم شبكة IPv4 بحسب أعداد الأجهزة، واقرأ أجزاء بادئة IPv6.',
    ],
    'subnetting routing',
    'CS07 CS23',
    'networks',
  ),
  e(
    'E06',
    'boolean-expressions',
    'cs',
    ['Boolean expressions', 'التعابير البوليانية'],
    [
      'Simplify an expression, write its normal forms and test whether two expressions are equal.',
      'بسّط تعبيرًا، واكتب صيغه القياسية، واختبر هل التعبيران متكافئان.',
    ],
    'boolean-algebra propositional-logic@equivalence logic-circuits@normal-forms',
    'C33 C32@equivalence CS02',
    'truth-table digital-logic',
  ),
  e(
    'E07',
    'truth-table',
    'cs',
    ['Truth-table generator', 'مولّد جداول الصواب'],
    [
      'See an expression for every combination of its variables and take the table with you.',
      'انظر قيمة التعبير عند كل تركيبة من متغيراته، وانسخ الجدول.',
    ],
    'propositional-logic boolean-algebra',
    'C32 C33 CS02',
    'boolean-expressions digital-logic',
  ),
  e(
    'E08',
    'set-operations',
    'math',
    ['Set operations', 'عمليات المجموعات'],
    [
      'Combine up to three sets and see the result as a list and as a region of a Venn diagram.',
      'اجمع بين مجموعات حتى ثلاث، وانظر النتيجة قائمةً ومنطقةً في مخطط فن.',
    ],
    'set-operations inclusion-exclusion',
    'C34 C20',
    'boolean-expressions',
  ),
  e(
    'E09',
    'text-encoding',
    'cs',
    ['Text encodings', 'ترميز النصوص'],
    [
      'See how text becomes bytes, Base64, hexadecimal and percent-encoding, and why this is not encryption.',
      'انظر كيف يتحول النص إلى بايتات، وكيف يُكتب بترميز Base64 وبالنظام الست عشري وبترميز النسبة المئوية، ولماذا ليس هذا تشفيرًا.',
    ],
    'number-bases applied-cryptography network-protocols',
    'C15 CS24',
    'number-converter',
  ),
  e(
    'E10',
    'latex-editor',
    'math',
    ['LaTeX equation editor', 'محرر معادلات LaTeX'],
    ['Write a formula, see it typeset at once and copy its source.', 'اكتب معادلة، وانظرها منسقة فورًا، وانسخ نصها.'],
    'matrix-notation integral research-ethics-writing',
    '',
    'scientific-calculator',
  ),
  e(
    'E11',
    'numerical-integration',
    'math',
    ['Numerical integration', 'التكامل العددي'],
    [
      'Approximate an area with rectangles, trapezia and parabolas and compare their errors.',
      'قرّب مساحة بالمستطيلات وأشباه المنحرف والقطوع المكافئة، وقارن أخطاءها.',
    ],
    'integral numerical-methods',
    'C28 C31',
    'calculus numerical-methods',
  ),
  e(
    'E12',
    'complexity-analyzer',
    'cs',
    ['Complexity analyser', 'محلّل التعقيد'],
    [
      'Describe loops or a recurrence and see its growth, the rule that gives it, and a count that confirms it.',
      'صف حلقات أو علاقة تكرارية، وانظر نموها والقاعدة التي تعطيه وعدًّا يؤكده.',
    ],
    'complexity sorting-searching',
    'CS11 CS04',
    'algorithms',
  ),
];
export const labOf = (id: string | null): LabEntry | undefined => LABS.find((x) => x.id === id);
export const labHref = (x: LabEntry, view?: string) =>
  `#/${x.page ?? (x.kind === 'lab' ? 'labs' : 'tools')}?l=${x.id}${view ? `&p=${view}` : ''}`;
