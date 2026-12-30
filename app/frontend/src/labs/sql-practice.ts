// B08: made-up databases, example queries and tasks for the SQL laboratory. The queries run in the sandbox of D-73
// (src/sandbox); a task compares the learner's rows with those of the reference query by src/sandbox/compare.ts.
import type { Bi } from '../learn/types.ts';
import type { SandboxTable } from '../sandbox/sql.ts';

export type DbId = 'bakery' | 'workshop' | 'railway';
export interface Database {
  id: DbId;
  title: Bi;
  about: Bi;
  tables: SandboxTable[];
}
export const DATABASES: Database[] = [
  {
    id: 'bakery',
    title: { en: 'Bakery', ar: 'مخبز' },
    about: {
      en: '`sale.pid` points to `product.pid`. `qty` counts pieces, `day` is the day of the week as a number.',
      ar: 'يشير `sale.pid` إلى `product.pid`. والعمود `qty` عدد القطع، و`day` رقم اليوم في الأسبوع.',
    },
    tables: [
      {
        name: 'product',
        columns: ['pid', 'name', 'kind', 'price'],
        rows: [
          [1, 'rye bread', 'bread', 4],
          [2, 'seed roll', 'bread', 1],
          [3, 'plum cake', 'sweet', 6],
          [4, 'cheese pie', 'savoury', 5],
          [5, 'oat biscuit', 'sweet', 2],
          [6, 'nut tart', 'sweet', 7],
        ],
      },
      {
        name: 'sale',
        columns: ['sid', 'day', 'pid', 'qty'],
        rows: [
          [1, 1, 1, 10],
          [2, 1, 2, 24],
          [3, 1, 3, 3],
          [4, 2, 1, 8],
          [5, 2, 4, 6],
          [6, 3, 2, 30],
          [7, 3, 3, 5],
          [8, 3, 5, 12],
          [9, 4, 1, 11],
          [10, 4, 4, 4],
          [11, 5, 2, 18],
          [12, 5, 3, 4],
        ],
      },
    ],
  },
  {
    id: 'workshop',
    title: { en: 'Workshop', ar: 'ورشة' },
    about: {
      en: '`staff.boss` points to another row of `staff`; the head has `NULL`. `job.staff` points to `staff.id`.',
      ar: 'يشير `staff.boss` إلى صف آخر في `staff`، وقيمته عند المدير `NULL`. ويشير `job.staff` إلى `staff.id`.',
    },
    tables: [
      {
        name: 'staff',
        columns: ['id', 'name', 'boss', 'team', 'wage'],
        rows: [
          [1, 'dana', null, 'office', 52],
          [2, 'omar', 1, 'wood', 40],
          [3, 'lina', 1, 'metal', 43],
          [4, 'adam', 2, 'wood', 31],
          [5, 'nora', 2, 'wood', 33],
          [6, 'zaid', 3, 'metal', 35],
          [7, 'maya', 4, 'wood', null],
        ],
      },
      {
        name: 'job',
        columns: ['jid', 'staff', 'item', 'hours'],
        rows: [
          [1, 4, 'table', 6],
          [2, 4, 'chair', 3],
          [3, 5, 'shelf', 8],
          [4, 6, 'gate', 5],
          [5, 6, 'lamp', 7],
          [6, 3, 'gate', 4],
          [7, null, 'door', 9],
        ],
      },
    ],
  },
  {
    id: 'railway',
    title: { en: 'Railway', ar: 'سكة حديد' },
    about: {
      en: 'A row of `track` leads one way, from station `a` to station `b`.',
      ar: 'كل صف في `track` اتجاه واحد، من المحطة `a` إلى المحطة `b`.',
    },
    tables: [
      {
        name: 'station',
        columns: ['sid', 'name', 'zone'],
        rows: [
          [1, 'Alder', 1],
          [2, 'Birch', 1],
          [3, 'Cedar', 2],
          [4, 'Dogwood', 2],
          [5, 'Elm', 3],
          [6, 'Fir', 3],
        ],
      },
      {
        name: 'track',
        columns: ['a', 'b', 'minutes'],
        rows: [
          [1, 2, 7],
          [1, 3, 12],
          [2, 3, 4],
          [2, 4, 10],
          [3, 5, 9],
          [4, 5, 3],
          [6, 1, 8],
        ],
      },
    ],
  },
];
export const databaseOf = (id: string) => DATABASES.find((d) => d.id === id) ?? DATABASES[0];

