// Offline content (Algevia 4.0 Release Z, G07), loaded with the pages that offer downloads.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  'off.always': [
    'Once the app has been opened, its pages, puzzles and laboratories and newly generated exercises work without a connection. Download here what else you want offline.',
    'بعد فتح التطبيق مرة تعمل صفحاته وألغازه ومختبراته والتمارين المولَّدة دون اتصال. نزّل هنا ما تريده أيضًا دون اتصال.',
  ],
  'off.device': ['On this device', 'على هذا الجهاز'],
  'off.downloads': ['Downloads', 'التنزيلات'],
  'off.storage': ['Storage used by Algevia', 'المساحة التي يستخدمها ألجيفيا'],
  'off.of': ['{size} of {quota}', '{size} من {quota}'],
  'off.safe': [
    'Removing downloads never touches your notes, results or puzzles.',
    'إزالة التنزيلات لا تمس ملاحظاتك ولا نتائجك ولا ألغازك.',
  ],
  'off.lessons': ['Lessons', 'الدروس'],
  'off.exercises': ['Exercises', 'التمارين'],
  'off.fonts': ['Fonts for printing puzzles', 'خطوط طباعة الألغاز'],
  'off.s.none': ['Not downloaded', 'غير منزّل'],
  'off.s.part': ['Partly downloaded', 'منزّل جزئيًا'],
  'off.s.current': ['Available offline', 'متاح دون اتصال'],
  'off.s.outdated': ['Update available', 'يتوفر تحديث'],
  'off.get': ['Download', 'تنزيل'],
  'off.update': ['Update', 'تحديث'],
  'off.remove': ['Remove', 'إزالة'],
  'off.stop': ['Stop', 'إيقاف'],
  'off.running': ['Downloading: {name}', 'جارٍ التنزيل: {name}'],
  'off.updates': ['Updates', 'التحديثات'],
  'off.updates.n': ['Downloads with a newer edition: {n}', 'تنزيلات لها إصدار أحدث: {n}'],
  'off.removeAll': ['Remove all downloads', 'أزل كل التنزيلات'],
  'off.removeAll.body': [
    'All stored lessons and exercises are removed from this device ({size}). Notes, results, puzzles and settings stay. You can download the content again at any time.',
    'تُزال كل الدروس والتمارين المخزَّنة من هذا الجهاز ({size}). تبقى الملاحظات والنتائج والألغاز والإعدادات. يمكنك تنزيل المحتوى ثانيةً متى شئت.',
  ],
  'off.done': ['Available offline: {name}', 'متاح دون اتصال: {name}'],
  'off.removed': ['Removed from this device: {name}', 'أُزيل من هذا الجهاز: {name}'],
  'off.notRemoved': ['“{name}” could not be removed. Try again.', 'تعذّرت إزالة «{name}». أعد المحاولة.'],
  'off.offline': [
    'The download of “{name}” stopped: no connection. What is complete stays stored.',
    'توقف تنزيل «{name}»: لا يوجد اتصال. ما اكتمل يبقى مخزَّنًا.',
  ],
  'off.space': [
    'The browser has too little space for “{name}”. Remove other downloads and try again.',
    'المساحة المتاحة في المتصفح لا تكفي لـ«{name}». أزل تنزيلات أخرى ثم أعد المحاولة.',
  ],
  'off.failed': ['“{name}” could not be downloaded completely. Try again.', 'تعذّر تنزيل «{name}» كاملًا. أعد المحاولة.'],
  'off.nolist': [
    'The complete list of exercises could not be loaded. It needs a connection.',
    'تعذّر تحميل قائمة التمارين كاملةً، فهي تحتاج إلى اتصال.',
  ],
  'off.nolist.lessons': [
    'The list of lessons could not be loaded. It needs a connection.',
    'تعذّر تحميل قائمة الدروس، فهي تحتاج إلى اتصال.',
  ],
  'off.none': [
    'This browser window cannot store content. A private window, for example, does not allow it.',
    'لا يمكن تخزين المحتوى في نافذة المتصفح هذه، فالنافذة الخاصة مثلًا لا تسمح بذلك.',
  ],
};
addStrings({
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
});
