// The catalogue of the exercise categories: ids, names, targets and datasets, without the code that makes exercises
// (src/engines/math/registry.ts adds that). The generators weigh about 170 KB compressed. A page that only names or lists
// categories imports this file, so that they are loaded when an exercise is made or checked (Algevia 4.0 Release AA, D-90).

export type CategoryGroup =
  | 'determinants'
  | 'systems'
  | 'equations'
  | 'matrices'
  | 'number-theory'
  | 'discrete'
  | 'eigen'
  | 'algebra'
  | 'probability'
  | 'statistics'
  | 'logic'
  | 'graphs'
  | 'analysis'
  | 'numerical'
  | 'trigonometry'
  | 'cs-systems'
  | 'cs-data'
  | 'cs-algorithms'
  | 'cs-theory';

export interface CatalogEntry {
  id: string;
  slug: string;
  group: CategoryGroup;
  nameEn: string;
  nameAr: string;
  /** the Arabic name in the published manifest, if the application now shows another one */
  publishedAr?: string;
  target: number;
  /** Percentage per difficulty level L1..L5 (sum 100). */
  distribution: [number, number, number, number, number];
  /** set for categories of an extension dataset (Release C) or the Computer Science dataset (Release D); absent for
   * the baseline dataset 2.1.0 */
  dataset?: 'ext' | 'cs' | 'm31' | 'cs11' | 'm32' | 'cs12';
}

const EVEN: CatalogEntry['distribution'] = [20, 20, 20, 20, 20];
const MATRIX_EQ: CatalogEntry['distribution'] = [5, 15, 30, 35, 15];

export const CATEGORIES: CatalogEntry[] = [
  {
    id: 'C01-A',
    slug: 'determinants-2x2',
    group: 'determinants',
    nameEn: '2×2 Determinants',
    nameAr: 'محددات 2×2',
    target: 5000,
    distribution: EVEN,
  },
  {
    id: 'C01-B',
    slug: 'determinants-3x3',
    group: 'determinants',
    nameEn: '3×3 Determinants',
    nameAr: 'محددات 3×3',
    target: 5000,
    distribution: EVEN,
  },
  {
    id: 'C02',
    slug: 'cramers-rule',
    group: 'systems',
    nameEn: "Cramer's Rule",
    nameAr: 'قاعدة كرامر',
    target: 5000,
    distribution: EVEN,
  },
  {
    id: 'C03',
    slug: 'linear-systems',
    group: 'systems',
    nameEn: 'Systems of Linear Equations',
    nameAr: 'أنظمة المعادلات الخطية',
    target: 5000,
    distribution: EVEN,
  },
  {
    id: 'C04',
    slug: 'first-degree-equations',
    group: 'equations',
    nameEn: 'First-Degree Equations',
    nameAr: 'معادلات الدرجة الأولى',
    target: 5000,
    distribution: EVEN,
  },
  {
    id: 'C05',
    slug: 'fraction-equations',
    group: 'equations',
    nameEn: 'Linear Equations with Fractions',
    nameAr: 'معادلات خطية بالكسور',
    target: 2000,
    distribution: EVEN,
  },
  {
    id: 'C06',
    slug: 'nested-parentheses',
    group: 'equations',
    nameEn: 'Nested Parentheses Equations',
    nameAr: 'معادلات الأقواس المتداخلة',
    target: 2000,
    distribution: EVEN,
  },
  {
    id: 'C07',
    slug: 'gauss-jordan',
    group: 'systems',
    nameEn: 'Gauss-Jordan Elimination',
    nameAr: 'حذف غاوس-جوردان',
    target: 2000,
    distribution: EVEN,
  },
  {
    id: 'C08',
    slug: 'gaussian-elimination',
    group: 'systems',
    nameEn: 'Gaussian Elimination',
    nameAr: 'حذف غاوس',
    target: 2000,
    distribution: EVEN,
  },
  {
    id: 'C09',
    slug: 'matrix-polynomials',
    group: 'matrices',
    nameEn: 'Matrix Polynomials',
    nameAr: 'كثيرات حدود المصفوفات',
    target: 2000,
    distribution: EVEN,
  },
  {
    id: 'C10',
    slug: 'cofactor-matrix',
    group: 'matrices',
    nameEn: 'Cofactor Matrix',
    nameAr: 'مصفوفة العوامل المرافقة',
    target: 2000,
    distribution: EVEN,
  },
  {
    id: 'C11',
    slug: 'vector-triple-product',
    group: 'matrices',
    nameEn: 'Vector Triple Product',
    nameAr: 'الضرب الثلاثي الاتجاهي',
    target: 2000,
    distribution: EVEN,
  },
  {
    id: 'C12',
    slug: 'gauss-seidel',
    group: 'systems',
    nameEn: 'Gauss-Seidel Method',
    nameAr: 'طريقة غاوس-سايدل',
    target: 2000,
    distribution: EVEN,
  },
  {
    id: 'C13',
    slug: 'matrix-equations',
    group: 'matrices',
    nameEn: 'Matrix Equations',
    nameAr: 'معادلات المصفوفات',
    target: 5000,
    distribution: MATRIX_EQ,
  },
  {
    id: 'C14',
    slug: 'matrix-equality',
    group: 'matrices',
    nameEn: 'Matrix Equality',
    nameAr: 'تساوي المصفوفات',
    target: 5000,
    distribution: MATRIX_EQ,
  },
];

