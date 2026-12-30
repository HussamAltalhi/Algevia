// The views of every laboratory and tool by name (Algevia 4.0 Release AA, D-90): [part of the address, English, Arabic]. The
// search and the links of notes name a view without loading the code of its laboratory; tests/unit/labs.test.ts compares this
// list with that code. Identifiers are permanent addresses (#/labs?l=<laboratory>&p=<view>).
import type { Bi } from '../learn/types.ts';

const VIEWS: Record<string, readonly (readonly [id: string, en: string, ar: string])[]> = {
  functions: [['graphs', 'Graphs of functions', 'رسم الدوال']],
  'linear-algebra': [
    ['system', 'Systems of equations', 'أنظمة المعادلات'],
    ['determinant', 'Determinant', 'المحدد'],
    ['plane', 'A matrix moves the plane', 'المصفوفة تحرّك المستوى'],
    ['space', 'Vectors in space', 'المتجهات في الفضاء'],
  ],
  calculus: [
    ['derivative', 'Derivative and tangent', 'المشتقة والمماس'],
    ['limit', 'Limit', 'النهاية'],
    ['integral', 'Definite integral', 'التكامل المحدد'],
    ['taylor', 'Taylor polynomial', 'كثيرة حدود تايلور'],
  ],
  statistics: [
    ['one-value', 'One value moves', 'قيمة واحدة تتحرك'],
    ['regression', 'Regression', 'الانحدار'],
    ['sampling', 'Samples', 'العينات'],
  ],
  probability: [
    ['dice', 'Dice and coins', 'النرد والنقود'],
    ['distributions', 'Distributions', 'التوزيعات'],
    ['bayes', 'Bayes', 'مبرهنة بايز'],
    ['tree', 'Tree', 'شجرة الاحتمالات'],
  ],
  algorithms: [
    ['sorting', 'Sorting', 'الفرز'],
    ['searching', 'Searching', 'البحث'],
    ['graph', 'Graphs', 'المخططات'],
  ],
  'data-structures': [
    ['stack', 'Stack', 'المكدس'],
    ['queue', 'Queue', 'الطابور'],
    ['list', 'Linked list', 'القائمة المترابطة'],
    ['bst', 'Binary search tree', 'شجرة البحث الثنائية'],
    ['avl', 'AVL tree', 'شجرة AVL'],
    ['heap', 'Heap', 'الكومة'],
    ['hash', 'Hash table', 'جدول التجزئة'],
  ],
  'database-design': [
    ['dependencies', 'Dependencies', 'الاعتماديات'],
    ['decomposition', 'Decomposition', 'التفكيك'],
    ['er', 'ER drawing', 'رسم الكيانات والارتباطات'],
  ],
  sql: [
    ['practice', 'Free practice', 'تدريب حر'],
    ['tasks', 'Tasks', 'مهام'],
  ],
  'digital-logic': [
    ['circuit', 'Circuit', 'الدائرة'],
    ['karnaugh', 'Karnaugh map', 'مخطط كارنوف'],
    ['one-bit', 'Half and full adder', 'نصف الجامع والجامع الكامل'],
    ['adders', 'Adding numbers', 'جمع الأعداد'],
  ],
  'operating-systems': [
    ['scheduling', 'Scheduling', 'جدولة المعالج'],
    ['page-replacement', 'Page replacement', 'استبدال الصفحات'],
    ['address-translation', 'Address translation', 'ترجمة العناوين'],
    ['bankers', "Banker's algorithm", 'خوارزمية المصرفي'],
    ['semaphore', 'Semaphore', 'السيمافور'],
  ],
  networks: [
    ['checksums', 'Error detection', 'كشف الأخطاء'],
    ['routing', 'Routing', 'التوجيه'],
    ['forwarding', 'Longest prefix', 'أطول بادئة'],
    ['sliding-window', 'Sliding window', 'النافذة المنزلقة'],
    ['tcp', 'TCP connection', 'اتصال TCP'],
  ],
  optimization: [
    ['linear-programme', 'Linear programme', 'البرنامج الخطي'],
    ['simplex', 'Simplex method', 'طريقة السمبلكس'],
    ['descent', 'Gradient descent', 'الانحدار التدريجي'],
  ],
  automata: [
    ['dfa', 'Deterministic automaton', 'الأوتوماتا الحتمي'],
    ['convert', 'Edit and convert', 'التحرير والتحويل'],
    ['pushdown', 'Pushdown automaton', 'أوتوماتا المكدس'],
    ['turing', 'Turing machine', 'آلة تورنغ'],
  ],
  'numerical-methods': [
    ['roots', 'Zeros', 'أصفار الدوال'],
    ['interpolation', 'Interpolation', 'الاستيفاء'],
    ['gauss-seidel', 'Gauss–Seidel', 'غاوس-سايدل'],
  ],
  'regular-expressions': [
    ['match', 'Match', 'المطابقة'],
    ['automaton', 'Automaton', 'الأوتوماتا'],
  ],
  'scientific-calculator': [['calculator', 'Calculator', 'الآلة الحاسبة']],
  'matrix-calculator': [
    ['two', 'Two matrices', 'مصفوفتان'],
    ['one', 'One matrix', 'مصفوفة واحدة'],
  ],
  'number-converter': [
    ['convert', 'Convert', 'التحويل'],
    ['twos-complement', "Two's complement", 'المتمم الثنائي'],
    ['floating-point', 'Floating point', 'الفاصلة العائمة'],
  ],
  'statistics-calculator': [
    ['data', 'Data', 'البيانات'],
    ['frequencies', 'Frequency table', 'جدول التكرارات'],
  ],
  'subnet-calculator': [
    ['network', 'One network', 'شبكة واحدة'],
    ['plan', 'Plan', 'خطة'],
    ['ipv6', 'IPv6 prefix', 'بادئة IPv6'],
  ],
  'boolean-expressions': [
    ['simplify', 'Simplify', 'التبسيط'],
    ['normal-forms', 'Normal forms', 'الصيغ القياسية'],
    ['equivalence', 'Equivalence', 'التكافؤ'],
  ],
  'truth-table': [['table', 'Truth table', 'جدول الصواب']],
  'set-operations': [
    ['calculate', 'Calculate', 'حساب'],
    ['equal', 'Compare', 'مقارنة تعبيرين'],
  ],
  'text-encoding': [
    ['utf-8', 'UTF-8 bytes', 'بايتات UTF-8'],
    ['base64', 'Base64', 'Base64'],
    ['hex-percent', 'Hex and percent', 'ست عشري ونسبة مئوية'],
  ],
  'latex-editor': [['editor', 'Editor', 'المحرر']],
  'numerical-integration': [['compare', 'Compare the rules', 'مقارنة القواعد']],
  'complexity-analyzer': [
    ['loops', 'Nested loops', 'الحلقات المتداخلة'],
    ['recurrence', 'Recurrences', 'العلاقات التكرارية'],
    ['known', 'Known algorithms', 'خوارزميات معروفة'],
  ],
};
export interface LabViewName {
  id: string;
  title: Bi;
}
export const viewsOf = (lab: string): LabViewName[] =>
  (VIEWS[lab] ?? []).map(([id, en, ar]) => ({ id, title: { en, ar } }));
/** What a link to a laboratory is called: by the view it opens, or by the laboratory. */
export const viewTitle = (lab: { id: string; title: Bi }, view: string | undefined): Bi =>
  viewsOf(lab.id).find((v) => v.id === view)?.title ?? lab.title;