export interface Example {
  title: Bi;
  db: DbId;
  sql: string;
}
export const EXAMPLES: Example[] = [
  {
    title: { en: 'Join', ar: 'ربط جدولين' },
    db: 'bakery',
    sql: `SELECT s.day, p.name, s.qty * p.price AS income
FROM sale AS s
JOIN product AS p ON p.pid = s.pid
WHERE s.day <= 2
ORDER BY s.day, p.name`,
  },
  {
    title: { en: 'Groups', ar: 'التجميع' },
    db: 'bakery',
    sql: `SELECT p.kind, COUNT(*) AS sales, SUM(s.qty) AS pieces
FROM sale AS s
JOIN product AS p ON p.pid = s.pid
GROUP BY p.kind
HAVING SUM(s.qty) > 10
ORDER BY pieces DESC`,
  },
  {
    title: { en: 'Window function', ar: 'دالة نافذة' },
    db: 'workshop',
    sql: `SELECT name, team, wage,
       RANK() OVER (PARTITION BY team ORDER BY wage DESC) AS place
FROM staff
WHERE wage IS NOT NULL
ORDER BY team, place`,
  },
  {
    title: { en: 'Recursive query', ar: 'استعلام تعاودي' },
    db: 'workshop',
    sql: `WITH RECURSIVE below(id, name, depth) AS (
  SELECT id, name, 0 FROM staff WHERE boss IS NULL
  UNION ALL
  SELECT s.id, s.name, b.depth + 1
  FROM staff AS s
  JOIN below AS b ON s.boss = b.id
)
SELECT name, depth FROM below ORDER BY depth, name`,
  },
  {
    title: { en: 'Subquery', ar: 'استعلام فرعي' },
    db: 'railway',
    sql: `SELECT name
FROM station
WHERE sid NOT IN (SELECT b FROM track)`,
  },
];