export const TOTAL_TARGET = CATEGORIES.reduce((s, c) => s + c.target, 0); // 51,000

/** Algevia 3.0 Release C (D-65): the extension dataset — new verified categories published apart from dataset 2.1.0,
 * whose 220 chunks, ids and fingerprints stay byte-identical. */
export const EXT_DATASET = {
  id: 'algevia-math-ext',
  version: '3.0.0',
  /** root manifest of the extension, relative to data/ */
  root: 'mathematics-ext/manifest.json',
  dir: 'mathematics-ext',
} as const;

export const EXT_CATEGORIES: CatalogEntry[] = [
  {
    id: 'C15',
    slug: 'number-bases',
    group: 'number-theory',
    nameEn: 'Number Bases',
    nameAr: 'أنظمة العد',
    target: 2000,
    distribution: EVEN,
    dataset: 'ext',
  },
  {
    id: 'C16',
    slug: 'modular-arithmetic',
    group: 'number-theory',
    nameEn: 'Modular Arithmetic',
    nameAr: 'الحساب المعياري',
    target: 2000,
    distribution: EVEN,
    dataset: 'ext',
  },
  {
    id: 'C17',
    slug: 'gcd-lcm',
    group: 'number-theory',
    nameEn: 'GCD and LCM (Euclid)',
    nameAr: 'القاسم المشترك الأكبر والمضاعف المشترك الأصغر',
    target: 2000,
    distribution: EVEN,
    dataset: 'ext',
  },
  {
    id: 'C18',
    slug: 'combinatorics',
    group: 'discrete',
    nameEn: 'Combinatorics',
    nameAr: 'التوافيق والتباديل',
    target: 500,
    distribution: EVEN,
    dataset: 'ext',
  },
  {
    id: 'C19',
    slug: 'eigenvalues',
    group: 'eigen',
    nameEn: 'Eigenvalues',
    nameAr: 'القيم الذاتية',
    target: 2000,
    distribution: EVEN,
    dataset: 'ext',
  },
  {
    id: 'C20',
    slug: 'inclusion-exclusion',
    group: 'discrete',
    nameEn: 'Inclusion–Exclusion',
    nameAr: 'مبدأ الاحتواء والاستبعاد',
    target: 2000,
    distribution: EVEN,
    dataset: 'ext',
  },
];
export const EXT_TOTAL_TARGET = EXT_CATEGORIES.reduce((s, c) => s + c.target, 0); // 10,500
export const isExtCategory = (id: string) => EXT_CATEGORIES.some((c) => c.id === id);

