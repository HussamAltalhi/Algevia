// Texts that name a recorded session (Algevia 4.0 Release AA, D-90), loaded with the pages that list sessions.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  'session.mixed': ['Mathematics and Computer Science', 'الرياضيات وعلوم الحاسوب'],
  'session.exam': ['Exam', 'امتحان'],
  'session.more': ['{names} and {n} more', '{names} و{n} غيرها'],
  // ---------- how a puzzle ended
  'session.end.alone': ['Solved without help', 'محلول دون مساعدة'],
  'session.end.again': ['Solved, its solution was known', 'محلول وكان حله معروفًا'],
  'session.end.tries': ['Solved after wrong tries', 'محلول بعد محاولات خاطئة'],
  'session.end.helped': ['Solved with help', 'محلول بمساعدة'],
  'session.end.finished': ['Finished', 'مكتمل'],
  'session.end.shown': ['Solution shown', 'عُرض الحل'],
  'session.end.time': ['Time was up', 'انتهى الوقت'],
  'session.end.early': ['Ended early', 'أُنهي مبكرًا'],
  'session.end.ended': ['Ended unsolved', 'أُنهي دون حل'],
  'session.hints': ['Hints and checks: {n}', 'التلميحات والتحقق: {n}'],
  'cont.test': ['Unfinished test: {name}', 'اختبار غير مكتمل: {name}'],
  'cont.exam': ['Unfinished exam: {name}', 'امتحان غير مكتمل: {name}'],
  'history.running': [
    'This test has not been submitted. Marks, right answers and solutions are shown after that.',
    'لم يُسلَّم هذا الاختبار بعد. تظهر الدرجات والإجابات الصحيحة والحلول بعد تسليمه.',
  ],
  'cont.answered': ['answered {a} of {n}', 'أُجيب عن {a} من {n}'],
  'cont.until': ['open until {when}', 'متاح حتى {when}'],
  'cont.break': ['break until {when}', 'استراحة حتى {when}'],
  'cont.over': ['the time is up', 'انتهى الوقت'],
  'cont.endConfirm': [
    'It cannot be continued then. What you did stays in the history.',
    'لا يمكن متابعته بعد ذلك. يبقى ما أنجزته في السجل.',
  ],
  // ---------- one result, opened by its link
  'history.all': ['Show all results', 'أظهر كل النتائج'],
  'history.gone': ['This result is not on this device.', 'هذه النتيجة ليست على هذا الجهاز.'],
};
addStrings({
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
});
