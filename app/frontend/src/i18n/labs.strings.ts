// Texts shared by the laboratories and tools (Algevia 4.0 Release W). Loaded with those pages; the texts of one laboratory
// stand in its own file.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  'labs.drawings': ['More drawings', 'رسوم أخرى'],
  'labs.intro': [
    'Change something and see at once what follows. Everything runs on this device, also offline.',
    'غيّر شيئًا وانظر أثره فورًا. كل شيء يعمل على هذا الجهاز، وكذلك دون اتصال.',
  ],
  'tools.intro': [
    'Calculators for your own values. They use the same calculations as the exercises and laboratories.',
    'حاسبات لقيمك أنت، تستعمل الحسابات نفسها التي تستعملها التمارين والمختبرات.',
  ],
  'labs.area.math': ['Mathematics', 'الرياضيات'],
  'labs.area.cs': ['Computer Science', 'علوم الحاسوب'],
  'labs.unknown': ['There is no laboratory or tool at this address.', 'لا يوجد مختبر ولا أداة بهذا العنوان.'],
  'labs.views': ['Views', 'العروض'],
  'labs.how': ['How to use it', 'طريقة الاستعمال'],
  'labs.examples': ['Examples', 'أمثلة جاهزة'],
  'labs.reset': ['Reset', 'إعادة الضبط'],
  'labs.exact': ['Exactness', 'الدقة'],
  'labs.lessons': ['Lessons', 'الدروس'],
  'labs.exercises': ['Exercises', 'التمارين'],
  'labs.related': ['Related', 'ذات صلة'],
  'labs.step': ['Step {i} of {n}', 'الخطوة {i} من {n}'],
  'labs.first': ['First step', 'الخطوة الأولى'],
  'labs.back': ['Previous step', 'الخطوة السابقة'],
  'labs.next': ['Next step', 'الخطوة التالية'],
  'labs.last': ['Last step', 'الخطوة الأخيرة'],
  'labs.play': ['Play', 'تشغيل'],
  'labs.pause': ['Pause', 'إيقاف مؤقت'],
  'labs.position': ['Position', 'الموضع'],
  'labs.copy': ['Copy', 'نسخ'],
  'labs.copied': ['Copied', 'نُسخ'],
  'labs.copyFailed': ['Could not copy. Select the text instead.', 'تعذّر النسخ. حدّد النص بدلًا من ذلك.'],
  'labs.rows': ['Rows', 'الصفوف'],
  'labs.cols': ['Columns', 'الأعمدة'],
  'labs.cell': ['{m}, row {r}, column {c}', '{m}، الصف {r}، العمود {c}'],
  'labs.err.empty': ['Enter a value.', 'أدخل قيمة.'],
  'labs.err.int': ['Enter a whole number.', 'أدخل عددًا صحيحًا.'],
  'labs.err.rat': [
    'Enter a whole number, a fraction such as 3/4 or a decimal such as 0.5.',
    'أدخل عددًا صحيحًا أو كسرًا مثل 3/4 أو عددًا عشريًا مثل 0.5.',
  ],
  'labs.err.range': ['The value must be between {lo} and {hi}.', 'يجب أن تكون القيمة بين {lo} و{hi}.'],
  'labs.err.count': ['Enter {lo} to {hi} values; there are {n}.', 'أدخل ما بين {lo} و{hi} من القيم، والموجود {n}.'],
  'labs.err.countIs': ['Enter exactly {hi} values; there are {n}.', 'أدخل {hi} من القيم بالضبط، والموجود {n}.'],
  'labs.err.item': ['“{x}” is not a number.', '«{x}» ليس عددًا.'],
  'labs.err.long': ['The input is too long (at most {n} characters).', 'المدخل أطول من المسموح (الحد {n} حرفًا).'],
  'labs.err.kept': ['The result below still uses {v}.', 'ما زالت النتيجة أدناه تستعمل القيمة {v}.'],
  'labs.vec3.w': ['with the third vector w', 'ومعها المتجه الثالث w'],
  'labs.fix': ['Correct the input to see the result.', 'صحّح المدخل لتظهر النتيجة.'],
};

export const LABS_STRINGS = {
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
};
addStrings(LABS_STRINGS);