type Row = [id: string, slug: string, group: CategoryGroup, nameEn: string, nameAr: string, publishedAr?: string];
/** The categories of a later dataset: all of one size, a fifth of it at each level. */
const listed = (dataset: NonNullable<CatalogEntry['dataset']>, target: number, rows: Row[]): CatalogEntry[] =>
  rows.map(([id, slug, group, nameEn, nameAr, publishedAr]) => ({
    id,
    slug,
    group,
    nameEn,
    nameAr,
    ...(publishedAr ? { publishedAr } : {}),
    target,
    distribution: EVEN,
    dataset,
  }));

/** Algevia 3.1 Release J (D-72): the second mathematics extension — categories whose answers are exact numbers in
 * Q(i, √d) (answer forms, docs/ANSWER_FORMS.md). Datasets 2.1.0 and 3.0.0 are never touched. */
export const M31_DATASET = {
  id: 'algevia-math-31',
  version: '3.1.0',
  root: 'mathematics-31/manifest.json',
  dir: 'mathematics-31',
} as const;
export const M31_CATEGORIES: CatalogEntry[] = listed('m31', 2000, [
  ['C21', 'quadratic-equations', 'algebra', 'Quadratic Equations', 'المعادلات التربيعية'],
  ['C22', 'complex-numbers', 'algebra', 'Complex Numbers', 'الأعداد المركبة'],
  ['C23', 'probability', 'probability', 'Probability', 'الاحتمالات'],
]);
export const M31_TOTAL_TARGET = M31_CATEGORIES.reduce((s, c) => s + c.target, 0); // 6,000
export const isM31Category = (id: string) => M31_CATEGORIES.some((c) => c.id === id);

/** Algevia 3.5 Release O (D-77): the third mathematics extension 3.2.0 — subjects the library lacked (statistics, logic,
 * graphs, calculus, …), answers as answer forms. Datasets 2.1.0, 3.0.0 and 3.1.0 are never touched. */
export const M32_DATASET = {
  id: 'algevia-math-32',
  version: '3.2.0',
  root: 'mathematics-32/manifest.json',
  dir: 'mathematics-32',
} as const;
export const M32_CATEGORIES: CatalogEntry[] = listed('m32', 2500, [
  ['C24', 'descriptive-statistics', 'statistics', 'Descriptive Statistics', 'الإحصاء الوصفي'],
  ['C25', 'exponents-logarithms', 'algebra', 'Exponents and Logarithms', 'الأسس واللوغاريتمات'],
  ['C26', 'sequences-series', 'algebra', 'Sequences and Series', 'المتتاليات والمتسلسلات'],
  ['C27', 'differential-calculus', 'analysis', 'Differential Calculus', 'حساب التفاضل'],
  ['C28', 'integral-calculus', 'analysis', 'Integral Calculus', 'حساب التكامل'],
  ['C29', 'trigonometry', 'trigonometry', 'Trigonometry', 'حساب المثلثات'],
  [
    'C30',
    'optimisation-linear-programming',
    'analysis',
    'Optimisation and Linear Programming',
    'الأمثلية والبرمجة الخطية',
  ],
  ['C31', 'numerical-methods', 'numerical', 'Numerical Methods', 'الطرق العددية'],
  ['C32', 'propositional-logic', 'logic', 'Propositional Logic', 'منطق القضايا'],
  ['C33', 'boolean-algebra', 'logic', 'Boolean Algebra', 'الجبر البولياني'],
  ['C34', 'set-operations', 'discrete', 'Set Operations', 'العمليات على المجموعات'],
  ['C35', 'graph-theory', 'graphs', 'Graph Theory', 'نظرية المخططات'],
  ['C36', 'linear-algebra-extended', 'eigen', 'Linear Algebra II', 'الجبر الخطي ٢'],
]);
export const M32_TOTAL_TARGET = M32_CATEGORIES.reduce((s, c) => s + c.target, 0);
export const isM32Category = (id: string) => M32_CATEGORIES.some((c) => c.id === id);

