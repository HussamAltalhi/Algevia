// Texts of the bookmarks and content references (Algevia 4.0 Release Z, G02, G03).
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  'bm.mark': ['Bookmark: {name}', 'إشارة مرجعية: {name}'],
  'bm.title': ['Bookmarks', 'الإشارات المرجعية'],
  'bm.none': [
    'No bookmarks yet. Set one on a lesson, path, concept, term, formula, laboratory or tool.',
    'لا توجد إشارات مرجعية بعد. ضع إشارة على درس أو مسار أو مفهوم أو مصطلح أو قانون أو مختبر أو أداة.',
  ],
  'bm.type.lesson': ['Lessons', 'الدروس'],
  'bm.type.path': ['Learning paths', 'مسارات التعلّم'],
  'bm.type.concept': ['Concepts', 'المفاهيم'],
  'bm.type.term': ['Terms', 'المصطلحات'],
  'bm.type.formula': ['Formulas', 'القوانين'],
  'bm.type.lab': ['Laboratories and tools', 'المختبرات والأدوات'],
};
addStrings({
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
});