export interface Task {
  id: string;
  db: DbId;
  text: Bi;
  ref: string;
  /** the order of the rows is part of the task */
  ordered: boolean;
}
export const TASKS: Task[] = [
  {
    id: 'cheap',
    db: 'bakery',
    text: {
      en: 'Name and price of every product that costs less than 5, the cheapest first.',
      ar: 'اسم كل منتج سعره أقل من 5 وسعره، والأرخص أولًا.',
    },
    ref: 'SELECT name, price\nFROM product\nWHERE price < 5\nORDER BY price',
    ordered: true,
  },
  {
    id: 'kinds',
    db: 'bakery',
    text: {
      en: 'For every kind that was sold: the kind and the number of pieces sold.',
      ar: 'لكل نوع بيع منه شيء: النوع وعدد القطع المبيعة.',
    },
    ref: 'SELECT p.kind, SUM(s.qty)\nFROM sale AS s\nJOIN product AS p ON p.pid = s.pid\nGROUP BY p.kind',
    ordered: false,
  },
  {
    id: 'unsold',
    db: 'bakery',
    text: { en: 'The names of the products that were never sold.', ar: 'أسماء المنتجات التي لم تُبع قط.' },
    ref: 'SELECT p.name\nFROM product AS p\nLEFT JOIN sale AS s ON s.pid = p.pid\nWHERE s.sid IS NULL',
    ordered: false,
  },
  {
    id: 'running',
    db: 'bakery',
    text: {
      en: 'For every day, in order: the day, its income, and the income from the first day up to this one. Income is pieces times price.',
      ar: 'لكل يوم بالترتيب: اليوم، ودخله، ومجموع الدخل من اليوم الأول حتى هذا اليوم. والدخل هو عدد القطع في السعر.',
    },
    ref: `WITH d AS (
  SELECT s.day, SUM(s.qty * p.price) AS income
  FROM sale AS s
  JOIN product AS p ON p.pid = s.pid
  GROUP BY s.day
)
SELECT day, income, SUM(income) OVER (ORDER BY day)
FROM d
ORDER BY day`,
    ordered: true,
  },
  {
    id: 'unknown',
    db: 'workshop',
    text: { en: 'The names of the staff whose wage is not known.', ar: 'أسماء العاملين الذين أجرهم غير معروف.' },
    ref: 'SELECT name\nFROM staff\nWHERE wage IS NULL',
    ordered: false,
  },
  {
    id: 'bosses',
    db: 'workshop',
    text: {
      en: 'Every member of staff with the name of the boss. The head must appear too, with `NULL`.',
      ar: 'كل عامل مع اسم رئيسه. ويجب أن يظهر المدير أيضًا ومعه `NULL`.',
    },
    ref: 'SELECT s.name, b.name\nFROM staff AS s\nLEFT JOIN staff AS b ON b.id = s.boss',
    ordered: false,
  },
  {
    id: 'above',
    db: 'workshop',
    text: {
      en: 'Name and wage of everybody who earns more than the average of the known wages.',
      ar: 'اسم كل من يزيد أجره على متوسط الأجور المعروفة، وأجره.',
    },
    ref: 'SELECT name, wage\nFROM staff\nWHERE wage > (SELECT AVG(wage) FROM staff)',
    ordered: false,
  },
  {
    id: 'below',
    db: 'workshop',
    text: {
      en: 'The names of all who work under omar, directly or through others.',
      ar: 'أسماء كل من يعمل تحت `omar` مباشرة أو عن طريق غيره.',
    },
    ref: `WITH RECURSIVE under(id, name) AS (
  SELECT id, name FROM staff
  WHERE boss = (SELECT id FROM staff WHERE name = 'omar')
  UNION ALL
  SELECT s.id, s.name
  FROM staff AS s
  JOIN under AS u ON s.boss = u.id
)
SELECT name FROM under`,
    ordered: false,
  },
  {
    id: 'fastest',
    db: 'railway',
    text: {
      en: 'For every station with a track leading out: its name and the minutes of its fastest one.',
      ar: 'لكل محطة يخرج منها خط: اسمها ودقائق أسرع خط يخرج منها.',
    },
    ref: 'SELECT s.name, MIN(t.minutes)\nFROM station AS s\nJOIN track AS t ON t.a = s.sid\nGROUP BY s.sid, s.name',
    ordered: false,
  },
  {
    id: 'reach',
    db: 'railway',
    text: {
      en: 'The names of all stations that can be reached from Alder, without Alder itself, each once.',
      ar: 'أسماء كل المحطات التي يمكن بلوغها من `Alder`، دون `Alder` نفسها، وكل اسم مرة واحدة.',
    },
    ref: `WITH RECURSIVE r(sid) AS (
  SELECT 1
  UNION
  SELECT t.b FROM track AS t JOIN r ON t.a = r.sid
)
SELECT s.name
FROM station AS s
JOIN r ON r.sid = s.sid
WHERE s.sid <> 1`,
    ordered: false,
  },
  {
    id: 'shortest',
    db: 'railway',
    text: {
      en: 'The least number of minutes from Alder to Elm (one row, one column).',
      ar: 'أقل عدد من الدقائق من `Alder` إلى `Elm` (صف واحد وعمود واحد).',
    },
    ref: `WITH RECURSIVE way(sid, total) AS (
  SELECT 1, 0
  UNION ALL
  SELECT t.b, w.total + t.minutes
  FROM track AS t
  JOIN way AS w ON t.a = w.sid
)
SELECT MIN(total) FROM way WHERE sid = 5`,
    ordered: false,
  },
];