/** Mathematics: the baseline 15, then the extensions 3.0.0, 3.1.0 and 3.2.0. */
export const MATH_CATEGORIES: CatalogEntry[] = [...CATEGORIES, ...EXT_CATEGORIES, ...M31_CATEGORIES, ...M32_CATEGORIES];

/** Algevia 3.0 Release D (D-66): the Computer Science domain — its own dataset, never counted as mathematics. */
export const CS_DATASET = {
  id: 'algevia-cs',
  version: '1.0.0',
  root: 'cs/manifest.json',
  dir: 'cs',
} as const;
export const CS_CATEGORIES: CatalogEntry[] = listed('cs', 1000, [
  ['CS01', 'binary-arithmetic', 'cs-systems', 'Binary Arithmetic', 'الحساب الثنائي'],
  ['CS02', 'logic-circuits', 'cs-systems', 'Logic Circuits', 'الدوائر المنطقية'],
  ['CS03', 'sql-queries', 'cs-data', 'SQL Queries', 'استعلامات SQL'],
  ['CS04', 'sorting-searching', 'cs-algorithms', 'Sorting and Searching', 'الفرز والبحث'],
  ['CS05', 'data-structures', 'cs-data', 'Data Structures', 'هياكل البيانات'],
  ['CS06', 'cpu-scheduling', 'cs-systems', 'CPU Scheduling', 'جدولة المعالج'],
  ['CS07', 'ip-subnetting', 'cs-systems', 'IP Subnetting', 'تقسيم الشبكات الفرعية'],
  ['CS08', 'finite-automata', 'cs-theory', 'Finite Automata', 'الآلات المنتهية'],
  ['CS09', 'code-tracing', 'cs-algorithms', 'Code Tracing', 'تتبع الشيفرة'],
]);
export const CS_TOTAL_TARGET = CS_CATEGORIES.reduce((s, c) => s + c.target, 0); // 9,000

/** Algevia 3.1 Release K (D-73): the second Computer Science dataset — complexity, normalisation, memory, cryptographic
 * mathematics, error detection, software engineering and advanced SQL, with multiple-choice answers (answer form
 * `choice`). Dataset 1.0.0 (CS01–CS09) is never touched. */
export const CS11_DATASET = {
  id: 'algevia-cs-11',
  version: '1.1.0',
  root: 'cs-11/manifest.json',
  dir: 'cs-11',
} as const;
export const CS11_CATEGORIES: CatalogEntry[] = listed('cs11', 1000, [
  ['CS10', 'advanced-sql', 'cs-data', 'Advanced SQL', 'SQL المتقدم'],
  ['CS11', 'complexity', 'cs-algorithms', 'Complexity and Big-O', 'التعقيد ورمز O الكبير'],
  ['CS12', 'normalisation', 'cs-data', 'Normalisation and Keys', 'التطبيع والمفاتيح'],
  ['CS13', 'memory-management', 'cs-systems', 'Memory Management', 'إدارة الذاكرة'],
  ['CS14', 'cryptographic-mathematics', 'cs-theory', 'Cryptographic Mathematics', 'رياضيات التشفير'],
  ['CS15', 'error-detection', 'cs-systems', 'Networking and Error Detection', 'الشبكات واكتشاف الأخطاء'],
  [
    'CS16',
    'software-engineering',
    'cs-algorithms',
    'Software Engineering and Debugging',
    'هندسة البرمجيات وتصحيح الأخطاء',
  ],
]);
export const CS11_TOTAL_TARGET = CS11_CATEGORIES.reduce((s, c) => s + c.target, 0); // 7,000

