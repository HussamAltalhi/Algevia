// Texts of the exam simulator (Algevia 4.0 Release X, D07), loaded with the test runner.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  'exam.tab.test': ['Tests', 'الاختبارات'],
  'tests.open': ['Unfinished tests', 'اختبارات غير مكتملة'],
  'exam.tab.exam': ['Exam simulator', 'محاكي الامتحان'],
  'test.discardConfirm': [
    'Discard this test? Its answers are not scored, and it is not listed in Results History.',
    'أتتجاهل هذا الاختبار؟ لا تُقيَّم إجاباته ولا يظهر في سجل النتائج.',
  ],
  'exam.build': ['Build an exam', 'أنشئ امتحانًا'],
  'exam.intro': [
    'A test in sections, with instructions, breaks and a time for each section. It is scored like every other test.',
    'اختبار من أقسام، مع تعليمات واستراحات ووقت لكل قسم. ويُصحح مثل أي اختبار آخر.',
  ],
  'exam.title': ['Exam title', 'عنوان الامتحان'],
  'exam.instructions': ['Instructions shown before the start', 'التعليمات التي تظهر قبل البدء'],
  'exam.section': ['Section {n}', 'القسم {n}'],
  'exam.section.title': ['Section title', 'عنوان القسم'],
  'exam.categories': ['Categories', 'التصنيفات'],
  'exam.categories.add': ['Add a category…', 'أضف تصنيفًا…'],
  'exam.categories.remove': ['Remove', 'احذف'],
  'exam.timeLeft': ['Time left in this section: {time}', 'الوقت المتبقي لهذا القسم: {time}'],
  'exam.nSections': ['sections: {n}', 'الأقسام: {n}'],
  'exam.add': ['Add a section', 'أضف قسمًا'],
  'exam.remove': ['Remove section {n}', 'احذف القسم {n}'],
  'exam.break': ['Break between sections', 'الاستراحة بين الأقسام'],
  'exam.break.none': ['No break', 'بلا استراحة'],
  'exam.review': ['Within a section', 'داخل القسم'],
  'exam.review.section': ['Move freely between questions', 'التنقل بحرية بين الأسئلة'],
  'exam.review.forward': ['Forward only, no return', 'إلى الأمام فقط بلا رجوع'],
  'exam.total': ['Questions: {n}. Time: {time}.', 'الأسئلة: {n}. الوقت: {time}.'],
  'exam.untimed': ['no overall limit', 'بلا حد إجمالي'],
  'exam.prepare': ['Prepare the exam', 'حضّر الامتحان'],
  'exam.begin': ['Start the exam', 'ابدأ الامتحان'],
  'exam.ready': [
    'The clock starts when you press the button and keeps running if you close the app.',
    'يبدأ الوقت عند الضغط على الزر، ويستمر حتى لو أغلقت التطبيق.',
  ],
  'exam.ready.untimed': [
    'The exam starts when you press the button. No section has a time limit.',
    'يبدأ الامتحان عند الضغط على الزر. ولا حد لوقت أي قسم.',
  ],
  'exam.error.sections': ['An exam has 1 to 6 sections.', 'للامتحان من قسم واحد إلى ستة أقسام.'],
  'exam.error.categories': ['Choose at least one category in every section.', 'اختر تصنيفًا واحدًا على الأقل في كل قسم.'],
  'exam.error.quantity': ['Every section needs at least one question.', 'يحتاج كل قسم إلى سؤال واحد على الأقل.'],
  'exam.error.total': ['An exam has at most 100 questions.', 'للامتحان 100 سؤال على الأكثر.'],
  'exam.now': ['Section {i} of {n}: {title}', 'القسم {i} من {n}: {title}'],
  'exam.now.plain': ['Section {i} of {n}', 'القسم {i} من {n}'],
  'exam.endSection': ['End this section', 'أنهِ هذا القسم'],
  'exam.endSection.sure': ['End it now; it cannot be opened again', 'أنهِه الآن؛ لا يمكن فتحه مجددًا'],
  'exam.endLast': ['Submit the exam', 'سلّم الامتحان'],
  'exam.endLast.sure': ['Submit now', 'سلّم الآن'],
  'exam.open': ['Unanswered in this section: {n}', 'بلا إجابة في هذا القسم: {n}'],
  'exam.onBreak': ['Break', 'استراحة'],
  'exam.onBreak.note': ['The next section starts by itself in {time}.', 'يبدأ القسم التالي تلقائيًا بعد {time}.'],
  'exam.skipBreak': ['Start the next section now', 'ابدأ القسم التالي الآن'],
  'exam.savedNote': [
    'Your answers are saved as you go. If you leave, the clock keeps running.',
    'تُحفظ إجاباتك أولًا بأول. وإن غادرت استمر الوقت.',
  ],
  'exam.forward': ['A question you leave stays closed.', 'السؤال الذي تغادره لا يُفتح مجددًا.'],
  'exam.nextQuestion': ['Save and continue', 'احفظ وتابع'],
  'exam.sections': ['Results by section', 'النتائج بحسب الأقسام'],
  'exam.fewer': ['Only {n} questions of {q} could be prepared.', 'أمكن تحضير {n} من {q} من الأسئلة فقط.'],

  'dia.back': ['See the result for the path', 'اعرض النتيجة للمسار'],
};

export const EXAM_STRINGS = {
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
};
addStrings(EXAM_STRINGS);