// ---------------------------------------------------------------- how the database answers
/** What the steps of a SQLite query plan mean; the first pattern that fits is used. */
const PLAN: [RegExp, Bi][] = [
  [/^SCAN CONSTANT ROW/, { en: 'One row made of fixed values.', ar: 'صف واحد من قيم ثابتة.' }],
  [/^SCAN /, { en: 'Reads every row, one after the other.', ar: 'يقرأ كل الصفوف واحدًا بعد الآخر.' }],
  [
    /^SEARCH .*AUTOMATIC/,
    {
      en: 'Builds an index for this query only and looks the partners up in it.',
      ar: 'يبني فهرسًا لهذا الاستعلام وحده ويبحث فيه عن الصفوف المقابلة.',
    },
  ],
  [/^SEARCH /, { en: 'Jumps to the matching rows through an index.', ar: 'يقفز إلى الصفوف المطابقة عبر فهرس.' }],
  [
    /BLOOM FILTER/,
    { en: 'A quick test that rules out rows without a partner.', ar: 'اختبار سريع يستبعد الصفوف التي لا مقابل لها.' },
  ],
  [/B-TREE FOR .*ORDER BY/, { en: 'Collects the rows and sorts them.', ar: 'يجمع الصفوف ثم يرتبها.' }],
  [
    /B-TREE FOR GROUP BY/,
    { en: 'Sorts the rows so that equal groups stand together.', ar: 'يرتب الصفوف لتتجاور صفوف المجموعة الواحدة.' },
  ],
  [
    /B-TREE FOR .*DISTINCT/,
    { en: 'Remembers the rows seen so that none appears twice.', ar: 'يتذكر الصفوف السابقة حتى لا يتكرر أي صف.' },
  ],
  [
    /^CO-ROUTINE/,
    {
      en: 'An inner query that hands over its rows one at a time.',
      ar: 'استعلام داخلي يسلّم صفوفه واحدًا بعد الآخر.',
    },
  ],
  [/^MATERIALIZE/, { en: 'An inner query whose result is stored first.', ar: 'استعلام داخلي تُخزَّن نتيجته أولًا.' }],
  [
    /^CORRELATED/,
    {
      en: 'A subquery that is calculated again for every outer row.',
      ar: 'استعلام فرعي يُحسب من جديد لكل صف خارجي.',
    },
  ],
  [
    /^(COMPOUND QUERY|LEFT-MOST|UNION|EXCEPT|INTERSECT|MERGE|LEFT$|RIGHT$)/,
    { en: 'A part of several queries that are combined.', ar: 'جزء من عدة استعلامات تُضم معًا.' },
  ],
  [/SUBQUERY/, { en: 'A subquery that is calculated once.', ar: 'استعلام فرعي يُحسب مرة واحدة.' }],
  [/^SETUP/, { en: 'The first rows of the recursion.', ar: 'الصفوف التي يبدأ منها التعاود.' }],
  [/^RECURSIVE STEP/, { en: 'Repeated until no new rows appear.', ar: 'يتكرر حتى لا تظهر صفوف جديدة.' }],
];
export const planMeaning = (detail: string): Bi =>
  PLAN.find(([re]) => re.test(detail))?.[1] ?? {
    en: 'No explanation here; see the documentation of SQLite.',
    ar: 'لا شرح لهذه الخطوة هنا، انظر توثيق SQLite.',
  };
export interface PlanRow {
  detail: string;
  depth: number;
}
/** The rows of EXPLAIN QUERY PLAN (id, parent, –, detail) as an indented list. */
export function planRows(rows: (string | number | null)[][]): PlanRow[] {
  const depth = new Map<number, number>([[0, -1]]);
  return rows.map((r) => {
    const d = (depth.get(Number(r[1])) ?? -1) + 1;
    depth.set(Number(r[0]), d);
    return { detail: String(r[3]), depth: d };
  });
}