/** Algevia 3.5 Release P (D-78): the third Computer Science dataset — CS17 onwards (src/engines/cs/p/index.ts), with
 * the formats of Release P (multiple selection, matching, ordering, tables, query results). 1.0.0 and 1.1.0 are never
 * touched. */
export const CS12_DATASET = {
  id: 'algevia-cs-12',
  version: '1.2.0',
  root: 'cs-12/manifest.json',
  dir: 'cs-12',
} as const;
export const CS12_CATEGORIES: CatalogEntry[] = listed('cs12', 1000, [
  ['CS17', 'er-modelling', 'cs-data', 'ER Modelling', 'نمذجة الكيانات والارتباطات'],
  ['CS18', 'functional-dependencies', 'cs-data', 'Functional Dependencies', 'الاعتماديات الوظيفية'],
  ['CS19', 'sql-writing', 'cs-data', 'SQL Lab: Writing Queries', 'مختبر SQL: كتابة الاستعلامات'],
  ['CS20', 'graph-algorithms', 'cs-algorithms', 'Graph Algorithms', 'خوارزميات المخططات', 'خوارزميات الرسوم البيانية'],
  ['CS21', 'processes-threads', 'cs-systems', 'Processes and Threads', 'العمليات والخيوط'],
  ['CS22', 'synchronisation', 'cs-systems', 'Synchronisation and Deadlock', 'التزامن والاستعصاء'],
  ['CS23', 'routing', 'cs-systems', 'Routing', 'التوجيه'],
  ['CS24', 'network-protocols', 'cs-systems', 'Network Protocols', 'بروتوكولات الشبكات'],
  [
    'CS25',
    'automata-2',
    'cs-theory',
    'Automata II: NFAs, Pushdown and Turing Machines',
    'الأوتوماتا 2: الأوتوماتا غير الحتمية وأوتوماتا المكدس وآلات تورنغ',
  ],
  ['CS26', 'formal-languages', 'cs-theory', 'Formal Languages', 'اللغات الصورية'],
  ['CS27', 'programming-fundamentals', 'cs-algorithms', 'Programming Fundamentals', 'أساسيات البرمجة'],
  ['CS28', 'design-principles', 'cs-algorithms', 'Software Design Principles', 'مبادئ تصميم البرمجيات'],
  ['CS29', 'software-testing', 'cs-algorithms', 'Software Testing', 'اختبار البرمجيات'],
]);
export const CS12_TOTAL_TARGET = CS12_CATEGORIES.reduce((s, c) => s + c.target, 0);
const isCs12Category = (id: string) => CS12_CATEGORIES.some((c) => c.id === id);
/** The Computer Science domain: datasets 1.0.0, 1.1.0 and 1.2.0 (never counted as mathematics). */
export const CS_DOMAIN_CATEGORIES: CatalogEntry[] = [...CS_CATEGORIES, ...CS11_CATEGORIES, ...CS12_CATEGORIES];
export const isCsCategory = (id: string) => CS_DOMAIN_CATEGORIES.some((c) => c.id === id);
const isCs11Category = (id: string) => CS11_CATEGORIES.some((c) => c.id === id);
/** Every category the app knows: mathematics first, then Computer Science. */
export const ALL_CATEGORIES: CatalogEntry[] = [...MATH_CATEGORIES, ...CS_DOMAIN_CATEGORIES];
/** The published dataset a category belongs to, when it is not the baseline 2.1.0. */
export const extraDatasetOf = (id: string) =>
  isExtCategory(id)
    ? EXT_DATASET
    : isM31Category(id)
      ? M31_DATASET
      : isM32Category(id)
        ? M32_DATASET
        : isCs11Category(id)
          ? CS11_DATASET
          : isCs12Category(id)
            ? CS12_DATASET
            : isCsCategory(id)
              ? CS_DATASET
              : undefined;
